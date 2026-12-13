import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
import urllib.error
import unicodedata

from pathlib import Path
from datetime import datetime, timezone, date

API_KEY = os.getenv("API_FOOTBALL_KEY")

BASE_URL = "https://v3.football.api-sports.io"
DATA_FILE = Path("data/player-goals.json")

MAX_REQUESTS = 70
DELAY = 6.2

if not API_KEY:
    print("ERROR: API_FOOTBALL_KEY is missing.")
    sys.exit(1)


PLAYERS = {
    "messi": ("Messi", "Argentina"),
    "ronaldo": ("Ronaldo", "Portugal"),
    "mbappe": ("Mbappe", "France"),
    "yamal": ("Yamal", "Spain"),
    "raphinha": ("Raphinha", "Brazil"),
    "bellingham": ("Bellingham", "England"),
    "asani": ("Asani", "Albania"),
    "alipour": ("Alipour", "Iran"),
    "haaland": ("Haaland", "Norway"),
    "pedri": ("Pedri", "Spain"),
    "rodri": ("Rodri", "Spain"),
    "vinicius": ("Vinicius", "Brazil"),
    "dembele": ("Dembele", "France"),
    "olise": ("Olise", "France"),
    "kane": ("Kane", "England"),
    "isak": ("Isak", "Sweden"),
    "lautaro": ("Martinez", "Argentina"),
    "odegaard": ("Odegaard", "Norway"),
    "gyokeres": ("Gyokeres", "Sweden"),
    "adeyemi": ("Adeyemi", "Germany"),
    "gordon": ("Gordon", "England"),
    "diomande": ("Diomande", "Côte d'Ivoire")
}

YOUTH_PATTERN = re.compile(
    r"\b(u\s?\d{2}|under\s?\d{2}|youth|academy|"
    r"olympic|reserves?|b team|ii)\b",
    re.IGNORECASE
)

request_count = 0
last_request_time = 0
quota_reached = False


def normalize(value):
    value = str(value or "").lower()
    value = value.replace("ø", "o")
    value = value.replace("ł", "l")

    value = unicodedata.normalize("NFKD", value)

    value = "".join(
        char for char in value
        if not unicodedata.combining(char)
    )

    return re.sub(r"[^a-z0-9]+", "", value)


def is_youth(value):
    return bool(YOUTH_PATTERN.search(str(value or "")))


def load_database():
    if not DATA_FILE.exists():
        raise RuntimeError("player-goals.json was not found.")

    with DATA_FILE.open(encoding="utf-8") as file:
        data = json.load(file)

    if data.get("schema_version") != 1:
        raise RuntimeError("Invalid database schema.")

    if not isinstance(data.get("players"), list):
        raise RuntimeError("Invalid players database.")

    return data


def save_database(data):
    DATA_FILE.parent.mkdir(parents=True, exist_ok=True)

    temporary = DATA_FILE.with_suffix(".tmp")

    temporary.write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8"
    )

    temporary.replace(DATA_FILE)


def prepare_records(database):
    records = {}

    for player in database["players"]:

        key = player.get("key")

        if not key:
            names = [
                player.get("name", ""),
                *(player.get("aliases") or [])
            ]

            for candidate_key in PLAYERS:
                if any(
                    normalize(candidate) == normalize(alias)
                    for candidate in names
                    for alias in [candidate_key]
                ):
                    key = candidate_key
                    break

        if not key:
            for candidate_key, (search, _) in PLAYERS.items():
                aliases = player.get("aliases") or []

                if any(
                    normalize(alias) == normalize(search)
                    for alias in aliases
                ):
                    key = candidate_key
                    break

        if key in PLAYERS:
            player["key"] = key
            records[key] = player

    missing = set(PLAYERS) - set(records)

    if missing:
        raise RuntimeError(
            "Missing player records: " + ", ".join(sorted(missing))
        )

    return records


def api_get(endpoint, params):
    global request_count
    global last_request_time
    global quota_reached

    if request_count >= MAX_REQUESTS:
        return None, "LOCAL_REQUEST_LIMIT"

    if request_count:
        elapsed = time.monotonic() - last_request_time
        wait = DELAY - elapsed

        if wait > 0:
            time.sleep(wait)

    query = urllib.parse.urlencode(params)

    request = urllib.request.Request(
        f"{BASE_URL}{endpoint}?{query}",
        headers={
            "x-apisports-key": API_KEY,
            "Accept": "application/json"
        }
    )

    request_count += 1
    last_request_time = time.monotonic()

    try:
        with urllib.request.urlopen(
            request,
            timeout=35
        ) as response:

            result = json.loads(
                response.read().decode("utf-8")
            )

            remaining = response.headers.get(
                "x-ratelimit-requests-remaining"
            )

            print(
                f"API REQUEST {request_count}/{MAX_REQUESTS}"
                f" | Remaining: {remaining or 'unknown'}"
            )

    except urllib.error.HTTPError as error:

        if error.code == 429:
            quota_reached = True

        print("HTTP ERROR:", error.code)

        return None, f"HTTP_{error.code}"

    except Exception as error:

        print("REQUEST ERROR:", type(error).__name__)

        return None, "REQUEST_FAILED"

    if result.get("errors"):

        message = json.dumps(
            result["errors"],
            ensure_ascii=False
        )

        print("API ERROR:", message[:250])

        if "limit" in message.lower():
            quota_reached = True

        return None, "API_ERROR"

    return result, None


def get_player_object(item):
    if isinstance(item.get("player"), dict):
        return item["player"]

    return item


def identify_player(player, key):
    search, nationality = PLAYERS[key]

    result, error = api_get(
        "/players/profiles",
        {"search": search}
    )

    if error:
        print("IDENTIFICATION FAILED:", key)
        return False

    candidates = {}

    expected_nationality = normalize(nationality)
    expected_search = normalize(search)

    for item in result.get("response", []):

        person = get_player_object(item)

        player_id = person.get("id")

        name = str(person.get("name") or "")
        first = str(person.get("firstname") or "")
        last = str(person.get("lastname") or "")

        full_name = normalize(
            name + " " + first + " " + last
        )

        actual_nationality = normalize(
            person.get("nationality")
        )

        if not player_id:
            continue

        if actual_nationality != expected_nationality:
            continue

        if expected_search not in full_name:
            continue

        candidates[int(player_id)] = {
            "id": int(player_id),
            "name": name or (first + " " + last).strip(),
            "nationality": person.get("nationality")
        }

    if len(candidates) == 1:

        selected = next(iter(candidates.values()))

        player["player_id"] = selected["id"]
        player["api_name"] = selected["name"]
        player["status"] = "identified"

        player.pop("identity_candidates", None)

        print(
            "IDENTIFIED:",
            key,
            selected["name"],
            selected["id"]
        )

        return True

    if len(candidates) > 1:

        player["status"] = "needs_manual_identity_check"

        player["identity_candidates"] = list(
            candidates.values()
        )[:10]

        print("AMBIGUOUS PLAYER:", key)

        return False

    player["status"] = "not_found"

    print("PLAYER NOT FOUND:", key)

    return False


def get_player_seasons(player):
    result, error = api_get(
        "/players/teams",
        {"player": player["player_id"]}
    )

    if error:
        print("TEAM HISTORY FAILED:", player["key"])
        return False

    seasons = set()

    for item in result.get("response", []):

        team = item.get("team") or {}

        team_name = team.get("name", "")

        if is_youth(team_name):
            continue

        for season in item.get("seasons", []):

            try:
                seasons.add(int(season))
            except (TypeError, ValueError):
                continue

    previous = set(
        int(x) for x in player.get("seasons_expected", [])
    )

    seasons |= previous

    player["seasons_expected"] = sorted(seasons)

    covered = set(
        int(x) for x in player.get("seasons_covered", [])
    )

    unavailable = set(
        int(x) for x in player.get("unavailable_seasons", [])
    )

    pending = set(
        int(x) for x in player.get("pending_seasons", [])
    )

    pending |= seasons - covered - unavailable

    player["pending_seasons"] = sorted(
        pending,
        reverse=True
    )

    player["teams_checked_at"] = datetime.now(
        timezone.utc
    ).isoformat()

    print(
        "SEASONS:",
        player["key"],
        len(seasons),
        "| Pending:",
        len(pending)
    )

    return True


def fetch_season(player, season):
    result, error = api_get(
        "/players",
        {
            "id": player["player_id"],
            "season": season
        }
    )

    if error:

        print(
            "SEASON FAILED:",
            player["key"],
            season,
            error
        )

        return False

    response = result.get("response", [])

    if not response:

        player.setdefault(
            "unavailable_seasons", []
        ).append(season)

        player["pending_seasons"] = [
            x for x in player["pending_seasons"]
            if x != season
        ]

        print(
            "NO COVERED DATA:",
            player["key"],
            season
        )

        return True

    total_goals = 0
    accepted_rows = 0
    excluded_rows = 0
    seen = set()

    for item in response:

        for statistic in item.get("statistics", []):

            team = statistic.get("team") or {}
            league = statistic.get("league") or {}

            team_name = team.get("name", "")
            league_name = league.get("name", "")

            if is_youth(team_name) or is_youth(league_name):
                excluded_rows += 1
                continue

            league_id = league.get("id")
            team_id = team.get("id")

            identity = (league_id, team_id, season)

            if identity in seen:
                continue

            seen.add(identity)

            goals = (statistic.get("goals") or {}).get("total")

            if goals is None:
                continue

            try:
                total_goals += int(goals)
                accepted_rows += 1
            except (TypeError, ValueError):
                continue

    player.setdefault("season_stats", {})[str(season)] = {
        "goals": total_goals,
        "competition_rows": accepted_rows,
        "excluded_youth_rows": excluded_rows,
        "updated_at": datetime.now(timezone.utc).isoformat()
    }

    player["seasons_covered"] = sorted(
        set(player.get("seasons_covered", []) + [season])
    )

    player["pending_seasons"] = [
        x for x in player["pending_seasons"]
        if x != season
    ]

    player["unavailable_seasons"] = [
        x for x in player.get("unavailable_seasons", [])
        if x != season
    ]

    print(
        "SEASON SAVED:",
        player["key"],
        season,
        "| Goals:",
        total_goals,
        "| Competitions:",
        accepted_rows
    )

    return True


def main():
    database = load_database()
    records = prepare_records(database)

    # مرحله اول: شناسایی بازیکنان
    for key in PLAYERS:

        if request_count >= MAX_REQUESTS or quota_reached:
            break

        player = records[key]

        if key == "messi" and player.get("player_id") == 154:
            player["status"] = "identified"
            continue

        if player.get("player_id"):
            continue

        if player.get("status") == "needs_manual_identity_check":
            continue

        identify_player(player, key)

    save_database(database)

    # مرحله دوم: دریافت فصل‌های هر بازیکن
    for key in PLAYERS:

        if request_count >= MAX_REQUESTS or quota_reached:
            break

        player = records[key]

        if not player.get("player_id"):
            continue

        if player.get("teams_checked_at"):
            continue

        get_player_seasons(player)

    save_database(database)

    # مرحله سوم: بررسی هفتگی آخرین فصل
    last_refresh = database.get("last_refresh")

    refresh_due = True

    if last_refresh:
        try:
            previous = date.fromisoformat(last_refresh[:10])

            refresh_due = (
                date.today() - previous
            ).days >= 7

        except ValueError:
            refresh_due = True

    if refresh_due and not quota_reached:

        refresh_complete = True

        for key in PLAYERS:

            if request_count >= MAX_REQUESTS or quota_reached:
                refresh_complete = False
                break

            player = records[key]

            if not player.get("player_id"):
                continue

            if not get_player_seasons(player):
                refresh_complete = False
                break

            seasons = player.get("seasons_expected", [])

            if seasons:
                latest = max(seasons)

                player["pending_seasons"] = sorted(
                    set(player.get("pending_seasons", []) + [latest]),
                    reverse=True
                )

        if refresh_complete:
            database["last_refresh"] = date.today().isoformat()

    save_database(database)

    # مرحله چهارم: دریافت آمار فصل‌ها
    for key in PLAYERS:

        player = records[key]

        while (
            player.get("pending_seasons")
            and request_count < MAX_REQUESTS
            and not quota_reached
        ):

            season = int(player["pending_seasons"][0])

            success = fetch_season(player, season)

            save_database(database)

            if not success:
                break

    # مرحله پنجم: محاسبه مجموع گل‌ها
    for player in database["players"]:

        stats = player.get("season_stats", {})

        player["total_goals"] = sum(
            int(item.get("goals", 0))
            for item in stats.values()
        )

        expected = set(player.get("seasons_expected", []))
        covered = set(player.get("seasons_covered", []))

        unavailable = set(
            player.get("unavailable_seasons", [])
        )

        player["coverage"] = {
            "covered": len(covered),
            "listed": len(expected),
            "pending": len(player.get("pending_seasons", [])),
            "unavailable": len(unavailable),
            "complete": bool(expected) and expected.issubset(covered)
        }

        if not player.get("player_id"):
            continue

        if player.get("pending_seasons"):
            player["status"] = "updating"

        elif stats:
            player["status"] = (
                "covered"
                if player["coverage"]["complete"]
                else "partial"
            )

        else:
            player["status"] = "waiting_for_season_data"

    database["generated_at"] = datetime.now(
        timezone.utc
    ).isoformat()

    save_database(database)

    # گزارش نهایی
    print("\n================================")
    print("FOOTBALL 99 PLAYER GOALS REPORT")
    print("================================")

    print("API REQUESTS:", request_count)

    identified = sum(
        1 for p in database["players"]
        if p.get("player_id")
    )

    print("IDENTIFIED PLAYERS:", identified, "/ 22")

    for player in database["players"]:

        coverage = player.get("coverage", {})

        print(
            player.get("name", "Unknown"),
            "| Goals:", player.get("total_goals"),
            "| Status:", player.get("status"),
            "| Seasons:",
            coverage.get("covered", 0),
            "/",
            coverage.get("listed", 0)
        )

    print("API KEY WAS NOT PRINTED.")


if __name__ == "__main__":

    try:
        main()

    except Exception as error:

        print(
            "FATAL ERROR:",
            type(error).__name__,
            str(error)
        )

        sys.exit(1)
