/* Football 99 - Team Pages */
(() => {
  "use strict";

  let previousPage = "teams";

  const style = document.createElement("style");
  style.textContent = `
    #teamProfile {
      display: none;
      max-width: 1120px;
      margin: 20px auto;
      padding: 16px;
    }

    #teamProfile.active { display: block; }

    .team-profile-hero {
      background: linear-gradient(135deg,#07509a,#10233d);
      border: 1px solid #294463;
      border-radius: 20px;
      padding: 25px;
      margin-bottom: 20px;
    }

    .team-profile-hero h1 {
      margin: 0;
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

    .team-profile-match {
      background: #142c4b;
      border: 1px solid #294463;
      border-radius: 12px;
      padding: 13px;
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

    .team-click {
      cursor: pointer;
      color: #42c7ff;
      font-weight: bold;
    }

    .team-click:hover {
      text-decoration: underline;
    }
  `;
  document.head.appendChild(style);

  const profile = document.createElement("section");
  profile.id = "teamProfile";
  document.querySelector("main").appendChild(profile);

  function showProfile(teamName, leagueName) {
    previousPage = document.querySelector(".page:not(.hidden)")?.id || "teams";

    document.querySelectorAll(".page").forEach(page => {
      page.classList.add("hidden");
    });

    document.querySelectorAll("nav button").forEach(button => {
      button.classList.remove("active");
    });

    profile.classList.add("active");

    profile.innerHTML = `
      <button class="team-profile-back" id="teamProfileBack">
        ← بازگشت
      </button>

      <div class="team-profile-hero">
        <span class="pill">${esc(leagueName)}</span>
        <h1>${esc(teamName)}</h1>
        <p>صفحه اختصاصی تیم در فوتبال ۹۹</p>
      </div>

      <div class="team-profile-section">
        <h2>⚽ اطلاعات تیم</h2>
        <p>نام تیم: ${esc(teamName)}</p>
        <p>رقابت: ${esc(leagueName)}</p>
        <p class="team-profile-muted">
          اطلاعات تکمیلی باشگاه پس از اتصال منبع اطلاعاتی نمایش داده می‌شود.
        </p>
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
        <p class="team-profile-muted">
          فهرست بازیکنان هنوز به منبع اطلاعاتی متصل نشده است.
        </p>
      </div>

      <div class="team-profile-section">
        <h2>🏆 افتخارات باشگاه</h2>
        <p class="team-profile-muted">
          اطلاعات افتخارات پس از ثبت داده‌های معتبر نمایش داده می‌شود.
        </p>
      </div>
    `;

    document.getElementById("teamProfileBack").onclick = () => {
      profile.classList.remove("active");

      document.getElementById(previousPage)?.classList.remove("hidden");

      document.querySelectorAll("nav button").forEach(button => {
        button.classList.toggle(
          "active",
          button.dataset.page === previousPage
        );
      });

      profile.scrollIntoView({ behavior: "smooth" });
    };

    loadTeamMatches(teamName);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function getTeamNames(match) {
    const home = match.home?.name ||
      match.home_team?.name ||
      match.home_name ||
      match.home;

    const away = match.away?.name ||
      match.away_team?.name ||
      match.away_name ||
      match.away;

    return [home, away].filter(x => typeof x === "string");
  }

  function renderTeamMatch(match) {
    const names = getTeamNames(match);

    const homeScore =
      match.home_score ?? match.home?.score ?? match.home_team?.score;

    const awayScore =
      match.away_score ?? match.away?.score ?? match.away_team?.score;

    const hasScore =
      homeScore !== null && homeScore !== undefined &&
      awayScore !== null && awayScore !== undefined;

    const score = hasScore
      ? `${esc(homeScore)} - ${esc(awayScore)}`
      : "در انتظار شروع";

    return `
      <div class="team-profile-match">
        <strong>${esc(names[0] || "میزبان")}</strong>
        <div class="match-score">${score}</div>
        <strong>${esc(names[1] || "میهمان")}</strong>
        <div class="team-profile-muted">
          ${esc(formatTime(
            match.time || match.date || match.start_time
          ))}
        </div>
      </div>
    `;
  }

  async function loadTeamMatches(teamName) {
    const previous = document.getElementById("teamPrevious");
    const upcoming = document.getElementById("teamUpcoming");

    try {
      const response = await fetch(
        "https://sportscore.com/api/widget/matches/?sport=football&limit=100",
        { cache: "no-store" }
      );

      if (!response.ok) throw new Error("خطا در دریافت مسابقات");

      const data = await response.json();

      const matches = (data.matches || []).filter(match => {
        return getTeamNames(match).some(name =>
          normalize(name) === normalize(teamName)
        );
      });

      const now = Date.now();

      const past = matches
        .filter(match =>
          new Date(match.time || match.date || match.start_time).getTime() < now
        )
        .sort((a,b) =>
          new Date(b.time || b.date || b.start_time) -
          new Date(a.time || a.date || a.start_time)
        )
        .slice(0,3);

      const future = matches
        .filter(match =>
          new Date(match.time || match.date || match.start_time).getTime() >= now
        )
        .sort((a,b) =>
          new Date(a.time || a.date || a.start_time) -
          new Date(b.time || b.date || b.start_time)
        )
        .slice(0,2);

      previous.innerHTML = past.length
        ? past.map(renderTeamMatch).join("")
        : '<p class="team-profile-muted">اطلاعات بازی‌های قبلی در دسترس نیست.</p>';

      upcoming.innerHTML = future.length
        ? future.map(renderTeamMatch).join("")
        : '<p class="team-profile-muted">اطلاعات بازی‌های آینده در دسترس نیست.</p>';

    } catch (error) {
      previous.innerHTML =
        '<p class="team-profile-muted">دریافت مسابقات موفق نبود.</p>';

      upcoming.innerHTML =
        '<p class="team-profile-muted">دریافت مسابقات موفق نبود.</p>';
    }
  }

  function connectTeamClicks() {

    document.getElementById("teamList").addEventListener("click", event => {
      const team = event.target.closest(".team");
      if (!team) return;

      const league = leagues[
        Number(document.getElementById("teamLeagueSelect").value) || 0
      ];

      showProfile(team.textContent.trim(), league.name);
    });

    document.getElementById("standingsBody").addEventListener("click", event => {
      const cell = event.target.closest("td");
      if (!cell || cell.cellIndex !== 1) return;

      const teamName = cell.querySelector(".team-cell span")?.textContent.trim();
      if (!teamName) return;

      const league = leagues[
        Number(document.getElementById("leagueSelect").value) || 0
      ];

      showProfile(teamName, league.name);
    });

    document.getElementById("teamList").style.cursor = "pointer";
  }

  document.addEventListener("DOMContentLoaded", connectTeamClicks);

})();
