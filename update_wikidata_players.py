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

SPARQL = "https://query-next.wikidata.org/sparql"  # Official WDQS v2 (QLever)
USER_AGENT = "Football99DataEnrichment/4.0 (Football 99 educational project)"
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


def request_sparql(query_text, timeout=70, retries=5):
    """POST raw SPARQL to WDQS v2; include the server response body on errors."""
    key = hashlib.sha256((SPARQL + "\\n" + query_text).encode("utf-8")).hexdigest()
    cache = CACHE_DIR / ("sparql-v2-" + key + ".json")
    if cache.exists():
        try:
            return json.loads(cache.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            cache.unlink(missing_ok=True)

    # QLever v2 accepts raw SPARQL POST. Keep timeout in the URL (not the form body).
    endpoint = SPARQL + "?timeout=55s"  # WDQS v2 hard limit is 60000ms
    body = query_text.encode("utf-8")
    last_error = None
    for attempt in range(retries):
        req = urllib.request.Request(
            endpoint,
            data=body,
            headers={
                "User-Agent": USER_AGENT,
                "Accept": "application/sparql-results+json",
                "Content-Type": "application/sparql-query; charset=UTF-8",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout) as response:
                raw_body = response.read(25 * 1024 * 1024 + 1)
            if len(raw_body) > 25 * 1024 * 1024:
                raise ValueError("WDQS response exceeded the 25 MiB safety limit; query batch is too large")
            payload = json.loads(raw_body.decode("utf-8"))
            if not isinstance(payload, dict) or not isinstance(payload.get("results"), dict):
                raise ValueError("WDQS v2 returned an unexpected JSON structure")
            cache.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
            time.sleep(1.2)
            return payload
        except urllib.error.HTTPError as exc:
            last_error = exc
            try:
                error_body = exc.read().decode("utf-8", errors="replace")[:3000]
            except Exception:
                error_body = "<response body unavailable>"
            if exc.code not in (429, 500, 502, 503, 504) or attempt == retries - 1:
                preview = re.sub(r"\s+", " ", error_body).strip()
                raise RuntimeError(f"WDQS v2 HTTP {exc.code}: {exc.reason}; response={preview}; query_start={query_text[:500]!r}") from exc
            retry_after = exc.headers.get("Retry-After") if exc.headers else None
            delay = min(90, int(retry_after)) if retry_after and retry_after.isdigit() else min(90, 15 * (2 ** attempt))
            print(f"WDQS v2 HTTP {exc.code}; retrying in {delay}s", file=sys.stderr, flush=True)
            time.sleep(delay)
        except (urllib.error.URLError, TimeoutError, ValueError) as exc:
            last_error = exc
            if attempt == retries - 1:
                raise RuntimeError(f"WDQS v2 request failed: {exc}") from exc
            time.sleep(min(30, 3 * (attempt + 1)))
    raise RuntimeError(f"WDQS v2 request failed: {last_error}")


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


def _binding_value(binding, key):
    value = binding.get(key, {})
    return value.get("value") if isinstance(value, dict) else None


def _claim(value):
    return {"mainsnak": {"datavalue": {"value": value}}}


def batched_entities(qids, batch_size=100):
    """Fetch each Wikidata property in its own bounded query.

    Never join several multi-valued properties in one SPARQL result: that creates
    a Cartesian product (and previously produced a >1 GB response). Each query
    now returns only item/value pairs for one property, with small QID batches.
    """
    entities = {}
    qids = sorted(set(q for q in qids if re.fullmatch(r"Q\d+", q)))
    properties = ("P31", "P106", "P569", "P27", "P2048", "P8006")
    for start in range(0, len(qids), batch_size):
        batch = qids[start:start + batch_size]
        values = " ".join("wd:" + qid for qid in batch)
        for prop in properties:
            query = (
                "PREFIX wd: <http://www.wikidata.org/entity/>\n"
                "PREFIX wdt: <http://www.wikidata.org/prop/direct/>\n"
                "SELECT ?item ?value WHERE {\n"
                f" VALUES ?item {{ {values} }}\n"
                f" ?item wdt:{prop} ?value.\n"
                "}"
            )
            payload = request_sparql(query, timeout=70, retries=5)
            for row in payload.get("results", {}).get("bindings", []):
                uri = _binding_value(row, "item") or ""
                qid = uri.rsplit("/", 1)[-1]
                raw_obj = row.get("value", {})
                raw = _binding_value(row, "value")
                if not re.fullmatch(r"Q\d+", qid) or raw is None:
                    continue
                entity = entities.setdefault(qid, {"claims": {}, "labels": {}})
                if prop in ("P31", "P106", "P27", "P8006"):
                    related_id = raw.rsplit("/", 1)[-1]
                    if re.fullmatch(r"Q\d+", related_id):
                        claims = entity["claims"].setdefault(prop, [])
                        if not any(c["mainsnak"]["datavalue"]["value"].get("id") == related_id for c in claims):
                            claims.append(_claim({"id": related_id}))
                elif prop == "P569":
                    dob_match = re.match(r"^[+-]?(\d{4}-\d{2}-\d{2})", raw)
                    if dob_match:
                        dob = dob_match.group(1)
                        entity["claims"].setdefault("P569", [_claim({"time": "+" + dob + "T00:00:00Z"})])
                elif prop == "P2048":
                    try:
                        amount = float(raw)
                        unit_uri = raw_obj.get("datatype", "")
                        # Wikidata direct values normally use the property's
                        # canonical unit; QLever may return a quantity URI.
                        unit = raw_obj.get("unit") or ("http://www.wikidata.org/entity/Q11573" if amount < 3 else "1")
                        entity["claims"].setdefault("P2048", [_claim({"amount": str(amount), "unit": unit})])
                    except (TypeError, ValueError):
                        pass
            time.sleep(0.25)

        # Fetch English/Persian labels separately; this remains a small result
        # and is needed to display nationality names instead of raw Q-identifiers.
        label_query = (
            "PREFIX wd: <http://www.wikidata.org/entity/>\n"
            "PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>\n"
            "SELECT ?item ?label WHERE {\n"
            f" VALUES ?item {{ {values} }}\n"
            " ?item rdfs:label ?label.\n"
            " FILTER(LANG(?label)=\"en\" || LANG(?label)=\"fa\")\n"
            "}"
        )
        label_payload = request_sparql(label_query, timeout=70, retries=5)
        for row in label_payload.get("results", {}).get("bindings", []):
            uri = _binding_value(row, "item") or ""
            qid = uri.rsplit("/", 1)[-1]
            label_obj = row.get("label", {})
            label = _binding_value(row, "label")
            lang = label_obj.get("xml:lang") or label_obj.get("lang")
            if re.fullmatch(r"Q\d+", qid) and label and lang in ("en", "fa"):
                entities.setdefault(qid, {"claims": {}, "labels": {}})["labels"].setdefault(lang, {"value": label})

        print(f"WIKIDATA V2 FACTS: {min(start + len(batch), len(qids))}/{len(qids)} entities", flush=True)
        time.sleep(0.8)
    return entities


def find_players(names, contexts=None, batch_size=60):
    """Resolve exact names through WDQS v2 in larger POST batches.

    Existing wikidataId values in teams.json are reused, so subsequent runs
    only query genuinely new player names.
    """
    unique = list(dict.fromkeys(str(n).strip() for n in names if str(n).strip()))
    known_by_label = {}
    known_qids = set()
    if contexts:
        for player in contexts:
            name = player.get("name") or player.get("fullName") or ""
            qid = str(player.get("wikidataId") or "")
            if name and re.fullmatch(r"Q\d+", qid):
                known_by_label.setdefault(norm(name), set()).add(qid)
                known_qids.add(qid)

    matches = {}
    unresolved = []
    for name in unique:
        ids = known_by_label.get(norm(name), set())
        if len(ids) == 1:
            matches[norm(name)] = next(iter(ids))
        else:
            unresolved.append(name)

    print(f"WIKIDATA V2: {len(matches)} names reused from teams.json; {len(unresolved)} new names", flush=True)
    for start in range(0, len(unresolved), batch_size):
        batch = unresolved[start:start + batch_size]
        values = " ".join(json.dumps(n, ensure_ascii=False) + "@en" for n in batch)
        query = (
            "PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>\n"
            "PREFIX wd: <http://www.wikidata.org/entity/>\n"
            "PREFIX wdt: <http://www.wikidata.org/prop/direct/>\n"
            "SELECT ?label ?item WHERE { VALUES ?label { " + values + " } "
            "?item rdfs:label ?label; wdt:P31 wd:Q5; wdt:P106 wd:Q937857. }"
        )
        result = request_sparql(query, timeout=70, retries=3)
        found = {}
        for row in result.get("results", {}).get("bindings", []):
            label = row.get("label", {}).get("value", "")
            uri = row.get("item", {}).get("value", "")
            qid = uri.rsplit("/", 1)[-1]
            if label and re.fullmatch(r"Q\d+", qid):
                found.setdefault(norm(label), set()).add(qid)
        for label, ids in found.items():
            if len(ids) == 1:
                matches[label] = next(iter(ids))
        print(f"WIKIDATA V2 SEARCH: {min(start + len(batch), len(unresolved))}/{len(unresolved)} new names", flush=True)

    # Exclude ambiguous names and validate the item type from entity claims.
    qids = sorted(set(matches.values()))
    entities = batched_entities(qids)
    resolved = {}
    for label, qid in matches.items():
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
    matches = find_players(names, contexts=contexts)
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
        "source": "Wikidata Query Service v2 (QLever)", "checkedPlayers": total,
        "matchedPlayers": matched, "recordsUpdated": updated,
        "method": "WDQS v2 raw SPARQL POST batches; existing QIDs reused; exact English labels; ambiguous/missing facts left blank",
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
