#!/usr/bin/env python3
"""Validate Football 99 data/teams.json from the repository root."""

import json
import sys
from pathlib import Path

EXPECTED = {
    "iran-pro-league": 18,
    "spanish-la-liga": 20,
    "english-premier-league": 20,
    "italian-serie-a": 20,
    "bundesliga": 18,
    "french-ligue-1": 18,
    "uefa-champions-league": 36,
    "afc-champions-league-elite": 32,
}

STAFF_KEYS = {
    "coach", "coachName", "manager", "managerName", "headCoach",
    "head_coach", "technicalStaff", "technical_staff", "staff",
}

VALID_POSITIONS = {
    "دروازه‌بان", "مدافع", "هافبک", "مهاجم", "مدافع میانی",
    "مدافع چپ", "مدافع راست", "هافبک میانی", "هافبک دفاعی",
    "هافبک هجومی", "وینگر چپ", "وینگر راست", "مهاجم نوک",
}


def find_staff_keys(value, path="$", found=None):
    if found is None:
        found = []

    if isinstance(value, dict):
        for key, child in value.items():
            if key in STAFF_KEYS:
                found.append(f"{path}.{key}")

            find_staff_keys(child, f"{path}.{key}", found)

    elif isinstance(value, list):
        for i, child in enumerate(value):
            find_staff_keys(child, f"{path}[{i}]", found)

    return found


def main():
    file_path = (
        Path(sys.argv[1])
        if len(sys.argv) > 1
        else Path("data/teams.json")
    )

    if not file_path.is_file():
        print(f"ERROR: File not found: {file_path}")
        return 2

    try:
        data = json.loads(file_path.read_text(encoding="utf-8"))
    except Exception as exc:
        print(f"ERROR: Invalid JSON: {exc}")
        return 2

    errors = []
    warnings = []

    leagues = data.get("leagues")

    if not isinstance(leagues, dict):
        print("ERROR: 'leagues' must be an object")
        return 2

    # Check all expected competitions
    for slug, expected_count in EXPECTED.items():

        league = leagues.get(slug)

        if not isinstance(league, dict):
            errors.append(f"Missing competition: {slug}")
            continue

        teams = league.get("teams")

        if not isinstance(teams, list):
            errors.append(f"{slug}: teams must be a list")
            continue

        if len(teams) != expected_count:
            errors.append(
                f"{slug}: expected {expected_count} clubs, found {len(teams)}"
            )

        seen_ids = set()

        # Check clubs
        for index, team in enumerate(teams):

            if not isinstance(team, dict):
                errors.append(
                    f"{slug}: club #{index + 1} is not an object"
                )
                continue

            label = (
                team.get("name")
                or team.get("id")
                or f"club #{index + 1}"
            )

            team_id = team.get("id")

            if not team_id:
                errors.append(
                    f"{slug}/{label}: missing club id"
                )

            elif team_id in seen_ids:
                errors.append(
                    f"{slug}/{label}: duplicate club id {team_id}"
                )

            else:
                seen_ids.add(team_id)

            players = team.get("players")

            if not isinstance(players, list):
                errors.append(
                    f"{slug}/{label}: players must be a list"
                )
                continue

            # Empty roster is a warning, not a fatal error
            if not players:
                warnings.append(
                    f"{slug}/{label}: player roster is EMPTY — roster data unavailable"
                )
                continue

            names = set()

            # Check player records
            for p_index, player in enumerate(players):

                if not isinstance(player, dict):
                    errors.append(
                        f"{slug}/{label}: player #{p_index + 1} is not an object"
                    )
                    continue

                name = player.get("name")
                position = player.get("position")

                if not isinstance(name, str) or not name.strip():
                    errors.append(
                        f"{slug}/{label}: player #{p_index + 1} has no name"
                    )

                elif name.strip().casefold() in names:
                    errors.append(
                        f"{slug}/{label}: duplicate player name '{name}'"
                    )

                else:
                    names.add(name.strip().casefold())

                if not isinstance(position, str) or not position.strip():
                    errors.append(
                        f"{slug}/{label}: player '{name or p_index + 1}' has no position"
                    )

                elif position not in VALID_POSITIONS:
                    warnings.append(
                        f"{slug}/{label}: unfamiliar position '{position}' ({name})"
                    )

    # Check forbidden coach and staff fields
    for path in find_staff_keys(data):
        errors.append(f"Forbidden staff field: {path}")

    # Calculate totals safely
    total_clubs = sum(
        len(v.get("teams", []))
        for v in leagues.values()
        if isinstance(v, dict)
        and isinstance(v.get("teams"), list)
    )

    total_players = sum(
        len(t.get("players", []))
        for v in leagues.values()
        if isinstance(v, dict)
        and isinstance(v.get("teams"), list)
        for t in v["teams"]
        if isinstance(t, dict)
        and isinstance(t.get("players"), list)
    )

    empty_rosters = sum(
        1
        for v in leagues.values()
        if isinstance(v, dict)
        and isinstance(v.get("teams"), list)
        for t in v["teams"]
        if isinstance(t, dict)
        and isinstance(t.get("players"), list)
        and not t["players"]
    )

    print(f"File: {file_path}")
    print(
        f"Competitions: {len(leagues)} | "
        f"Clubs: {total_clubs} | "
        f"Player records: {total_players}"
    )

    print(f"Clubs with empty rosters: {empty_rosters}")
    print(f"Errors: {len(errors)} | Warnings: {len(warnings)}")

    for item in errors:
        print("FAIL:", item)

    for item in warnings:
        print("WARN:", item)

    if errors:
        print("RESULT: FAILED — do not publish this database yet.")
        return 1

    print("RESULT: PASSED — structural validation successful.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
