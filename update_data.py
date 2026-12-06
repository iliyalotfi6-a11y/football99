import json
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

URL = (
    "https://sportscore.com/api/widget/standings/"
    "?sport=football&slug=iran-pro-league"
)

request = urllib.request.Request(
    URL,
    headers={"User-Agent": "Football99/1.0"}
)

with urllib.request.urlopen(request, timeout=30) as response:
    result = json.loads(response.read().decode("utf-8"))

rows = result.get("tables", [{}])[0].get("rows", [])

if len(rows) < 10:
    raise ValueError("جدول ناقص است؛ اطلاعات قبلی حفظ می‌شود.")

data = {
    "competition": result.get("competition"),
    "updated": datetime.now(timezone.utc).isoformat(),
    "teams": rows
}

Path("data").mkdir(exist_ok=True)

Path("data/iran-table.json").write_text(
    json.dumps(data, ensure_ascii=False, indent=2),
    encoding="utf-8"
)

print(f"جدول با موفقیت دریافت شد: {len(rows)} تیم")
