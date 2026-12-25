#!/usr/bin/env python3
"""Validate the Football 99 expansion files and datasets without modifying them."""
from __future__ import annotations
import json
import pathlib
import re
import sys
from urllib.parse import urlparse

ROOT = pathlib.Path(__file__).resolve().parent
ERRORS: list[str] = []

def fail(message: str) -> None:
    ERRORS.append(message)

def load_json(path: pathlib.Path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        fail(f"{path.relative_to(ROOT)}: file is missing")
    except Exception as exc:
        fail(f"{path.relative_to(ROOT)}: invalid JSON: {exc}")
    return None

def is_obj(value):
    return isinstance(value, dict)

def is_http_url(value):
    if not isinstance(value, str):
        return False
    try:
        parsed = urlparse(value.strip())
        return parsed.scheme in ("http", "https") and bool(parsed.netloc)
    except Exception:
        return False

def require_list(data, key, file_name):
    value = data.get(key)
    if not isinstance(value, list):
        fail(f"data/{file_name}: '{key}' must be an array")
        return []
    return value

# Transfer dataset
transfers = load_json(ROOT / "data/transfers.json")
if transfers is not None:
    if not is_obj(transfers):
        fail("data/transfers.json: root must be an object")
    else:
        rows = require_list(transfers, "transfers", "transfers.json")
        seen = set()
        for i, item in enumerate(rows):
            label = f"transfers[{i}]"
            if not is_obj(item):
                fail(f"{label}: entry must be an object"); continue
            if not (item.get("player") or item.get("playerFa")):
                fail(f"{label}: player/playerFa is required")
            if item.get("status") not in ("official", "rumor"):
                fail(f"{label}: status must be official or rumor")
            if not is_http_url(item.get("sourceUrl")):
                fail(f"{label}: valid sourceUrl is required")
            identity = tuple(str(item.get(k, "")).strip().casefold() for k in ("player", "playerFa", "from", "to", "date"))
            if identity in seen:
                fail(f"{label}: duplicate transfer entry")
            seen.add(identity)

# Historical archive
history = load_json(ROOT / "data/history.json")
if history is not None:
    if not is_obj(history):
        fail("data/history.json: root must be an object")
    else:
        for key in ("seasons", "records"):
            for i, item in enumerate(require_list(history, key, "history.json")):
                label = f"history.{key}[{i}]"
                if not is_obj(item):
                    fail(f"{label}: entry must be an object"); continue
                if not (item.get("title") or item.get("name")):
                    fail(f"{label}: title or name is required")
                if not is_http_url(item.get("sourceUrl")):
                    fail(f"{label}: valid sourceUrl is required")

# Video catalogue
videos = load_json(ROOT / "data/videos.json")
if videos is not None:
    if not is_obj(videos):
        fail("data/videos.json: root must be an object")
    else:
        for i, item in enumerate(require_list(videos, "videos", "videos.json")):
            label = f"videos[{i}]"
            if not is_obj(item):
                fail(f"{label}: entry must be an object"); continue
            if not isinstance(item.get("title"), str) or not item["title"].strip():
                fail(f"{label}: title is required")
            if not is_http_url(item.get("url")):
                fail(f"{label}: valid url is required")
            if not isinstance(item.get("source"), str) or not item["source"].strip():
                fail(f"{label}: source is required")
            if item.get("type") is not None and item["type"] not in ("highlights", "goals", "interview", "news"):
                fail(f"{label}: type must be highlights/goals/interview/news")

# Editorial notes
insights = load_json(ROOT / "data/insights.json")
if insights is not None:
    if not is_obj(insights):
        fail("data/insights.json: root must be an object")
    else:
        for i, item in enumerate(require_list(insights, "editorialNotes", "insights.json")):
            label = f"insights.editorialNotes[{i}]"
            if not is_obj(item):
                fail(f"{label}: entry must be an object"); continue
            for key in ("title", "body"):
                if not isinstance(item.get(key), str) or not item[key].strip():
                    fail(f"{label}: {key} is required")
            if not is_http_url(item.get("sourceUrl")):
                fail(f"{label}: valid sourceUrl is required")

# Cross-file references and syntax checks.
index_path = ROOT / "index.html"
admin_path = ROOT / "admin.html"
js_path = ROOT / "football99-expansion.js"
css_path = ROOT / "football99-expansion.css"
for path in (index_path, admin_path, js_path, css_path):
    if not path.is_file():
        fail(f"{path.name}: file is missing")

if index_path.is_file():
    html = index_path.read_text(encoding="utf-8")
    for asset in ("football99-expansion.js", "football99-expansion.css"):
        if asset not in html:
            fail(f"index.html does not reference {asset}")
    for meta in ('name="f99-supabase-url"', 'name="f99-supabase-key"'):
        if meta not in html:
            fail(f"index.html is missing {meta} meta configuration")
    if not re.search(r'<html[^>]+lang="fa"[^>]+dir="rtl"', html, re.I):
        fail("index.html must declare Persian language and RTL direction")

if admin_path.is_file():
    admin = admin_path.read_text(encoding="utf-8")
    required_keys = ("transfers", "history", "videos", "insights")
    for key in required_keys:
        if f"{key}:'" not in admin and f'{key}:"' not in admin:
            fail(f"admin.html is missing section configuration for {key}")
    for control in ("jsonEditor", "jsonFile", "manualBtn", "autoBtn"):
        if f'id="{control}"' not in admin:
            fail(f"admin.html is missing required control #{control}")
    if "LOCAL_DATA_FILES" not in admin:
        fail("admin.html does not load local expansion JSON datasets into the editor")

if js_path.is_file():
    js = js_path.read_text(encoding="utf-8")
    for key in ("transfers", "history", "videos", "insights"):
        if f"content('{key}'" not in js:
            fail(f"football99-expansion.js does not load {key} content")
    if "normalizeContent" not in js:
        fail("football99-expansion.js is missing data normalization/validation")

if ERRORS:
    print("\n".join("ERROR: " + item for item in ERRORS))
    sys.exit(1)

print("Football 99 expansion validation: PASS")
print("Five-file integration and four JSON dataset schemas: PASS")
print("No project data was modified by this validator.")
