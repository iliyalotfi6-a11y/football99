#!/usr/bin/env python3
"""Enrich Football 99 player records from Wikidata, conservatively.

Usage: python update_wikidata_players.py [data/teams.json]
Only exact-name matches explicitly identified as association-football players are used.
Missing or ambiguous facts remain blank. Existing non-empty values are preserved.
"""
from __future__ import annotations
import json, os, re, sys, time, hashlib, urllib.parse, urllib.request, urllib.error
from pathlib import Path

class NetworkError(Exception):
    pass

class Response:
    def __init__(self, raw, status=200, headers=None):
        self.content = raw
        self.status_code = status
        self.headers = headers or {}
    def json(self):
        return json.loads(self.content.decode("utf-8"))
    def raise_for_status(self):
        if not 200 <= self.status_code < 300:
            raise NetworkError(f"HTTP {self.status_code}")

class Session:
    def __init__(self): self.headers = {}
    def get(self, url, params=None, timeout=35):
        if params:
            query = urllib.parse.urlencode(params)
            url += ("&" if "?" in url else "?") + query
        request = urllib.request.Request(url, headers=self.headers)
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return Response(response.read(), response.status, dict(response.headers))
        except urllib.error.HTTPError as exc:
            return Response(exc.read(), exc.code, dict(exc.headers or {}))
        except urllib.error.URLError as exc:
            raise NetworkError(str(exc)) from exc

API = "https://www.wikidata.org/w/api.php"
COMMONS_API = "https://commons.wikimedia.org/w/api.php"
USER_AGENT = "Football99DataEnrichment/1.0 (educational football project; contact via GitHub repository)"
SOCCER_PLAYER = "Q937857"
HUMAN = "Q5"

S = Session()
S.headers.update({"User-Agent": USER_AGENT, "Accept": "application/json"})
CACHE_DIR = Path(".wikidata-cache")
CACHE_DIR.mkdir(exist_ok=True)
PHOTO_DIR = Path("assets/players")


def norm(s):
    s = str(s or "").casefold()
    s = re.sub(r"\s+", " ", s).strip()
    return s


def cached_json(key, url, params):
    path = CACHE_DIR / (hashlib.sha256((key + json.dumps(params, sort_keys=True)).encode()).hexdigest() + ".json")
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    for attempt in range(5):
        try:
            r = S.get(url, params=params, timeout=35)
            if r.status_code in (429, 503):
                time.sleep(3 * (attempt + 1)); continue
            r.raise_for_status()
            data = r.json()
            path.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
            time.sleep(0.12)
            return data
        except (NetworkError, ValueError):
            if attempt == 4: raise
            time.sleep(2 * (attempt + 1))
    return None


def labels_for_claim(entity, prop):
    values = []
    for claim in entity.get("claims", {}).get(prop, []):
        snak = claim.get("mainsnak", {}).get("datavalue", {}).get("value", {})
        qid = snak.get("id") if isinstance(snak, dict) else None
        if qid:
            values.append(qid)
    return values


def entity_json(qid):
    data = cached_json("entity", API, {"action":"wbgetentities", "ids":qid, "props":"labels|claims", "languages":"en|fa", "format":"json"})
    return data.get("entities", {}).get(qid, {})


def claim_value(entity, prop):
    claims = entity.get("claims", {}).get(prop, [])
    for c in claims:
        dv = c.get("mainsnak", {}).get("datavalue", {}).get("value")
        if dv is not None:
            return dv
    return None


def item_label(qid):
    if not qid: return None
    data = cached_json("label", API, {"action":"wbgetentities", "ids":qid, "props":"labels", "languages":"en|fa", "format":"json"})
    ent = data.get("entities", {}).get(qid, {})
    return (ent.get("labels", {}).get("en", {}).get("value") or
            ent.get("labels", {}).get("fa", {}).get("value"))


def exact_item(name):
    if not name or not str(name).strip(): return None
    data = cached_json("item-search", API, {"action":"wbsearchentities", "search":str(name), "language":"en", "uselang":"en", "type":"item", "limit":8, "format":"json"})
    exact = [x for x in data.get("search", []) if norm(x.get("label")) == norm(name)]
    return exact[0].get("id") if len(exact) == 1 else None


def exact_candidate(name):
    data = cached_json("search", API, {"action":"wbsearchentities", "search":name, "language":"en", "uselang":"en", "type":"item", "limit":8, "format":"json"})
    results = data.get("search", [])
    exact = [x for x in results if norm(x.get("label")) == norm(name)]
    if len(exact) != 1:
        return None
    qid = exact[0].get("id")
    ent = entity_json(qid)
    if HUMAN not in labels_for_claim(ent, "P31"):
        return None
    occupations = labels_for_claim(ent, "P106")
    if SOCCER_PLAYER not in occupations:
        return None
    return qid, ent


def batch_exact_candidates(names, batch_size=45):
    """Resolve many exact English labels in bounded Wikidata SPARQL batches."""
    unique = list(dict.fromkeys(str(name).strip() for name in names if str(name).strip()))
    qids_by_name = {}
    endpoint = "https://query.wikidata.org/sparql"
    for offset in range(0, len(unique), batch_size):
        chunk = unique[offset:offset + batch_size]
        values = " ".join(json.dumps(name, ensure_ascii=False) + "@en" for name in chunk)
        query = ("SELECT ?label ?item WHERE { VALUES ?label { " + values + " } "
                 "?item rdfs:label ?label; wdt:P31 wd:Q5; wdt:P106 wd:Q937857. }")
        try:
            result = cached_json("sparql-batch", endpoint, {"query":query, "format":"json"})
            for row in result.get("results", {}).get("bindings", []):
                label = row.get("label", {}).get("value", "")
                uri = row.get("item", {}).get("value", "")
                qid = uri.rsplit("/", 1)[-1]
                if label and re.fullmatch(r"Q\d+", qid):
                    qids_by_name.setdefault(norm(label), set()).add(qid)
        except Exception as exc:
            print(f"WARN: Wikidata batch search failed for chunk {offset // batch_size + 1}: {exc}", file=sys.stderr)
            # Keep going with exact per-name search for this chunk only.
            for name in chunk:
                try:
                    found = exact_candidate(name)
                    if found: qids_by_name[norm(name)] = {found[0]}
                except Exception as fallback_error:
                    print(f"WARN: {name}: {fallback_error}", file=sys.stderr)
        time.sleep(0.5)

    unique_qids = sorted({qid for ids in qids_by_name.values() if len(ids) == 1 for qid in ids})
    entities = {}
    for offset in range(0, len(unique_qids), 40):
        batch = unique_qids[offset:offset + 40]
        payload = cached_json("entity-batch", API, {
            "action":"wbgetentities", "ids":"|".join(batch),
            "props":"labels|claims", "languages":"en|fa", "format":"json"
        })
        entities.update(payload.get("entities", {}))
    resolved = {}
    for name_key, ids in qids_by_name.items():
        if len(ids) != 1: continue
        qid = next(iter(ids))
        ent = entities.get(qid, {})
        if HUMAN in labels_for_claim(ent, "P31") and SOCCER_PLAYER in labels_for_claim(ent, "P106"):
            resolved[name_key] = (qid, ent)
    return resolved


def current_sport_number(entity, team_qid):
    """Use a jersey number only when Wikidata explicitly qualifies it for this club."""
    if not team_qid: return None
    today = time.strftime("%Y-%m-%d", time.gmtime())
    for claim in entity.get("claims", {}).get("P1618", []):
        value = claim.get("mainsnak", {}).get("datavalue", {}).get("value")
        if not isinstance(value, str) or not re.fullmatch(r"\d{1,2}", value.strip()):
            continue
        qualifiers = claim.get("qualifiers", {})
        clubs = []
        for snak in qualifiers.get("P642", []):
            qvalue = snak.get("datavalue", {}).get("value", {})
            if isinstance(qvalue, dict) and qvalue.get("id"):
                clubs.append(qvalue["id"])
        if team_qid not in clubs:
            continue
        def qualifier_date(prop):
            for snak in qualifiers.get(prop, []):
                raw = snak.get("datavalue", {}).get("value", {})
                if isinstance(raw, dict) and raw.get("time"):
                    return str(raw["time"]).lstrip("+").split("T")[0]
            return None
        start, end = qualifier_date("P580"), qualifier_date("P582")
        if start and start > today: continue
        if end and end < today: continue
        number = int(value.strip())
        if 1 <= number <= 99: return str(number)
    return None


def commons_photo(filename, qid):
    if not filename: return None, None
    title = "File:" + filename
    meta = cached_json("commons", COMMONS_API, {"action":"query", "titles":title, "prop":"imageinfo", "iiprop":"url|extmetadata", "format":"json"})
    pages = meta.get("query", {}).get("pages", {})
    page = next(iter(pages.values()), {})
    info = (page.get("imageinfo") or [{}])[0]
    url = info.get("url")
    ext = info.get("extmetadata", {})
    license_name = (ext.get("LicenseShortName", {}).get("value") or "").strip()
    artist = re.sub(r"<[^>]+>", "", ext.get("Artist", {}).get("value", "")).strip()
    if not url or not license_name:
        return None, None
    PHOTO_DIR.mkdir(parents=True, exist_ok=True)
    suffix = Path(filename).suffix.lower()
    if suffix not in (".jpg", ".jpeg", ".png", ".webp"):
        return None, None
    out = PHOTO_DIR / (qid + suffix)
    if not out.exists():
        try:
            r = S.get(url, timeout=45); r.raise_for_status()
            if len(r.content) > 8_000_000 or not r.headers.get("Content-Type", "").startswith("image/"):
                return None, None
            out.write_bytes(r.content)
        except NetworkError:
            return None, None
    attribution = {"source":"Wikimedia Commons", "file":title, "license":license_name, "artist":artist, "sourceUrl":info.get("descriptionurl")}
    return str(out).replace("\\", "/"), attribution


def enrich(player, team_name, found=None):
    name = player.get("name") or player.get("fullName") or ""
    if not name.strip(): return False
    if found is None:
        found = exact_candidate(name)
    if not found: return False
    qid, ent = found
    changed = False
    team_qid = exact_item(team_name)
    if not player.get("number") and not player.get("jerseyNumber") and not player.get("jersey"):
        number = current_sport_number(ent, team_qid)
        if number:
            player["number"] = number
            changed = True
    player["wikidataId"] = qid
    player["wikidataUrl"] = f"https://www.wikidata.org/wiki/{qid}"
    changed = True

    dob = claim_value(ent, "P569")
    if dob and not player.get("birthDate") and not player.get("dateOfBirth"):
        player["birthDate"] = str(dob.get("time", "")).lstrip("+").split("T")[0]
        changed = True
    birth = player.get("dateOfBirth") or player.get("birthDate")
    if birth and player.get("age") in (None, ""):
        try:
            import datetime as _dt
            born = _dt.date.fromisoformat(str(birth)[:10])
            today = _dt.datetime.now(_dt.timezone.utc).date()
            age = today.year - born.year - ((today.month, today.day) < (born.month, born.day))
            if 0 <= age <= 100:
                player["age"] = age
                changed = True
        except (TypeError, ValueError):
            pass

    nat = claim_value(ent, "P27")
    if nat and not player.get("nationality") and not player.get("country"):
        label = item_label(nat.get("id"))
        if label: player["nationality"] = label; changed = True

    height = claim_value(ent, "P2048")
    if height and not player.get("height"):
        try:
            amount = float(str(height.get("amount", "")).lstrip("+"))
            unit = height.get("unit", "")
            # Wikidata height is commonly in metres; normalize to centimetres.
            cm = round(amount * 100) if unit.endswith("Q11573") or amount < 3 else round(amount)
            if 130 <= cm <= 230: player["height"] = cm; changed = True
        except (TypeError, ValueError): pass

    foot = claim_value(ent, "P8006")
    if foot and not player.get("foot") and not player.get("preferredFoot"):
        foot_labels = {
            "Q2183543": "چپ‌پا",
            "Q1843233": "راست‌پا",
            "Q136817382": "دوپا",
        }
        label = foot_labels.get(foot.get("id")) if isinstance(foot, dict) else None
        if label:
            player["preferredFoot"] = label
            changed = True

    pos = claim_value(ent, "P413")
    if pos and not player.get("positionName"):
        label = item_label(pos.get("id"))
        if label: player["wikidataPosition"] = label; changed = True

    image = claim_value(ent, "P18")
    if image and not player.get("photo") and not player.get("image"):
        local, attribution = commons_photo(str(image), qid)
        if local:
            player["photo"] = local
            player["photoAttribution"] = attribution
            changed = True
    return changed


def main():
    path = Path(sys.argv[1] if len(sys.argv) > 1 else "data/teams.json")
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data.get("leagues"), dict):
        raise SystemExit("ERROR: teams.json does not contain a leagues object")
    total = matched = enriched = 0
    all_players = []
    player_context = []
    for league_id, league in data["leagues"].items():
        for team in league.get("teams", []):
            for player in team.get("players", []):
                total += 1
                all_players.append(player)
                player_context.append((player, team.get("name") or team.get("nameFa") or ""))
    candidates = batch_exact_candidates(
        player.get("name") or player.get("fullName") or "" for player in all_players
    )
    for player, team_name in player_context:
        try:
            before = dict(player)
            name = player.get("name") or player.get("fullName") or ""
            found = candidates.get(norm(name))
            ok = enrich(player, team_name, found=found)
            if player.get("wikidataId"): matched += 1
            if ok and player != before: enriched += 1
        except Exception as e:
            print(f"WARN: {player.get('name','?')}: {e}", file=sys.stderr)
    data["updatedAt"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    fields = {
        "jerseyNumber": ("number", "jerseyNumber", "jersey", "uniformNumber"),
        "nationality": ("nationality", "citizenship", "country"),
        "birthDate": ("dateOfBirth", "birthDate", "dob"),
        "age": ("age", "ageYears"),
        "height": ("height", "displayHeight", "display_height"),
        "preferredFoot": ("foot", "preferredFoot", "preferred_foot", "dominantFoot"),
        "status": ("status", "rosterStatus", "availabilityStatus"),
    }
    coverage = {}
    for label, keys in fields.items():
        count = sum(1 for player in all_players if any(
            player.get(key) is not None and str(player.get(key)).strip() != ""
            for key in keys
        ))
        coverage[label] = {"filled": count, "total": total,
                           "percent": round((count / total) * 100, 1) if total else 0}
    audit = data.setdefault("audit", {})
    audit["playerProfileFieldCoverage"] = coverage
    audit["wikidataEnrichment"] = {
        "source":"Wikidata + Wikimedia Commons",
        "checkedPlayers":total,
        "matchedPlayers":matched,
        "recordsUpdated":enriched,
        "policy":"Exact English-label match + Wikidata occupation=association football player; blank fields remain blank; existing values preserved; no season statistics inferred.",
        "runAt":data["updatedAt"]
    }
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    json.loads(tmp.read_text(encoding="utf-8"))
    tmp.replace(path)
    print(json.dumps({"checkedPlayers":total,"matchedPlayers":matched,"recordsUpdated":enriched,"fieldCoverage":coverage,"output":str(path)}, ensure_ascii=False))

if __name__ == "__main__": main()
