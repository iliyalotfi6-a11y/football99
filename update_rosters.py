#!/usr/bin/env python3
"""Refresh MLS and Saudi Pro League first-team squads into data/teams.json.

Uses ESPN's public soccer site API during the GitHub Actions data update.
Only registered roster entries returned by the API are stored. No coaches,
manual guesses, synthetic players, or inferred player attributes are added.
The script is deliberately strict: it exits non-zero if any expected club
cannot be matched or has no usable roster, leaving teams.json unchanged.
"""
from __future__ import annotations

import copy
import difflib
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

DATA_FILE = Path("data/teams.json")
API_ROOT = "https://site.api.espn.com/apis/site/v2/sports/soccer"
LEAGUES = {
    "united-states-major-league-soccer": ("usa.1", 30),
    "saudi-professional-league": ("ksa.1", 18),
}
USER_AGENT = "Mozilla/5.0 (compatible; Football99RosterSync/1.0)"

ALIASES = {
    "atlanta-united": ["Atlanta United FC"],
    "austin-fc": ["Austin"],
    "charlotte-fc": ["Charlotte"],
    "chicago-fire": ["Chicago Fire FC"],
    "dc-united": ["D.C. United", "DC United FC"],
    "los-angeles-fc": ["LAFC", "Los Angeles Football Club"],
    "los-angeles-galaxy": ["LA Galaxy"],
    "montreal-impact": ["CF Montreal", "Montreal"],
    "new-york-city-football-club": ["New York City FC", "NYCFC"],
    "new-york-red-bulls": ["New York Red Bulls", "Red Bull New York"],
    "orlando-city": ["Orlando City SC"],
    "seattle-sounders": ["Seattle Sounders FC"],
    "st-louis-city-sc": ["St. Louis CITY SC", "St Louis City"],
    "vancouver-whitecaps": ["Vancouver Whitecaps FC"],
    "al-ahli-sc": ["Al Ahli", "Al-Ahli Saudi FC", "Al Ahli Jeddah"],
    "al-ettifaq": ["Al Ettifaq FC", "Al-Ettifaq"],
    "al-faisaly": ["Al Faisaly FC"],
    "al-fateh": ["Al Fateh SC", "Al-Fateh"],
    "al-fayha": ["Al Fayha FC", "Al-Fayha"],
    "al-hazem": ["Al Hazem FC", "Al-Hazem"],
    "al-hilal": ["Al Hilal SFC", "Al-Hilal"],
    "al-ittihad": ["Al Ittihad Club", "Al-Ittihad Jeddah"],
    "al-khaleej": ["Al Khaleej Club", "Al-Khaleej"],
    "al-kholood": ["Al Kholood Club", "Al-Kholood"],
    "al-nassr": ["Al Nassr FC", "Al-Nassr"],
    "al-qadsiah": ["Al Qadsiah FC", "Al-Qadsiah", "Al Qadsiah Khobar"],
    "al-riyadh": ["Al Riyadh SC", "Al-Riyadh"],
    "al-shabab": ["Al Shabab FC", "Al-Shabab Riyadh"],
    "al-taawoun": ["Al Taawoun FC", "Al-Tawoun", "Al-Taawoun"],
    "diraiyah": ["Diriyah Club", "Al Diriyah", "Al-Diriyah"],
    "neom-sports-club": ["NEOM SC", "Neom Sports Club"],
    "abha": ["Abha Club"],
}


def norm(value: object) -> str:
    value = str(value or "").lower()
    value = value.replace("&", "and")
    value = re.sub(r"\b(fc|cf|sc|sfc|club|football|soccer)\b", "", value)
    return re.sub(r"[^a-z0-9]", "", value)


def fetch_json(url: str, attempts: int = 3) -> dict:
    last_error = None
    for attempt in range(attempts):
        try:
            request = urllib.request.Request(
                url,
                headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
            )
            with urllib.request.urlopen(request, timeout=35) as response:
                if response.status != 200:
                    raise RuntimeError(f"HTTP {response.status}")
                payload = json.loads(response.read().decode("utf-8"))
                if not isinstance(payload, dict):
                    raise ValueError("پاسخ JSON از نوع شیء نیست")
                return payload
        except Exception as exc:  # network/API errors must be visible in Actions
            last_error = exc
            if attempt + 1 < attempts:
                time.sleep(2 * (attempt + 1))
    raise RuntimeError(f"دریافت ناموفق {url}: {last_error}")


def unwrap_items(payload: dict) -> list:
    # ESPN's site API commonly returns sports[0].leagues[0].teams[].team.
    candidates = []
    if isinstance(payload.get("teams"), list):
        candidates.extend(payload["teams"])
    for sport in payload.get("sports", []) if isinstance(payload.get("sports"), list) else []:
        for league in sport.get("leagues", []) if isinstance(sport, dict) else []:
            if isinstance(league, dict) and isinstance(league.get("teams"), list):
                candidates.extend(league["teams"])
    result = []
    for item in candidates:
        if isinstance(item, dict):
            team = item.get("team") if isinstance(item.get("team"), dict) else item
            if team.get("id"):
                result.append(team)
    # ESPN may use a direct team list with a nested items array.
    if not result and isinstance(payload.get("items"), list):
        result = [x for x in payload["items"] if isinstance(x, dict) and x.get("id")]
    return result


def team_match(db_team: dict, api_teams: list[dict]) -> dict | None:
    names = [db_team.get("name"), db_team.get("nameFa"), db_team.get("id")]
    names.extend(db_team.get("aliases") or [])
    names.extend(ALIASES.get(db_team.get("id"), []))
    wanted = {norm(n) for n in names if norm(n)}
    scored = []
    for candidate in api_teams:
        candidate_names = [candidate.get(k) for k in (
            "displayName", "name", "shortDisplayName", "location", "nickname", "slug"
        )]
        candidate_names = [norm(x) for x in candidate_names if norm(x)]
        if wanted.intersection(candidate_names):
            return candidate
        best = max((difflib.SequenceMatcher(None, a, b).ratio()
                    for a in wanted for b in candidate_names), default=0)
        scored.append((best, candidate))
    scored.sort(key=lambda x: x[0], reverse=True)
    if scored and scored[0][0] >= 0.86:
        # Avoid ambiguous matches, especially similarly named Saudi clubs.
        if len(scored) == 1 or scored[0][0] - scored[1][0] >= 0.04:
            return scored[0][1]
    return None


def ref_url(value: object) -> str | None:
    if isinstance(value, dict):
        value = value.get("$ref")
    if isinstance(value, str) and value.startswith("http"):
        return value
    return None


def parse_player(raw: dict, group_position: str = "") -> dict | None:
    # Filter out non-athlete objects and coaching/staff records.
    name = raw.get("fullName") or raw.get("displayName") or raw.get("name")
    if not isinstance(name, str) or not name.strip():
        return None
    position = raw.get("position")
    if isinstance(position, dict):
        position = position.get("displayName") or position.get("name") or position.get("abbreviation")
    if not position:
        position = raw.get("positionName") or raw.get("positionDisplayName") or group_position
    number = raw.get("jersey")
    if number is None:
        number = raw.get("jerseyNumber")
    if number is None:
        number = raw.get("uniformNumber")
    nationality = raw.get("citizenship") or raw.get("nationality")
    if isinstance(nationality, dict):
        nationality = nationality.get("name") or nationality.get("displayName")
    if not nationality and isinstance(raw.get("flag"), dict):
        nationality = raw["flag"].get("alt") or raw["flag"].get("description")
    player = {"name": name.strip()}
    if position:
        player["position"] = str(position).strip()
    if number is not None and str(number).strip():
        player["number"] = str(number).strip()
    if nationality:
        player["nationality"] = str(nationality).strip()
    # Status is included only when the roster provider supplies an explicit value.
    status = raw.get("status")
    if isinstance(status, dict):
        status = status.get("type", {}).get("description") if isinstance(status.get("type"), dict) else status.get("description")
    if isinstance(status, str) and status.strip():
        player["status"] = status.strip()
    birth_date = raw.get("dateOfBirth") or raw.get("birthDate")
    if isinstance(birth_date, str) and birth_date.strip():
        player["dateOfBirth"] = birth_date.strip()[:10]
    age = raw.get("age")
    if isinstance(age, (int, float)) and 0 <= age <= 100:
        player["age"] = int(age)
    # ESPN's soccer roster schema reports height in inches. Store a single
    # canonical centimetre value so the UI never mistakes inches for cm.
    height = raw.get("height")
    if height is None:
        height = raw.get("displayHeight")
    height_cm = None
    if isinstance(height, (int, float)) and 45 <= float(height) <= 90:
        height_cm = round(float(height) * 2.54)
    elif isinstance(height, (int, float)) and 130 <= float(height) <= 230:
        height_cm = round(float(height))
    elif isinstance(height, str):
        match = re.search(r"(\d+)\s*['′]\s*(\d+)?", height)
        if match:
            inches = int(match.group(1)) * 12 + int(match.group(2) or 0)
            if 45 <= inches <= 90:
                height_cm = round(inches * 2.54)
        else:
            numeric = re.search(r"\d+(?:\.\d+)?", height)
            if numeric:
                amount = float(numeric.group())
                if 45 <= amount <= 90: height_cm = round(amount * 2.54)
                elif 130 <= amount <= 230: height_cm = round(amount)
    if height_cm and 130 <= height_cm <= 230:
        player["height"] = height_cm

    foot = raw.get("preferredFoot") or raw.get("preferred_foot") or raw.get("foot")
    if isinstance(foot, dict):
        foot = foot.get("displayName") or foot.get("name") or foot.get("description")
    if isinstance(foot, str) and foot.strip():
        player["preferredFoot"] = foot.strip()

    birthplace = raw.get("birthPlace") or raw.get("birthplace")
    if isinstance(birthplace, dict):
        parts = [birthplace.get("city"), birthplace.get("state"), birthplace.get("country")]
        place = ", ".join(str(x).strip() for x in parts if x)
        if place: player["placeOfBirth"] = place

    if raw.get("id"):
        player["providerId"] = str(raw["id"])
    if player.get("dateOfBirth"):
        player["birthDate"] = player["dateOfBirth"]
    player["profileSource"] = "ESPN public soccer API"
    return player


def extract_roster(payload: dict) -> list[dict]:
    groups = payload.get("athletes") or payload.get("groups") or payload.get("items") or []
    if isinstance(groups, dict):
        groups = groups.get("items", [])
    if not isinstance(groups, list):
        return []
    collected: dict[str, dict] = {}
    for group in groups:
        if not isinstance(group, dict):
            continue
        group_position = group.get("position") or group.get("name") or group.get("displayName") or ""
        entries = group.get("items") if isinstance(group.get("items"), list) else [group]
        for entry in entries:
            if not isinstance(entry, dict):
                continue
            # Resolve ESPN athlete references if a group contains only $ref records.
            if not (entry.get("fullName") or entry.get("displayName") or entry.get("name")):
                url = ref_url(entry)
                if url:
                    try:
                        entry = fetch_json(url)
                    except Exception:
                        continue
            player = parse_player(entry, str(group_position))
            if not player:
                continue
            key = player.get("providerId") or norm(player["name"])
            if key not in collected:
                collected[key] = player
    return sorted(collected.values(), key=lambda p: (
        p.get("position", ""),
        int(p["number"]) if str(p.get("number", "")).isdigit() else 999,
        p["name"].casefold(),
    ))


def sync_rosters(data: dict) -> tuple[bool, list[str]]:
    work = copy.deepcopy(data)
    report: list[str] = []
    updated = datetime.now(timezone.utc).isoformat()
    total_players = 0
    for league_id, (espn_league, expected_count) in LEAGUES.items():
        league = work.get("leagues", {}).get(league_id)
        if not isinstance(league, dict) or not isinstance(league.get("teams"), list):
            report.append(f"ERROR roster: ساختار لیگ {league_id} موجود نیست")
            return False, report
        teams = league["teams"]
        if len(teams) != expected_count:
            report.append(f"ERROR roster: تعداد تیم‌های {league_id} برابر {len(teams)} است؛ انتظار {expected_count}")
            return False, report
        url = f"{API_ROOT}/{espn_league}/teams?limit=100"
        try:
            api_teams = unwrap_items(fetch_json(url))
            if len(api_teams) < expected_count:
                raise RuntimeError(f"فقط {len(api_teams)} تیم از API دریافت شد")
        except Exception as exc:
            report.append(f"ERROR roster: دریافت فهرست تیم‌های {league_id}: {exc}")
            return False, report
        matched = set()
        for team in teams:
            api_team = team_match(team, api_teams)
            if not api_team:
                report.append(f"ERROR roster: تیم {team.get('name')} در ESPN پیدا نشد")
                return False, report
            api_id = str(api_team.get("id"))
            if api_id in matched:
                report.append(f"ERROR roster: شناسه تکراری ESPN برای {team.get('name')}")
                return False, report
            matched.add(api_id)
            roster_url = f"{API_ROOT}/{espn_league}/teams/{urllib.parse.quote(api_id)}/roster?limit=500"
            try:
                roster_payload = fetch_json(roster_url)
                players = extract_roster(roster_payload)
                if not players:
                    raise RuntimeError("فهرست بازیکنان خالی یا با ساختار ناشناخته است")
            except Exception as exc:
                report.append(f"ERROR roster: {team.get('name')}: {exc}")
                return False, report
            team["players"] = players
            team["rosterStatus"] = "verified_api_roster"
            team["rosterUpdatedAt"] = updated
            team["rosterSource"] = roster_url
            team["rosterNote"] = (
                f"فهرست بازیکنان ثبت‌شده بر اساس دادهٔ ESPN در {updated[:10]} به‌روزرسانی شده است. "
                "شماره، پست و ملیت فقط در صورت ارائه توسط منبع نمایش داده می‌شوند؛ کادر فنی در این فهرست نیست."
            )
            total_players += len(players)
            report.append(f"OK roster: {team.get('nameFa') or team.get('name')} — {len(players)} بازیکن")
        if len(matched) != expected_count:
            report.append(f"ERROR roster: فقط {len(matched)} از {expected_count} تیم {league_id} تطبیق یافت")
            return False, report
        league["rosterProvider"] = "ESPN public soccer API"
        league["rosterUpdatedAt"] = updated
        league["rosterTeamsVerified"] = len(matched)
    work["updatedAt"] = updated[:10]
    work.setdefault("audit", {})["mlsSaudiRosterSync"] = {
        "provider": "ESPN public soccer API",
        "updatedAt": updated,
        "teamsVerified": sum(count for _, count in LEAGUES.values()),
        "playersImported": total_players,
        "coachesExcluded": True,
    }
    # Atomic write only after every one of the 48 teams has a usable roster.
    DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
    tmp = DATA_FILE.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(work, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(DATA_FILE)
    report.append(f"ROSTER RESULT: 48 تیم تأیید شد؛ {total_players} بازیکن وارد بانک محلی شد.")
    return True, report


def main() -> int:
    if not DATA_FILE.exists():
        print(f"ERROR roster: فایل {DATA_FILE} پیدا نشد", file=sys.stderr)
        return 1
    try:
        data = json.loads(DATA_FILE.read_text(encoding="utf-8"))
        ok, report = sync_rosters(data)
    except Exception as exc:
        print(f"ERROR roster: {exc}", file=sys.stderr)
        return 1
    for line in report:
        print(line, flush=True)
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
