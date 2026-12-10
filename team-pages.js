/* Football 99 — local team profiles
 * Data source: ./data/teams.json only.
 * Supports the site's current .f99-team-button + data-team-name/data-league-slug markup,
 * and team buttons in standings tables. External profile/logo requests are blocked.
 */
(() => {
  "use strict";

  const DATA_URL = new URL("./data/teams.json", document.baseURI).toString();
  const TEAM_BUTTON_SELECTOR = "[data-team-profile], .f99-team-open, .f99-team-button";
  const LEAGUE_ORDER = [
    "iran-pro-league",
    "english-premier-league",
    "spanish-la-liga",
    "bundesliga",
    "italian-serie-a",
    "french-ligue-1",
    "uefa-champions-league"
  ];

  const LEAGUE_LABELS = Object.freeze({
    "iran-pro-league": "لیگ برتر ایران",
    "english-premier-league": "لیگ برتر انگلیس",
    "spanish-la-liga": "لالیگا",
    "bundesliga": "بوندس‌لیگا",
    "italian-serie-a": "سری آ ایتالیا",
    "french-ligue-1": "لیگ ۱ فرانسه",
    "uefa-champions-league": "لیگ قهرمانان اروپا"
  });

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) =>
    Array.from(root.querySelectorAll(selector));

  const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[ch]);

  const normalize = value => String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9\u0600-\u06ff]/g, "");

  let databasePromise = null;
  let activeRequest = 0;
  let activeTeam = null;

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

      .f99-player-open {
        display: block;
        width: 100%;
        padding: 0;
        border: 0;
        background: transparent;
        color: #f4f8ff;
        text-align: right;
        font: inherit;
        font-weight: 700;
        cursor: pointer;
      }

      .f99-player-open:hover {
        color: #42c7ff;
      }

      .f99-player-back {
        margin: 0 0 14px;
        padding: 8px 13px;
        border: 1px solid #294463;
        border-radius: 9px;
        background: #142c4b;
        color: #f4f8ff;
        cursor: pointer;
      }

      .f99-player-hero {
        padding: 20px;
        border-radius: 14px;
        background: linear-gradient(135deg,#063b83,#0878d1);
        color: #fff;
      }

      .f99-player-hero h2 {
        margin: 0;
        color: #fff;
      }

      .f99-player-facts {
        display: grid;
        grid-template-columns: repeat(auto-fit,minmax(160px,1fr));
        gap: 10px;
        margin-top: 14px;
      }

      .f99-player-fact {
        padding: 12px;
        border: 1px solid #294463;
        border-radius: 10px;
        background: #142c4b;
        min-width: 0;
        overflow-wrap: anywhere;
      }

      .f99-player-profile-head {
        display: flex;
        align-items: center;
        gap: 16px;
        flex-wrap: wrap;
      }

      .f99-player-photo {
        width: 112px;
        height: 112px;
        object-fit: cover;
        border-radius: 50%;
        border: 3px solid #8bdcff;
        background: #0b1b30;
      }

      .f99-player-photo-fallback {
        width: 112px;
        height: 112px;
        display: grid;
        place-items: center;
        border-radius: 50%;
        border: 2px solid #52708f;
        background: #0b1b30;
        font-size: 42px;
      }

      .f99-player-group {
        margin-top: 18px;
        padding: 14px;
        border: 1px solid #294463;
        border-radius: 12px;
        background: #142c4b;
      }

      .f99-player-group h3 {
        margin: 0 0 10px;
        color: #8bdcff;
      }

      .f99-player-stats {
        width: 100%;
        border-collapse: collapse;
      }

      .f99-player-stats th,
      .f99-player-stats td {
        padding: 9px 7px;
        border-bottom: 1px solid #294463;
        text-align: right;
      }

      .f99-player-stats th {
        color: #b9d9f3;
        font-weight: 600;
      }

      .f99-player-note {
        margin-top: 12px;
        padding: 10px;
        border-radius: 9px;
        background: #0d2038;
        color: #b8cbe0;
        font-size: 13px;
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
      databasePromise = fetch(DATA_URL, { cache: "no-store" })
        .then(response => {
          if (!response.ok) {
            throw new Error(`teams.json: HTTP ${response.status}`);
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
            throw new Error("ساختار data/teams.json معتبر نیست.");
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
      !league || normalize(team.league) === normalize(league);

    let found = id
      ? teams.find(
          team =>
            String(team.id) === String(id) &&
            leagueMatches(team)
        )
      : null;

    if (!found && id) {
      found = teams.find(
        team => String(team.id) === String(id)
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
          ...(Array.isArray(team.aliases) ? team.aliases : [])
        ].some(alias => normalize(alias) === wanted)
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
        <p class="f99-team-muted">یک تیم را انتخاب کن.</p>
      </div>
    `;

    const main = $("main");

    if (main) {
      main.appendChild(section);
    } else {
      (document.body || document.documentElement)
        .appendChild(section);
    }

    $(".f99-team-back", section).addEventListener("click", () => {
      section.classList.remove("active");

      const target = $("#teams") || $("#leagues");

      target?.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
    });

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
    if (typeof value !== "string" || !value.trim()) {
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
    const name = team.nameFa || team.name || "تیم";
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
      team.founded ? `تأسیس: ${team.founded}` : ""
    ].filter(Boolean);

    const players = Array.isArray(team.players)
      ? team.players
      : [];

    const playersHtml = players.length
      ? players.map((player, playerIndex) => {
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
            <article class="f99-player-row">
              <button
                type="button"
                class="f99-player-open"
                data-player-index="${playerIndex}"
              >
                ${
                  number !== ""
                    ? `${esc(number)} · `
                    : ""
                }${esc(playerName)}
              </button>
              <div class="f99-team-muted">
                ${esc(position)}
              </div>
            </article>
          `;
        }).join("")
      : emptyMessage(
          "فهرست بازیکنان این تیم در پایگاه داده ثبت نشده است."
        );

    const honors = Array.isArray(team.honors)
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
                ${esc(title)}${count}
                ${item.year ? ` — ${esc(item.year)}` : ""}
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

    const recent = Array.isArray(matches.recent)
      ? matches.recent
      : (
          Array.isArray(team.recentMatches)
            ? team.recentMatches
            : []
        );

    const upcoming = Array.isArray(matches.upcoming)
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
            ? `<img src="${esc(logo)}" alt="لوگوی ${esc(name)}" loading="lazy">`
            : ""
        }

        <div>
          <h2>${esc(name)}</h2>
          <div class="f99-team-meta">
            ${meta.map(value => `<span>${esc(value)}</span>`).join("")}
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

  function displayValue(value, suffix = "") {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return "ثبت نشده";
    }

    if (
      typeof value === "number" &&
      Number.isFinite(value)
    ) {
      return `${value.toLocaleString("fa-IR")}${suffix}`;
    }

    if (
      typeof value === "string" ||
      typeof value === "boolean"
    ) {
      return `${String(value)}${suffix}`;
    }

    return "ثبت نشده";
  }

  function calculateAge(dateValue) {
    if (!dateValue) return null;

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) {
      return null;
    }

    const now = new Date();

    let age =
      now.getFullYear() -
      date.getFullYear();

    const beforeBirthday =
      now.getMonth() < date.getMonth() ||
      (
        now.getMonth() === date.getMonth() &&
        now.getDate() < date.getDate()
      );

    if (beforeBirthday) {
      age--;
    }

    return age >= 0 && age <= 100
      ? age
      : null;
  }

  function renderPlayer(player, team) {
    const playerName =
      player.name ||
      player.fullName ||
      player.displayName ||
      "بازیکن";

    const position =
      player.position ||
      player.positionName ||
      "ثبت نشده";

    const teamName =
      team.nameFa ||
      team.name ||
      "تیم نامشخص";

    const leagueName =
      LEAGUE_LABELS[team.league] ||
      team.league ||
      "ثبت نشده";

    const birthDate =
      player.dateOfBirth ||
      player.birthDate ||
      player.dob ||
      "";

    const age =
      player.age ??
      calculateAge(birthDate);

    const photo = safeLocalAsset(
      player.photo ||
      player.image ||
      player.imageUrl ||
      player.avatar
    );

    const facts = [
      ["نام کامل", playerName],
      ["پست تخصصی", position],
      ["تیم فعلی", teamName],
      ["لیگ", leagueName],
      ["شماره پیراهن", player.number ?? player.jerseyNumber],
      ["ملیت", player.nationality || player.country],
      ["تاریخ تولد", birthDate ? dateText(birthDate) : null],
      ["سن", age],
      [
        "قد",
        player.height
          ? displayValue(
              player.height,
              typeof player.height === "number"
                ? " سانتی‌متر"
                : ""
            )
          : null
      ],
      ["پای تخصصی", player.foot || player.preferredFoot],
      ["محل تولد", player.placeOfBirth],
      ["وضعیت", player.status]
    ];

    const stats =
      player.seasonStats ||
      player.statistics ||
      player.stats ||
      {};

    const statAliases = [
      ["بازی", ["appearances", "apps", "matches"]],
      ["حضور در ترکیب اصلی", ["starts"]],
      ["دقایق بازی", ["minutes", "minutesPlayed"]],
      ["گل", ["goals"]],
      ["پاس گل", ["assists"]],
      ["کلین‌شیت", ["cleanSheets"]],
      ["کارت زرد", ["yellowCards"]],
      ["کارت قرمز", ["redCards"]]
    ];

    const statsRows = statAliases
      .map(([label, keys]) => {
        const key = keys.find(candidate =>
          stats[candidate] !== undefined &&
          stats[candidate] !== null &&
          stats[candidate] !== ""
        );

        return key
          ? `
            <tr>
              <th>${esc(label)}</th>
              <td>${esc(displayValue(stats[key]))}</td>
            </tr>
          `
          : "";
      })
      .filter(Boolean)
      .join("");

    const statsSeason =
      stats.season ||
      player.season ||
      "فصل ثبت نشده";

    const honors = Array.isArray(player.honors)
      ? player.honors
      : (
          Array.isArray(player.achievements)
            ? player.achievements
            : []
        );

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

            const year = item.year
              ? ` — ${item.year}`
              : "";

            return `
              <li>${esc(title)}${esc(year)}</li>
            `;
          }).join("")}
        </ul>
      `
      : emptyMessage(
          "افتخارات فردی این بازیکن در پایگاه داده ثبت نشده است."
        );

    const factsHtml = facts.map(([label, value]) => `
      <div class="f99-player-fact">
        <div class="f99-team-muted">${esc(label)}</div>
        <strong>${esc(displayValue(value))}</strong>
      </div>
    `).join("");

    const bio =
      player.bio ||
      player.description ||
      "";

    const imageHtml = photo
      ? `
        <img
          class="f99-player-photo"
          src="${esc(photo)}"
          alt="تصویر ${esc(playerName)}"
          loading="lazy"
        >
      `
      : `
        <div
          class="f99-player-photo-fallback"
          aria-hidden="true"
        >⚽</div>
      `;

    return `
      <button
        type="button"
        class="f99-player-back"
      >
        ← بازگشت به فهرست بازیکنان
      </button>

      <header class="f99-player-hero f99-player-profile-head">
        ${imageHtml}

        <div>
          <h2>${esc(playerName)}</h2>
          <p>${esc(position)} · ${esc(teamName)}</p>
          <p class="f99-team-muted">
            پروفایل بازیکن در فوتبال ۹۹
          </p>
        </div>
      </header>

      <section class="f99-player-group">
        <h3>مشخصات بازیکن</h3>
        <div class="f99-player-facts">
          ${factsHtml}
        </div>
      </section>

      <section class="f99-player-group">
        <h3>آمار فصل</h3>
        <p class="f99-team-muted">${esc(statsSeason)}</p>

        ${
          statsRows
            ? `
              <table class="f99-player-stats">
                <tbody>${statsRows}</tbody>
              </table>
            `
            : emptyMessage(
                "آمار فصل این بازیکن هنوز در پایگاه داده ثبت نشده است."
              )
        }
      </section>

      <section class="f99-player-group">
        <h3>افتخارات فردی</h3>
        ${honorsHtml}
      </section>

      ${
        bio
          ? `
            <section class="f99-player-group">
              <h3>درباره بازیکن</h3>
              <p>${esc(bio)}</p>
            </section>
          `
          : ""
      }

      <p class="f99-player-note">
        اطلاعاتی که در بانک محلی فوتبال ۹۹ ثبت نشده‌اند،
        عمداً خالی نمایش داده می‌شوند.
        هیچ آمار، سن، ملیت یا افتخاری حدس زده نشده است.
      </p>
    `;
  }

  async function openTeam(button) {
    const section = ensureProfile();
    const content = $("#f99-team-content", section);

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

      activeTeam = team;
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
            مسیر data/teams.json و اجرای سایت از طریق وب‌سرور
            را بررسی کن.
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

      if (cells.length < 2) {
        return;
      }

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

  // Capture clicks before page-level handlers can stop propagation.
  // Player buttons are checked first so they can never be mistaken for team controls.
  document.addEventListener("click", event => {
    const closest =
      event.target &&
      typeof event.target.closest === "function"
        ? selector => event.target.closest(selector)
        : () => null;

    // باز کردن پروفایل بازیکن
    const playerButton = closest(".f99-player-open");

    if (playerButton) {
      event.preventDefault();
      event.stopPropagation();

      const section = $("#f99-team-profile");
      const content = $("#f99-team-content", section);

      const rawIndex =
        playerButton.getAttribute("data-player-index");

      const index =
        rawIndex === null
          ? NaN
          : Number(rawIndex);

      const players =
        Array.isArray(activeTeam?.players)
          ? activeTeam.players
          : [];

      const player =
        Number.isInteger(index) && index >= 0
          ? players[index]
          : null;

      if (player && content) {
        content.innerHTML = renderPlayer(
          player,
          activeTeam
        );
      } else if (content) {
        content.innerHTML = `
          <p class="f99-team-error">
            اطلاعات این بازیکن در بانک محلی پیدا نشد.
            لطفاً دوباره وارد پروفایل تیم شو.
          </p>
        `;
      }

      return;
    }

    // بازگشت از پروفایل بازیکن به فهرست بازیکنان
    const playerBack = closest(".f99-player-back");

    if (playerBack) {
      event.preventDefault();
      event.stopPropagation();

      const content = $(
        "#f99-team-content",
        $("#f99-team-profile")
      );

      if (activeTeam && content) {
        content.innerHTML = renderTeam(activeTeam);
      }

      return;
    }

    // باز کردن پروفایل تیم
    const teamButton = closest(TEAM_BUTTON_SELECTOR);

    if (teamButton) {
      event.preventDefault();
      event.stopPropagation();

      openTeam(teamButton);
      return;
    }

    // بستن پنل هنگام رفتن به صفحه دیگر
    const navButton = closest("#mainNav button[data-page]");

    if (navButton) {
      const profile = $("#f99-team-profile");

      profile?.classList.remove("active");
      profile?.classList.add("hidden");
    }

  }, true);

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
      () => setTimeout(decorateStandingsRows, 0)
    );

    decorateStandingsRows();

    // Preload only the local JSON; a failed preload can be retried on click.
    getDatabase().catch(error =>
      console.error(
        "[Football 99] Local team database:",
        error
      )
    );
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
