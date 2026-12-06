import json
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

LEAGUES = {
    "iran-pro-league": "لیگ برتر ایران",
    "english-premier-league": "لیگ برتر انگلیس",
    "spanish-la-liga": "لالیگا اسپانیا",
    "bundesliga": "بوندسلیگا آلمان",
    "italian-serie-a": "سری آ ایتالیا",
    "french-ligue-1": "لیگ یک فرانسه",
    "uefa-champions-league": "لیگ قهرمانان اروپا",
}

output_dir = Path("data/standings")
output_dir.mkdir(parents=True, exist_ok=True)

for slug, persian_name in LEAGUES.items():
    url = f"https://sportscore.com/api/widget/standings/?sport=football&slug={slug}"
    request = urllib.request.Request(url, headers={"User-Agent": "Football99/1.0"})
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            result = json.loads(response.read().decode("utf-8"))
        tables = result.get("tables") or []
        rows = tables[0].get("rows", []) if tables else []
        if not rows:
            raise ValueError("جدول خالی یا نامعتبر است")
        data = {
            "competition": result.get("competition", persian_name),
            "competition_fa": persian_name,
            "competition_slug": slug,
            "updated": datetime.now(timezone.utc).isoformat(),
            "provider": "SportScore",
            "source": url,
            "teams": rows
        }
        (output_dir / f"{slug}.json").write_text(
            json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        print(f"OK: {persian_name} ({len(rows)} تیم)")
    except Exception as error:
        print(f"WARNING: {persian_name}: {error}")
