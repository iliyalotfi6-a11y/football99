import json
import os
import sys
import urllib.parse
import urllib.request
import urllib.error

API_KEY = os.getenv("API_FOOTBALL_KEY")

if not API_KEY:
    print("ERROR: API_FOOTBALL_KEY is not configured.")
    sys.exit(1)

BASE_URL = "https://v3.football.api-sports.io/players/profiles"

params = urllib.parse.urlencode({
    "search": "Messi"
})

request = urllib.request.Request(
    f"{BASE_URL}?{params}",
    headers={
        "x-apisports-key": API_KEY
    }
)

try:
    with urllib.request.urlopen(request, timeout=30) as response:
        data = json.loads(response.read().decode("utf-8"))

    if data.get("errors"):
        print("API returned an error.")
        print(data["errors"])
        sys.exit(1)

    players = data.get("response", [])

    for item in players:
        player = item.get("player", {})

        print(
            "Name:", player.get("name"),
            "| ID:", player.get("id"),
            "| Nationality:", player.get("nationality")
        )

    if not players:
        print("No players found.")

except urllib.error.HTTPError as error:
    print("HTTP error:", error.code)
    sys.exit(1)

except Exception as error:
    print("Connection failed:", type(error).__name__)
    sys.exit(1)
