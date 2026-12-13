#!/usr/bin/env python3
"""Fast, resumable-by-cache enrichment of Football 99 player profile fields.

Only exact English-name matches classified by Wikidata as humans and association
football players are used. Missing/ambiguous facts are left empty.
"""
from __future__ import annotations
import datetime as dt
import hashlib
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

API = "https://www.wikidata.org/w/api.php"
SPARQL = "https://query.wikidata.org/sparql"
USER_AGENT = "Football99DataEnrichment/2.0 (Football 99 educational project)"
HUMAN = "Q5"
SOCCER_PLAYER = "Q937857"
CACHE_DIR = Path(".wikidata-cache")
CACHE_DIR.mkdir(exist_ok=True)
HEADERS = {"User-Agent": USER_AGENT, "Accept": "application/sparql-results+json, application/json"}


def norm(value):
    return re.sub(r"\s+", " ", str(value or "")).strip().casefold()


def request_json(url, params, timeout=50, retries=3):
    query = urllib.parse.urlencode(params)
    full_url = url + ("&" if "?" in url else "?") + query
    key = hashlib.sha256(full_url.encode("utf-8")).hexdigest()
    cache = CACHE_DIR / (key + ".json")
    if cache.exists():
        try:
            return json.loads(cache.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            cache.unlink(missing_ok=True)
    for attempt in range(retries):
        req = urllib.request.Request(full_url, headers=HEADERS)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as response:
                payload = json.loads(response.read().decode("utf-8"))
            cache.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
            time.sleep(0.18)
            return payload
        except urllib.error.HTTPError as exc:
            if exc.code not in (429, 500, 502, 503, 504) or attempt == retries - 1:
                raise RuntimeError(f"HTTP {exc.code} from {url}") from exc
            retry_after = exc.headers.get("Retry-After") if exc.headers else None
            time.sleep(min(20, int(retry_after)) if retry_after and retry_after.isdigit() else 2 ** (attempt + 1))
        except (urllib.error.URLError, TimeoutError, ValueError) as exc:
            if attempt == retries - 1:
                raise RuntimeError(f"request failed: {exc}") from exc
            time.sleep(2 ** (attempt + 1))
    raise RuntimeError("request failed after retries")


def claim_qids(entity, prop):
    out = []
    for claim in entity.get("claims", {}).get(prop, []):
        value = claim.get("mainsnak", {}).get("datavalue", {}).get("value")
        if isinstance(value, dict) and value.get("id"):
            out.append(value["id"])
    return out


def first_value(entity, prop):
    for claim in entity.get("claims", {}).get(prop, []):
        value = claim.get("mainsnak", {}).get("datavalue", {}).get("value")
        if value is not None:
            return value
    return None


def batched_entities(qids, batch_size=50):
    entities = {}
    qids = sorted(set(q for q in qids if re.fullmatch(r"Q\d+", q)))
    for start in range(0, len(qids), batch_size):
        batch = qids[start:start + batch_size]
        payload = request_json(API, {
            "action": "wbgetentities", "ids": "|".join(batch),
            "props": "labels|claims", "languages": "en|fa", "format": "json"
        })
        entities.update(payload.get("entities", {}))
    return entities


def find_players(names, batch_size=55):
    """One SPARQL query per modest name batch; never fall back to per-player calls."""
    unique = list(dict.fromkeys(str(n).strip() for n in names if str(n).strip()))
    matches = {}
    for start in range(0, len(unique), batch_size):
        batch = unique[start:start + batch_size]
        values = " ".join(json.dumps(n, ensure_ascii=False) + "@en" for n in batch)
        query = (
            "SELECT ?label ?item WHERE { VALUES ?label { " + values + " } "
            "?item rdfs:label ?label; wdt:P31 wd:Q5; wdt:P106 wd:Q937857. }"
        )
        result = request_json(SPARQL, {"query": query, "format": "json"}, timeout=65, retries=2)
        for row in result.get("results", {}).get("bindings", []):
            label = row.get("label", {}).get("value", "")
            uri = row.get("item", {}).get("value", "")
            qid = uri.rsplit("/", 1)[-1]
            if label and re.fullmatch(r"Q\d+", qid):
                matches.setdefault(norm(label), set()).add(qid)
        print(f"WIKIDATA SEARCH: {min(start + len(batch), len(unique))}/{len(unique)} names", flush=True)
    # Ambiguous labels are intentionally excluded.
    unique_qids = [next(iter(ids)) for ids in matches.values() if len(ids) == 1]
    entities = batched_entities(unique_qids)
    resolved = {}
    for label, ids in matches.items():
        if len(ids) != 1:
            continue
        qid = next(iter(ids))
        ent = entities.get(qid, {})
        if HUMAN in claim_qids(ent, "P31") and SOCCER_PLAYER in claim_qids(ent, "P106"):
            resolved[label] = (qid, ent)
    return resolved


def labels_for_qids(qids):
    entities = batched_entities(qids)
    labels = {}
    for qid, entity in entities.items():
        label = (entity.get("labels", {}).get("en", {}).get("value") or
                 entity.get("labels", {}).get("fa", {}).get("value"))
        if label:
            labels[qid] = label
    return labels


def dob_string(value):
    if not isinstance(value, dict):
        return None
    raw = str(value.get("time", ""))
    match = re.match(r"^[+-]?(\d{4}-\d{2}-\d{2})", raw)
    return match.group(1) if match else None


def enrich_player(player, found, labels):
    if not found:
        return False
    qid, entity = found
    before = dict(player)
    # Keep existing provider values; only fill genuinely empty fields.
    if not any(player.get(k) not in (None, "") for k in ("birthDate", "dateOfBirth", "dob")):
        dob = dob_string(first_value(entity, "P569"))
        if dob:
            player["birthDate"] = dob
    birth = next((player.get(k) for k in ("birthDate", "dateOfBirth", "dob") if player.get(k)), None)
    if birth and player.get("age") in (None, ""):
        try:
            born = dt.date.fromisoformat(str(birth)[:10])
            today = dt.datetime.now(dt.timezone.utc).date()
            age = today.year - born.year - ((today.month, today.day) < (born.month, born.day))
            if 0 <= age <= 100:
                player["age"] = age
        except ValueError:
            pass
    if not any(player.get(k) not in (None, "") for k in ("nationality", "citizenship", "country")):
        nationality = claim_qids(entity, "P27")
        if len(set(nationality)) == 1 and nationality[0] in labels:
            player["nationality"] = labels[nationality[0]]
    if not any(player.get(k) not in (None, "") for k in ("height", "displayHeight", "display_height")):
        height = first_value(entity, "P2048")
        if isinstance(height, dict):
            try:
                amount = float(str(height.get("amount", "")).lstrip("+"))
                unit = str(height.get("unit", ""))
                cm = round(amount * 100) if unit.endswith("Q11573") or amount < 3 else round(amount)
                if 130 <= cm <= 230:
                    player["height"] = cm
            except (TypeError, ValueError):
                pass
    if not any(player.get(k) not in (None, "") for k in ("foot", "preferredFoot", "preferred_foot", "dominantFoot")):
        foot = first_value(entity, "P8006")
        foot_map = {"Q2183543": "چپ‌پا", "Q1843233": "راست‌پا", "Q136817382": "دوپا"}
        if isinstance(foot, dict) and foot.get("id") in foot_map:
            player["preferredFoot"] = foot_map[foot["id"]]
    # Persist the exact match for traceability. No per-player photo/label requests.
    player["wikidataId"] = qid
    player["wikidataUrl"] = f"https://www.wikidata.org/wiki/{qid}"
    return player != before


def main():
    path = Path(sys.argv[1] if len(sys.argv) > 1 else "data/teams.json")
    data = json.loads(path.read_text(encoding="utf-8"))
    leagues = data.get("leagues")
    if not isinstance(leagues, dict):
        raise SystemExit("ERROR: teams.json does not contain a leagues object")
    contexts = []
    for league in leagues.values():
        for team in league.get("teams", []):
            for player in team.get("players", []):
                contexts.append(player)
    names = [p.get("name") or p.get("fullName") or "" for p in contexts]
    print(f"PLAYER ENRICHMENT: {len(contexts)} player records; resolving exact names", flush=True)
    matches = find_players(names)
    # Nationality/foot labels are fetched in batches, not once per player.
    related = set()
    for _, entity in matches.values():
        related.update(claim_qids(entity, "P27"))
        related.update(claim_qids(entity, "P8006"))
    labels = labels_for_qids(related) if related else {}
    updated = matched = 0
    for player in contexts:
        name = player.get("name") or player.get("fullName") or ""
        found = matches.get(norm(name))
        if found:
            matched += 1
            if enrich_player(player, found, labels):
                updated += 1
    fields = {
        "jerseyNumber": ("number", "jerseyNumber", "jersey", "uniformNumber"),
        "nationality": ("nationality", "citizenship", "country"),
        "birthDate": ("dateOfBirth", "birthDate", "dob"),
        "age": ("age", "ageYears"),
        "height": ("height", "displayHeight", "display_height"),
        "preferredFoot": ("foot", "preferredFoot", "preferred_foot", "dominantFoot"),
        "status": ("status", "rosterStatus", "availabilityStatus"),
    }
    total = len(contexts)
    coverage = {}
    for field, keys in fields.items():
        count = sum(any(p.get(k) is not None and str(p.get(k)).strip() for k in keys) for p in contexts)
        coverage[field] = {"filled": count, "total": total,
                           "percent": round(100 * count / total, 1) if total else 0}
    now = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    data["updatedAt"] = now
    data.setdefault("audit", {})["playerProfileFieldCoverage"] = coverage
    data["audit"]["wikidataEnrichment"] = {
        "source": "Wikidata", "checkedPlayers": total,
        "matchedPlayers": matched, "recordsUpdated": updated,
        "method": "batched exact English labels; no per-player network fallback; ambiguous/missing facts left blank",
        "runAt": now,
    }
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    json.loads(tmp.read_text(encoding="utf-8"))
    tmp.replace(path)
    print("PLAYER PROFILE FIELD COVERAGE: " + json.dumps(coverage, ensure_ascii=False), flush=True)
    print(json.dumps({"checkedPlayers": total, "matchedPlayers": matched,
                      "recordsUpdated": updated, "fieldCoverage": coverage}, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"FATAL PLAYER ENRICHMENT ERROR: {exc}", file=sys.stderr, flush=True)
        raise
