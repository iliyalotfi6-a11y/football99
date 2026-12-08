#!/usr/bin/env python3
# Football 99: update ONLY matches.recent and matches.upcoming in data/teams.json.
# Uses SportScore's date + competition fixtures endpoint; all other club data is preserved.
import argparse
import datetime as dt
import json
import os
import re
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

API = 'https://sportscore.com/api/v1/fixtures/'
LEAGUES = (
    'iran-pro-league', 'english-premier-league', 'spanish-la-liga',
    'bundesliga', 'italian-serie-a', 'french-ligue-1', 'uefa-champions-league',
)
USER_AGENT = 'Football99-Matches-Updater/1.0'


def norm(value):
    value = str(value or '').casefold()
    value = value.replace('&', 'and')
    return re.sub(r'[^a-z0-9\u0600-\u06ff]', '', value)


def get_json(url, timeout=25):
    req = urllib.request.Request(url, headers={'User-Agent': USER_AGENT, 'Accept': 'application/json'})
    with urllib.request.urlopen(req, timeout=timeout) as response:
        if response.status != 200:
            raise RuntimeError(f'HTTP {response.status} for {url}')
        raw = response.read()
    payload = json.loads(raw.decode('utf-8'))
    if not isinstance(payload, dict) or not isinstance(payload.get('matches'), list):
        raise ValueError(f'Unexpected API response structure: {url}')
    return payload['matches']


def parse_time(match):
    value = match.get('time') or match.get('date') or match.get('kickoff') or match.get('startTime')
    if not value:
        return None
    try:
        parsed = dt.datetime.fromisoformat(str(value).replace('Z', '+00:00'))
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=dt.timezone.utc)
        return parsed.astimezone(dt.timezone.utc)
    except (TypeError, ValueError):
        return None


def status_of(match):
    return str(match.get('status') or '').strip().casefold()


def make_record(match):
    home = match.get('home')
    away = match.get('away')
    if isinstance(home, dict): home = home.get('name')
    if isinstance(away, dict): away = away.get('name')
    when = match.get('time') or match.get('date') or match.get('kickoff') or match.get('startTime')
    if not isinstance(home, str) or not isinstance(away, str) or not when:
        return None
    return {
        'home': home,
        'away': away,
        'homeScore': match.get('home_score', match.get('homeScore')),
        'awayScore': match.get('away_score', match.get('awayScore')),
        'date': when,
        'status': match.get('status') or '',
        'competition': match.get('competition') or '',
    }


def fetch_fixtures(slug, start_date, end_date, delay):
    found = []
    day = start_date
    while day <= end_date:
        params = urllib.parse.urlencode({'sport': 'football', 'date': day.isoformat(), 'competition': slug, 'limit': 100})
        url = API + '?' + params
        matches = get_json(url)
        for item in matches:
            if isinstance(item, dict):
                record = make_record(item)
                if record:
                    found.append(record)
        if delay:
            time.sleep(delay)
        day += dt.timedelta(days=1)
    return found


def main():
    parser = argparse.ArgumentParser(description='Update only recent/upcoming team fixtures in Football 99.')
    parser.add_argument('--data', default='data/teams.json', help='Path to teams.json (default: data/teams.json)')
    parser.add_argument('--past-days', type=int, default=10, help='Days back to collect completed matches (default: 10)')
    parser.add_argument('--future-days', type=int, default=14, help='Days ahead to collect upcoming matches (default: 14)')
    parser.add_argument('--delay', type=float, default=0.15, help='Delay between API requests in seconds')
    args = parser.parse_args()
    if args.past_days < 0 or args.future_days < 0 or args.delay < 0:
        parser.error('day counts and delay cannot be negative')

    path = Path(args.data)
    if not path.is_file():
        raise SystemExit(f'ERROR: data file not found: {path}')
    original_bytes = path.read_bytes()
    data = json.loads(original_bytes.decode('utf-8-sig'))
    if not isinstance(data, dict) or not isinstance(data.get('leagues'), dict):
        raise SystemExit('ERROR: teams.json must contain a leagues object')
    if set(data['leagues']) != set(LEAGUES):
        raise SystemExit('ERROR: competition keys do not match the seven Football 99 leagues; refusing to write')

    today = dt.datetime.now(dt.timezone.utc).date()
    start = today - dt.timedelta(days=args.past_days)
    end = today + dt.timedelta(days=args.future_days)
    fixtures_by_league = {}
    # Fetch and validate ALL leagues before changing anything in memory.
    for slug in LEAGUES:
        fixtures_by_league[slug] = fetch_fixtures(slug, start, end, args.delay)
        print(f'{slug}: received {len(fixtures_by_league[slug])} fixtures')

    updated = 0
    for slug in LEAGUES:
        teams = data['leagues'][slug].get('teams')
        if not isinstance(teams, list):
            raise SystemExit(f'ERROR: {slug}.teams is not a list; refusing to write')
        for club in teams:
            if not isinstance(club, dict) or not isinstance(club.get('name'), str):
                raise SystemExit(f'ERROR: invalid club record in {slug}; refusing to write')
            aliases = {norm(club.get('name')), norm(club.get('nameFa'))}
            aliases.update(norm(x) for x in (club.get('aliases') or []) if isinstance(x, str))
            aliases.discard('')
            recent, upcoming = [], []
            for fixture in fixtures_by_league[slug]:
                h, a = norm(fixture['home']), norm(fixture['away'])
                if not (aliases.intersection({h, a})):
                    continue
                parsed = parse_time(fixture)
                status = status_of(fixture)
                if parsed and status in {'finished', 'ft', 'after_extra_time', 'after_penalties', 'ended'}:
                    recent.append(fixture)
                elif parsed and status in {'upcoming', 'not_started', 'scheduled'}:
                    upcoming.append(fixture)
            recent.sort(key=lambda x: parse_time(x) or dt.datetime.min.replace(tzinfo=dt.timezone.utc), reverse=True)
            upcoming.sort(key=lambda x: parse_time(x) or dt.datetime.max.replace(tzinfo=dt.timezone.utc))
            # Preserve match container and all other club fields; only these two arrays are replaced.
            if not isinstance(club.get('matches'), dict):
                club['matches'] = {}
            club['matches']['recent'] = recent[:3]
            club['matches']['upcoming'] = upcoming[:2]
            updated += 1

    # Atomic replacement: original remains intact if serialization/write fails.
    output = (json.dumps(data, ensure_ascii=False, indent=2) + '\n').encode('utf-8')
    fd, temp_name = tempfile.mkstemp(prefix=path.name + '.', suffix='.tmp', dir=str(path.parent))
    try:
        with os.fdopen(fd, 'wb') as temp:
            temp.write(output)
            temp.flush()
            os.fsync(temp.fileno())
        # Re-read generated JSON before replacing original.
        check = json.loads(Path(temp_name).read_text(encoding='utf-8'))
        if len(check['leagues']) != 7:
            raise ValueError('post-write validation failed')
        os.replace(temp_name, path)
    except Exception:
        try: os.unlink(temp_name)
        except OSError: pass
        raise
    print(f'OK: updated matches for {updated} clubs. Other team fields were not intentionally changed.')


if __name__ == '__main__':
    try:
        main()
    except (urllib.error.URLError, TimeoutError, ValueError, RuntimeError, json.JSONDecodeError) as exc:
        print(f'ERROR: {exc}', file=sys.stderr)
        raise SystemExit(1)
