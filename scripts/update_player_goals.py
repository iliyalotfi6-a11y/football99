import json
import os
import sys
import urllib.request
import urllib.error

API_KEY = os.getenv("API_FOOTBALL_KEY")

if not API_KEY:
    print("ERROR: API key is missing.")
    sys.exit(1)

PLAYER_ID = 154

url = (
    "https://v3.football.api-sports.io/players/teams"
    f"?player={PLAYER_ID}"
)

request = urllib.request.Request(
    url,
    headers={"x-apisports-key": API_KEY}
)

try:
    with urllib.request.urlopen(request, timeout=30) as response:
        data = json.loads(response.read().decode("utf-8"))

    if data.get("errors"):
        print("API error:", data["errors"])
        sys.exit(1)

    teams = data.get("response", [])

    print("PLAYER ID:", PLAYER_ID)
    print("TOTAL TEAM RECORDS:", len(teams))

    for item in teams:
        team = item.get("team", {})

        print(
            "TEAM:", team.get("name"),
            "| SEASONS:", item.get("seasons", [])
        )

except Exception as error:
    print("ERROR:", type(error).__name__)
    sys.exit(1)
