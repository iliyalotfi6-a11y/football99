#!/usr/bin/env python3
"""Update only recent/upcoming team fixtures in data/teams.json from SportScore.

Usage: python update_team_matches.py
Optional: SPORT_SCORE_BASE_URL=https://sportscore.com
The script preserves every field except teams[*].matches and the top-level updatedAt.
"""
from __future__ import annotations
import json, os, re, sys, time, unicodedata
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent
DATA_FILE = ROOT / "data" / "teams.json"
BASE = os.environ.get("SPORT_SCORE_BASE_URL", "https://sportscore.com").rstrip("/")
USER_AGENT = "Football99-fixture-updater/1.0"


def norm(value):
    value = unicodedata.normalize("NFKD", str(value or ""))
    value = "".join(c for c in value if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]", "", value.lower())


def get_json(path, params):
    url = f"{BASE}{path}?{urlencode(params)}"
    req = Request(url, headers={"Accept": "application/json", "User-Agent": USER_AGENT})
    with urlopen(req, timeout=25) as response:
        if response.status != 200:
            raise RuntimeError(f"HTTP {response.status}: {url}")
        return json.loads(response.read().decode("utf-8"))


def walk_dicts(value):
    if isinstance(value, dict):
        yield value
        for child in value.values():
            yield from walk_dicts(child)
    elif isinstance(value, list):
        for child in value:
            yield from walk_dicts(child)


def resolve_team_slug(team, cache):
    key = norm(team.get("name"))
    if key in cache:
        return cache[key]
    query = team.get("name", "")
    payload = get_json("/api/v1/search/", {"q": query, "sport": "football", "limit": 30})
    wanted = {norm(query), norm(team.get("id")), *(norm(x) for x in team.get("aliases", []))}
    candidates = []
    for item in walk_dicts(payload):
        slug = item.get("slug") or item.get("team_slug")
        name = item.get("name") or item.get("displayName") or item.get("team_name")
        kind = str(item.get("type") or item.get("entity_type") or "").lower()
        if slug and name and (not kind or "team" in kind or "club" in kind):
            score = 2 if norm(name) in wanted else 0
            if score:
                candidates.append((score, str(slug), str(name)))
    if not candidates:
        cache[key] = None
        return None
    candidates.sort(reverse=True)
    # Reject ambiguous exact matches rather than attach another club's schedule.
    best = [x for x in candidates if x[0] == candidates[0][0]]
    unique = {(x[1], x[2]) for x in best}
    if len(unique) != 1:
        cache[key] = None
        return None
    cache[key] = candidates[0][1]
    return cache[key]


def team_name(value):
    if isinstance(value, dict):
        return value.get("name") or value.get("displayName") or value.get("shortName") or ""
    return str(value or "")


def normalize_match(item):
    home = team_name(item.get("home") or item.get("homeTeam") or item.get("home_team"))
    away = team_name(item.get("away") or item.get("awayTeam") or item.get("away_team"))
    # Some responses expose participant arrays instead.
    if not home or not away:
        participants = item.get("participants") or item.get("teams") or []
        if isinstance(participants, list) and len(participants) >= 2:
            home = home or team_name(participants[0])
            away = away or team_name(participants[1])
    when = item.get("time") or item.get("date") or item.get("startDate") or item.get("start_time") or ""
    status = str(item.get("status_text") or item.get("status") or "").strip()
    hs = item.get("home_score", item.get("homeScore", item.get("scoreHome")))
    aws = item.get("away_score", item.get("awayScore", item.get("scoreAway")))
    out = {"homeTeam": home or "—", "awayTeam": away or "—", "date": when, "status": status}
    # Never turn missing scores into 0-0.
    if hs is not None and aws is not None and str(hs) != "" and str(aws) != "":
        out["homeScore"] = hs
        out["awayScore"] = aws
    return out


def extract_lists(payload):
    recent = payload.get("recent") or payload.get("recent_matches") or payload.get("past") or []
    upcoming = payload.get("upcoming") or payload.get("upcoming_matches") or payload.get("future") or []
    fixtures = payload.get("fixtures") or payload.get("events")
    if isinstance(fixtures, list) and not recent and not upcoming:
        recent, upcoming = [], []
        for row in fixtures:
            if not isinstance(row, dict):
                continue
            state = str(row.get("status") or "").lower()
            (upcoming if state in {"upcoming", "scheduled", "not_started", "ns"} else recent).append(row)
    if isinstance(payload.get("data"), dict):
        data = payload["data"]
        recent = recent or data.get("recent") or data.get("past") or []
        upcoming = upcoming or data.get("upcoming") or data.get("future") or []
    if isinstance(payload.get("matches"), list) and not recent and not upcoming:
        rows = payload["matches"]
        for row in rows:
            state = str(row.get("status") or "").lower()
            (upcoming if state in {"upcoming", "scheduled", "not_started", "ns"} else recent).append(row)
    recognized = any(key in payload for key in ("recent", "recent_matches", "past", "upcoming", "upcoming_matches", "future", "matches", "fixtures", "events"))
    if isinstance(payload.get("data"), dict):
        recognized = recognized or any(key in payload["data"] for key in ("recent", "past", "upcoming", "future", "matches", "fixtures"))
    if not recognized:
        raise ValueError("ساختار پاسخ زمان‌بندی تیم شناخته نشد؛ دادهٔ قبلی حفظ شد.")
    return recent if isinstance(recent, list) else [], upcoming if isinstance(upcoming, list) else []


def main():
    if not DATA_FILE.exists():
        raise SystemExit(f"فایل پیدا نشد: {DATA_FILE}")
    data = json.loads(DATA_FILE.read_text(encoding="utf-8"))
    if not isinstance(data.get("leagues"), dict):
        raise SystemExit("ساختار leagues در teams.json معتبر نیست.")

    slug_cache = {}
    schedule_cache = {}
    updated = skipped = failed = 0
    errors = []
    for league_id, league in data["leagues"].items():
        for team in league.get("teams", []):
            name = team.get("name") or team.get("id") or "unknown"
            try:
                slug = resolve_team_slug(team, slug_cache)
                if not slug:
                    skipped += 1
                    errors.append(f"بدون تطبیق قطعی: {name} ({league_id})")
                    continue
                if slug not in schedule_cache:
                    payload = get_json("/api/widget/team/", {"sport": "football", "slug": slug, "limit": 10})
                    recent, upcoming = extract_lists(payload)
                    schedule_cache[slug] = {
                        "recent": [normalize_match(x) for x in recent if isinstance(x, dict)],
                        "upcoming": [normalize_match(x) for x in upcoming if isinstance(x, dict)],
                    }
                    time.sleep(0.12)
                schedule = schedule_cache[slug]
                team["matches"] = {
                    "recent": schedule["recent"][:3],
                    "upcoming": schedule["upcoming"][:2],
                }
                team["matchesSource"] = "SportScore team schedule API"
                team["matchesSourceUrl"] = f"{BASE}/api/widget/team/?sport=football&slug={slug}&limit=10"
                updated += 1
            except Exception as exc:
                failed += 1
                errors.append(f"خطا برای {name}: {exc}")
            time.sleep(0.08)

    data["updatedAt"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    tmp = DATA_FILE.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(DATA_FILE)
    print(f"به‌روزرسانی پایان یافت: {updated} تیم، {skipped} بدون تطبیق قطعی، {failed} خطا")
    for line in errors[:40]:
        print("-", line)
    if len(errors) > 40:
        print(f"... و {len(errors)-40} مورد دیگر")
    # Partial data is not treated as a successful complete update.
    if skipped or failed:
        return 2
    return 0

if __name__ == "__main__":
    sys.exit(main())
