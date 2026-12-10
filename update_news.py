import json
import re
import time
import html
import urllib.request
from pathlib import Path
from datetime import datetime, timezone
from html.parser import HTMLParser
from xml.etree import ElementTree as ET
from urllib.parse import urljoin, urlparse, urldefrag

OUTPUT = Path("data/news.json")
REPORT = Path("data/news-report.txt")
LIMIT = 60
MAX_CANDIDATES_PER_SOURCE = 50

SOURCES = [
    {"name": "فوتبالی", "domain": "footballi.net", "url": "https://footballi.net/", "weight": 35, "kind": "html"},
    {"name": "فوتبال ۳۶۰", "domain": "football360.ir", "url": "https://football360.ir/", "weight": 30, "kind": "html"},
    # صفحهٔ دستهٔ فوتبال انتخاب شده تا خبرهای سایر رشته‌ها از ابتدا وارد صف نشوند.
    {"name": "اسپورت پرشین", "domain": "sportpersian.com", "url": "https://sportpersian.com/category/football", "weight": 25, "kind": "html"},
    {"name": "سرپوش", "domain": "sarpoosh.com", "url": "https://www.sarpoosh.com/", "weight": 10, "kind": "html"},
]

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "fa-IR,fa;q=0.9,en;q=0.7",
}

# فیلتر موضوعی خبرها. برای منابعی که پوشش موضوعی‌شان در صفحهٔ دسته‌بندی
# یا ساختار سایت متفاوت است، عنوان و توضیح همان مقاله بررسی می‌شود.
FOOTBALL_TITLE_TERMS = re.compile(
    r"(فوتبال|فوتبالی|لیگ برتر|لیگ قهرمانان|جام حذفی|جام جهانی|نقل.?وانتقالات|"
    r"دروازه.?بان|گلزن|گلزنی|تیم ملی فوتبال|استقلال|پرسپولیس|سپاهان|تراکتور|"
    r"فولاد|ملوان|گل.?گهر|خیبر|نساجی|بارسلونا|رئال مادرید|منچستر|لیورپول|آرسنال|"
    r"بایرن|یوونتوس|پاری.?سن.?ژرمن|اینتر|میلان|چلسی|تاتنهام|اتلتیکو|دورتموند|"
    r"فیفا|یوفا|[^\w](?:fifa|uefa|football|soccer|champions league|transfer|goalkeeper|goal|match)[^\w])", re.I
)
NON_FOOTBALL_TITLE_TERMS = re.compile(
    r"(والیبال|بسکتبال|کشتی|تنیس|فوتسال? زنان|هندبال|شنا|دوومیدانی|فرمول.?یک|"
    r"بوکس|تکواندو|جودو|وزنه.?برداری|اسکی|پینگ.?پنگ|تنیس.?روی.?میز|"
    r"volleyball|basketball|wrestling|tennis|formula.?1|boxing|handball)", re.I
)

# نشانه‌های موضوعی تکمیلی برای خبرهایی که عنوانشان به‌تنهایی نام تیم یا
# واژه «فوتبال» ندارد؛ این الگو فقط روی عنوان و خلاصه همان مقاله اجرا می‌شود.
FOOTBALL_CONTEXT_TERMS = re.compile(
    r"(فوتبال|فوتبالی|لیگ برتر|لیگ قهرمانان|جام حذفی|جام جهانی|نقل.?وانتقالات|"
    r"دروازه.?بان|گلزن|گلزنی|گل.?به.?خودی|کارت زرد|کارت قرمز|آفساید|پنالتی|"
    r"تیم ملی|استقلال|پرسپولیس|سپاهان|تراکتور|فولاد|ملوان|گل.?گهر|خیبر|نساجی|"
    r"چادرملو|ذوب.?آهن|آلومینیوم اراک|مس رفسنجان|شمس.?آذر|بارسلونا|رئال مادرید|"
    r"منچستر|لیورپول|آرسنال|بایرن|یوونتوس|پاری.?سن.?ژرمن|اینتر|میلان|چلسی|"
    r"تاتنهام|اتلتیکو|دورتموند|ناپولی|رم|فیفا|یوفا|فدراسیون فوتبال|"
    r"مهاجم|مدافع|هافبک|وینگر|سرمربی فوتبال|بازیکن فوتبال|"
    r"fifa|uefa|football|soccer|champions league|premier league|transfer|goalkeeper)", re.I
)
ENGLISH_FOOTBALL_TERMS = re.compile(
    r"\b(football|soccer|premier league|champions league|europa league|fa cup|"
    r"world cup|fifa|uefa|transfer|striker|goalkeeper|midfielder|defender|"
    r"manager|club|fc|afc|bundesliga|la liga|serie a|ligue 1|match|goal|"
    r"arsenal|chelsea|liverpool|manchester|barcelona|real madrid|bayern|"
    r"juventus|inter milan|ac milan|tottenham|newcastle|everton|aston villa)\b", re.I
)

NOISE_WORDS = re.compile(
    r"\b(remove_red_eye|visibility|comment|chat_bubble|keyboard_arrow_left|"
    r"keyboard_arrow_right|play_arrow|more_horiz|share)\b", re.I
)
COUNT_ONLY = re.compile(r"^\s*[\d۰-۹٠-٩,،+]+\s*$")


def fetch_page(url, timeout=22, attempts=3):
    """دریافت صفحه با تلاش مجدد برای خطاهای موقت شبکه و DNS."""
    last_error = None
    for attempt in range(1, attempts + 1):
        try:
            request = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(request, timeout=timeout) as response:
                content_type = response.headers.get("Content-Type", "").lower()
                if "html" not in content_type and "xml" not in content_type:
                    raise ValueError(f"محتوای دریافتی HTML نیست: {content_type or 'نامشخص'}")
                charset = response.headers.get_content_charset() or "utf-8"
                return response.read().decode(charset, errors="replace")
        except Exception as error:
            last_error = error
            if attempt < attempts:
                time.sleep(attempt * 2)
    raise last_error


def clean_text(value):
    value = html.unescape(value or "")
    value = re.sub(r"<\s*br\s*/?>", " ", value, flags=re.I)
    value = re.sub(r"<[^>]+>", " ", value)
    # شمارنده‌های کنار آیکون بازدید و دیدگاه را همراه خود آیکون حذف می‌کند.
    counter = r"[\d۰-۹٠-٩,،]*"
    value = re.sub(rf"{counter}\s*(?:remove_red_eye|visibility|comment|chat_bubble)\b\s*{counter}", " ", value, flags=re.I)
    value = NOISE_WORDS.sub(" ", value)
    value = re.sub(r"[\u200c\u200f\u202a-\u202e]", "", value)
    value = re.sub(r"\s+", " ", value)
    value = re.sub(r"\s+([،؛:,.!?؟])", r"\1", value)
    return value.strip(" \t\r\n-–|•")


def normalize_url(url, base):
    url = urljoin(base, (url or "").strip())
    url, _ = urldefrag(url)
    return url


def allowed_url(link, domain):
    try:
        parsed = urlparse(link)
        host = (parsed.hostname or "").lower()
        return parsed.scheme in ("http", "https") and (host == domain or host.endswith("." + domain))
    except Exception:
        return False


def valid_image_url(url):
    try:
        parsed = urlparse(url)
        return parsed.scheme in ("http", "https") and bool(parsed.hostname)
    except Exception:
        return False


def parse_date(value):
    value = (value or "").strip()
    if not value:
        return ""
    # مقدار ISO یا RFC را تا حد امکان به ISO استاندارد تبدیل می‌کنیم.
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc).isoformat()
    except Exception:
        pass
    try:
        from email.utils import parsedate_to_datetime
        dt = parsedate_to_datetime(value)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc).isoformat()
    except Exception:
        return ""


class PageParser(HTMLParser):
    """استخراج لینک‌ها و متادیتای صفحه بدون وابستگی به یک ساختار HTML خاص."""
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.links = []
        self.meta = {}
        self.current_anchor = None
        self.anchor_depth = 0
        self.skip_depth = 0
        self.skip_tags = {"script", "style", "noscript", "svg"}
        self.images = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        tag = tag.lower()
        if tag in self.skip_tags:
            self.skip_depth += 1
            return
        if self.skip_depth:
            return

        if tag == "meta":
            key = (attrs.get("property") or attrs.get("name") or attrs.get("itemprop") or "").lower()
            value = attrs.get("content") or ""
            if key and value and key not in self.meta:
                self.meta[key] = value.strip()

        if tag == "time":
            value = attrs.get("datetime") or attrs.get("content")
            if value and "published" not in self.meta:
                self.meta["published"] = value

        if tag == "img":
            src = (attrs.get("src") or attrs.get("data-src") or attrs.get("data-lazy-src") or
                   attrs.get("data-original") or attrs.get("srcset") or "")
            if src:
                # در srcset اولین گزینه کافی است.
                src = src.split(",")[0].strip().split(" ")[0]
                self.images.append(src)

        if tag == "a":
            href = attrs.get("href", "")
            if href:
                if self.current_anchor is not None:
                    self.anchor_depth += 1
                else:
                    self.current_anchor = {"href": href, "parts": []}
                    self.anchor_depth = 1

    def handle_data(self, data):
        if self.skip_depth:
            return
        if self.current_anchor is not None:
            self.current_anchor["parts"].append(data)

    def handle_endtag(self, tag):
        tag = tag.lower()
        if tag in self.skip_tags and self.skip_depth:
            self.skip_depth -= 1
            return
        if self.skip_depth:
            return
        if tag == "a" and self.current_anchor is not None:
            self.anchor_depth -= 1
            if self.anchor_depth <= 0:
                title = clean_text(" ".join(self.current_anchor["parts"]))
                # بعض سایت‌ها عنوان لینک را با تصویر/اسکریپت می‌سازند؛ خود لینک را هم نگه می‌داریم.
                self.links.append((self.current_anchor["href"], title))
                self.current_anchor = None
                self.anchor_depth = 0


def looks_like_article_url(link):
    parsed = urlparse(link)
    path = (parsed.path or "").lower().strip("/")
    if not path:
        return False
    first = path.split("/", 1)[0]
    blocked = {
        "live", "lives", "match", "matches", "fixture", "fixtures", "result", "results",
        "about", "contact", "search", "login", "register", "signup", "profile", "account",
        "video", "videos", "photo", "gallery", "tag", "tags", "category", "categories",
        "author", "authors", "team", "teams", "club", "clubs", "league", "leagues",
        "competition", "competitions", "page", "feed", "rss"
    }
    if first in blocked or path in {"news", "sport", "football"}:
        return False
    if re.search(r"\.(jpg|jpeg|png|gif|webp|svg|pdf|css|js|xml|json)$", path):
        return False
    if re.search(r"/(live|match|matches|about|contact|search|tag|category|author|page)(/|\.|$)", "/" + path):
        return False
    return len(path) >= 5


def looks_like_news_title(title, source_name):
    title = clean_text(title)
    if len(title) < 12 or len(title) > 220:
        return False
    if COUNT_ONLY.fullmatch(title):
        return False
    lowered = title.lower()
    if lowered in {"بیشتر", "ادامه مطلب", "مشاهده", "ورود", "ثبت نام", "ویدیو", "تماشای ویدیو"}:
        return False
    if re.search(r"(بیشتر|ادامه مطلب|مشاهده همه|ورود به سایت|ثبت.?نام)", title, re.I):
        return False
    return True


def extract_article_metadata(link, source):
    page = fetch_page(link)
    parser = PageParser()
    parser.feed(page)
    meta = parser.meta

    title = clean_text(meta.get("og:title") or meta.get("twitter:title") or meta.get("title") or "")
    description = clean_text(
        meta.get("og:description") or meta.get("twitter:description") or
        meta.get("description") or meta.get("description:summary") or ""
    )
    image = (meta.get("og:image") or meta.get("twitter:image") or meta.get("twitter:image:src") or "")
    if not image and parser.images:
        image = parser.images[0]
    image = normalize_url(image, link) if image else ""

    published = (
        meta.get("article:published_time") or meta.get("datepublished") or
        meta.get("datepublishedtime") or meta.get("publishdate") or
        meta.get("pubdate") or meta.get("published") or meta.get("date") or ""
    )
    published = parse_date(published)

    # از عنوان لینک صفحه اصلی فقط وقتی متادیتای صفحه خالی است استفاده می‌کنیم.
    return title, description[:500], image if valid_image_url(image) else "", published


def collect_rss_source(source):
    """خواندن RSS؛ عنوان، خلاصه، لینک و تاریخ از خود فید گرفته می‌شود."""
    xml_text = fetch_page(source["url"])
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError as error:
        raise ValueError(f"ساختار RSS نامعتبر است: {error}")

    articles = []
    seen_links = set()
    seen_titles = set()
    rejected = []
    for item in root.findall(".//item")[:MAX_CANDIDATES_PER_SOURCE]:
        title = clean_text(item.findtext("title", default=""))
        link = normalize_url(item.findtext("link", default=""), source["url"])
        description = clean_text(item.findtext("description", default=""))
        published = parse_date(item.findtext("pubDate", default=""))
        if not title or not link or not allowed_url(link, source["domain"]):
            continue
        if not looks_like_news_title(title, source["name"]):
            continue
        if NON_FOOTBALL_TITLE_TERMS.search(title):
            rejected.append(title[:90])
            continue
        if not ENGLISH_FOOTBALL_TERMS.search(title + " " + description):
            rejected.append(title[:90])
            continue
        title_key = re.sub(r"\W+", "", title.lower())
        if link in seen_links or title_key in seen_titles:
            continue
        seen_links.add(link)
        seen_titles.add(title_key)
        image = ""
        enclosure = item.find("enclosure")
        if enclosure is not None:
            image = enclosure.attrib.get("url", "")
        if not image:
            for child in item:
                if child.tag.lower().endswith("thumbnail"):
                    image = child.attrib.get("url", "")
                    if image:
                        break
        articles.append({
            "title": title[:220],
            "description": description[:500],
            "image": image if valid_image_url(image) else "",
            "link": link,
            "source": source["name"],
            "source_domain": source["domain"],
            "published": published,
        })
    if not articles:
        sample = " | ".join(rejected[:4])
        raise ValueError(
            f"RSS دریافت شد اما خبر فوتبالی معتبر پیدا نشد؛ "
            f"آیتم‌ها: {len(root.findall('.//item'))}؛ ردشده‌ها: {len(rejected)}؛ نمونه: {sample}"
        )
    return articles


def collect_source(source):
    if source.get("kind") == "rss":
        return collect_rss_source(source)
    page = fetch_page(source["url"])
    parser = PageParser()
    parser.feed(page)

    candidates = []
    seen = set()
    for raw_link, anchor_title in parser.links:
        link = normalize_url(raw_link, source["url"])
        if not allowed_url(link, source["domain"]):
            continue
        if not looks_like_article_url(link) or link in seen:
            continue
        # عنوان لینک صفحه اصلی ممکن است کوتاه/خالی باشد؛ عنوان واقعی را از صفحه خبر می‌خوانیم.
        seen.add(link)
        candidates.append((link, anchor_title))
        if len(candidates) >= MAX_CANDIDATES_PER_SOURCE:
            break

    articles = []
    seen_titles = set()
    fetch_errors = []
    rejected_titles = 0
    rejected_samples = []
    for link, anchor_title in candidates:
        try:
            page_title, description, image, published = extract_article_metadata(link, source)
            title = page_title or anchor_title
            if not looks_like_news_title(title, source["name"]):
                rejected_titles += 1
                if len(rejected_samples) < 5:
                    rejected_samples.append(f"عنوان نامعتبر: {title[:100]!r}")
                continue
            # اگر خود عنوان صریحاً درباره ورزش دیگری است، حتی با وجود اشاره
            # اتفاقی به فوتبال در خلاصه، آن را وارد سایت نمی‌کنیم.
            if NON_FOOTBALL_TITLE_TERMS.search(title):
                rejected_titles += 1
                if len(rejected_samples) < 5:
                    rejected_samples.append(f"ورزش غیر‌فوتبالی: {title[:100]!r}")
                continue

            if source["domain"] in {"football360.ir", "sportpersian.com"}:
                # برای این دو منبع، عنوان و خلاصهٔ همان مقاله بررسی می‌شود؛
                # اشارهٔ عمومی قالب سایت در این تصمیم دخالت ندارد.
                is_football = bool(FOOTBALL_CONTEXT_TERMS.search(f"{title} {description}"))
            else:
                is_football = bool(FOOTBALL_TITLE_TERMS.search(title))

            if not is_football:
                rejected_titles += 1
                if len(rejected_samples) < 5:
                    rejected_samples.append(f"نشانه معتبر فوتبالی پیدا نشد: {title[:100]!r}")
                continue
            key = re.sub(r"\W+", "", title.lower())
            if key in seen_titles:
                continue
            seen_titles.add(key)
            articles.append({
                "title": title[:220],
                "description": description,
                "image": image,
                "link": link,
                "source": source["name"],
                "source_domain": source["domain"],
                "published": published,
            })
        except Exception as error:
            if len(fetch_errors) < 4:
                fetch_errors.append(f"{type(error).__name__}: {str(error)[:140]}")
        time.sleep(0.2)

    if not articles:
        details = (
            f"لینک‌های کاندید: {len(candidates)}؛ "
            f"عنوان‌های ردشده: {rejected_titles}؛ "
            f"خطاهای دریافت صفحه: {len(fetch_errors)}"
        )
        if fetch_errors:
            details += "؛ نمونه خطا: " + " | ".join(fetch_errors[:2])
        if rejected_samples:
            details += "؛ نمونه عنوان‌های ردشده: " + " | ".join(rejected_samples)
        raise ValueError("خبر معتبر پیدا نشد؛ " + details)
    return articles


def choose_items(items, limit):
    selected = []
    seen_links = set()
    seen_titles = set()

    for source in SOURCES:
        source_items = items.get(source["name"], [])
        quota = max(1, round(limit * source["weight"] / 100)) if source["weight"] else 0
        added = 0
        for item in source_items:
            title_key = re.sub(r"\W+", "", item["title"].lower())
            if item["link"] in seen_links or title_key in seen_titles:
                continue
            selected.append(item)
            seen_links.add(item["link"])
            seen_titles.add(title_key)
            added += 1
            if added >= quota:
                break

    # اگر سهمیه منابع کامل نشد، از خبرهای معتبر باقی‌مانده تکمیل می‌شود.
    for source in SOURCES:
        for item in items.get(source["name"], []):
            if len(selected) >= limit:
                break
            title_key = re.sub(r"\W+", "", item["title"].lower())
            if item["link"] in seen_links or title_key in seen_titles:
                continue
            selected.append(item)
            seen_links.add(item["link"])
            seen_titles.add(title_key)
        if len(selected) >= limit:
            break

    # خبرهای دارای تاریخ جدیدتر جلوتر نمایش داده می‌شوند؛ تاریخ خالی انتهای فهرست می‌ماند.
    selected.sort(key=lambda item: item.get("published") or "", reverse=True)
    return selected[:limit]


def write_report(lines):
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text("\n".join(lines) + "\n", encoding="utf-8")


def main():
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    report = []
    collected = {}
    print("شروع دریافت اخبار فوتبال ۹۹...", flush=True)

    for source in SOURCES:
        try:
            articles = collect_source(source)
            collected[source["name"]] = articles
            message = f"OK: {source['name']} - {len(articles)} خبر معتبر"
        except Exception as error:
            collected[source["name"]] = []
            message = f"ERROR: {source['name']} - {type(error).__name__}: {error}"
        print(message, flush=True)
        report.append(message)
        time.sleep(1)

    all_items = choose_items(collected, LIMIT)

    if not all_items:
        report.append("هیچ خبر معتبری دریافت نشد؛ فایل قبلی حفظ شد.")
        write_report(report)
        raise SystemExit(1)



    data = {
        "updated": datetime.now(timezone.utc).isoformat(),
        "provider": "Football99 News Collector",
        "sources": [source["name"] for source in SOURCES],
        "total": len(all_items),
        "news": all_items,
    }

    temporary = OUTPUT.with_suffix(OUTPUT.suffix + ".tmp")
    temporary.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    temporary.replace(OUTPUT)

    report.append(f"مجموع خبرهای ذخیره‌شده: {len(all_items)} از {LIMIT}")
    write_report(report)
    print(report[-1], flush=True)


if __name__ == "__main__":
    main()
