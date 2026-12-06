hereimport json
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote

LEAGUES = {
    "iran-pro-league": "لیگ برتر ایران",
    "english-premier-league": "لیگ برتر انگلیس",
    "spanish-la-liga": "لالیگا اسپانیا",
    "bundesliga": "بوندسلیگا آلمان",
    "italian-serie-a": "سری آ ایتالیا",
    "french-ligue-1": "لیگ یک فرانسه",
    "uefa-champions-league": "لیگ قهرمانان اروپا",
}

OUTPUT_DIR = Path("data/standings")
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

REPORT = []
SUCCESS_COUNT = 0


def fetch_json(url):
    request = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 Football99/2.0",
            "Accept": "application/json",
        },
    )

    with urllib.request.urlopen(request, timeout=30) as response:
        if response.status != 200:
            raise RuntimeError(f"HTTP {response.status}")

        return json.loads(response.read().decode("utf-8"))


def validate_rows(rows):
    if not isinstance(rows, list) or not rows:
        raise ValueError("جدول خالی است")

    required = [
        "pos", "team", "p", "w", "d",
        "l", "gf", "ga", "gd", "pts"
    ]

    for row in rows:
        if not isinstance(row, dict):
            raise ValueError("ساختار اطلاعات تیم نامعتبر است")

        missing = [key for key in required if key not in row]

        if missing:
            raise ValueError(
                "فیلدهای ضروری وجود ندارند: "
                + ", ".join(missing)
            )

        if not isinstance(row["team"], str) or not row["team"].strip():
            raise ValueError("نام تیم نامعتبر است")


def save_json(path, data):
    temporary = path.with_suffix(".json.tmp")

    temporary.write_text(
        json.dumps(data, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    temporary.replace(path)


print("شروع به‌روزرسانی فوتبال ۹۹...", flush=True)

for slug, persian_name in LEAGUES.items():

    url = (
        "https://sportscore.com/api/widget/standings/"
        f"?sport=football&slug={quote(slug)}"
    )

    try:
        result = fetch_json(url)

        if not isinstance(result, dict):
            raise ValueError("پاسخ API معتبر نیست")

        if result.get("error"):
            raise ValueError(str(result["error"]))

        if result.get("competition_slug") != slug:
            raise ValueError("شناسه لیگ مطابقت ندارد")

        tables = result.get("tables")

        if not isinstance(tables, list) or not tables:
            raise ValueError("اطلاعات جدول پیدا نشد")

        rows = []

        for table in tables:
            if isinstance(table, dict):
                table_rows = table.get("rows", [])

                if isinstance(table_rows, list):
                    rows.extend(table_rows)

        validate_rows(rows)

        data = {
            "competition": result.get("competition", persian_name),
            "competition_fa": persian_name,
            "competition_slug": slug,
            "competition_logo": result.get("competition_logo", ""),
            "updated": datetime.now(timezone.utc).isoformat(),
            "provider": "SportScore",
            "source": url,
            "teams": rows,
        }

        file_path = OUTPUT_DIR / f"{slug}.json"
        save_json(file_path, data)

        message = f"OK: {persian_name} - {len(rows)} تیم"
        SUCCESS_COUNT += 1

    except Exception as error:
        message = f"ERROR: {persian_name} - {error}"

    print(message, flush=True)
    REPORT.append(message)


REPORT.append(
    f"\nنتیجه: {SUCCESS_COUNT} از {len(LEAGUES)} لیگ موفق شدند."
)

Path("data/update-report.txt").write_text(
    "\n".join(REPORT),
    encoding="utf-8",
)

print(REPORT[-1], flush=True)

if SUCCESS_COUNT == 0:
    print("هیچ جدولی به‌روزرسانی نشد.", file=sys.stderr)
    sys.exit(1)
