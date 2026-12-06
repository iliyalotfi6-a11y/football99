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

report = []
success_count = 0

print("شروع به‌روزرسانی فوتبال ۹۹...", flush=True)

for slug, persian_name in LEAGUES.items():
    url = (
        "https://sportscore.com/api/widget/standings/"
        f"?sport=football&slug={slug}"
    )

    try:
        request = urllib.request.Request(
            url,
            headers={"User-Agent": "Football99/1.0"}
        )

        with urllib.request.urlopen(request, timeout=30) as response:
            result = json.loads(
                response.read().decode("utf-8")
            )

        if result.get("error"):
            raise ValueError(result["error"])

        tables = result.get("tables") or []

        rows = []
        for table in tables:
            rows.extend(table.get("rows") or [])

        if not rows:
            raise ValueError("جدول خالی است")

        data = {
            "competition": result.get("competition", persian_name),
            "competition_fa": persian_name,
            "competition_slug": slug,
            "updated": datetime.now(timezone.utc).isoformat(),
            "provider": "SportScore",
            "source": url,
            "teams": rows
        }

        file_path = output_dir / f"{slug}.json"

        file_path.write_text(
            json.dumps(data, ensure_ascii=False, indent=2),
            encoding="utf-8"
        )

        message = f"OK: {persian_name} - {len(rows)} تیم"
        print(message, flush=True)
        report.append(message)
        success_count += 1

    except Exception as error:
        message = f"WARNING: {persian_name} - {error}"
        print(message, flush=True)
        report.append(message)

report.append(
    f"\nنتیجه: {success_count} از {len(LEAGUES)} لیگ موفق شدند."
)

Path("data/update-report.txt").write_text(
    "\n".join(report),
    encoding="utf-8"
)

print(report[-1], flush=True)
