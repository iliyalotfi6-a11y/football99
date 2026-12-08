/* Football 99 - Local Team Profiles */
(() => {
  "use strict";

  const DATA_URL = "./data/teams.json";
  const $ = id => document.getElementById(id);

  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[c]);

  const normalize = value => String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]/g, "");

  const persianNames = {
    arsenal: "آرسنال",
    manchestercity: "منچسترسیتی",
    manchesterunited: "منچستریونایتد",
    liverpool: "لیورپول",
    chelsea: "چلسی",
    tottenhamhotspur: "تاتنهام",
    astonvilla: "استون ویلا",
    newcastleunited: "نیوکاسل",
    everton: "اورتون",
    fulham: "فولام",
    brentford: "برنتفورد",
    sunderland: "ساندرلند",
    crystalpalace: "کریستال پالاس",
    nottinghamforest: "ناتینگهام فارست",
    brightonhovealbion: "برایتون",
    leedsunited: "لیدز یونایتد",

    fcbarcelona: "بارسلونا",
    barcelona: "بارسلونا",
    realmadrid: "رئال مادرید",
    atleticomadrid: "اتلتیکو مادرید",
    realbetis: "رئال بتیس",
    sevillafc: "سویا",
    realsociedad: "رئال سوسیداد",
    villarrealcf: "ویارئال",
    athleticclub: "اتلتیک بیلبائو",
    valenciacf: "والنسیا",

    borussiadortmund: "بروسیا دورتموند",
    fcbayernmunich: "بایرن مونیخ",
    bayer04leverkusen: "بایر لورکوزن",
    scfreiburg: "فرایبورگ",
    rbleipzig: "لایپزیگ",
    eintrachtfrankfurt: "آینتراخت فرانکفورت",
    vfbstuttgart: "اشتوتگارت",

    lazio: "لاتزیو",
    asroma: "رم",
    intermilan: "اینتر",
    acmilan: "آ.ث. میلان",
    juventus: "یوونتوس",
    napoli: "ناپولی",
    atalanta: "آتالانتا",
    fiorentina: "فیورنتینا",
    bologna: "بولونیا",

    parissaintgermain: "پاری سن ژرمن",
    marseille: "مارسی",
    monaco: "موناکو",
    lyon: "لیون",
    lille: "لیل",
    nice: "نیس",
    lens: "لانس",

    sepahan: "سپاهان",
    persepolis: "پرسپولیس",
    esteghlaltehran: "استقلال",
    esteghlal: "استقلال",
    fooladkhozestan: "فولاد خوزستان",
    tractorsc: "تراکتور",
    tractor: "تراکتور",
    aluminiumarakfc: "آلومینیوم اراک",
    fajrsepasi: "فجر سپاسی",
    golgoharfc: "گل گهر",
    chadormalusc: "چادرملو",
    "kheybar khorramabad": "خیبر خرم‌آباد",
    zobahan: "ذوب آهن",
    nassajimazandaran: "نساجی مازندران",
    paykan: "پیکان",
    malavan: "ملوان"
  };

  let database = null;
  let loading = null;

  function faName(name) {
    return persianNames[normalize(name)] || name || "نامشخص";
  }

  function addStyles() {
    if ($("f99-profile-style")) return;

    const style = document.createElement("style");
    style.id = "f99-profile-style";

    style.textContent = `
      #f99-team-profile {
        margin-top: 20px;
        padding: 18px;
        border: 1px solid #294463;
        border-radius: 18px;
        background: #10233d;
        color: #f4f8ff;
      }

      #f99-team-profile h2,
      #f99-team-profile h3 {
        color: #f4f8ff;
      }

      .f99-prof-head {
        padding: 20px;
        border-radius: 15px;
        background: linear-gradient(135deg,#073b78,#1265a8);
        margin-bottom: 15px;
      }

      .f99-prof-head h2 {
        margin: 0;
        font-size: 25px;
      }

      .f99-prof-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit,minmax(190px,1fr));
        gap: 12px;
        margin: 15px 0;
      }

      .f99-prof-box {
        background: #142c4b;
        border: 1px solid #294463;
        border-radius: 12px;
        padding: 13px;
        margin-bottom: 9px;
      }

      .f99-prof-box b {
        color: #42c7ff;
      }

      .f99-prof-muted {
        color: #a9bad0;
        font-size: 13px;
      }

      .f99-prof-players {
        display: grid;
        grid-template-columns: repeat(auto-fit,minmax(190px,1fr));
        gap: 9px;
      }

      .f99-prof-player {
        background: #142c4b;
        border: 1px solid #294463;
        border-radius: 11px;
        padding: 12px;
      }

      .f99-prof-player b {
        display: block;
        margin-bottom: 5px;
      }

      .f99-prof-section {
        margin-top: 24px;
      }

      .f99-prof-error {
        padding: 14px;
        border: 1px solid #805050;
        background: #3a2020;
        border-radius: 12px;
        color: #ffe0e0;
      }

      .f99-prof-success {
        color: #42c7ff;
        font-size: 13px;
      }

      .f99-team-profile-link {
        border: none;
        background: transparent;
        color: #42c7ff;
        font: inherit;
        font-weight: bold;
        cursor: pointer;
        padding: 3px;
      }

      .f99-team-profile-link:hover {
        color: #ffca62;
      }
    `;

    document.head.appendChild(style);
  }

  async function loadDatabase() {
    if (database) return database;
    if (loading) return loading;

    loading = fetch(DATA_URL, {
      cache: "no-store"
    })
      .then(response => {
        if (!response.ok) {
          throw new Error("فایل teams.json پیدا نشد.");
        }

        return response.json();
      })
      .then(data => {
        if (!data || !Array.isArray(data.leagues)) {
          throw new Error("ساختار فایل teams.json معتبر نیست.");
        }

        if (!data.profiles || typeof data.profiles !== "object") {
          throw new Error("بخش profiles در فایل وجود ندارد.");
        }

        database = data;
        return database;
      })
      .finally(() => {
        loading = null;
      });

    return loading;
  }

  function findProfile(slug, teamName) {
    if (!database) return null;

    const profiles = database.profiles || {};
    const key = normalize(teamName);
    const leagueProfiles = profiles[slug];

    if (leagueProfiles && typeof leagueProfiles === "object") {
      if (leagueProfiles[key]) {
        return leagueProfiles[key];
      }

      for (const [name, profile] of Object.entries(leagueProfiles)) {
        if (normalize(name) === key) {
          return profile;
        }
      }
    }

    return null;
  }

  function showValue(value) {
    if (value === undefined || value === null || value === "") {
      return "اطلاعات موجود نیست";
    }

    return esc(value);
  }

  function stadiumInfo(profile) {
    const stadium = profile?.stadium;

    if (!stadium) {
      return "اطلاعات موجود نیست";
    }

    if (typeof stadium === "string") {
      return esc(stadium);
    }

    if (typeof stadium === "object") {
      return esc(stadium.name || "اطلاعات موجود نیست");
    }

    return "اطلاعات موجود نیست";
  }

  function capacityInfo(profile) {
    const stadium = profile?.stadium;

    const capacity =
      profile?.capacity ??
      (
        stadium && typeof stadium === "object"
          ? stadium.capacity
          : null
      );

    return showValue(capacity);
  }

  function renderPlayers(players) {
    if (!Array.isArray(players) || players.length === 0) {
      return `
        <div class="f99-prof-box f99-prof-muted">
          فهرست بازیکنان هنوز ثبت نشده است.
        </div>
      `;
    }

    return `
      <div class="f99-prof-players">
        ${players.map(player => {
          const name = typeof player === "string"
            ? player
            : player?.name || player?.fullName || "نامشخص";

          const position = typeof player === "object"
            ? player?.position || player?.role || "ثبت نشده"
            : "ثبت نشده";

          const number = typeof player === "object"
            ? player?.number ?? player?.jersey ?? "—"
            : "—";

          return `
            <div class="f99-prof-player">
              <b>${esc(number)} · ${esc(name)}</b>
              <div class="f99-prof-muted">${esc(position)}</div>
            </div>
          `;
        }).join("")}
      </div>
    `;
  }

  function renderHonours(honours) {
    if (!Array.isArray(honours) || honours.length === 0) {
      return `
        <div class="f99-prof-box f99-prof-muted">
          افتخارات هنوز ثبت نشده‌اند.
        </div>
      `;
    }

    return honours.map(item => `
      <div class="f99-prof-box">
        🏆 ${esc(
          typeof item === "string"
            ? item
            : item?.name || "افتخار"
        )}
      </div>
    `).join("");
  }

  function renderMatches(items) {
    if (!Array.isArray(items) || items.length === 0) {
      return `
        <div class="f99-prof-box f99-prof-muted">
          اطلاعات مسابقات موجود نیست.
        </div>
      `;
    }

    return items.map(match => {
      const home = match?.home || match?.homeTeam || "نامشخص";
      const away = match?.away || match?.awayTeam || "نامشخص";
      const score = match?.score || "—";
      const date = match?.date || "تاریخ نامشخص";

      return `
        <div class="f99-prof-box">
          <strong>
            ${esc(faName(home))}
            <span style="color:#42c7ff">${esc(score)}</span>
            ${esc(faName(away))}
          </strong>

          <div class="f99-prof-muted">
            ${esc(date)}
          </div>

          ${
            match?.competition
              ? `<div class="f99-prof-muted">${esc(match.competition)}</div>`
              : ""
          }
        </div>
      `;
    }).join("");
  }

  function renderProfile(name, profile) {
    const founded = profile?.founded ?? profile?.foundedYear;
    const city = profile?.city;
    const country = profile?.country;

    const recent = Array.isArray(profile?.recentMatches)
      ? profile.recentMatches
      : [];

    const upcoming = Array.isArray(profile?.upcomingMatches)
      ? profile.upcomingMatches
      : [];

    return `
      <div class="f99-prof-head">
        <h2>${esc(profile?.name || faName(name))}</h2>

        <div class="f99-prof-muted">
          ${showValue(city)}
          ${country ? " · " + esc(country) : ""}
        </div>
      </div>

      <div class="f99-prof-grid">

        <div class="f99-prof-box">
          <b>سال تأسیس</b>
          <div>${showValue(founded)}</div>
        </div>

        <div class="f99-prof-box">
          <b>ورزشگاه</b>
          <div>${stadiumInfo(profile)}</div>
        </div>

        <div class="f99-prof-box">
          <b>ظرفیت ورزشگاه</b>
          <div>${capacityInfo(profile)}</div>
        </div>

        <div class="f99-prof-box">
          <b>شهر</b>
          <div>${showValue(city)}</div>
        </div>

      </div>

      <section class="f99-prof-section">
        <h3>⚽ بازیکنان باشگاه</h3>
        ${renderPlayers(profile?.players)}
      </section>

      <section class="f99-prof-section">
        <h3>🏆 افتخارات باشگاه</h3>
        ${renderHonours(profile?.honours || profile?.trophies)}
      </section>

      <div class="f99-prof-grid f99-prof-section">

        <section>
          <h3>📋 سه مسابقه اخیر</h3>
          ${renderMatches(recent.slice(-3).reverse())}
        </section>

        <section>
          <h3>📅 دو مسابقه آینده</h3>
          ${renderMatches(upcoming.slice(0, 2))}
        </section>

      </div>

      <div class="f99-prof-success">
        اطلاعات از پایگاه داده داخلی Football 99 خوانده شده است.
      </div>
    `;
  }

  async function openProfile(name, slug) {
    const panel = $("f99-team-profile");
    const output = $("f99-profile-content");

    if (!panel || !output) return;

    panel.classList.remove("hidden");

    output.innerHTML = `
      <p class="f99-prof-muted">
        در حال خواندن اطلاعات باشگاه از پایگاه داده داخلی...
      </p>
    `;

    panel.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

    try {
      await loadDatabase();

      const league = database.leagues.find(item =>
        item.slug === slug
      );

      if (!league) {
        throw new Error("لیگ موردنظر در پایگاه داده پیدا نشد.");
      }

      const officialName = league.teams.find(team =>
        normalize(team) === normalize(name)
      );

      if (!officialName) {
        throw new Error("تیم در فهرست این لیگ ثبت نشده است.");
      }

      const profile = findProfile(slug, officialName);

      if (!profile) {
        output.innerHTML = `
          <div class="f99-prof-box">
            <h3>${esc(faName(officialName))}</h3>

            <p class="f99-prof-muted">
              پروفایل این باشگاه هنوز در پایگاه داده ثبت نشده است.
            </p>
          </div>
        `;
        return;
      }

      output.innerHTML = renderProfile(officialName, profile);

    } catch (error) {
      console.error("Football 99 profile error:", error);

      output.innerHTML = `
        <div class="f99-prof-error">
          خطا در خواندن اطلاعات داخلی:
          ${esc(error.message || "خطای نامشخص")}
        </div>
      `;
    }
  }

  function init() {
    addStyles();

    document.addEventListener("click", event => {
      const button = event.target.closest(
        '[data-team-profile="1"]'
      );

      if (!button) return;

      openProfile(
        button.dataset.teamName,
        button.dataset.teamLeague
      );
    });

    $("f99-profile-close")?.addEventListener("click", () => {
      $("f99-team-profile")?.classList.add("hidden");
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, {
      once: true
    });
  } else {
    init();
  }

})();
