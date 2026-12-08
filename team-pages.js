/* Football 99 — local team profiles
 * Data source: ./data/teams.json only.
 * Supports the site's current team buttons and standings tables.
 */
(() => {
  "use strict";

  const DATA_URL = new URL("./data/teams.json", document.baseURI).toString();

  const TEAM_BUTTON_SELECTOR =
    "[data-team-profile], .f99-team-open, .f99-team-button";

  const LEAGUE_ORDER = [
    "iran-pro-league",
    "english-premier-league",
    "spanish-la-liga",
    "bundesliga",
    "italian-serie-a",
    "french-ligue-1",
    "uefa-champions-league"
  ];

  const $ = (selector, root = document) =>
    root.querySelector(selector);

  const $$ = (selector, root = document) =>
    Array.from(root.querySelectorAll(selector));

  const esc = value =>
    String(value ?? "").replace(/[&<>"']/g, ch => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[ch]);

  const normalize = value =>
    String(value ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/&/g, "and")
      .replace(/[^a-z0-9\u0600-\u06ff]/g, "");

  let databasePromise = null;
  let activeRequest = 0;

  function addStyles() {
    if ($("#f99-team-profile-style")) return;

    const style = document.createElement("style");
    style.id = "f99-team-profile-style";

    style.textContent = `
      #f99-team-profile {
        display: none;
        margin: 20px 0;
        padding: 16px;
        border: 1px solid #294463;
        border-radius: 16px;
        background: #10233d;
        color: #f4f8ff;
      }

      #f99-team-profile.active {
        display: block;
      }

      .f99-team-back {
        margin-bottom: 14px;
        padding: 8px 13px;
        border: 1px solid #294463;
        border-radius: 9px;
        background: #142c4b;
        color: #f4f8ff;
        cursor: pointer;
      }

      .f99-team-hero {
        display: flex;
        align-items: center;
        gap: 16px;
        flex-wrap: wrap;
        padding: 18px;
        border-radius: 14px;
        background: linear-gradient(135deg,#063b83,#0878d1);
        color: #fff;
      }

      .f99-team-hero h2 {
        color: #fff;
        margin: 0;
      }

      .f99-team-hero img {
        width: 65px;
        height: 65px;
        object-fit: contain;
      }

      .f99-team-meta {
        display: flex;
        gap: 10px;
        flex-wrap: wrap;
        margin-top: 8px;
        font-size: 13px;
        color: #e5f1ff;
      }

      .f99-team-columns {
        display: grid;
        grid-template-columns: repeat(auto-fit,minmax(230px,1fr));
        gap: 14px;
      }

      .f99-team-card {
        min-width: 0;
        padding: 12px;
        border: 1px solid #294463;
        border-radius: 11px;
        background: #142c4b;
      }

      .f99-team-match,
      .f99-player-row {
        border: 1px solid #294463;
        border-radius: 9px;
        padding: 10px;
        margin: 8px 0;
        background: #10233d;
        overflow-wrap: anywhere;
      }

      .f99-team-match strong {
        display: block;
        color: #42c7ff;
      }

      .f99-team-muted {
        color: #a9bad0;
        font-size: 13px;
      }

      .f99-team-player-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit,minmax(190px,1fr));
        gap: 8px;
      }

      .f99-team-player-grid .f99-player-row {
        margin: 0;
      }

      .f99-team-section {
        margin-top: 18px;
      }

      .f99-team-empty {
        padding: 10px;
        border: 1px dashed #52708f;
        border-radius: 9px;
      }

      .f99-team-error {
        color: #ffd7d7;
        background: #572b32;
        padding: 12px;
        border-radius: 9px;
      }

      .f99-team-open,
      .f99-team-button {
        cursor: pointer;
      }
    `;

    (document.head || document.documentElement).appendChild(style);
  }

  async function getDatabase() {
    if (!databasePromise) {
      databasePromise = fetch(DATA_URL, {
        cache: "no-store"
      })
        .then(response => {
          if (!response.ok) {
            throw new Error(
              `teams.json: HTTP ${response.status}`
            );
          }

          return response.json();
        })
        .then(data => {
          if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data) ||
            !data.leagues ||
            typeof data.leagues !== "object" ||
            Array.isArray(data.leagues)
          ) {
            throw new Error(
              "ساختار data/teams.json معتبر نیست."
            );
          }

          for (const [leagueId, league] of Object.entries(data.leagues)) {
            if (
              !league ||
              typeof league !== "object" ||
              !Array.isArray(league.teams)
            ) {
              throw new Error(
                `فهرست تیم‌های رقابت ${leagueId} معتبر نیست.`
              );
            }
          }

          return data;
        })
        .catch(error => {
          databasePromise = null;
          throw error;
        });
    }

    return databasePromise;
  }

  function allTeams(database) {
    const result = [];

    Object.entries(database.leagues || {}).forEach(
      ([leagueId, leagueData]) => {
        const teams = Array.isArray(leagueData)
          ? leagueData
          : leagueData?.teams;

        if (!Array.isArray(teams)) return;

        teams.forEach(team => {
          result.push({
            ...team,
            league: team.league || leagueId
          });
        });
      }
    );

    return result;
  }

  function findTeam(database, button) {
    const teams = allTeams(database);

    const id =
      button.dataset.teamId ||
      button.dataset.teamProfile ||
      button.dataset.id ||
      "";

    const league =
      button.dataset.teamLeague ||
      button.dataset.leagueSlug ||
      button.dataset.league ||
      button.dataset.competition ||
      "";

    const name =
      button.dataset.teamName ||
      button.dataset.name ||
      button.textContent.trim();

    const leagueMatches = team =>
      !league ||
      normalize(team.league) === normalize(league);

    let found = id
      ? teams.find(team =>
          String(team.id) === String(id) &&
          leagueMatches(team)
        )
      : null;

    if (!found && id) {
      found = teams.find(team =>
        String(team.id) === String(id)
      );
    }

    if (!found && name) {
      const wanted = normalize(name);

      found = teams.find(team =>
        leagueMatches(team) &&
        [
          team.name,
          team.nameFa,
          team.id,
          ...(Array.isArray(team.aliases)
            ? team.aliases
            : [])
        ].some(alias =>
          normalize(alias) === wanted
        )
      );
    }

    return found || null;
  }

  function ensureProfile() {
    let section = $("#f99-team-profile");

    if (section) {
      const existingContent =
        $("#f99-team-content", section) ||
        $("#f99-profile-content", section);

      if (
        existingContent &&
        existingContent.id !== "f99-team-content"
      ) {
        existingContent.id = "f99-team-content";
      }

      section.classList.remove("hidden");
      return section;
    }

    section = document.createElement("section");
    section.id = "f99-team-profile";
    section.setAttribute("aria-live", "polite");

    section.innerHTML = `
      <button type="button" class="f99-team-back">
        ← بازگشت به سایت
      </button>

      <div id="f99-team-content">
        <p class="f99-team-muted">
          یک تیم را انتخاب کن.
        </p>
      </div>
    `;

    const main = $("main");

    if (main) {
      main.appendChild(section);
    } else {
      (document.body || document.documentElement)
        .appendChild(section);
    }

    $(".f99-team-back", section).addEventListener(
      "click",
      () => {
        section.classList.remove("active");
        section.classList.add("hidden");

        const target = $("#teams") || $("#leagues");

        target?.scrollIntoView({
          behavior: "smooth",
          block: "start"
        });
      }
    );

    return section;
  }

  function emptyMessage(message) {
    return `
      <p class="f99-team-muted f99-team-empty">
        ${esc(message)}
      </p>
    `;
  }

  function safeLocalAsset(value) {
    if (
      typeof value !== "string" ||
      !value.trim()
    ) {
      return "";
    }

    const path = value.trim();

    if (
      /^(?:https?:)?\/\//i.test(path) ||
      /^[a-z][a-z0-9+.-]*:/i.test(path)
    ) {
      return "";
    }

    if (path.split(/[\\/]/).includes("..")) {
      return "";
    }

    return path;
  }

  function dateText(value) {
    if (!value) return "زمان نامشخص";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return String(value);
    }

    return date.toLocaleString("fa-IR", {
      dateStyle: "medium",
      timeStyle: "short"
    });
  }

  function renderMatches(items, mode) {
    if (!Array.isArray(items) || !items.length) {
      return emptyMessage(
        mode === "recent"
          ? "اطلاعات سه مسابقه اخیر در پایگاه داده ثبت نشده است."
          : "اطلاعات دو مسابقه آینده در پایگاه داده ثبت نشده است."
      );
    }

    return items
      .slice(0, mode === "recent" ? 3 : 2)
      .map(match => {
        const home =
          match.homeTeam ||
          match.home ||
          match.opponent ||
          "—";

        const away =
          match.awayTeam ||
          match.away ||
          "";

        const date =
          match.date ||
          match.startDate ||
          "";

        const status = match.status || "";

        const homeScore =
          match.homeScore ??
          match.scoreHome ??
          "";

        const awayScore =
          match.awayScore ??
          match.scoreAway ??
          "";

        const hasScore =
          homeScore !== "" &&
          awayScore !== "";

        const score = hasScore
          ? `${homeScore} - ${awayScore}`
          : "";

        const title = away
          ? `${home}${score ? ` ${score}` : ""} ${away}`
          : String(home);

        return `
          <article class="f99-team-match">
            <strong>${esc(title)}</strong>

            ${
              date
                ? `<div class="f99-team-muted">${esc(dateText(date))}</div>`
                : ""
            }

            ${
              status
                ? `<div class="f99-team-muted">${esc(status)}</div>`
                : ""
            }
          </article>
        `;
      })
      .join("");
  }

  function renderTeam(team) {
    const name =
      team.nameFa ||
      team.name ||
      "تیم";

    const logo = safeLocalAsset(team.logo);

    const capacityValue =
      team.stadiumCapacity ??
      team.capacity ??
      null;

    const capacity =
      capacityValue !== null &&
      capacityValue !== "" &&
      Number.isFinite(Number(capacityValue))
        ? `ظرفیت: ${Number(capacityValue).toLocaleString("fa-IR")}`
        : "";

    const meta = [
      team.city && team.country
        ? `${team.city}، ${team.country}`
        : (team.city || team.country || ""),

      team.stadium || "",
      capacity,

      team.founded
        ? `تأسیس: ${team.founded}`
        : ""
    ].filter(Boolean);

    const players =
      Array.isArray(team.players)
        ? team.players
        : [];

    const playersHtml = players.length
      ? players.map(player => {
          const playerName =
            player.name ||
            player.fullName ||
            player.displayName ||
            "بازیکن";

          const position =
            player.position ||
            player.positionName ||
            "پست ثبت نشده";

          const number =
            player.number ??
            player.jerseyNumber ??
            "";

          return `
            <div class="f99-player-row">
              <strong>
                ${
                  number !== ""
                    ? `${esc(number)} · `
                    : ""
                }
                ${esc(playerName)}
              </strong>

              <div class="f99-team-muted">
                ${esc(position)}
              </div>
            </div>
          `;
        }).join("")
      : emptyMessage(
          "فهرست بازیکنان این تیم در پایگاه داده ثبت نشده است."
        );

    const honors =
      Array.isArray(team.honors)
        ? team.honors
        : [];

    const honorsHtml = honors.length
      ? `
        <ul>
          ${honors.map(item => {
            if (typeof item === "string") {
              return `<li>${esc(item)}</li>`;
            }

            const title =
              item.title ||
              item.name ||
              item.competition ||
              "افتخار";

            const count =
              Number.isFinite(Number(item.count)) &&
              Number(item.count) > 1
                ? ` (${esc(item.count)} بار)`
                : "";

            return `
              <li>
                ${esc(title)}
                ${count}
                ${
                  item.year
                    ? ` — ${esc(item.year)}`
                    : ""
                }
              </li>
            `;
          }).join("")}
        </ul>
      `
      : emptyMessage(
          team.honorsNote ||
          "افتخارات این تیم در پایگاه داده ثبت نشده است."
        );

    const matches =
      team.matches &&
      typeof team.matches === "object"
        ? team.matches
        : {};

    const recent =
      Array.isArray(matches.recent)
        ? matches.recent
        : (
            Array.isArray(team.recentMatches)
              ? team.recentMatches
              : []
          );

    const upcoming =
      Array.isArray(matches.upcoming)
        ? matches.upcoming
        : (
            Array.isArray(team.upcomingMatches)
              ? team.upcomingMatches
              : []
          );

    const rosterNote = team.rosterNote
      ? `<p class="f99-team-muted">${esc(team.rosterNote)}</p>`
      : "";

    const honorsNote =
      team.honorsNote && honors.length
        ? `<p class="f99-team-muted">${esc(team.honorsNote)}</p>`
        : "";

    return `
      <div class="f99-team-hero">

        ${
          logo
            ? `
              <img
                src="${esc(logo)}"
                alt="لوگوی ${esc(name)}"
                loading="lazy"
              >
            `
            : ""
        }

        <div>
          <h2>${esc(name)}</h2>

          <div class="f99-team-meta">
            ${meta.map(value =>
              `<span>${esc(value)}</span>`
            ).join("")}
          </div>
        </div>
      </div>

      ${rosterNote}

      <div class="f99-team-columns f99-team-section">

        <section class="f99-team-card">
          <h3>⏮️ سه بازی قبلی</h3>
          ${renderMatches(recent, "recent")}
        </section>

        <section class="f99-team-card">
          <h3>⏭️ دو بازی آینده</h3>
          ${renderMatches(upcoming, "upcoming")}
        </section>

      </div>

      <section class="f99-team-section">
        <h3>👥 بازیکنان و پست‌ها (${players.length})</h3>

        <div class="f99-team-player-grid">
          ${playersHtml}
        </div>
      </section>

      <section class="f99-team-section">
        <h3>🏆 افتخارات تیم</h3>

        ${honorsHtml}
        ${honorsNote}
      </section>
    `;
  }

  async function openTeam(button) {
    const section = ensureProfile();

    const content = $("#f99-team-content", section);

    if (!content) {
      console.error(
        "[Football 99] Profile content element not found."
      );
      return;
    }

    const requestId = ++activeRequest;

    section.classList.remove("hidden");
    section.classList.add("active");

    content.innerHTML = `
      <p class="f99-team-muted">
        در حال خواندن اطلاعات محلی تیم...
      </p>
    `;

    section.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

    try {
      const database = await getDatabase();

      if (requestId !== activeRequest) return;

      const team = findTeam(database, button);

      if (!team) {
        content.innerHTML = `
          <p class="f99-team-error">
            این تیم در data/teams.json پیدا نشد.
            نام تیم و رقابت آن را بررسی کن.
          </p>
        `;
        return;
      }

      content.innerHTML = renderTeam(team);

    } catch (error) {
      console.error(
        "[Football 99] Team profile error:",
        error
      );

      if (requestId === activeRequest) {
        content.innerHTML = `
          <p class="f99-team-error">
            خواندن بانک اطلاعاتی محلی ناموفق بود.
            مسیر data/teams.json و اجرای سایت از طریق وب‌سرور را بررسی کن.
          </p>
        `;
      }
    }
  }

  function decorateStandingsRows() {
    const select = $("#leagueSelect");

    const selected = select?.value || "";

    const league =
      LEAGUE_ORDER[Number(selected)] ||
      selected;

    const body =
      $("#tableBody") ||
      $("#standingsContainer");

    if (!body) return;

    $$("tr", body).forEach(row => {
      if (row.dataset.f99Decorated === "1") {
        return;
      }

      const cells = $$("td", row);

      if (cells.length < 2) return;

      const teamCell = cells[1];

      if (
        $(".f99-team-open,[data-team-profile],.f99-team-button", teamCell)
      ) {
        row.dataset.f99Decorated = "1";
        return;
      }

      const teamName =
        (teamCell.textContent || "").trim();

      if (
        !teamName ||
        teamName === "—" ||
        teamName === "تیم"
      ) {
        return;
      }

      const button = document.createElement("button");

      button.type = "button";
      button.className = "f99-team-open";

      button.dataset.teamId =
        row.dataset.teamId ||
        teamCell.dataset.teamId ||
        "";

      button.dataset.teamLeague =
        row.dataset.teamLeague ||
        league;

      button.dataset.teamName = teamName;
      button.textContent = teamName;

      teamCell.replaceChildren(button);

      row.dataset.f99Decorated = "1";
    });
  }

  document.addEventListener("click", event => {
    const target =
      event.target &&
      typeof event.target.closest === "function"
        ? event.target.closest(TEAM_BUTTON_SELECTOR)
        : null;

    if (target) {
      event.preventDefault();
      openTeam(target);
      return;
    }

    const navButton =
      event.target &&
      typeof event.target.closest === "function"
        ? event.target.closest(
            "#mainNav button[data-page]"
          )
        : null;

    if (navButton) {
      const profile = $("#f99-team-profile");

      profile?.classList.remove("active");
      profile?.classList.add("hidden");
    }
  });

  function init() {
    addStyles();
    ensureProfile();

    const body =
      $("#tableBody") ||
      $("#standingsContainer");

    if (
      body &&
      "MutationObserver" in window
    ) {
      new MutationObserver(
        decorateStandingsRows
      ).observe(body, {
        childList: true,
        subtree: true
      });
    }

    $("#leagueSelect")?.addEventListener(
      "change",
      () => setTimeout(
        decorateStandingsRows,
        0
      )
    );

    decorateStandingsRows();

    getDatabase().catch(error => {
      console.error(
        "[Football 99] Local team database:",
        error
      );
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      init,
      { once: true }
    );
  } else {
    init();
  }

})();
