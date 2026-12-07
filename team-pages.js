/* Football 99 - Team Pages */
(() => {
  "use strict";

  const API_BASE = "https://sportscore.com";
  const CACHE_TTL = 60 * 1000;

  const SEARCH_CACHE = new Map();
  const TEAM_MATCH_CACHE = new Map();

  let teamDatabase = null;
  let previousPageId = "teams";
  let activeRequestId = 0;

  const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));

  const normalize = value => String(value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, " ")
    .trim();

  function formatTime(value) {
    if (!value) return "زمان نامشخص";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "زمان نامشخص";
    }

    return date.toLocaleString("fa-IR", {
      dateStyle: "medium",
      timeStyle: "short"
    });
  }

  function getMatchDate(match) {
    const value =
      match?.time ||
      match?.date ||
      match?.start_time ||
      match?.kickoff ||
      match?.startTime;

    if (!value) return null;

    const date = new Date(value);

    return Number.isNaN(date.getTime()) ? null : date;
  }

  function getTeamNames(match) {
    const home =
      match?.home?.name ||
      match?.home_team?.name ||
      match?.home_name ||
      (typeof match?.home === "string" ? match.home : "");

    const away =
      match?.away?.name ||
      match?.away_team?.name ||
      match?.away_name ||
      (typeof match?.away === "string" ? match.away : "");

    return [home, away].filter(Boolean).map(String);
  }

  function getMatchStatus(match) {
    const raw = normalize([
      match?.status,
      match?.state,
      match?.status_text
    ].filter(Boolean).join(" "));

    if (match?.is_live === true || match?.live === true) {
      return "زنده";
    }

    if (match?.finished === true) {
      return "پایان‌یافته";
    }

    if (match?.started === false) {
      return "شروع‌نشده";
    }

    if ([
      "live",
      "in progress",
      "playing",
      "1st half",
      "2nd half",
      "half time",
      "halftime"
    ].some(x => raw.includes(x))) {
      return "زنده";
    }

    if ([
      "finished",
      "complete",
      "completed",
      "full time",
      "ft",
      "ended"
    ].some(x => raw.includes(x))) {
      return "پایان‌یافته";
    }

    if ([
      "upcoming",
      "scheduled",
      "not started",
      "fixture",
      "pending"
    ].some(x => raw.includes(x))) {
      return "شروع‌نشده";
    }

    return "نامشخص";
  }

  function getScore(match) {
    const home =
      match?.home_score ??
      match?.home?.score ??
      match?.home_team?.score;

    const away =
      match?.away_score ??
      match?.away?.score ??
      match?.away_team?.score;

    const valid = value =>
      value !== null &&
      value !== undefined &&
      value !== "" &&
      Number.isFinite(Number(value));

    return valid(home) && valid(away)
      ? `${esc(home)} - ${esc(away)}`
      : null;
  }

  async function fetchJson(url) {
    const response = await fetch(url, {
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error(`خطای سرویس: ${response.status}`);
    }

    return response.json();
  }

  // بانک اطلاعاتی تیم‌ها
  async function loadTeamDatabase() {
    try {
      const response = await fetch("./data/teams.json", {
        cache: "no-store"
      });

      if (!response.ok) {
        throw new Error("فایل teams.json پیدا نشد.");
      }

      const data = await response.json();

      if (!data || !Array.isArray(data.leagues)) {
        throw new Error("ساختار فایل تیم‌ها معتبر نیست.");
      }

      teamDatabase = data;

      console.info("Football 99: بانک تیم‌ها بارگذاری شد.");

      return true;

    } catch (error) {
      console.error("Team database:", error);
      teamDatabase = null;
      return false;
    }
  }

  // پیدا کردن لیگ
  function findTeamLeague(teamName, preferredLeagueName = "") {
    const leagues = teamDatabase?.leagues || [];
    const target = normalize(teamName);

    const preferred = leagues.find(league =>
      normalize(league.name) === normalize(preferredLeagueName)
    );

    if (
      preferred &&
      preferred.teams?.some(name => normalize(name) === target)
    ) {
      return preferred;
    }

    return leagues.find(league =>
      league.teams?.some(name => normalize(name) === target)
    ) || null;
  }

  // اطلاعات اختصاصی تیم
  function getTeamProfileData(teamName) {
    const profiles = teamDatabase?.profiles || {};

    const key = Object.keys(profiles).find(name =>
      normalize(name) === normalize(teamName)
    );

    return key ? profiles[key] : {};
  }

  // طراحی صفحه
  const style = document.createElement("style");

  style.textContent = `
    #teamProfile {
      display: none;
      max-width: 1120px;
      margin: 20px auto;
      padding: 16px;
    }

    #teamProfile.active {
      display: block;
    }

    .team-profile-hero {
      background: linear-gradient(135deg,#07509a,#10233d);
      border: 1px solid #294463;
      border-radius: 20px;
      padding: 25px;
      margin-bottom: 20px;
    }

    .team-profile-hero h1 {
      margin: 8px 0;
      font-size: 30px;
      color: #42c7ff;
    }

    .team-profile-section {
      background: #10233d;
      border: 1px solid #294463;
      border-radius: 16px;
      padding: 17px;
      margin-bottom: 16px;
    }

    .team-profile-section h2 {
      color: #42c7ff;
      margin-top: 0;
    }

    .team-profile-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit,minmax(220px,1fr));
      gap: 12px;
    }

    .team-profile-match,
    .team-profile-info>div,
    .team-profile-player,
    .team-profile-honor {
      background: #142c4b;
      border: 1px solid #294463;
      border-radius: 12px;
      padding: 13px;
    }

    .team-profile-match {
      text-align: center;
    }

    .team-profile-match strong {
      display: block;
      margin-bottom: 8px;
    }

    .team-profile-muted {
      color: #a9bad0;
      font-size: 13px;
    }

    .team-profile-back {
      background: #1687ff;
      color: white;
      border: 0;
      border-radius: 10px;
      padding: 10px 18px;
      cursor: pointer;
      margin-bottom: 15px;
      font: inherit;
    }

    .team-profile-info {
      display: grid;
      grid-template-columns: repeat(auto-fit,minmax(180px,1fr));
      gap: 12px;
    }

    .team-profile-player strong {
      display: block;
      color: #42c7ff;
    }

    .team-profile-back:hover {
      background: #0872dc;
    }

    @media(max-width:600px) {
      .team-profile-hero h1 {
        font-size: 24px;
      }
    }
  `;

  document.head.appendChild(style);

  // ایجاد صفحه پروفایل
  const profile = document.createElement("section");
  profile.id = "teamProfile";

  function createProfilePage() {
    const main = document.querySelector("main");

    if (!main) {
      console.error("عنصر main پیدا نشد.");
      return false;
    }

    if (!document.getElementById("teamProfile")) {
      main.appendChild(profile);
    }

    return true;
  }

  // اطلاعات باشگاه
  function renderTeamInfo(teamName, leagueName, data) {
    const fields = [
      ["کشور", data.country],
      ["سال تأسیس", data.founded],
      ["ورزشگاه", data.stadium],
      ["سرمربی", data.coach]
    ];

    return `
      <div class="team-profile-info">

        <div>
          <strong>نام تیم</strong>
          <p>${esc(teamName)}</p>
        </div>

        <div>
          <strong>رقابت</strong>
          <p>${esc(leagueName)}</p>
        </div>

        ${fields
          .filter(([, value]) =>
            value !== undefined &&
            value !== null &&
            value !== ""
          )
          .map(([label, value]) => `
            <div>
              <strong>${esc(label)}</strong>
              <p>${esc(value)}</p>
            </div>
          `).join("")}

      </div>
    `;
  }

  // بازیکنان
  function renderPlayers(players) {
    if (!Array.isArray(players) || !players.length) {
      return `
        <p class="team-profile-muted">
          اطلاعات بازیکنان هنوز ثبت نشده است.
        </p>
      `;
    }

    return `
      <div class="team-profile-grid">
        ${players.map(player => {
          const name = typeof player === "string"
            ? player
            : player?.name || "نامشخص";

          const position = typeof player === "string"
            ? "پست نامشخص"
            : player?.position || "پست نامشخص";

          return `
            <div class="team-profile-player">
              <strong>${esc(name)}</strong>
              <span class="team-profile-muted">
                ${esc(position)}
              </span>
            </div>
          `;
        }).join("")}
      </div>
    `;
  }

  // افتخارات
  function renderHonors(honors) {
    if (!Array.isArray(honors) || !honors.length) {
      return `
        <p class="team-profile-muted">
          افتخارات این باشگاه هنوز ثبت نشده است.
        </p>
      `;
    }

    return `
      <div class="team-profile-grid">
        ${honors.map(honor => `
          <div class="team-profile-honor">
            🏆 ${esc(
              typeof honor === "string"
                ? honor
                : honor?.name || "افتخار"
            )}
          </div>
        `).join("")}
      </div>
    `;
  }

  // بازگشت
  function restorePreviousPage() {
    profile.classList.remove("active");
    activeRequestId++;

    const target = document.getElementById(previousPageId);

    document.querySelectorAll(".page").forEach(page => {
      page.classList.add("hidden");
    });

    if (target?.classList.contains("page")) {
      target.classList.remove("hidden");
    } else {
      document.getElementById("teams")?.classList.remove("hidden");
      previousPageId = "teams";
    }

    document.querySelectorAll("nav button[data-page]").forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.page === previousPageId
      );
    });

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  }

  // نمایش پروفایل
  function showProfile(teamName, preferredLeagueName = "") {
    if (!teamName) return;

    const requestId = ++activeRequestId;

    const visiblePage = document.querySelector(".page:not(.hidden)");

    if (visiblePage) {
      previousPageId = visiblePage.id;
    }

    document.querySelectorAll(".page").forEach(page => {
      page.classList.add("hidden");
    });

    document.querySelectorAll("nav button[data-page]").forEach(button => {
      button.classList.remove("active");
    });

    const league = findTeamLeague(teamName, preferredLeagueName);

    const leagueName =
      league?.name || preferredLeagueName || "نامشخص";

    const data = getTeamProfileData(teamName);

    profile.innerHTML = `
      <button class="team-profile-back" id="teamProfileBack" type="button">
        ← بازگشت
      </button>

      <div class="team-profile-hero">
        <span class="pill">${esc(leagueName)}</span>
        <h1>${esc(teamName)}</h1>
        <p>صفحه اختصاصی باشگاه در فوتبال ۹۹</p>
      </div>

      <div class="team-profile-section">
        <h2>⚽ اطلاعات باشگاه</h2>
        ${renderTeamInfo(teamName, leagueName, data)}
      </div>

      <div class="team-profile-section">
        <h2>📅 سه بازی قبلی</h2>
        <div id="teamPrevious" class="team-profile-grid">
          <p>در حال دریافت مسابقات...</p>
        </div>
      </div>

      <div class="team-profile-section">
        <h2>🔜 دو بازی آینده</h2>
        <div id="teamUpcoming" class="team-profile-grid">
          <p>در حال دریافت مسابقات...</p>
        </div>
      </div>

      <div class="team-profile-section">
        <h2>👥 بازیکنان و پست‌ها</h2>
        ${renderPlayers(data.players)}
      </div>

      <div class="team-profile-section">
        <h2>🏆 افتخارات باشگاه</h2>
        ${renderHonors(data.honors)}
      </div>
    `;

    profile.classList.add("active");

    document.getElementById("teamProfileBack")
      .addEventListener("click", restorePreviousPage);

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });

    loadTeamMatches(teamName, requestId);
  }

  // استخراج آبجکت‌های پاسخ API
  function collectObjects(value, output = [], seen = new Set()) {
    if (!value || typeof value !== "object" || seen.has(value)) {
      return output;
    }

    seen.add(value);

    if (Array.isArray(value)) {
      value.forEach(item => collectObjects(item, output, seen));
    } else {
      output.push(value);

      Object.values(value).forEach(item => {
        collectObjects(item, output, seen);
      });
    }

    return output;
  }

  // استخراج مسابقات
  function extractArray(payload) {
    if (Array.isArray(payload)) return payload;

    const objects = collectObjects(payload);

    for (const key of [
      "matches",
      "fixtures",
      "events",
      "results",
      "items"
    ]) {
      for (const object of objects) {
        if (Array.isArray(object[key])) {
          return object[key];
        }
      }
    }

    return [];
  }

  // تشخیص شباهت نام تیم‌ها
  function teamNameSimilarity(a, b) {
    const left = normalize(a);
    const right = normalize(b);

    if (!left || !right) return 0;
    if (left === right) return 1;

    const leftWords = new Set(left.split(" ").filter(Boolean));
    const rightWords = new Set(right.split(" ").filter(Boolean));

    const common = [...leftWords].filter(word =>
      rightWords.has(word)
    ).length;

    return common / Math.max(leftWords.size, rightWords.size);
  }

  // جست‌وجوی تیم در SportScore
  async function findApiTeam(teamName) {
    const key = normalize(teamName);

    const cached = SEARCH_CACHE.get(key);

    if (cached && Date.now() - cached.time < CACHE_TTL) {
      return cached.team;
    }

    const url =
      `${API_BASE}/api/v1/search/?q=${encodeURIComponent(teamName)}&sport=football&limit=20`;

    const payload = await fetchJson(url);

    const candidates = collectObjects(payload).filter(item =>
      typeof item.name === "string" &&
      typeof item.slug === "string"
    );

    const exact = candidates.find(item =>
      normalize(item.name) === key
    );

    let selected = exact || null;

    if (!selected) {
      const ranked = candidates
        .map(item => ({
          item,
          score: teamNameSimilarity(teamName, item.name)
        }))
        .filter(entry => entry.score >= 0.8)
        .sort((a, b) => b.score - a.score);

      if (
        ranked.length &&
        (
          ranked.length === 1 ||
          ranked[0].score > ranked[1].score
        )
      ) {
        selected = ranked[0].item;
      }
    }

    const team = selected
      ? {
          slug: selected.slug,
          name: selected.name
        }
      : null;

    SEARCH_CACHE.set(key, {
      team,
      time: Date.now()
    });

    return team;
  }

  // دریافت مسابقات تیم
  async function getTeamFixtures(teamName) {
    const key = normalize(teamName);

    const cached = TEAM_MATCH_CACHE.get(key);

    if (cached && Date.now() - cached.time < CACHE_TTL) {
      return cached;
    }

    let matches = [];
    let apiTeamName = teamName;

    try {
      const apiTeam = await findApiTeam(teamName);

      if (apiTeam) {
        apiTeamName = apiTeam.name;

        const url =
          `${API_BASE}/api/widget/team/?sport=football&slug=${encodeURIComponent(apiTeam.slug)}&limit=30`;

        matches = extractArray(await fetchJson(url));
      }

    } catch (error) {
      console.warn("Team API:", error);
    }

    const hasRelevantMatch = list => list.some(match =>
      getTeamNames(match).some(name =>
        normalize(name) === normalize(teamName) ||
        normalize(name) === normalize(apiTeamName)
      )
    );

    if (!matches.length || !hasRelevantMatch(matches)) {
      try {
        const payload = await fetchJson(
          `${API_BASE}/api/widget/matches/?sport=football&limit=50`
        );

        const generalMatches = extractArray(payload);

        if (hasRelevantMatch(generalMatches)) {
          matches = generalMatches;
        }

      } catch (error) {
        if (!matches.length) throw error;
      }
    }

    const result = {
      matches,
      apiTeamName,
      time: Date.now()
    };

    TEAM_MATCH_CACHE.set(key, result);

    return result;
  }

  // کارت مسابقه
  function renderMatch(match) {
    const names = getTeamNames(match);
    const status = getMatchStatus(match);
    const score = getScore(match);

    let result = "در انتظار شروع";

    if (status === "زنده" || status === "پایان‌یافته") {
      result = score || "نتیجه ثبت نشده";
    } else if (status === "نامشخص" && score) {
      result = score;
    }

    return `
      <article class="team-profile-match">

        <strong>${esc(names[0] || "میزبان")}</strong>

        <div class="match-score">${result}</div>

        <strong>${esc(names[1] || "میهمان")}</strong>

        <div class="team-profile-muted">
          ${esc(formatTime(getMatchDate(match)))}
        </div>

        <div class="team-profile-muted">
          ${esc(status)}
        </div>

      </article>
    `;
  }

  // بارگذاری بازی‌ها
  async function loadTeamMatches(teamName, requestId) {
    const previous = document.getElementById("teamPrevious");
    const upcoming = document.getElementById("teamUpcoming");

    if (!previous || !upcoming) return;

    try {
      const fixtureData = await getTeamFixtures(teamName);

      if (
        requestId !== activeRequestId ||
        !profile.classList.contains("active")
      ) {
        return;
      }

      const acceptedNames = new Set([
        normalize(teamName),
        normalize(fixtureData.apiTeamName)
      ]);

      const teamMatches = fixtureData.matches.filter(match =>
        getTeamNames(match).some(name =>
          acceptedNames.has(normalize(name))
        )
      );

      const now = Date.now();

      const dated = teamMatches
        .map(match => ({
          match,
          date: getMatchDate(match)
        }))
        .filter(item => item.date);

      const past = dated
        .filter(item => item.date.getTime() < now)
        .sort((a, b) => b.date - a.date)
        .slice(0, 3);

      const future = dated
        .filter(item => item.date.getTime() >= now)
        .sort((a, b) => a.date - b.date)
        .slice(0, 2);

      previous.innerHTML = past.length
        ? past.map(item => renderMatch(item.match)).join("")
        : `
          <p class="team-profile-muted">
            بازی قبلی در داده‌های فعلی سرویس پیدا نشد.
          </p>
        `;

      upcoming.innerHTML = future.length
        ? future.map(item => renderMatch(item.match)).join("")
        : `
          <p class="team-profile-muted">
            بازی آینده در داده‌های فعلی سرویس پیدا نشد.
          </p>
        `;

    } catch (error) {
      console.error("Team matches:", error);

      if (requestId !== activeRequestId) return;

      previous.innerHTML = `
        <p class="team-profile-muted">
          دریافت بازی‌های قبلی موفق نبود.
        </p>
      `;

      upcoming.innerHTML = `
        <p class="team-profile-muted">
          دریافت بازی‌های آینده موفق نبود.
        </p>
      `;
    }
  }

  // نام لیگ انتخاب‌شده
  function getSelectedLeagueName(selectId) {
    const select = document.getElementById(selectId);

    const index = Number(select?.value);

    if (!Number.isInteger(index)) return "";

    return teamDatabase?.leagues?.[index]?.name || "";
  }

  // کلیک روی تیم‌ها
  function connectTeamClicks() {
    const teamList = document.getElementById("teamList");
    const standingsBody = document.getElementById("standingsBody");

    if (teamList && !teamList.dataset.profileClickBound) {
      teamList.dataset.profileClickBound = "true";

      teamList.addEventListener("click", event => {
        const team = event.target.closest(".team");

        if (!team || !teamList.contains(team)) return;

        showProfile(
          team.textContent.trim(),
          getSelectedLeagueName("teamLeagueSelect")
        );
      });
    }

    if (standingsBody && !standingsBody.dataset.profileClickBound) {
      standingsBody.dataset.profileClickBound = "true";

      standingsBody.addEventListener("click", event => {
        const cell = event.target.closest("td");

        if (
          !cell ||
          !standingsBody.contains(cell) ||
          cell.cellIndex !== 1
        ) {
          return;
        }

        const teamName = cell
          .querySelector(".team-cell span")
          ?.textContent.trim();

        if (teamName) {
          showProfile(
            teamName,
            getSelectedLeagueName("leagueSelect")
          );
        }
      });
    }
  }

  // منوی اصلی
  function connectNavigation() {
    document.querySelectorAll("nav button[data-page]").forEach(button => {
      button.addEventListener("click", () => {
        profile.classList.remove("active");
        activeRequestId++;
      });
    });
  }

  // شروع
  async function init() {
    if (!createProfilePage()) return;

    await loadTeamDatabase();

    connectTeamClicks();
    connectNavigation();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, {
      once: true
    });
  } else {
    init();
  }

})();
