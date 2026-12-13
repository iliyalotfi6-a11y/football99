import json
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import quote, urljoin, urlparse

LEAGUES = {
    "iran-pro-league": "لیگ برتر ایران",
    "english-premier-league": "لیگ برتر انگلیس",
    "spanish-la-liga": "لالیگا اسپانیا",
    "bundesliga": "بوندسلیگا آلمان",
    "italian-serie-a": "سری آ ایتالیا",
    "french-ligue-1": "لیگ یک فرانسه",
    "uefa-champions-league": "لیگ قهرمانان اروپا",
    "afc-champions-league-elite": "لیگ نخبگان آسیا",
    "united-states-major-league-soccer": "لیگ MLS آمریکا",
    "saudi-professional-league": "لیگ حرفه‌ای عربستان",
}

NEWS_SOURCES = [
    {"name": "ورزش سه", "url": "https://www.varzesh3.com/rss/all"},
    {"name": "فوتبالی", "url": "https://footballi.net/", "discover": True},
    {"name": "طرفداری", "url": "https://www.tarafdari.com/", "discover": True},
    {"name": "فوتبال ۱۱", "url": "https://footba11.co/", "discover": True},
    {"name": "سرپوش", "url": "https://www.sarpoosh.com/rss/football.xml"},
]

OUTPUT_DIR = Path("data/standings")
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
NEWS_OUTPUT = Path("data/news.json")
NEWS_OUTPUT.parent.mkdir(parents=True, exist_ok=True)

REPORT = []
SUCCESS_COUNT = 0


def fetch_bytes(url, accept="*/*"):
    request = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (compatible; Football99/2.1)",
            "Accept": accept,
        },
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        if response.status != 200:
            raise RuntimeError(f"HTTP {response.status}")
        return response.read()


def fetch_json(url):
    raw = fetch_bytes(url, "application/json")
    return json.loads(raw.decode("utf-8"))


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
                "فیلدهای ضروری وجود ندارند: " + ", ".join(missing)
            )

        if not isinstance(row["team"], str) or not row["team"].strip():
            raise ValueError("نام تیم نامعتبر است")


def save_json(path, data):
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(
        json.dumps(data, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    temporary.replace(path)


class TextExtractor(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []
        self.images = []
        self.skip_depth = 0

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag in ("script", "style"):
            self.skip_depth += 1
        if tag == "img":
            image = attrs.get("src") or attrs.get("data-src") or attrs.get("data-original")
            if image:
                self.images.append(image.strip())
        if tag in ("p", "div", "br", "li") and self.parts:
            self.parts.append(" ")

    def handle_endtag(self, tag):
        if tag in ("script", "style") and self.skip_depth:
            self.skip_depth -= 1
        if tag in ("p", "div", "li") and self.parts:
            self.parts.append(" ")

    def handle_data(self, data):
        if not self.skip_depth:
            clean = data.strip()
            if clean:
                self.parts.append(clean)


def clean_html(value):
    parser = TextExtractor()
    try:
        parser.feed(str(value or ""))
        text = re.sub(r"\s+", " ", " ".join(parser.parts)).strip()
        return text, parser.images
    except Exception:
        return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", str(value or ""))).strip(), []


def local_name(tag):
    return tag.rsplit("}", 1)[-1].split(":")[-1].lower()


def child_text(element, names):
    wanted = {name.lower() for name in names}
    for child in list(element):
        if local_name(child.tag) in wanted:
            value = "".join(child.itertext()).strip()
            if value:
                return value
    return ""


def child_image_url(element, base_url):
    image_tags = {"thumbnail", "content", "enclosure", "image"}
    for node in element.iter():
        if local_name(node.tag) not in image_tags:
            continue
        value = node.attrib.get("url") or node.attrib.get("href")
        if not value:
            continue
        mime = (node.attrib.get("type") or "").lower()
        medium = (node.attrib.get("medium") or "").lower()
        path = urlparse(value).path.lower()
        looks_like_image = (
            local_name(node.tag) == "thumbnail"
            or medium == "image"
            or mime.startswith("image/")
            or path.endswith((".jpg", ".jpeg", ".png", ".webp", ".gif"))
        )
        if looks_like_image:
            return absolute_http_url(value, base_url)
    return ""


def date_sort_key(value):
    if not value:
        return 0.0
    try:
        parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        try:
            parsed = parsedate_to_datetime(str(value))
        except (TypeError, ValueError, OverflowError):
            return 0.0
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.timestamp()


def absolute_http_url(value, base_url):
    if not value:
        return ""
    candidate = urljoin(base_url, value.strip())
    return candidate if urlparse(candidate).scheme in ("http", "https") else ""


class FeedDiscoveryParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.feeds = []

    def handle_starttag(self, tag, attrs):
        if tag.lower() != "link":
            return
        attrs = {key.lower(): value for key, value in attrs}
        rel = (attrs.get("rel") or "").lower().split()
        mime = (attrs.get("type") or "").lower()
        href = attrs.get("href")
        if href and "alternate" in rel and (
            "rss" in mime or "atom" in mime or "xml" in mime
        ):
            self.feeds.append(href)


def discover_feed_url(page_url):
    html = fetch_bytes(page_url, "text/html,application/xhtml+xml")
    parser = FeedDiscoveryParser()
    parser.feed(html.decode("utf-8", errors="replace"))
    for candidate in parser.feeds:
        feed_url = absolute_http_url(candidate, page_url)
        if feed_url:
            return feed_url
    raise ValueError("نشانی RSS/Atom در صفحه پیدا نشد")


def parse_feed(xml_bytes, source, feed_url):
    root = ET.fromstring(xml_bytes)
    entries = [node for node in root.iter() if local_name(node.tag) in ("item", "entry")]
    parsed = []

    for entry in entries:
        title = child_text(entry, ["title"])
        raw_summary = child_text(entry, ["description", "summary", "encoded", "content"])
        summary, summary_images = clean_html(raw_summary)

        link = ""
        for child in list(entry):
            if local_name(child.tag) == "link":
                href = child.attrib.get("href")
                rel = child.attrib.get("rel", "alternate")
                if href and rel in ("alternate", ""):
                    link = href.strip()
                    break
                if child.text and child.text.strip():
                    link = child.text.strip()
                    break
        link = absolute_http_url(link, feed_url)

        image = child_image_url(entry, feed_url)
        if not image and summary_images:
            image = absolute_http_url(summary_images[0], feed_url)

        date = child_text(entry, ["pubdate", "published", "updated", "date", "created"])
        if title and link:
            parsed.append({
                "source": source,
                "title": clean_html(title)[0],
                "summary": summary,
                "image": image,
                "date": date,
                "_dedup_key": link,
            })

    return parsed


def update_news():
    collected = []
    source_report = []

    for source_info in NEWS_SOURCES:
        source = source_info["name"]
        try:
            feed_url = source_info["url"]
            if source_info.get("discover"):
                feed_url = discover_feed_url(feed_url)

            xml_bytes = fetch_bytes(
                feed_url,
                "application/rss+xml,application/atom+xml,application/xml,text/xml,*/*",
            )
            items = parse_feed(xml_bytes, source, feed_url)
            if not items:
                raise ValueError("خبر قابل‌خواندن در RSS/Atom پیدا نشد")
            collected.extend(items)
            source_report.append(f"NEWS OK: {source} - {len(items)} خبر")
        except Exception as error:
            source_report.append(f"NEWS ERROR: {source} - {error}")

    # لینک فقط برای تشخیص خبر تکراری در داخل ربات استفاده می‌شود و در خروجی ذخیره نمی‌شود.
    unique = {}
    for item in collected:
        key = item["_dedup_key"]
        if key not in unique:
            unique[key] = item

    news = list(unique.values())
    news.sort(key=lambda item: date_sort_key(item.get("date", "")), reverse=True)
    public_items = [
        {
            "source": item["source"],
            "title": item["title"],
            "summary": item["summary"],
            "image": item["image"],
            "date": item["date"],
        }
        for item in news[:50]
    ]

    if public_items:
        save_json(NEWS_OUTPUT, {
            "updated": datetime.now(timezone.utc).isoformat(),
            "items": public_items,
        })
        source_report.append(f"NEWS RESULT: {len(public_items)} خبر در data/news.json ذخیره شد.")
    else:
        source_report.append("NEWS RESULT: هیچ خبر تازه‌ای دریافت نشد؛ فایل قبلی حفظ شد.")

    return source_report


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

        save_json(OUTPUT_DIR / f"{slug}.json", data)
        message = f"OK: {persian_name} - {len(rows)} تیم"
        SUCCESS_COUNT += 1

    except Exception as error:
        message = f"ERROR: {persian_name} - {error}"

    print(message, flush=True)
    REPORT.append(message)


print("شروع دریافت خبرها...", flush=True)
NEWS_REPORT = update_news()
for message in NEWS_REPORT:
    print(message, flush=True)
REPORT.extend(NEWS_REPORT)

REPORT.append(
    f"\nنتیجه جدول‌ها: {SUCCESS_COUNT} از {len(LEAGUES)} لیگ موفق شدند."
)

# Refresh complete registered squads for MLS and Saudi Pro League.
# Strict mode prevents a green Actions run when even one club roster is missing.
try:
    from update_rosters import sync_rosters
    teams_path = Path("data/teams.json")
    if teams_path.exists():
        teams_data = json.loads(teams_path.read_text(encoding="utf-8"))
        ROSTER_OK, ROSTER_REPORT = sync_rosters(teams_data)
        REPORT.extend(ROSTER_REPORT)
    else:
        ROSTER_OK = False
        REPORT.append("ERROR roster: data/teams.json پیدا نشد.")
except Exception as roster_error:
    ROSTER_OK = False
    REPORT.append(f"ERROR roster: {roster_error}")

# Enrich player profiles. A failed enrichment must make Actions red rather
# than silently presenting an incomplete run as successful.
ENRICHMENT_OK = False
try:
    import subprocess
    enrichment = subprocess.run(
        [sys.executable, "update_wikidata_players.py", "data/teams.json"],
        text=True, capture_output=True, timeout=1800,
    )
    # Echo the captured child-process output into the GitHub Actions log.
    # Previously capture_output=True hid the real traceback from the Actions page.
    if enrichment.stdout.strip():
        print("--- PLAYER PROFILE ENRICHMENT OUTPUT ---", flush=True)
        print(enrichment.stdout[-12000:], flush=True)
        REPORT.append("PLAYER PROFILE ENRICHMENT: " + enrichment.stdout.strip()[-12000:])
    if enrichment.stderr.strip():
        print("--- PLAYER PROFILE ENRICHMENT ERROR DETAILS ---", file=sys.stderr, flush=True)
        print(enrichment.stderr[-12000:], file=sys.stderr, flush=True)
        REPORT.append("PLAYER PROFILE ENRICHMENT ERRORS: " + enrichment.stderr.strip()[-12000:])
    ENRICHMENT_OK = enrichment.returncode == 0
    if not ENRICHMENT_OK:
        REPORT.append(f"ERROR: player profile enrichment exited with code {enrichment.returncode}.")
except subprocess.TimeoutExpired as enrichment_error:
    detail = ""
    if getattr(enrichment_error, "stdout", None):
        raw = enrichment_error.stdout
        detail += raw.decode("utf-8", "replace") if isinstance(raw, bytes) else str(raw)
    if getattr(enrichment_error, "stderr", None):
        raw = enrichment_error.stderr
        detail += "\nSTDERR:\n" + (raw.decode("utf-8", "replace") if isinstance(raw, bytes) else str(raw))
    print(f"PLAYER PROFILE ENRICHMENT TIMEOUT: {enrichment_error}\n{detail[-12000:]}", file=sys.stderr, flush=True)
    REPORT.append(f"ERROR: player profile enrichment timed out: {enrichment_error}. {detail[-12000:]}")
except Exception as enrichment_error:
    print(f"PLAYER PROFILE ENRICHMENT LAUNCH ERROR: {enrichment_error}", file=sys.stderr, flush=True)
    REPORT.append(f"ERROR: player profile enrichment failed: {enrichment_error}")

Path("data/update-report.txt").write_text(
    "\n".join(REPORT),
    encoding="utf-8",
)

print(REPORT[-1], flush=True)

if SUCCESS_COUNT == 0:
    print("هیچ جدولی به‌روزرسانی نشد.", file=sys.stderr)
    sys.exit(1)
if not ROSTER_OK:
    print("فهرست کامل بازیکنان ۴۸ تیم تأیید نشد؛ بانک قبلی حفظ شد.", file=sys.stderr)
    sys.exit(1)
if not ENRICHMENT_OK:
    print("تکمیل اطلاعات پروفایل بازیکنان ناموفق بود؛ اجرای Actions باید ناموفق بماند.", file=sys.stderr)
    sys.exit(1)
