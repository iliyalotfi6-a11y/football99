#!/usr/bin/env python3
"""Build a separate LaLiga 2026/27 roster JSON without editing data/teams.json."""
from __future__ import annotations
import json, re, sys
from pathlib import Path
import requests
from bs4 import BeautifulSoup

SOURCE = "https://www.sportball.es/equipos-y-plantillas-primera-division/"
OUT = Path("data/la-liga-players.json")
EXPECTED = 20
POSITION = {
    "portero": "دروازه‌بان", "central": "مدافع میانی",
    "lateral derecho": "مدافع راست", "lateral izquierdo": "مدافع چپ",
    "pivote": "هافبک دفاعی", "mediocentro": "هافبک میانی",
    "mediocentro ofensivo": "هافبک هجومی", "mediapunta": "هافبک هجومی",
    "extremo derecho": "وینگر راست", "extremo izquierdo": "وینگر چپ",
    "delantero": "مهاجم", "mediapunta / delantero": "مهاجم / هافبک هجومی",
    "lateral izquierdo / derecho": "مدافع کناری"
}

def clean(s):
    return re.sub(r"\s+", " ", s or "").strip()

def main():
    r = requests.get(SOURCE, timeout=40, headers={"User-Agent":"Mozilla/5.0 Football99 roster updater"})
    r.raise_for_status()
    soup = BeautifulSoup(r.text, "html.parser")
    teams = []
    for heading in soup.find_all(["h2", "h3", "h4"]):
        title = clean(heading.get_text(" ", strip=True))
        if not title.lower().startswith("plantilla del ") or "2026-2027" not in title:
            continue
        team_name = re.sub(r"^Plantilla del\s+|\s+2026-2027$", "", title, flags=re.I).strip()
        table = heading.find_next("table")
        if not table:
            continue
        players = []
        for row in table.find_all("tr"):
            cells = [clean(c.get_text(" ", strip=True)) for c in row.find_all(["td", "th"])]
            cells = [c for c in cells if c]
            if len(cells) < 3 or cells[0].lower() in ("jugador", "player"):
                continue
            # Source tables contain an image/empty cell, then player, position, nationality.
            name, position = cells[-3], cells[-2]
            if not name or not position or position.lower() in ("posición", "posicion"):
                continue
            # Reject non-player rows and malformed headers.
            if len(name) > 70 or len(position) > 45:
                continue
            players.append({"name": name, "position": POSITION.get(position.lower(), position)})
        if players:
            teams.append({"name": team_name, "players": players})
    # Fail closed: never publish a partial or structurally unexpected dataset.
    if len(teams) != EXPECTED:
        raise SystemExit(f"Expected {EXPECTED} club rosters, parsed {len(teams)}. No output written.")
    if sum(len(t["players"]) for t in teams) < 350:
        raise SystemExit("Parsed player count is unexpectedly low. No output written.")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    payload = {"competition":"spanish-la-liga", "season":"2026-27", "source":SOURCE,
               "generated_from":"SportBall LaLiga 2026/27 squad tables", "teams":teams}
    OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {OUT}: {len(teams)} clubs, {sum(len(t['players']) for t in teams)} players")

if __name__ == "__main__":
    main()
