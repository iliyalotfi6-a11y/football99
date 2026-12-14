#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Football 99 — current-season player goals updater.

Reads API_FOOTBALL_KEY from the environment (GitHub Actions secret).
Only requests season 2026 (2026–2027). It never substitutes older seasons.
If the API plan does not provide season 2026, the player's current-season
value remains null so the website can display a dash instead of false data.
"""

from __future__ import annotations

import json
import os
import re
import sys
import time
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import requests

API_KEY = os.getenv("API_FOOTBALL_KEY", "").strip()
BASE_URL = "https://v3.football.api-sports.io"
CURRENT_SEASON = 2026
SEASON_LABEL = "2026-2027"
DATA_FILE = Path("data/player-goals.json")
REQUEST_TIMEOUT = 30
REQUEST_DELAY = 6.3
MAX_REQUESTS = 70

PLAYERS = [
    {"key":"lionel_messi","name":"Lionel Messi","search":"Lionel Messi","nationality":"Argentina","aliases":["مسی","Lionel Messi"]},
    {"key":"cristiano_ronaldo","name":"Cristiano Ronaldo","search":"Cristiano Ronaldo","nationality":"Portugal","aliases":["رونالدو","Cristiano Ronaldo"]},
    {"key":"kylian_mbappe","name":"Kylian Mbappe","search":"Kylian Mbappe","nationality":"France","aliases":["امباپه","Kylian Mbappe","Kylian Mbappé"]},
    {"key":"lamine_yamal","name":"Lamine Yamal","search":"Lamine Yamal","nationality":"Spain","aliases":["لامین یامال","Lamine Yamal"]},
    {"key":"raphinha","name":"Raphinha","search":"Raphinha","nationality":"Brazil","aliases":["رافینیا","Raphinha"]},
    {"key":"jude_bellingham","name":"Jude Bellingham","search":"Jude Bellingham","nationality":"England","aliases":["جود بلینگام","Jude Bellingham"]},
    {"key":"jasir_asani","name":"Jasir Asani","search":"Jasir Asani","nationality":"Albania","aliases":["جاسیر آسانی","Jasir Asani"]},
    {"key":"ali_alipour","name":"Ali Alipour","search":"Ali Alipour","nationality":"Iran","aliases":["علی علیپور","Ali Alipour"]},
    {"key":"erling_haaland","name":"Erling Haaland","search":"Erling Haaland","nationality":"Norway","aliases":["هالند","Erling Haaland"]},
    {"key":"pedri","name":"Pedri","search":"Pedri","nationality":"Spain","aliases":["پدری","Pedri"]},
    {"key":"rodri","name":"Rodri","search":"Rodri","nationality":"Spain","aliases":["رودری","Rodri","Rodrigo Hernández"]},
    {"key":"vinicius_junior","name":"Vinicius Junior","search":"Vinicius Junior","nationality":"Brazil","aliases":["وینیسیوس","Vinicius Junior","Vinícius Júnior"]},
    {"key":"ousmane_dembele","name":"Ousmane Dembele","search":"Ousmane Dembele","nationality":"France","aliases":["عثمان دمبله","Ousmane Dembele","Ousmane Dembélé"]},
    {"key":"michael_olise","name":"Michael Olise","search":"Michael Olise","nationality":"France","aliases":["مایکل اولیسه","Michael Olise"]},
    {"key":"harry_kane","name":"Harry Kane","search":"Harry Kane","nationality":"England","aliases":["هری کین","Harry Kane"]},
    {"key":"alexander_isak","name":"Alexander Isak","search":"Alexander Isak","nationality":"Sweden","aliases":["الکساندر ایساک","Alexander Isak"]},
    {"key":"lautaro_martinez","name":"Lautaro Martinez","search":"Lautaro Martinez","nationality":"Argentina","aliases":["لائوتارو مارتینز","Lautaro Martinez","Lautaro Martínez"]},
    {"key":"martin_odegaard","name":"Martin Odegaard","search":"Martin Odegaard","nationality":"Norway","aliases":["مارتین اودگارد","Martin Odegaard","Martin Ødegaard"]},
    {"key":"viktor_gyokeres","name":"Viktor Gyokeres","search":"Viktor Gyokeres","nationality":"Sweden","aliases":["ویکتور گیوکرش","Viktor Gyokeres","Viktor Gyökeres"]},
    {"key":"karim_adeyemi","name":"Karim Adeyemi","search":"Karim Adeyemi","nationality":"Germany","aliases":["کریم ادیمی","Karim Adeyemi"]},
    {"key":"anthony_gordon","name":"Anthony Gordon","search":"Anthony Gordon","nationality":"England","aliases":["آنتونی گوردون","Anthony Gordon"]},
    {"key":"yan_diomande","name":"Yan Diomande","search":"Yan Diomande","nationality":"Ivory Coast","aliases":["یان دیومانده","Yan Diomande"]},
    {"key":"julian_alvarez","name":"Julian Alvarez","search":"Julian Alvarez","nationality":"Argentina","aliases":["خولیان آلوارز","Julian Alvarez","Julián Álvarez"]},
    {"key":"luis_suarez","name":"Luis Suarez","search":"Luis Suarez","nationality":"Uruguay","aliases":["لوئیس سوارز","Luis Suarez","Luis Suárez"]},
]

class ApiClient:
    def __init__(self) -> None:
        self.session = requests.Session()
        self.session.headers.update({"x-apisports-key": API_KEY})
        self.count = 0

    def get(self, endpoint: str, params: dict[str, Any]) -> dict[str, Any]:
        if self.count >= MAX_REQUESTS:
            raise RuntimeError(f"API request cap reached ({MAX_REQUESTS}).")
        if self.count:
            time.sleep(REQUEST_DELAY)
        self.count += 1
        response = self.session.get(
            f"{BASE_URL}/{endpoint.lstrip('/')}",
            params=params,
            timeout=REQUEST_TIMEOUT,
        )
        response.raise_for_status()
        payload = response.json()
        errors = payload.get("errors")
        if errors:
            raise ApiError(str(errors))
        return payload

class ApiError(Exception):
    pass

def norm(value: str) -> str:
    value = unicodedata.normalize("NFKD", value or "")
    value = "".join(c for c in value if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", "", value.lower())

def load_existing() -> dict[str, Any]:
    if not DATA_FILE.exists():
        return {"version": 2, "season": SEASON_LABEL, "players": []}
    try:
        data = json.loads(DATA_FILE.read_text(encoding="utf-8"))
        if isinstance(data, list):
            return {"version": 2, "season": SEASON_LABEL, "players": data}
        if not isinstance(data, dict):
            raise ValueError("Unexpected JSON root")
        data.setdefault("players", [])
        return data
    except Exception as exc:
        raise RuntimeError(f"Could not read {DATA_FILE}: {exc}") from exc

def player_records(data: dict[str, Any]) -> dict[str, dict[str, Any]]:
    result = {}
    for item in data.get("players", []):
        if isinstance(item, dict):
            key = item.get("key") or item.get("id")
            if key:
                result[str(key)] = item
    return result

def exact_candidate(player: dict[str, Any], candidates: list[dict[str, Any]]) -> dict[str, Any] | None:
    target = norm(player["name"])
    nationality = norm(player["nationality"])
    matches = []
    for candidate in candidates:
        info = candidate.get("player") or {}
        candidate_name = norm(info.get("name", ""))
        candidate_nat = norm(info.get("nationality", ""))
        if candidate_name == target and candidate_nat == nationality:
            matches.append(candidate)
    return matches[0] if len(matches) == 1 else None

def is_youth_or_friendly(stat: dict[str, Any]) -> bool:
    league = stat.get("league") or {}
    team = stat.get("team") or {}
    text = " ".join(str(x or "") for x in (
        league.get("name"), league.get("type"), team.get("name")
    )).lower()
    youth_terms = ("u15", "u16", "u17", "u18", "u19", "u20", "u21", "u23",
                   "youth", "junior", "reserve", "academy", "friendly", "friendlies")
    return any(term in text for term in youth_terms)

def extract_goals(stats: list[dict[str, Any]]) -> tuple[int, list[dict[str, Any]]]:
    total = 0
    accepted = []
    seen = set()
    for stat in stats:
        if is_youth_or_friendly(stat):
            continue
        league = stat.get("league") or {}
        team = stat.get("team") or {}
        goals = stat.get("goals") or {}
        value = goals.get("total")
        if not isinstance(value, int):
            continue
        # Avoid duplicate rows returned by the API for the same competition/team.
        identity = (league.get("id"), team.get("id"), league.get("season"))
        if identity in seen:
            continue
        seen.add(identity)
        total += value
        accepted.append({
            "competition": league.get("name"),
            "competition_type": league.get("type"),
            "team": team.get("name"),
            "goals": value,
        })
    return total, accepted

def main() -> int:
    if not API_KEY:
        print("ERROR: API_FOOTBALL_KEY is not set. Add it as a GitHub Actions secret.")
        return 2

    DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
    data = load_existing()
    existing = player_records(data)
    client = ApiClient()
    updated = []
    failures = []

    for player in PLAYERS:
        record = existing.get(player["key"], {})
        base = {
            "key": player["key"],
            "name": player["name"],
            "aliases": player["aliases"],
            "nationality": player["nationality"],
            "season": SEASON_LABEL,
        }
        try:
            # Search by full name, then accept only exact name + nationality.
            search_payload = client.get("players", {"search": player["search"]})
            candidates = search_payload.get("response") or []
            match = exact_candidate(player, candidates)

            if not match:
                base.update({
                    "api_player_id": record.get("api_player_id"),
                    "current_season_goals": None,
                    "total_goals": None,
                    "status": "needs_manual_identity_check",
                    "competitions": [],
                })
                updated.append(base)
                print(f"UNMATCHED: {player['name']}")
                continue

            api_id = (match.get("player") or {}).get("id")
            if not api_id:
                raise ApiError("API search result has no player id")

            stats_payload = client.get("players", {
                "id": api_id,
                "season": CURRENT_SEASON,
            })
            stats_rows = stats_payload.get("response") or []
            if not stats_rows:
                base.update({
                    "api_player_id": api_id,
                    "current_season_goals": None,
                    "total_goals": None,
                    "status": "no_current_season_data",
                    "competitions": [],
                })
                updated.append(base)
                print(f"NO SEASON DATA: {player['name']}")
                continue

            stats = stats_rows[0].get("statistics") or []
            goals, competitions = extract_goals(stats)
            base.update({
                "api_player_id": api_id,
                "current_season_goals": goals,
                "total_goals": goals,  # compatibility for the existing front end
                "status": "ok",
                "competitions": competitions,
            })
            updated.append(base)
            print(f"OK: {player['name']} — {goals}")
        except (requests.RequestException, ApiError, RuntimeError, ValueError) as exc:
            failures.append(f"{player['name']}: {exc}")
            # Never replace current-season data with historical-season figures.
            base.update({
                "api_player_id": record.get("api_player_id"),
                "current_season_goals": None,
                "total_goals": None,
                "status": "api_error",
                "error": str(exc),
                "competitions": [],
            })
            updated.append(base)
            print(f"ERROR: {player['name']}: {exc}")

    data["version"] = 2
    data["season"] = SEASON_LABEL
    data["season_year"] = CURRENT_SEASON
    data["updated_at"] = datetime.now(timezone.utc).isoformat()
    data["players"] = updated
    DATA_FILE.write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    print(f"\nRequests used: {client.count}/{MAX_REQUESTS}")
    print(f"Players processed: {len(updated)}/{len(PLAYERS)}")
    if failures:
        print(f"Players with API errors: {len(failures)}")
        return 1
    return 0

if __name__ == "__main__":
    sys.exit(main())
