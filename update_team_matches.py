#!/usr/bin/env python3
"""Football 99: update only matches.recent and matches.upcoming."""
import argparse, copy, datetime as dt, email.utils, json, os, re, sys, tempfile, time
import unicodedata, urllib.error, urllib.parse, urllib.request
from pathlib import Path

API = "https://sportscore.com/api/v1/fixtures/"
LEAGUES = (
    "iran-pro-league", "english-premier-league", "spanish-la-liga",
    "bundesliga", "italian-serie-a", "french-ligue-1",
    "uefa-champions-league", "afc-champions-league-elite",
    "united-states-major-league-soccer", "saudi-professional-league",
)
RETRYABLE = {408, 425, 429, 500, 502, 503, 504}
FINISHED = {"finished", "ft", "full_time", "fulltime", "completed", "complete",
            "after_extra_time", "after_penalties", "ended"}
UPCOMING = {"upcoming", "not_started", "scheduled", "fixture", "pending", "timed"}

def norm(value):
    value = unicodedata.normalize("NFKD", str(value or "").casefold())
    value = "".join(c for c in value if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9\u0600-\u06ff]", "", value.replace("&", " and ").replace("ß", "ss"))

def wait_time(header, attempt):
    if header:
        try: return min(60.0, max(0.0, float(header)))
        except ValueError:
            try:
                d = email.utils.parsedate_to_datetime(header)
                if d.tzinfo is None: d = d.replace(tzinfo=dt.timezone.utc)
                return min(60.0, max(0.0, (d-dt.datetime.now(dt.timezone.utc)).total_seconds()))
            except (TypeError, ValueError, OverflowError): pass
    return min(60.0, 2.0 * (2 ** attempt))

def get_matches(url, retries=5, timeout=30):
    req = urllib.request.Request(url, headers={"User-Agent":"Football99-Matches-Updater/2.0","Accept":"application/json"})
    for attempt in range(retries + 1):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as response:
                if response.status != 200: raise RuntimeError(f"Unexpected HTTP status {response.status}")
                payload = json.loads(response.read().decode("utf-8-sig"))
            matches = payload.get("matches") if isinstance(payload, dict) else None
            if not isinstance(matches, list) or any(not isinstance(x, dict) for x in matches):
                raise ValueError("Invalid SportScore response: matches must be a list of objects")
            return matches
        except urllib.error.HTTPError as exc:
            if exc.code not in RETRYABLE or attempt >= retries:
                raise RuntimeError(f"SportScore HTTP {exc.code} after {attempt+1} attempt(s)") from exc
            delay = wait_time(exc.headers.get("Retry-After") if exc.headers else None, attempt)
            print(f"HTTP {exc.code}; retrying in {delay:.1f}s", flush=True); time.sleep(delay)
        except (urllib.error.URLError, TimeoutError, ConnectionError) as exc:
            if attempt >= retries: raise RuntimeError(f"Network failure after {attempt+1} attempts: {exc}") from exc
            delay = wait_time(None, attempt)
            print(f"Network error; retrying in {delay:.1f}s: {exc}", flush=True); time.sleep(delay)
    raise RuntimeError("Request failed")

def parse_time(match):
    value = match.get("time") or match.get("date") or match.get("kickoff") or match.get("startTime")
    if not value: return None
    try:
        d = dt.datetime.fromisoformat(str(value).replace("Z","+00:00"))
        if d.tzinfo is None: d = d.replace(tzinfo=dt.timezone.utc)
        return d.astimezone(dt.timezone.utc)
    except (TypeError, ValueError, OverflowError): return None

def make_record(item):
    home, away = item.get("home"), item.get("away")
    if isinstance(home, dict): home = home.get("name")
    if isinstance(away, dict): away = away.get("name")
    when = item.get("time") or item.get("date") or item.get("kickoff") or item.get("startTime")
    if not isinstance(home,str) or not home.strip() or not isinstance(away,str) or not away.strip() or not when or parse_time(item) is None:
        return None
    return {"home":home.strip(),"away":away.strip(),
            "homeScore":item.get("home_score",item.get("homeScore")),
            "awayScore":item.get("away_score",item.get("awayScore")),
            "date":when,"status":item.get("status") or "",
            "competition":item.get("competition") or ""}

def fetch_league(slug, start, end, delay, retries):
    found = {}
    day = start
    while day <= end:
        query = urllib.parse.urlencode({"sport":"football","date":day.isoformat(),"competition":slug,"limit":100})
        for item in get_matches(API+"?"+query,retries=retries):
            rec = make_record(item)
            if rec:
                key=(norm(rec["home"]),norm(rec["away"]),rec["date"],norm(rec["competition"]))
                found[key]=rec
        if delay and day < end: time.sleep(delay)
        day += dt.timedelta(days=1)
    return list(found.values())

def without_target_arrays(data):
    result=copy.deepcopy(data)
    for league in result["leagues"].values():
        for team in league["teams"]:
            if isinstance(team.get("matches"),dict):
                team["matches"].pop("recent",None); team["matches"].pop("upcoming",None)
    return result

def atomic_save(path,data,unchanged):
    raw=(json.dumps(data,ensure_ascii=False,indent=2)+"\n").encode("utf-8")
    fd,temp=tempfile.mkstemp(prefix=path.name+".",suffix=".tmp",dir=str(path.parent))
    try:
        with os.fdopen(fd,"wb") as stream:
            stream.write(raw); stream.flush(); os.fsync(stream.fileno())
        check=json.loads(Path(temp).read_text(encoding="utf-8"))
        if set(check.get("leagues",{})) != set(LEAGUES): raise ValueError("Validation failed: league keys changed")
        if without_target_arrays(check) != unchanged: raise ValueError("Validation failed: non-match data changed")
        os.replace(temp,path)
    except Exception:
        try: os.unlink(temp)
        except OSError: pass
        raise

def main():
    p=argparse.ArgumentParser(description="Safely update Football 99 team matches")
    p.add_argument("--data",default="data/teams.json"); p.add_argument("--past-days",type=int,default=10)
    p.add_argument("--future-days",type=int,default=14); p.add_argument("--delay",type=float,default=1.0)
    p.add_argument("--retries",type=int,default=5); a=p.parse_args()
    if min(a.past_days,a.future_days,a.delay,a.retries)<0 or a.retries>10: p.error("invalid day/delay/retry value")
    path=Path(a.data)
    if not path.is_file(): raise SystemExit(f"ERROR: data file not found: {path}")
    try: data=json.loads(path.read_text(encoding="utf-8-sig"))
    except (OSError,UnicodeError,json.JSONDecodeError) as exc: raise SystemExit(f"ERROR: cannot read teams.json: {exc}")
    if not isinstance(data,dict) or not isinstance(data.get("leagues"),dict) or set(data["leagues"])!=set(LEAGUES):
        raise SystemExit("ERROR: unexpected teams.json structure or league keys; refusing to write")
    for slug,league in data["leagues"].items():
        if not isinstance(league,dict) or not isinstance(league.get("teams"),list): raise SystemExit(f"ERROR: invalid teams list in {slug}")
        for team in league["teams"]:
            if not isinstance(team,dict) or not isinstance(team.get("name"),str): raise SystemExit(f"ERROR: invalid team record in {slug}")
            if "matches" in team and not isinstance(team["matches"],dict): raise SystemExit(f"ERROR: invalid matches object for {team['name']}")
    unchanged=without_target_arrays(data)
    today=dt.datetime.now(dt.timezone.utc).date()
    start,end=today-dt.timedelta(days=a.past_days),today+dt.timedelta(days=a.future_days)
    all_fixtures={}; total=0
    # All API calls must succeed before any file modification.
    for slug in LEAGUES:
        fixtures=fetch_league(slug,start,end,a.delay,a.retries)
        all_fixtures[slug]=fixtures; total+=len(fixtures)
        print(f"{slug}: {len(fixtures)} valid fixtures",flush=True)
    if total==0: raise SystemExit("ERROR: no valid fixtures received; original file preserved")
    changed=matched_total=0
    for slug in LEAGUES:
        for team in data["leagues"][slug]["teams"]:
            aliases={norm(team.get("name")),norm(team.get("nameFa"))}
            if isinstance(team.get("aliases"),list): aliases.update(norm(x) for x in team["aliases"] if isinstance(x,str))
            aliases.discard(""); recent=[]; upcoming=[]; matched=False
            for fixture in all_fixtures[slug]:
                if not aliases.intersection((norm(fixture["home"]),norm(fixture["away"]))): continue
                matched=True; matched_total+=1
                status=re.sub(r"[\s-]+","_",str(fixture["status"]).strip().casefold())
                if status in FINISHED: recent.append(fixture)
                elif status in UPCOMING: upcoming.append(fixture)
            # Do not erase existing arrays when API names do not match this team.
            if not matched: continue
            recent.sort(key=parse_time,reverse=True); upcoming.sort(key=parse_time)
            matches=team.setdefault("matches",{})
            matches["recent"]=recent[:3]; matches["upcoming"]=upcoming[:2]; changed+=1
    if matched_total==0: raise SystemExit("ERROR: no fixtures matched any team; original file preserved")
    atomic_save(path,data,unchanged)
    print(f"OK: updated {changed} teams from {matched_total} team-fixture matches.")
    print("VERIFIED: all fields outside matches.recent/upcoming were preserved.")

if __name__=="__main__":
    try: main()
    except (urllib.error.URLError,TimeoutError,ValueError,RuntimeError) as exc:
        print(f"ERROR: {exc}",file=sys.stderr); raise SystemExit(1)
