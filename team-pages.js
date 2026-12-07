(() => {
  "use strict";

  const API_URL =
    "https://sportscore.com/api/widget/matches/?sport=football&limit=50";

  const esc = value =>
    String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[char]));

  const normalize = value =>
    String(value ?? "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9\u0600-\u06ff]+/g, " ")
      .trim();

  const formatTime = value => {
    if (!value) return "زمان نامشخص";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "زمان نامشخص";
    }

    return date.toLocaleString("fa-IR", {
      dateStyle: "medium",
      timeStyle: "short"
    });
  };

  let matches = [];
  let selectedTeam = "";
  let previousPage = "teams";

  function getTeamName(team) {
    if (typeof team === "string") return team;

    return team?.name ||
      team?.team?.name ||
      team?.short_name ||
      "تیم نامشخص";
  }

  function getMatchTeams(match) {
    return {
      home: getTeamName(
        match.home || match.home_team || match.home_name
      ),
      away: getTeamName(
        match.away || match.away_team || match.away_name
      )
    };
  }

  function getMatchDate(match) {
    return new Date(
      match.time ||
      match.date ||
      match.start_time ||
      match.kickoff ||
      ""
    );
  }

  function getScore(match) {
    const home =
      match.home_score ??
      match.home?.score ??
      match.home_team?.score;

    const away =
      match.away_score ??
      match.away?.score ??
      match.away_team?.score;

    if (home == null || away == null) return "در انتظار";

    return `${home} - ${away}`;
  }

  async function loadMatches() {
    try {
      const response = await fetch(API_URL);

      if (!response.ok) {
        throw new Error("خطا در دریافت مسابقات");
      }

      const data = await response.json();

      matches = Array.isArray(data)
        ? data
        : data.matches || data.data || [];

    } catch (error) {
      console.error("Football 99:", error);
      matches = [];
    }
  }

  function createProfilePage() {
    if (document.getElementById("teamProfile")) return;

    const profile = document.createElement("section");

    profile.id = "teamProfile";
    profile.className = "page";
    profile.style.display = "none";

    profile.innerHTML = `
      <button id="backToTeams"
        style="padding:10px 18px;border:0;border-radius:10px;
        cursor:pointer;margin-bottom:20px">
        ← بازگشت
      </button>

      <div id="teamProfileContent"></div>
    `;

    const main = document.querySelector("main");

    if (main) {
      main.appendChild(profile);
    } else {
      document.body.appendChild(profile);
    }

    document.getElementById("backToTeams")
      .addEventListener("click", goBack);
  }

  function getTeamMatches(teamName) {
    const key = normalize(teamName);
    const now = new Date();

    return matches
      .filter(match => {
        const teams = getMatchTeams(match);

        return (
          normalize(teams.home) === key ||
          normalize(teams.away) === key
        );
      })
      .sort((a, b) => getMatchDate(a) - getMatchDate(b))
      .filter(match => !Number.isNaN(getMatchDate(match).getTime()))
      .reduce((result, match) => {
        const date = getMatchDate(match);

        if (date < now) {
          result.previous.push(match);
        } else {
          result.upcoming.push(match);
        }

        return result;
      }, {
        previous: [],
        upcoming: []
      });
  }

  function renderMatch(match) {
    const teams = getMatchTeams(match);

    return `
      <div class="team-match"
        style="padding:14px;margin:10px 0;border-radius:12px;
        background:rgba(128,128,128,.12)">

        <div style="font-weight:bold;text-align:center">
          ${esc(teams.home)}
          <span style="margin:0 10px"> ${esc(getScore(match))} </span>
          ${esc(teams.away)}
        </div>

        <div style="text-align:center;margin-top:8px;font-size:13px">
          ${esc(formatTime(getMatchDate(match)))}
        </div>
      </div>
    `;
  }

  function showProfile(teamName) {
    if (!teamName) return;

    selectedTeam = teamName;

    const profile = document.getElementById("teamProfile");
    const content = document.getElementById("teamProfileContent");

    if (!profile || !content) return;

    const pages = document.querySelectorAll(".page");

    pages.forEach(page => {
      if (page.id !== "teamProfile") {
        if (page.style.display !== "none") {
          previousPage = page.id;
        }

        page.style.display = "none";
      }
    });

    profile.style.display = "block";

    const teamMatches = getTeamMatches(teamName);

    const previous = teamMatches.previous.slice(-3).reverse();
    const upcoming = teamMatches.upcoming.slice(0, 2);

    content.innerHTML = `
      <div style="padding:22px;border-radius:16px;
        background:rgba(128,128,128,.12);margin-bottom:20px">

        <h1 style="text-align:center">
          ${esc(teamName)}
        </h1>

        <p style="text-align:center">
          پروفایل اختصاصی تیم
        </p>

      </div>

      <h2>📋 اطلاعات تیم</h2>

      <div style="padding:15px;border-radius:12px;
        background:rgba(128,128,128,.10)">

        <p>نام تیم: ${esc(teamName)}</p>
        <p>اطلاعات بیشتر تیم به‌زودی اضافه می‌شود.</p>

      </div>

      <h2 style="margin-top:25px">⚽ سه مسابقه قبلی</h2>

      ${
        previous.length
          ? previous.map(renderMatch).join("")
          : "<p>اطلاعات مسابقات قبلی در دسترس نیست.</p>"
      }

      <h2 style="margin-top:25px">📅 دو مسابقه آینده</h2>

      ${
        upcoming.length
          ? upcoming.map(renderMatch).join("")
          : "<p>مسابقه آینده‌ای پیدا نشد.</p>"
      }

      <h2 style="margin-top:25px">👥 بازیکنان و پست‌ها</h2>

      <div style="padding:15px;border-radius:12px;
        background:rgba(128,128,128,.10)">

        اطلاعات بازیکنان این تیم هنوز در منبع داده موجود نیست.

      </div>

      <h2 style="margin-top:25px">🏆 افتخارات</h2>

      <div style="padding:15px;border-radius:12px;
        background:rgba(128,128,128,.10)">

        اطلاعات افتخارات این تیم به‌زودی اضافه می‌شود.

      </div>
    `;
  }

  function goBack() {
    const profile = document.getElementById("teamProfile");

    if (profile) {
      profile.style.display = "none";
    }

    const page = document.getElementById(previousPage);

    if (page) {
      page.style.display = "block";
    }
  }

  function connectTeamClicks() {
    createProfilePage();

    const teamList = document.getElementById("teamList");
    const standingsBody = document.getElementById("standingsBody");

    if (teamList) {
      teamList.addEventListener("click", event => {
        const team = event.target.closest(".team");

        if (team) {
          showProfile(team.textContent.trim());
        }
      });
    }

    if (standingsBody) {
      standingsBody.addEventListener("click", event => {
        const cell = event.target.closest(".team-cell");

        if (cell) {
          const name = cell.querySelector("span");

          if (name) {
            showProfile(name.textContent.trim());
          }
        }
      });
    }
  }

  async function init() {
    createProfilePage();
    await loadMatches();
    connectTeamClicks();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

})();
