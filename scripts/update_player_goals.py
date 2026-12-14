#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""
Football 99
Player goals - Season 2026-2027
Official senior competitions only
"""

import json
import os
import re
import sys
import time
import unicodedata
from datetime import datetime, timezone
from pathlib import Path

import requests


API_KEY = os.getenv("API_FOOTBALL_KEY", "").strip()
BASE_URL = "https://v3.football.api-sports.io"

CURRENT_SEASON = 2026
SEASON_LABEL = "2026-2027"

DATA_FILE = Path("data/player-goals.json")

REQUEST_TIMEOUT = 30
REQUEST_DELAY = 6.3
MAX_REQUESTS = 50


PLAYERS = [
    {
        "key": "messi",
        "name": "Lionel Messi",
        "search": "Lionel Messi",
        "nationality": "Argentina",
        "aliases": ["مسی", "لیونل مسی"]
    },
    {
        "key": "ronaldo",
        "name": "Cristiano Ronaldo",
        "search": "Cristiano Ronaldo",
        "nationality": "Portugal",
        "aliases": ["رونالدو", "کریستیانو رونالدو"]
    },
    {
        "key": "mbappe",
        "name": "Kylian Mbappe",
        "search": "Kylian Mbappe",
        "nationality": "France",
        "aliases": ["امباپه", "کیلیان امباپه"]
    },
    {
        "key": "yamal",
        "name": "Lamine Yamal",
        "search": "Lamine Yamal",
        "nationality": "Spain",
        "aliases": ["یامال", "لامین یامال"]
    },
    {
        "key": "raphinha",
        "name": "Raphinha",
        "search": "Raphinha",
        "nationality": "Brazil",
        "aliases": ["رافینیا"]
    },
    {
        "key": "bellingham",
        "name": "Jude Bellingham",
        "search": "Jude Bellingham",
        "nationality": "England",
        "aliases": ["بلینگام", "جود بلینگام"]
    },
    {
        "key": "asani",
        "name": "Jasir Asani",
        "search": "Jasir Asani",
        "nationality": "Albania",
        "aliases": ["اسانی", "جاسیر آسانی"]
    },
    {
        "key": "alipour",
        "name": "Ali Alipour",
        "search": "Ali Alipour",
        "nationality": "Iran",
        "aliases": ["علیپور", "علی علیپور"]
    },
    {
        "key": "haaland",
        "name": "Erling Haaland",
        "search": "Erling Haaland",
        "nationality": "Norway",
        "aliases": ["هالند", "ارلینگ هالند"]
    },
    {
        "key": "pedri",
        "name": "Pedri",
        "search": "Pedri",
        "nationality": "Spain",
        "aliases": ["پدری"]
    },
    {
        "key": "rodri",
        "name": "Rodri",
        "search": "Rodri",
        "nationality": "Spain",
        "aliases": ["رودری"]
    },
    {
        "key": "vinicius",
        "name": "Vinicius Junior",
        "search": "Vinicius Junior",
        "nationality": "Brazil",
        "aliases": ["وینیسیوس"]
    },
    {
        "key": "dembele",
        "name": "Ousmane Dembele",
        "search": "Ousmane Dembele",
        "nationality": "France",
        "aliases": ["عثمان دمبله", "دمبله"]
    },
    {
        "key": "olise",
        "name": "Michael Olise",
        "search": "Michael Olise",
        "nationality": "France",
        "aliases": ["مایکل اولیسه", "اولیسه"]
    },
    {
        "key": "kane",
        "name": "Harry Kane",
        "search": "Harry Kane",
        "nationality": "England",
        "aliases": ["هری کین"]
    },
    {
        "key": "isak",
        "name": "Alexander Isak",
        "search": "Alexander Isak",
        "nationality": "Sweden",
        "aliases": ["الکساندر ایساک", "ایساک"]
    },
    {
        "key": "lautaro",
        "name": "Lautaro Martinez",
        "search": "Lautaro Martinez",
        "nationality": "Argentina",
        "aliases": ["لائوتارو", "لائوتارو مارتینز"]
    },
    {
        "key": "odegaard",
        "name": "Martin Odegaard",
        "search": "Martin Odegaard",
        "nationality": "Norway",
        "aliases": ["اودگارد", "مارتین اودگارد"]
    },
    {
        "key": "gyokeres",
        "name": "Viktor Gyokeres",
        "search": "Viktor Gyokeres",
        "nationality": "Sweden",
        "aliases": ["گیوکرش", "ویکتور گیوکرش"]
    },
    {
        "key": "adeyemi",
        "name": "Karim Adeyemi",
        "search": "Karim Adeyemi",
        "nationality": "Germany",
        "aliases": ["ادیمی", "کریم ادیمی"]
    },
    {
        "key": "gordon",
        "name": "Anthony Gordon",
        "search": "Anthony Gordon",
        "nationality": "England",
        "aliases": ["آنتونی گوردون", "گوردون"]
    },
    {
        "key": "diomande",
        "name": "Yan Diomande",
        "search": "Yan Diomande",
        "nationality": "Ivory Coast",
        "aliases": ["یان دیومانده", "دیومانده"]
    },
    {
        "key": "alvarez",
        "name": "Julian Alvarez",
        "search": "Julian Alvarez",
        "nationality": "Argentina",
        "aliases": ["خولیان آلوارز"]
    },
    {
        "key": "suarez",
        "name": "Luis Suarez",
        "search": "Luis Suarez",
        "nationality": "Uruguay",
        "aliases": ["لوئیس سوارز"]
    },
    {
        "key": "lewandowski",
        "name": "Robert Lewandowski",
        "search": "Robert Lewandowski",
        "nationality": "Poland",
        "aliases": ["روبرت لواندوفسکی", "لواندوفسکی"]
    }
]


class ApiError(Exception):
    pass


class QuotaError(ApiError):
    pass


class ApiClient:

    def __init__(self):
        self.session = requests.Session()
        self.session.headers.update({
            "x-apisports-key": API_KEY
        })
        self.count = 0

    def get(self, endpoint, params):

        if self.count >= MAX_REQUESTS:
            raise ApiError("Maximum request budget reached.")

        if self.count:
            time.sleep(REQUEST_DELAY)

        self.count += 1

        response = self.session.get(
            f"{BASE_URL}/{endpoint.lstrip('/')}",
            params=params,
            timeout=REQUEST_TIMEOUT
        )

        if response.status_code == 429:
            raise QuotaError("API rate limit exceeded (HTTP 429).")

        response.raise_for_status()

        payload = response.json()

        errors = payload.get("errors")

        if errors:
            error_text = str(errors)

            if any(word in error_text.lower() for word in (
                "limit",
                "quota",
                "request limit",
                "rate limit"
            )):
                raise QuotaError(error_text)

            raise ApiError(error_text)

        return payload


def normalize(value):

    value = unicodedata.normalize("NFKD", str(value or ""))

    value = "".join(
        char for char in value
        if not unicodedata.combining(char)
    )

    return re.sub(r"[^a-z0-9]+", "", value.lower())


def load_existing():

    if not DATA_FILE.exists():
        return {
            "version": 3,
            "season": SEASON_LABEL,
            "players": []
        }

    data = json.loads(
        DATA_FILE.read_text(encoding="utf-8")
    )

    if not isinstance(data, dict):
        raise RuntimeError("Invalid JSON structure.")

    if not isinstance(data.get("players"), list):
        raise RuntimeError("Invalid players list.")

    return data


def find_old_record(player, records):

    for record in records:

        if not isinstance(record, dict):
            continue

        if record.get("key") == player["key"]:
            return record

    return {}


def get_previous_value(record):

    if record.get("season") != SEASON_LABEL:
        return None

    if record.get("status") != "ok":
        return None

    value = record.get("current_season_goals")

    if isinstance(value, int) and not isinstance(value, bool) and value >= 0:
        return value

    return None


def find_exact_player(player, candidates):

    expected_name = normalize(player["name"])
    expected_nationality = normalize(player["nationality"])

    matches = []

    for candidate in candidates:

        info = candidate.get("player") or {}

        candidate_name = normalize(info.get("name"))
        candidate_nationality = normalize(info.get("nationality"))

        if (
            candidate_name == expected_name
            and candidate_nationality == expected_nationality
        ):
            matches.append(candidate)

    if len(matches) == 1:
        return matches[0]

    return None


def get_player_id(player, old_record, client):

    saved_id = old_record.get("api_player_id")

    if isinstance(saved_id, int) and saved_id > 0:
        return saved_id

    payload = client.get(
        "players",
        {"search": player["search"]}
    )

    candidates = payload.get("response") or []

    match = find_exact_player(player, candidates)

    if not match:
        return None

    return (match.get("player") or {}).get("id")


def is_excluded_competition(stat):

    league = stat.get("league") or {}

    text = " ".join([
        str(league.get("name") or ""),
        str(league.get("type") or "")
    ]).lower()

    excluded_terms = (
        "friendly",
        "friendlies",
        "u15",
        "u16",
        "u17",
        "u18",
        "u19",
        "u20",
        "u21",
        "u23",
        "youth",
        "junior",
        "academy",
        "reserve"
    )

    return any(term in text for term in excluded_terms)


def extract_goals(statistics):

    total = 0
    competitions = []
    seen = set()

    for stat in statistics:

        if is_excluded_competition(stat):
            continue

        league = stat.get("league") or {}
        team = stat.get("team") or {}
        goals = stat.get("goals") or {}

        value = goals.get("total")

        if (
            not isinstance(value, int)
            or isinstance(value, bool)
            or value < 0
        ):
            continue

        identity = (
            league.get("id"),
            team.get("id"),
            league.get("season")
        )

        if identity in seen:
            continue

        seen.add(identity)

        total += value

        competitions.append({
            "competition": league.get("name"),
            "team": team.get("name"),
            "goals": value
        })

    return total, competitions


def make_record(
    player,
    goals,
    status,
    api_id=None,
    competitions=None,
    error=None
):

    record = {
        "key": player["key"],
        "name": player["name"],
        "aliases": player["aliases"],
        "nationality": player["nationality"],
        "season": SEASON_LABEL,
        "current_season_goals": goals,
        "total_goals": goals,
        "status": status,
        "competitions": competitions or []
    }

    if api_id:
        record["api_player_id"] = api_id

    if error:
        record["error"] = str(error)

    return record


def save_data(data, records):

    data["version"] = 3
    data["season"] = SEASON_LABEL
    data["season_year"] = CURRENT_SEASON
    data["updated_at"] = datetime.now(
        timezone.utc
    ).isoformat()

    data["players"] = records

    DATA_FILE.parent.mkdir(
        parents=True,
        exist_ok=True
    )

    DATA_FILE.write_text(
        json.dumps(
            data,
            ensure_ascii=False,
            indent=2
        ) + "\n",
        encoding="utf-8"
    )


def main():

    if not API_KEY:
        print("ERROR: API_FOOTBALL_KEY is missing.")
        return 2

    try:
        data = load_existing()
    except Exception as exc:
        print(f"ERROR loading data: {exc}")
        return 2

    old_records = data["players"]
    old_by_key = {
        record.get("key"): record
        for record in old_records
        if isinstance(record, dict)
    }

    client = ApiClient()

    updated = {}
    failures = []
    quota_exhausted = False

    for player in PLAYERS:

        old_record = old_by_key.get(player["key"], {})
        previous_goals = get_previous_value(old_record)

        saved_id = old_record.get("api_player_id")

        try:

            api_id = get_player_id(
                player,
                old_record,
                client
            )

            if not api_id:
                raise ApiError("Player identity could not be verified.")

            stats_payload = client.get(
                "players",
                {
                    "id": api_id,
                    "season": CURRENT_SEASON
                }
            )

            rows = stats_payload.get("response") or []

            if not rows:
                record = make_record(
                    player,
                    previous_goals,
                    "no_current_season_data",
                    api_id
                )
            else:
                statistics = rows[0].get("statistics") or []

                goals, competitions = extract_goals(statistics)

                record = make_record(
                    player,
                    goals,
                    "ok",
                    api_id,
                    competitions
                )

            updated[player["key"]] = record

            print(
                f"OK: {player['name']} | "
                f"{record['current_season_goals']}"
            )

        except QuotaError as exc:

            failures.append(f"{player['name']}: {exc}")
            quota_exhausted = True

            print(f"QUOTA EXHAUSTED: {exc}")

            # داده قبلی را حفظ می‌کنیم.
            updated[player["key"]] = old_record or make_record(
                player,
                None,
                "api_error",
                error=str(exc)
            )

            break

        except (
            requests.RequestException,
            ApiError,
            ValueError,
            KeyError
        ) as exc:

            failures.append(f"{player['name']}: {exc}")

            # فقط آمار معتبر قبلی همین فصل حفظ می‌شود.
            record = make_record(
                player,
                previous_goals,
                "api_error",
                saved_id,
                error=str(exc)
            )

            updated[player["key"]] = record

            print(f"ERROR: {player['name']}: {exc}")

    # بازیکنانی که به علت تمام شدن سهمیه پردازش نشدند،
    # با داده قبلی خود حفظ می‌شوند.
    for player in PLAYERS:

        key = player["key"]

        if key in updated:
            continue

        old_record = old_by_key.get(key)

        if old_record:
            updated[key] = old_record
        else:
            updated[key] = make_record(
                player,
                None,
                "not_processed"
            )

    final_records = [
        updated[player["key"]]
        for player in PLAYERS
    ]

    save_data(data, final_records)

    successful = sum(
        1 for record in final_records
        if record.get("status") == "ok"
    )

    print()
    print(f"Players processed: {len(final_records)}")
    print(f"Successful records: {successful}")
    print(f"Requests used: {client.count}/{MAX_REQUESTS}")
    print(f"Errors: {len(failures)}")

    if quota_exhausted or failures:
        return 1

    return 0


if __name__ == "__main__":
    sys.exit(main())
