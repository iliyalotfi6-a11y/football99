(() => {
    "use strict";

    const DATA_URL = "./data/player-goals.json";
    const MODAL_SELECTOR = "#f99-player-profile-modal";

    let database = null;
    let loadingPromise = null;
    let observer = null;

    const ALIASES = {
        messi: ["مسی", "لیونل مسی", "lionel messi"],
        ronaldo: ["رونالدو", "کریستیانو رونالدو", "cristiano ronaldo"],
        mbappe: ["امباپه", "کیلیان امباپه", "kylian mbappe"],
        yamal: ["یامال", "لامین یامال", "lamine yamal"],
        raphinha: ["رافینیا", "raphinha"],
        bellingham: ["بلینگام", "جود بلینگام", "jude bellingham"],
        asani: ["اسانی", "جاسیر آسانی", "jasir asani"],
        alipour: ["علیپور", "علی علیپور", "ali alipour", "ali alipoor"],
        haaland: ["هالند", "ارلینگ هالند", "erling haaland"],
        pedri: ["پدری", "pedri"],
        rodri: ["رودری", "rodrigo hernandez", "rodri"],
        vinicius: ["وینیسیوس", "وینیسیوس جونیور", "vinicius junior"],
        dembele: ["دمبله", "عثمان دمبله", "ousmane dembele"],
        olise: ["اولیسه", "مایکل اولیسه", "michael olise"],
        kane: ["هری کین", "کین", "harry kane"],
        isak: ["ایساک", "الکساندر ایساک", "alexander isak"],
        lautaro: ["لائوتارو", "لائوتارو مارتینز", "lautaro martinez"],
        odegaard: ["اودگارد", "مارتین اودگارد", "martin odegaard"],
        gyokeres: ["گیوکرش", "ویکتور گیوکرش", "viktor gyokeres"],
        adeyemi: ["ادیمی", "کریم ادیمی", "karim adeyemi"],
        gordon: ["گوردون", "آنتونی گوردون", "anthony gordon"],
        diomande: ["دیومانده", "یان دیومانده", "yan diomande"],
        alvarez: ["خولیان آلوارز", "جولیان آلوارز", "julian alvarez"],
        suarez: ["لوئیس سوارز", "لوییس سوارز", "luis suarez"],
        lewandowski: ["روبرت لواندوفسکی", "لواندوفسکی", "robert lewandowski"]
    };

    function normalize(value) {
        return String(value || "")
            .toLowerCase()
            .replace(/ي/g, "ی")
            .replace(/ك/g, "ک")
            .replace(/[أإآ]/g, "ا")
            .replace(/ة/g, "ه")
            .replace(/[\u064B-\u065F\u0670]/g, "")
            .replace(/[^a-z0-9\u0600-\u06FF]+/g, "")
            .trim();
    }

    async function loadDatabase() {
        if (database) return database;
        if (loadingPromise) return loadingPromise;

        loadingPromise = fetch(
            DATA_URL + "?v=" + Date.now(),
            { cache: "no-store" }
        )
            .then(response => {
                if (!response.ok) {
                    throw new Error("HTTP " + response.status);
                }
                return response.json();
            })
            .then(data => {
                if (!data || !Array.isArray(data.players)) {
                    throw new Error("ساختار فایل اطلاعات بازیکنان نامعتبر است.");
                }

                database = data;
                return database;
            })
            .catch(error => {
                loadingPromise = null;
                console.error("Football 99 player goals:", error);
                return null;
            });

        return loadingPromise;
    }

    function findPlayer(value) {
        if (!database || !value) return null;

        const target = normalize(value);
        if (!target) return null;

        for (const player of database.players) {
            const names = [
                player.name,
                player.api_name,
                player.key,
                ...(player.aliases || []),
                ...(ALIASES[player.key] || [])
            ];

            if (names.some(name => normalize(name) === target)) {
                return player;
            }
        }

        return null;
    }

    function getPlayerName(modal) {
        const selectors = [
            "[data-player-name]",
            ".f99-player-name",
            ".player-profile-name",
            ".f99-player-profile-name",
            "h1",
            "h2",
            "h3"
        ];

        for (const selector of selectors) {
            const element = modal.querySelector(selector);
            if (!element) continue;

            const value =
                element.getAttribute("data-player-name") ||
                element.textContent;

            if (value && value.trim()) {
                return value.trim();
            }
        }

        return "";
    }

    function createGoalsSection(player) {
        const section = document.createElement("section");

        section.className = "f99-career-goals-section";
        section.setAttribute("data-career-goals", "true");

        const title = document.createElement("div");
        title.className = "f99-career-goals-title";
        title.textContent = "گل‌های فصل ۲۰۲۶–۲۰۲۷";

        const number = document.createElement("div");
        number.className = "f99-career-goals-number";

        const description = document.createElement("div");
        description.className = "f99-career-goals-description";

        const status = player.status || "";
        const goals = player.current_season_goals;

        if (
            typeof goals === "number" &&
            Number.isFinite(goals) &&
            goals >= 0
        ) {
            number.textContent = goals.toLocaleString("fa-IR");

            if (status === "api_error") {
                description.textContent =
                    "آخرین آمار ثبت‌شده نمایش داده شده؛ دریافت اطلاعات جدید با خطا روبه‌رو شده است.";
            } else if (status === "ok") {
                description.textContent =
                    "مجموع گل‌ها در رقابت‌های رسمی باشگاهی فصل جاری.";
            } else {
                description.textContent =
                    "وضعیت اطلاعات این بازیکن نیاز به بررسی دارد.";
            }
        } else {
            number.textContent = "—";

            if (status === "no_current_season_data") {
                description.textContent =
                    "آمار این بازیکن برای فصل جاری در منبع پیدا نشد.";
            } else if (status === "needs_manual_identity_check") {
                description.textContent =
                    "هویت بازیکن در منبع اطلاعات تأیید نشده است.";
            } else {
                description.textContent =
                    "آمار گل‌های این بازیکن در حال حاضر در دسترس نیست.";
            }
        }

        const season = document.createElement("div");
        season.className = "f99-career-goals-season";
        season.textContent = "فصل ۲۰۲۶–۲۰۲۷";

        const provider = document.createElement("div");
        provider.className = "f99-career-goals-provider";
        provider.textContent = "منبع داده: API-Football";

        section.append(
            title,
            number,
            description,
            season,
            provider
        );

        return section;
    }

    function addStyles() {
        if (document.getElementById("f99-career-goals-style")) {
            return;
        }

        const style = document.createElement("style");
        style.id = "f99-career-goals-style";

        style.textContent = `
            .f99-career-goals-section {
                display: block;
                margin: 18px 0;
                padding: 18px;
                border-radius: 16px;
                background: linear-gradient(135deg, #092b52, #0756a0);
                color: #fff;
                text-align: center;
                direction: rtl;
                border: 1px solid rgba(255,255,255,.15);
                box-sizing: border-box;
                width: 100%;
            }

            .f99-career-goals-title {
                font-size: 15px;
                font-weight: 800;
                margin-bottom: 12px;
            }

            .f99-career-goals-number {
                font-size: 36px;
                font-weight: 900;
                line-height: 1.5;
                direction: rtl;
            }

            .f99-career-goals-description {
                margin-top: 9px;
                font-size: 12px;
                line-height: 1.9;
                opacity: .9;
            }

            .f99-career-goals-season {
                margin-top: 8px;
                font-size: 12px;
                font-weight: 800;
                opacity: .9;
            }

            .f99-career-goals-provider {
                margin-top: 7px;
                font-size: 10px;
                opacity: .7;
            }
        `;

        document.head.appendChild(style);
    }

    function injectGoals(modal, player) {
        if (!modal || !player) return;

        const oldSection = modal.querySelector(
            "[data-career-goals='true']"
        );

        if (oldSection) oldSection.remove();

        const section = createGoalsSection(player);

        const panel = modal.querySelector(
            ".f99-player-profile-panel"
        ) || modal;

        const facts = panel.querySelector(
            ".f99-player-profile-facts"
        );

        if (facts && facts.parentNode) {
            facts.insertAdjacentElement("afterend", section);
            return;
        }

        const firstSection = panel.querySelector("section");

        if (firstSection) {
            firstSection.insertAdjacentElement("beforebegin", section);
        } else {
            panel.appendChild(section);
        }
    }

    function injectGoalsForName(modal, name) {
        const player = findPlayer(name);

        if (player) {
            injectGoals(modal, player);
        } else {
            const oldSection = modal.querySelector(
                "[data-career-goals='true']"
            );

            if (oldSection) oldSection.remove();
        }
    }

    async function updateModal() {
        const modal = document.querySelector(MODAL_SELECTOR);
        if (!modal) return;

        const data = await loadDatabase();
        if (!data) return;

        if (
            !modal.isConnected ||
            modal.getAttribute("aria-hidden") === "true"
        ) {
            return;
        }

        injectGoalsForName(modal, getPlayerName(modal));
    }

    function startObserver() {
        if (observer || !document.body) return;

        observer = new MutationObserver(() => {
            const modal = document.querySelector(MODAL_SELECTOR);
            if (!modal) return;

            if (
                modal.getAttribute("aria-hidden") === "true" ||
                modal.style.display === "none"
            ) {
                return;
            }

            updateModal();
        });

        observer.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: [
                "class",
                "style",
                "aria-hidden"
            ]
        });
    }

    function setup() {
        addStyles();

        document.addEventListener("click", event => {
            const button = event.target.closest(
                ".f99-player-profile-open"
            );

            if (!button) return;

            const name =
                button.getAttribute("data-player-name") ||
                button.getAttribute("data-name") ||
                button.getAttribute("title") ||
                button.textContent.trim();

            loadDatabase().then(() => {
                const modal = document.querySelector(MODAL_SELECTOR);

                if (modal) {
                    injectGoalsForName(modal, name);
                }
            });
        }, true);

        startObserver();
        loadDatabase();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", setup);
    } else {
        setup();
    }
})();
