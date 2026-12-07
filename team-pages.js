/* Football 99 - Team Profiles */
(() => {
  "use strict";

  const API = "https://site.api.espn.com/apis/site/v2/sports/soccer";

  const $ = id => document.getElementById(id);

  const esc = value =>
    String(value ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[c]));

  const leagueCodes = {
    "english-premier-league": "eng.1",
    "spanish-la-liga": "esp.1",
    "bundesliga": "ger.1",
    "italian-serie-a": "ita.1",
    "french-ligue-1": "fra.1",
    "uefa-champions-league": "uefa.champions"
  };

  const normalize = value =>
    String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");

  function styles() {
    if ($("f99ProfileStyles")) return;

    const style = document.createElement("style");
    style.id = "f99ProfileStyles";

    style.textContent = `
      #f99-team-profile {
        margin: 18px 0;
        padding: 18px;
        border: 1px solid #dce7f3;
        border-radius: 14px;
        background: #fff;
        display: none;
        color: #172b45;
      }

      #f99-team-profile.open {
        display: block;
      }

      .f99-team-button {
        border: 0;
        background: none;
        color: #0756a5;
        font: inherit;
        font-weight: 700;
        cursor: pointer;
        text-align: right;
        padding: 4px;
      }

      .f99-team-button:hover {
        text-decoration: underline;
      }

      .f99-profile-head {
        display: flex;
        align-items: center;
        gap: 14px;
        flex-wrap: wrap;
        background: #073f83;
        color: white;
        padding: 16px;
        border-radius: 12px;
      }

      .f99-profile-head img {
        width: 64px;
        height: 64px;
        object-fit: contain;
        background: white;
        border-radius: 50%;
        padding: 5px;
      }

      .f99-profile-head h3 {
        margin: 0;
        color: white;
      }

      .f99-profile-muted {
        color: #718096;
        font-size: 13px;
      }

      .f99-profile-close {
        margin-bottom: 12px;
        padding: 8px 14px;
        border: 0;
        border-radius: 8px;
        cursor: pointer;
      }

      .f99-profile-list {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        gap: 10px;
      }

      .f99-profile-card {
        padding: 12px;
        border: 1px solid #e1eaf4;
        border-radius: 10px;
        margin: 8px 0;
      }

      #f99-profile-content h3 {
        margin-top: 20px;
      }
    `;

    document.head.appendChild(style);
  }

  function profileSection() {
    let section = $("f99-team-profile");

    if (section) return section;

    styles();

    section = document.createElement("section");
    section.id = "f99-team-profile";

    section.innerHTML = `
      <button
        type="button"
        class="f99-profile-close"
        id="f99-profile-close">
        ← بستن پروفایل
      </button>

      <div id="f99-profile-content"></div>
    `;

    const teams = $("teams");

    if (teams) {
      teams.insertBefore(section, $("teamList"));
    } else {
      document.querySelector("main")?.appendChild(section);
    }

    $("f99-profile-close").addEventListener("click", () => {
      section.classList.remove("open");
    });

    return section;
  }

  async function fetchJson(url) {
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    return response.json();
  }

  async function getTeam(leagueCode, name) {
    const url =
      `${API}/${encodeURIComponent(leagueCode)}/teams?limit=500`;

    const data = await fetchJson(url);

    const teams =
      data.sports?.[0]?.leagues?.[0]?.teams ||
      data.teams ||
      [];

    const entries = teams
      .map(item => item.team || item)
      .filter(Boolean);

    const wanted = normalize(name);

    return (
      entries.find(team =>
        normalize(team.displayName || team.name) === wanted
      ) ||
      entries.find(team => {
        const current = normalize(team.displayName || team.name);

        return current.includes(wanted) || wanted.includes(current);
      }) ||
      null
    );
  }

  function extractPlayers(data) {
    const roster =
      data.athletes ||
      data.roster ||
      data.items ||
      [];

    if (!Array.isArray(roster)) return [];

    return roster
      .map(item => item.athlete || item)
      .filter(player =>
        player &&
        (player.fullName || player.displayName || player.name)
      );
  }

  function playerMarkup(players) {
    if (!players.length) {
      return `
        <p class="f99-profile-muted">
          فهرست بازیکنان از منبع در دسترس دریافت نشد.
        </p>
      `;
    }

    const groups = {
      "دروازه‌بان": [],
      "مدافع": [],
      "هافبک": [],
      "مهاجم": [],
      "سایر بازیکنان": []
    };

    players.forEach(player => {
      const position =
        player.position?.displayName ||
        player.position?.name ||
        player.position?.abbreviation ||
        "";

      const p = position.toLowerCase();

      let group = "سایر بازیکنان";

      if (
        p.includes("goalkeeper") ||
        p.includes("keeper") ||
        p === "gk"
      ) {
        group = "دروازه‌بان";
      } else if (
        p.includes("defender") ||
        p.includes("back") ||
        p === "df"
      ) {
        group = "مدافع";
      } else if (
        p.includes("midfielder") ||
        p.includes("midfield") ||
        p === "mf"
      ) {
        group = "هافبک";
      } else if (
        p.includes("forward") ||
        p.includes("striker") ||
        p.includes("attacker") ||
        p === "fw"
      ) {
        group = "مهاجم";
      }

      groups[group].push(player);
    });

    return Object.entries(groups)
      .filter(([, list]) => list.length)
      .map(([title, list]) => `
        <h3>${title}</h3>

        <div class="f99-profile-list">
          ${list.map(player => {
            const position =
              player.position?.displayName ||
              player.position?.name ||
              "پست ثبت نشده";

            const number =
              player.jersey ||
              player.jerseyNumber ||
              "—";

            const name =
              player.fullName ||
              player.displayName ||
              player.name;

            return `
              <div class="f99-profile-card">
                <strong>
                  ${esc(number)} · ${esc(name)}
                </strong>

                <div class="f99-profile-muted">
                  ${esc(position)}
                </div>
              </div>
            `;
          }).join("")}
        </div>
      `)
      .join("");
  }

  function matchMarkup(event) {
    const competition = event.competitions?.[0];
    const sides = competition?.competitors || [];

    const home =
      sides.find(item => item.homeAway === "home") ||
      sides[0];

    const away =
      sides.find(item => item.homeAway === "away") ||
      sides[1];

    const homeScore = home?.score ?? "";
    const awayScore = away?.score ?? "";

    const hasScore =
      homeScore !== "" &&
      awayScore !== "";

    const homeName =
      home?.team?.displayName || "تیم میزبان";

    const awayName =
      away?.team?.displayName || "تیم مهمان";

    const date = event.date
      ? new Date(event.date).toLocaleString("fa-IR", {
          dateStyle: "medium",
          timeStyle: "short"
        })
      : "زمان نامشخص";

    return `
      <div class="f99-profile-card">
        <strong>
          ${esc(homeName)}
          ${hasScore ? esc(homeScore) : ""}
          -
          ${hasScore ? esc(awayScore) : ""}
          ${esc(awayName)}
        </strong>

        <div class="f99-profile-muted">
          ${esc(date)}
        </div>
      </div>
    `;
  }

  async function openProfile(name, league) {
    const section = profileSection();
    const content = $("f99-profile-content");

    section.classList.add("open");

    content.innerHTML = `
      <p>در حال دریافت اطلاعات ${esc(name)}...</p>
    `;

    section.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

    const code = leagueCodes[league.slug];

    if (!code) {
      content.innerHTML = `
        <div class="f99-profile-head">
          <h3>${esc(name)}</h3>
        </div>

        <p class="f99-profile-muted">
          برای این رقابت هنوز اتصال مستقیم به منبع ESPN تعریف نشده است.
          اطلاعات حدسی نمایش داده نمی‌شود.
        </p>
      `;

      return;
    }

    try {
      const team = await getTeam(code, name);

      if (!team) {
        throw new Error("تیم در فهرست ESPN پیدا نشد.");
      }

      const id = team.id;

      const logo =
        team.logos?.[0]?.href ||
        team.logo ||
        "";

      const base =
        `${API}/${encodeURIComponent(code)}/teams/${encodeURIComponent(id)}`;

      const [rosterResult, scheduleResult] =
        await Promise.allSettled([
          fetchJson(`${base}/roster?limit=500`),
          fetchJson(`${base}/schedule`)
        ]);

      const roster =
        rosterResult.status === "fulfilled"
          ? rosterResult.value
          : {};

      const schedule =
        scheduleResult.status === "fulfilled"
          ? scheduleResult.value
          : {};

      const players = extractPlayers(roster);

      const venue =
        team.venue?.fullName ||
        team.venue?.name ||
        "در منبع موجود نیست";

      const events = Array.isArray(schedule.events)
        ? schedule.events
        : [];

      const now = Date.now();

      const previous = events
        .filter(event =>
          new Date(event.date).getTime() < now
        )
        .slice(-3)
        .reverse();

      const next = events
        .filter(event =>
          new Date(event.date).getTime() >= now
        )
        .slice(0, 2);

      content.innerHTML = `
        <div class="f99-profile-head">

          ${
            logo
              ? `<img
                  src="${esc(logo)}"
                  alt=""
                  onerror="this.remove()">`
              : ""
          }

          <div>
            <h3>${esc(team.displayName || name)}</h3>

            <div>
              ورزشگاه: ${esc(venue)}
            </div>
          </div>

        </div>

        <h3>بازیکنان بزرگسال</h3>

        ${playerMarkup(players)}

        <div class="f99-profile-list">

          <div>
            <h3>سه مسابقه قبلی</h3>

            ${
              previous.length
                ? previous.map(matchMarkup).join("")
                : `<p class="f99-profile-muted">
                    اطلاعات مسابقات قبلی موجود نیست.
                  </p>`
            }
          </div>

          <div>
            <h3>دو مسابقه آینده</h3>

            ${
              next.length
                ? next.map(matchMarkup).join("")
                : `<p class="f99-profile-muted">
                    اطلاعات مسابقات آینده موجود نیست.
                  </p>`
            }
          </div>

        </div>

        <p class="f99-profile-muted">
          اطلاعات فقط در صورت دریافت از منبع نمایش داده شده‌اند.
          افتخارات و سال تأسیس هنوز از پایگاه داده سایت تأمین نمی‌شوند.
        </p>
      `;

    } catch (error) {
      console.error("Football 99 team profile error:", error);

      content.innerHTML = `
        <div class="f99-profile-head">
          <h3>${esc(name)}</h3>
        </div>

        <p class="f99-profile-muted">
          دریافت اطلاعات این تیم با مشکل مواجه شد.
        </p>

        <p class="f99-profile-muted">
          ${esc(error.message)}
        </p>

        <button
          type="button"
          onclick="location.reload()">
          تلاش دوباره
        </button>
      `;
    }
  }

  function getLeagueFromButton(button) {
    const slug =
      button.dataset.leagueSlug ||
      button.dataset.league ||
      "";

    if (slug) {
      return { slug, name: slug };
    }

    const select =
      $("leagueSelect") ||
      $("teamLeagueSelect");

    if (select && select.selectedOptions.length) {
      const option = select.selectedOptions[0];

      return {
        slug: option.dataset.slug || option.value,
        name: option.textContent.trim()
      };
    }

    return null;
  }

  function init() {
    styles();

    document.addEventListener("click", event => {
      const button = event.target.closest(
        ".f99-team-button, .f99-team-open"
      );

      if (!button) return;

      const name =
        button.dataset.teamName ||
        button.dataset.name ||
        button.textContent.trim();

      const league = getLeagueFromButton(button);

      if (!name || !league) return;

      openProfile(name, league);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

})();
