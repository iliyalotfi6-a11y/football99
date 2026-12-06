import json
import re
import time
import html
import urllib.request
from pathlib import Path
from datetime import datetime, timezone
from html.parser import HTMLParser
from urllib.parse import urljoin, urlparse

OUTPUT = Path("data/news.json")
REPORT = Path("data/news-report.txt")

SOURCES = [
    {
        "name": "ورزش سه",
        "domain": "varzesh3.com",
        "url": "https://www.varzesh3.com/",
        "weight": 70
    },
    {
        "name": "فوتبالی",
        "domain": "footballi.net",
        "url": "https://footballi.net/",
        "weight": 10
    },
    {
        "name": "طرفداری",
        "domain": "tarafdari.com",
        "url": "https://www.tarafdari.com/",
        "weight": 10
    },
    {
        "name": "فوتبال ۱۱",
        "domain": "football11.net",
        "url": "https://www.football11.net/",
        "weight": 5
    },
    {
        "name": "سرپوش",
        "domain": "sarpoosh.com",
        "url": "https://www.sarpoosh.com/",
        "weight": 5
    }
]

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 Chrome/120 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml"
}


def fetch_page(url):
    request = urllib.request.Request(url, headers=HEADERS)

    with urllib.request.urlopen(request, timeout=25) as response:
        content_type = response.headers.get("Content-Type", "")

        if "text/html" not in content_type.lower():
            raise ValueError("صفحه HTML دریافت نشد")

        return response.read().decode(
            response.headers.get_content_charset() or "utf-8",
            errors="replace"
        )


def clean_text(value):
    value = html.unescape(value or "")
    value = re.sub(r"<[^>]+>", " ", value)
    value = re.sub(r"\s+", " ", value)
    return value.strip()


def allowed_url(link, domain):
    try:
        parsed = urlparse(link)
        host = (parsed.hostname or "").lower()

        return (
            parsed.scheme in ("http", "https")
            and (host == domain or host.endswith("." + domain))
        )
    except Exception:
        return False


class ArticleParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
        self.current_link = None
        self.current_text = []
        self.meta = {}
        self.image = ""

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)

        if tag.lower() == "meta":
            key = (
                attrs.get("property")
                or attrs.get("name")
                or ""
            ).lower()

            value = attrs.get("content", "")

            if key and value:
                self.meta[key] = value

        if tag.lower() == "img" and not self.image:
            self.image = (
                attrs.get("src")
                or attrs.get("data-src")
                or attrs.get("data-lazy-src")
                or ""
            )

        if tag.lower() == "a":
            href = attrs.get("href", "")

            if href:
                self.current_link = href
                self.current_text = []

    def handle_data(self, data):
        if self.current_link is not None:
            self.current_text.append(data)

    def handle_endtag(self, tag):
        if tag.lower() == "a" and self.current_link is not None:
            title = clean_text(" ".join(self.current_text))

            if title:
                self.links.append((self.current_link, title))

            self.current_link = None
            self.current_text = []


def collect_source(source):
    page = fetch_page(source["url"])
    parser = ArticleParser()
    parser.feed(page)

    description = (
        parser.meta.get("og:description")
        or parser.meta.get("description")
        or ""
    )

    image = (
        parser.meta.get("og:image")
        or parser.image
        or ""
    )

    image = urljoin(source["url"], image)

    articles = []
    seen = set()

    for raw_link, title in parser.links:
        link = urljoin(source["url"], raw_link)

        if not allowed_url(link, source["domain"]):
            continue

        parsed = urlparse(link)

        if parsed.path in ("", "/"):
            continue

        if link in seen:
            continue

        if len(title) < 15 or len(title) > 250:
            continue

        if title.lower() in (
            "بیشتر",
            "ادامه مطلب",
            "مشاهده",
            "ورود",
            "ثبت نام"
        ):
            continue

        seen.add(link)

        articles.append({
            "title": title,
            "description": clean_text(description)[:350],
            "image": image if allowed_url(image, source["domain"]) else "",
            "link": link,
            "source": source["name"],
            "source_domain": source["domain"],
            "published": "",
        })

        if len(articles) >= 100:
            break

    if not articles:
        raise ValueError("خبر قابل‌استخراج پیدا نشد")

    return articles


def choose_items(items, limit):
    selected = []
    seen = set()

    for source in SOURCES:
        source_items = items.get(source["name"], [])

        quota = round(limit * source["weight"] / 100)

        for item in source_items[:quota]:
            if item["link"] not in seen:
                selected.append(item)
                seen.add(item["link"])

    # اگر یک منبع خبر کافی نداشت، از منابع مجاز دیگر تکمیل می‌کنیم.
    for source in SOURCES:
        for item in items.get(source["name"], []):
            if len(selected) >= limit:
                break

            if item["link"] not in seen:
                selected.append(item)
                seen.add(item["link"])

    return selected[:limit]


def main():
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)

    report = []
    collected = {}

    print("شروع دریافت اخبار فوتبال ۹۹...", flush=True)

    for source in SOURCES:
        try:
            articles = collect_source(source)
            collected[source["name"]] = articles

            message = (
                f"OK: {source['name']} - "
                f"{len(articles)} خبر"
            )

        except Exception as error:
            collected[source["name"]] = []

            message = (
                f"ERROR: {source['name']} - {error}"
            )

        print(message, flush=True)
        report.append(message)
        time.sleep(2)

    all_items = choose_items(collected, 60)

    if not all_items:
        report.append("هیچ خبری دریافت نشد؛ فایل قبلی حفظ شد.")

        REPORT.write_text(
            "\n".join(report),
            encoding="utf-8"
        )

        raise SystemExit(1)

    data = {
        "updated": datetime.now(timezone.utc).isoformat(),
        "provider": "Football99 News Collector",
        "sources": [source["name"] for source in SOURCES],
        "total": len(all_items),
        "news": all_items
    }

    temporary = OUTPUT.with_suffix(".json.tmp")

    temporary.write_text(
        json.dumps(data, ensure_ascii=False, indent=2),
        encoding="utf-8"
    )

    temporary.replace(OUTPUT)

    report.append(
        f"مجموع خبرهای ذخیره‌شده: {len(all_items)}"
    )

    REPORT.write_text(
        "\n".join(report),
        encoding="utf-8"
    )

    print(report[-1], flush=True)


if __name__ == "__main__":
    main()
