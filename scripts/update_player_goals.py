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


# ==========================================
# CONFIGURATION
# ==========================================

API_KEY = os.getenv("API_FOOTBALL_KEY")

BASE_URL = "https://v3.football.api-sports.io"
DATA_FILE = Path("data/player-goals.json")

MAX_REQUESTS = 70
DELAY = 6.2
REQUEST_TIMEOUT = 35

# Free-plan season access reported by API-Football.
ALLOWED_SEASONS = {2022, 2023, 2024}

PLAYERS = {
    "messi": {
        "search": "Lionel Messi",
        "nationality": "Argentina",
        "aliases": ["Lionel Messi", "L Messi"]
    },
    "ronaldo": {
        "search": "Cristiano Ronaldo",
        "nationality": "Portugal",
        "aliases": ["Cristiano Ronaldo", "C Ronaldo"]
    },
    "mbappe": {
        "search": "Kylian Mbappe",
        "nationality": "France",
        "aliases": ["Kylian Mbappe", "Kylian Mbappe"]
    },
    "yamal": {
        "search": "Lamine Yamal",
        "nationality": "Spain",
        "aliases": ["Lamine Yamal"]
    },
    "raphinha": {
        "search": "Raphael Dias Belloli",
        "nationality": "Brazil",
        "aliases": ["Raphinha", "Raphael Dias Belloli"]
    },
    "bellingham": {
        "search": "Jude Bellingham",
        "nationality": "England",
        "aliases": ["Jude Bellingham"]
    },
    "asani": {
        "search": "Jasir Asani",
        "nationality": "Albania",
        "aliases": ["Jasir Asani"]
    },
    "alipour": {
        "search": "Ali Alipour",
        "nationality": "Iran",
        "aliases": ["Ali Alipour"]
    },
    "haaland": {
        "search": "Erling Haaland",
        "nationality": "Norway",
        "aliases": ["Erling Haaland"]
    },
    "pedri": {
        "search": "Pedri",
        "nationality": "Spain",
        "aliases": ["Pedri", "Pedro Gonzalez Lopez"]
    },
    "rodri": {
        "search": "Rodri",
        "nationality": "Spain",
        "aliases": ["Rodri", "Rodrigo Hernandez Cascante"]
    },
    "vinicius": {
        "search": "Vinicius Junior",
        "nationality": "Brazil",
        "aliases": ["Vinicius Junior", "Vinicius Jr"]
    },
    "dembele": {
        "search": "Ousmane Dembele",
        "nationality": "France",
        "aliases": ["Ousmane Dembele"]
    },
    "olise": {
        "search": "Michael Olise",
        "nationality": "France",
        "aliases": ["Michael Olise"]
    },
    "kane": {
        "search": "Harry Kane",
        "nationality": "England",
        "aliases": ["Harry Kane"]
    },
    "isak": {
        "search": "Alexander Isak",
        "nationality": "Sweden",
        "aliases": ["Alexander Isak"]
    },
    "lautaro": {
        "search": "Lautaro Martinez",
        "nationality": "Argentina",
        "aliases": ["Lautaro Martinez"]
    },
    "odegaard": {
        "search": "Martin Odegaard",
        "nationality": "Norway",
        "aliases": ["Martin Odegaard"]
    },
    "gyokeres": {
        "search": "Viktor Gyokeres",
        "nationality": "Sweden",
        "aliases": ["Viktor Gyokeres"]
    },
    "adeyemi": {
        "search": "Karim Adeyemi",
        "nationality": "Germany",
        "aliases": ["Karim Adeyemi"]
    },
    "gordon": {
        "search": "Anthony Gordon",
        "nationality": "England",
        "aliases": ["Anthony Gordon"]
    },
    "diomande": {
        "search": "Yan Diomande",
        "nationality": "Côte d'Ivoire",
        "aliases": ["Yan Diomande"]
    }
}


YOUTH_PATTERN = re.compile(
    r"\b(u\s?\d{2}|under\s?\d{2}|youth|academy|"
    r"olympic|reserves?|b team|ii)\b",
    re.IGNORECASE
)


request_count = 0
last_request_time = 0
quota_reached = False


# ==========================================
# HELPERS
# ==========================================

def now_utc():
    return datetime.now(timezone.utc).isoformat()


def normalize(value):
    value = str(value or "").lower()

    value = value.replace("ø", "o")
    value = value.replace("ł", "l")
    value = value.replace("đ", "d")

    value = unicodedata.normalize("NFKD", value)

    value = "".join(
        char for char in value
        if not unicodedata.combining(char)
    )

    return re.sub(r"[^a-z0-9]+", "", value)


def is_youth(value):
    return bool(YOUTH_PATTERN.search(str(value or "")))


def unique_ints(values):
    result = set()

    for value in values or []:
        try:
            result.add(int(value))
        except (TypeError, ValueError):
            continue

    return sorted(result)


def load_database():

    if not DATA_FILE.exists():
        raise RuntimeError(
            "data/player-goals.json was not found."
        )

    with DATA_FILE.open(
        encoding="utf-8"
    ) as file:

        database = json.load(file)

    if database.get("schema_version") != 1:
        raise RuntimeError(
            "Unsupported database schema."
        )

    if not isinstance(database.get("players"), list):
        raise RuntimeError(
            "Invalid players database."
        )

    return database


def save_database(database):

    DATA_FILE.parent.mkdir(
        parents=True,
        exist_ok=True
    )

    temporary = DATA_FILE.with_suffix(".tmp")

    temporary.write_text(
        json.dumps(
            database,
            ensure_ascii=False,
            indent=2
        ) + "\n",
        encoding="utf-8"
    )

    temporary.replace(DATA_FILE)


def prepare_records(database):

    records = {}

    for player in database["players"]:

        key = player.get("key")

        if key not in PLAYERS:
            continue

        if key in records:
            raise RuntimeError(
                "Duplicate player key: " + key
            )

        player.setdefault("season_stats", {})
        player.setdefault("seasons_expected", [])
        player.setdefault("seasons_covered", [])
        player.setdefault("pending_seasons", [])
        player.setdefault("unavailable_seasons", [])

        records[key] = player

    missing = set(PLAYERS) - set(records)

    if missing:
        raise RuntimeError(
            "Missing player records: "
            + ", ".join(sorted(missing))
        )

    return records


# ==========================================
# API
# ==========================================

def api_get(endpoint, params):

    global request_count
    global last_request_time
    global quota_reached

    if request_count >= MAX_REQUESTS:
        return None, "LOCAL_REQUEST_LIMIT"

    if quota_reached:
        return None, "QUOTA_REACHED"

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
            timeout=REQUEST_TIMEOUT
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

        print(
            "REQUEST ERROR:",
            type(error).__name__
        )

        return None, "REQUEST_FAILED"

    errors = result.get("errors")

    if errors:

        message = json.dumps(
            errors,
            ensure_ascii=False
        )

        print("API ERROR:", message[:300])

        lowered = message.lower()

        if (
            "limit" in lowered
            or "too many" in lowered
            or "quota" in lowered
        ):
            quota_reached = True

        return None, "API_ERROR"

    return result, None


# ==========================================
# PLAYER IDENTIFICATION
# ==========================================

def get_person(item):

    if isinstance(item.get("player"), dict):
        return item["player"]

    return item


def person_names(person):

    names = set()

    for field in ("name", "firstname", "lastname"):

        value = person.get(field)

        if value:
            names.add(normalize(value))

    first = str(person.get("firstname") or "")
    last = str(person.get("lastname") or "")

    full = normalize(first + " " + last)

    if full:
        names.add(full)

    return names


def identify_player(player, key):

    config = PLAYERS[key]

    result, error = api_get(
        "/players/profiles",
        {"search": config["search"]}
    )

    if error:

        print(
            "IDENTIFICATION FAILED:",
            key,
            error
        )

        return False

    expected_nationality = normalize(
        config["nationality"]
    )

    accepted_names = {
        normalize(name)
        for name in config["aliases"]
    }

    accepted_names.add(
        normalize(config["search"])
    )

    matches = {}

    for item in result.get("response", []):

        person = get_person(item)

        player_id = person.get("id")

        if not player_id:
            continue

        nationality = normalize(
            person.get("nationality")
        )

        if nationality != expected_nationality:
            continue

        names = person_names(person)

        if not names.intersection(accepted_names):
            continue

        try:
            player_id = int(player_id)
        except (TypeError, ValueError):
            continue

        matches[player_id] = {
            "id": player_id,
            "name": (
                person.get("name")
                or (
                    str(person.get("firstname") or "")
                    + " "
                    + str(person.get("lastname") or "")
                ).strip()
            ),
            "nationality": person.get("nationality")
        }

    if len(matches) == 1:

        selected = next(iter(matches.values()))

        player["player_id"] = selected["id"]
        player["api_name"] = selected["name"]
        player["status"] = "identified"

        player.pop(
            "identity_candidates",
            None
        )

        print(
            "IDENTIFIED:",
            key,
            selected["name"],
            selected["id"]
        )

        return True

    if len(matches) > 1:

        player["status"] = "needs_manual_identity_check"

        player["identity_candidates"] = list(
            matches.values()
        )[:10]

        print(
            "AMBIGUOUS PLAYER:",
            key
        )

        return False

    player["status"] = "not_found"

    player.pop(
        "identity_candidates",
        None
    )

    print(
        "PLAYER NOT FOUND:",
        key
    )

    return False


# ==========================================
# SEASON DISCOVERY
# ==========================================

def get_player_seasons(player):

    result, error = api_get(
        "/players/teams",
        {"player": player["player_id"]}
    )

    if error:

        print(
            "TEAM HISTORY FAILED:",
            player["key"],
            error
        )

        return False

    seasons = set()

    for item in result.get("response", []):

        team = item.get("team") or {}

        if is_youth(team.get("name", "")):
            continue

        for season in item.get("seasons", []):

            try:
                season = int(season)
            except (TypeError, ValueError):
                continue

            if season in ALLOWED_SEASONS:
                seasons.add(season)

    # Preserve previously discovered seasons
    previous = set(
        unique_ints(
            player.get("seasons_expected", [])
        )
    )

    previous = previous.intersection(
        ALLOWED_SEASONS
    )

    seasons |= previous

    player["seasons_expected"] = sorted(seasons)

    covered = set(
        unique_ints(
            player.get("seasons_covered", [])
        )
    )

    unavailable = set(
        unique_ints(
            player.get("unavailable_seasons", [])
        )
    )

    pending = seasons - covered - unavailable

    player["pending_seasons"] = sorted(
        pending,
        reverse=True
    )

    player["teams_checked_at"] = now_utc()

    print(
        "SEASONS:",
        player["key"],
        sorted(seasons),
        "| Pending:",
        len(pending)
    )

    return True


# ==========================================
# SEASON STATISTICS
# ==========================================

def fetch_season(player, season):

    if season not in ALLOWED_SEASONS:
        print(
            "SKIPPED UNAVAILABLE PLAN SEASON:",
            season
        )

        return False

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

        unavailable = set(
            unique_ints(
                player.get("unavailable_seasons", [])
            )
        )

        unavailable.add(season)

        player["unavailable_seasons"] = sorted(
            unavailable
        )

        player["pending_seasons"] = [
            x for x in player["pending_seasons"]
            if int(x) != season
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

            if (
                is_youth(team_name)
                or is_youth(league_name)
            ):
                excluded_rows += 1
                continue

            league_id = league.get("id")
            team_id = team.get("id")

            identity = (
                league_id,
                team_id,
                season
            )

            if identity in seen:
                continue

            seen.add(identity)

            goals = (
                statistic.get("goals") or {}
            ).get("total")

            if goals is None:
                continue

            try:
                total_goals += int(goals)
                accepted_rows += 1
            except (TypeError, ValueError):
                continue

    player.setdefault(
        "season_stats",
        {}
    )[str(season)] = {
        "goals": total_goals,
        "competition_rows": accepted_rows,
        "excluded_youth_rows": excluded_rows,
        "updated_at": now_utc()
    }

    covered = set(
        unique_ints(
            player.get("seasons_covered", [])
        )
    )

    covered.add(season)

    player["seasons_covered"] = sorted(covered)

    player["pending_seasons"] = [
        x for x in player.get("pending_seasons", [])
        if int(x) != season
    ]

    player["unavailable_seasons"] = [
        x for x in player.get("unavailable_seasons", [])
        if int(x) != season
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


# ==========================================
# COVERAGE AND TOTALS
# ==========================================

def update_player_totals(player):

    stats = player.get("season_stats", {})

    total = 0

    for season, item in stats.items():

        try:
            season_number = int(season)
        except (TypeError, ValueError):
            continue

        if season_number not in ALLOWED_SEASONS:
            continue

        try:
            total += int(item.get("goals", 0))
        except (TypeError, ValueError):
            continue

    player["total_goals"] = total

    expected = set(
        unique_ints(
            player.get("seasons_expected", [])
        )
    )

    covered = set(
        unique_ints(
            player.get("seasons_covered", [])
        )
    )

    unavailable = set(
        unique_ints(
            player.get("unavailable_seasons", [])
        )
    )

    pending = set(
        unique_ints(
            player.get("pending_seasons", [])
        )
    )

    player["coverage"] = {
        "covered": len(covered),
        "listed": len(expected),
        "pending": len(pending),
        "unavailable": len(unavailable),
        "complete": (
            bool(expected)
            and expected.issubset(covered | unavailable)
        ),
        "available_seasons_only": True,
        "career_complete": False
    }

    if not player.get("player_id"):

        if player.get("status") != "not_found":
            player["status"] = (
                "needs_manual_identity_check"
            )

        return

    if pending:
        player["status"] = "updating"

    elif covered or unavailable:
        player["status"] = "partial"

    else:
        player["status"] = "waiting_for_season_data"


# ==========================================
# MAIN
# ==========================================

def main():

    database = load_database()
    records = prepare_records(database)

    print("\nSTARTING PLAYER GOALS UPDATE")
    print("PLAYERS:", len(records))
    print("ALLOWED SEASONS:", sorted(ALLOWED_SEASONS))

    # --------------------------------------
    # STEP 1: IDENTIFICATION
    # --------------------------------------

    for key in PLAYERS:

        if (
            request_count >= MAX_REQUESTS
            or quota_reached
        ):
            break

        player = records[key]

        if player.get("player_id"):

            print(
                "EXISTING PLAYER ID:",
                key,
                player["player_id"]
            )

            continue

        identify_player(player, key)

        save_database(database)

    # --------------------------------------
    # STEP 2: TEAM HISTORY
    # --------------------------------------

    for key in PLAYERS:

        if (
            request_count >= MAX_REQUESTS
            or quota_reached
        ):
            break

        player = records[key]

        if not player.get("player_id"):
            continue

        if player.get("teams_checked_at"):
            continue

        get_player_seasons(player)

        save_database(database)

    # --------------------------------------
    # STEP 3: REFRESH TEAM HISTORY
    # --------------------------------------

    last_refresh = database.get("last_refresh")

    refresh_due = False

    if not last_refresh:
        refresh_due = True

    else:

        try:

            previous = date.fromisoformat(
                last_refresh[:10]
            )

            refresh_due = (
                date.today() - previous
            ).days >= 7

        except ValueError:
            refresh_due = True

    if refresh_due and not quota_reached:

        refresh_complete = True

        for key in PLAYERS:

            if (
                request_count >= MAX_REQUESTS
                or quota_reached
            ):
                refresh_complete = False
                break

            player = records[key]

            if not player.get("player_id"):
                continue

            if not get_player_seasons(player):
                refresh_complete = False
                break

            save_database(database)

        if refresh_complete:

            database["last_refresh"] = (
                date.today().isoformat()
            )

    # --------------------------------------
    # STEP 4: FETCH PENDING SEASONS
    # --------------------------------------

    for key in PLAYERS:

        player = records[key]

        pending = sorted(
            unique_ints(
                player.get("pending_seasons", [])
            ),
            reverse=True
        )

        player["pending_seasons"] = pending

        while (
            pending
            and request_count < MAX_REQUESTS
            and not quota_reached
        ):

            season = pending[0]

            if season not in ALLOWED_SEASONS:

                pending.pop(0)

                player["pending_seasons"] = pending

                save_database(database)

                continue

            success = fetch_season(
                player,
                season
            )

            save_database(database)

            if not success:
                break

            pending = sorted(
                unique_ints(
                    player.get("pending_seasons", [])
                ),
                reverse=True
            )

    # --------------------------------------
    # STEP 5: CALCULATE TOTALS
    # --------------------------------------

    for player in database["players"]:

        if player.get("key") not in PLAYERS:
            continue

        update_player_totals(player)

    database["generated_at"] = now_utc()

    database["statistics_scope"] = {
        "provider": "API-Football",
        "available_seasons": sorted(ALLOWED_SEASONS),
        "career_complete": False,
        "description": (
            "Statistics are limited to seasons "
            "available through the configured API plan."
        )
    }

    save_database(database)

    # --------------------------------------
    # FINAL REPORT
    # --------------------------------------

    print("\n================================")
    print("FOOTBALL 99 PLAYER GOALS REPORT")
    print("================================")

    print("API REQUESTS:", request_count)
    print("REQUEST LIMIT:", MAX_REQUESTS)
    print("QUOTA REACHED:", quota_reached)

    identified = sum(
        1 for player in database["players"]
        if player.get("player_id")
    )

    print(
        "IDENTIFIED PLAYERS:",
        identified,
        "/ 22"
    )

    print(
        "STATISTICS SCOPE:",
        sorted(ALLOWED_SEASONS)
    )

    for player in database["players"]:

        if player.get("key") not in PLAYERS:
            continue

        coverage = player.get("coverage", {})

        print(
            player.get("name", "Unknown"),
            "| Goals:",
            player.get("total_goals"),
            "| Status:",
            player.get("status"),
            "| Seasons:",
            coverage.get("covered", 0),
            "/",
            coverage.get("listed", 0)
        )

    print("CAREER TOTAL VERIFIED: NO")
    print("API KEY WAS NOT PRINTED.")


# ==========================================
# ENTRY POINT
# ==========================================

if __name__ == "__main__":

    if not API_KEY:

        print(
            "ERROR: API_FOOTBALL_KEY is missing."
        )

        sys.exit(1)

    try:
        main()

    except Exception as error:

        print(
            "FATAL ERROR:",
            type(error).__name__,
            str(error)
        )

        sys.exit(1)
