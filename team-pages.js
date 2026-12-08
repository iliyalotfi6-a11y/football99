/* Football 99 - Team Profiles
   Compatible with index.html:
   #teams, #teamList, data-team-name, data-league-slug
*/
(() => {
  "use strict";

  const API = "https://site.api.espn.com/apis/site/v2/sports/soccer";
  const $ = (id, root = document) => root.getElementById(id);

  const LEAGUE_CODES = Object.freeze({
    "english-premier-league": "eng.1",
    "spanish-la-liga": "esp.1",
    "bundesliga": "ger.1",
    "italian-serie-a": "ita.1",
    "french-ligue-1": "fra.1",
    "uefa-champions-league": "uefa.champions"
  });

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
    .replace(/[^a-z0-9]/g, "");

  function addStyles() {
    if ($("f99-team-profile-style")) return;

    const style = document.createElement("style");
    style.id = "f99-team-profile-style";

    style.textContent = `
      #f99-team-profile {
        display:none;
        margin:18px 0;
        padding:18px;
        border:1px solid var(--line,#29445f);
        border-radius:14px;
        background:var(--panel,#10243a);
        color:var(--text,#eef5ff);
      }

      #f99-team-profile.is-open {
        display:block;
      }

      #f99-team-profile .f99-profile-head {
        display:flex;
        align-items:center;
        gap:14px;
        flex-wrap:wrap;
        padding:16px;
        border-radius:12px;
        background:linear-gradient(135deg,#073b7b,#0878c9);
        color:#fff;
      }

      #f99-team-profile .f99-profile-head img {
        width:64px;
        height:64px;
        object-fit:contain;
        padding:5px;
        border-radius:50%;
        background:#fff;
      }

      #f99-team-profile .f99-profile-head h3 {
        margin:0;
        color:#fff;
      }

      #f99-team-profile .f99-profile-muted {
        color:var(--muted,#a9bad0);
        font-size:13px;
      }

      #f99-team-profile .f99-profile-grid {
        display:grid;
        grid-template-columns:repeat(auto-fit,minmax(220px,1fr));
        gap:10px;
      }

      #f99-team-profile .f99-profile-card {
        margin:8px 0;
        padding:12px;
        border:1px solid var(--line,#29445f);
        border-radius:10px;
        background:var(--panel2,#142d48);
      }

      #f99-team-profile .f99-profile-close {
        margin-bottom:12px;
      }

      #f99-team-profile .f99-profile-section-title {
        margin:18px 0 8px;
      }

      #f99-team-profile .f99-profile-error {
        padding:12px;
        border-radius:9px;
        background:#482626;
        color:#ffe3e3;
      }
    `;

    document.head.appendChild(style);
  }

  function ensureProfile() {
    let section = $("f99-team-profile");

    if (section) return section;

    section = document.createElement("section");
    section.id = "f99-team-profile";
    section.setAttribute("aria-live", "polite");

    section.innerHTML = `
      <button type="button" class="f99-profile-close" id="f99-profile-close">
        ← بستن پروفایل
      </button>
      <div id="f99-profile-content"></div>
    `;

    const teamsSection = $("teams");
    const teamList = $("teamList");

    if (teamsSection && teamList && teamList.parentNode === teamsSection) {
      teamsSection.insertBefore(section, teamList);
    } else if (teamsSection) {
      teamsSection.appendChild(section);
    } else {
      document.querySelector("main")?.appendChild(section);
    }

    $("f99-profile-close").addEventListener("click", () => {
      section.classList.remove("is-open");
    });

    return section;
  }

  async function fetchJson(url) {
    const response = await fetch(url, {
      headers: {
        "Accept": "application/json"
      },
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error(`خطای سرور (${response.status})`);
    }

    return response.json();
  }

  function getTeamEntries(data) {
    const candidates = [
      data?.sports?.[0]?.leagues?.[0]?.teams,
      data?.leagues?.[0]?.teams,
      data?.teams
    ];

    const list = candidates.find(Array.isArray) || [];

    return list
      .map(item => item?.team || item)
      .filter(Boolean);
  }

  async function findTeam(leagueCode, requestedName) {
    const url = `${API}/${encodeURIComponent(leagueCode)}/teams?limit=500`;

    const data = await fetchJson(url);
    const teams = getTeamEntries(data);
    const wanted = normalize(requestedName);

    const exact = teams.find(team =>
      [
        team.displayName,
        team.name,
        team.shortDisplayName,
        team.location
      ].some(value => normalize(value) === wanted)
    );

    if (exact) return exact;

    const matches = teams.filter(team => {
      const names = [
        team.displayName,
        team.name,
        team.shortDisplayName
      ].map(normalize).filter(Boolean);

      return names.some(name =>
        name.includes(wanted) || wanted.includes(name)
      );
    });

    return matches.length === 1 ? matches[0] : null;
  }

  function collectPlayers(data) {
    const found = new Map();

    function visit(node) {
      if (!node || typeof node !== "object") return;

      if (Array.isArray(node)) {
        node.forEach(visit);
        return;
      }

      const hasName = node.fullName ||
        node.displayName ||
        (node.firstName && node.lastName);

      if (hasName && (node.id || node.uid)) {
        const id = String(node.id || node.uid);
        found.set(id, node);
      }

      Object.values(node).forEach(value => {
        if (value && typeof value === "object") {
          visit(value);
        }
      });
    }

    visit(data);

    return [...found.values()];
  }

  function ageOnToday(dateValue) {
    if (!dateValue) return null;

    const dob = new Date(dateValue);

    if (Number.isNaN(dob.getTime())) return null;

    const today = new Date();

    let age = today.getFullYear() - dob.getFullYear();

    const beforeBirthday =
      today.getMonth() < dob.getMonth() ||
      (
        today.getMonth() === dob.getMonth() &&
        today.getDate() < dob.getDate()
      );

    if (beforeBirthday) age--;

    return age >= 0 && age <= 60 ? age : null;
  }

  function playerPosition(player) {
    return player.position?.displayName ||
      player.position?.name ||
      player.position?.abbreviation ||
      "پست ثبت نشده";
  }

  function renderPlayers(players) {
    const adultPlayers = players
      .map(player => ({
        player,
        age: ageOnToday(player.dateOfBirth || player.birthDate)
      }))
      .filter(item => item.age !== null && item.age >= 18)
      .sort((a, b) => {
        const order = player => {
          const p = normalize(playerPosition(player));

          if (/goalkeeper|keeper|دروازه/.test(p)) return 0;
          if (/defender|back|مدافع/.test(p)) return 1;
          if (/midfielder|هافبک/.test(p)) return 2;
          if (/forward|striker|مهاجم/.test(p)) return 3;

          return 4;
        };

        return order(a.player) - order(b.player);
      });

    if (!adultPlayers.length) {
      return `
        <p class="f99-profile-muted">
          بازیکن بزرگسالی که سن او در منبع قابل تأیید باشد دریافت نشد.
          بازیکنان بدون تاریخ تولد برای جلوگیری از نمایش اشتباه حذف شده‌اند.
        </p>
      `;
    }

    return `
      <div class="f99-profile-grid">
        ${adultPlayers.map(({ player }) => {
          const name = player.fullName ||
            player.displayName ||
            [player.firstName, player.lastName]
              .filter(Boolean)
              .join(" ");

          const number = player.jersey ||
            player.jerseyNumber ||
            "—";

          return `
            <article class="f99-profile-card">
              <strong>${esc(number)} · ${esc(name)}</strong>
              <div class="f99-profile-muted">
                ${esc(playerPosition(player))}
              </div>
            </article>
          `;
        }).join("")}
      </div>
    `;
  }

  function getEvents(data) {
    if (Array.isArray(data?.events)) return data.events;
    if (Array.isArray(data?.schedule)) return data.schedule;

    const events = [];

    function visit(node) {
      if (!node || typeof node !== "object") return;

      if (Array.isArray(node)) {
        node.forEach(visit);
        return;
      }

      if (node.date && (node.competitions || node.competitors)) {
        events.push(node);
      }

      Object.values(node).forEach(value => {
        if (value && typeof value === "object") {
          visit(value);
        }
      });
    }

    visit(data);

    return [...new Map(events.map(event => [
      String(event.id || `${event.date}-${event.name || ""}`),
      event
    ])).values()];
  }

  function eventIsCompleted(event) {
    const status = event.status?.type ||
      event.competitions?.[0]?.status?.type;

    return status?.completed === true ||
      status?.state === "post" ||
      status?.name === "STATUS_FINAL";
  }

  function eventCard(event) {
    const competition = event.competitions?.[0] || event;
    const competitors = competition.competitors || [];

    const home = competitors.find(item =>
      item.homeAway === "home"
    ) || competitors[0];

    const away = competitors.find(item =>
      item.homeAway === "away"
    ) || competitors[1];

    const teamName = item =>
      item?.team?.displayName ||
      item?.team?.name ||
      "تیم نامشخص";

    const completed = eventIsCompleted(event);

    const homeScore = completed ? (home?.score ?? "") : "";
    const awayScore = completed ? (away?.score ?? "") : "";

    const date = event.date
      ? new Date(event.date).toLocaleString("fa-IR", {
          dateStyle: "medium",
          timeStyle: "short"
        })
      : "زمان نامشخص";

    return `
      <article class="f99-profile-card">
        <strong>
          ${esc(teamName(home))}
          ${esc(homeScore)}
          -
          ${esc(awayScore)}
          ${esc(teamName(away))}
        </strong>

        <div class="f99-profile-muted">
          ${esc(date)}
        </div>

        ${
          !completed
            ? '<div class="f99-profile-muted">مسابقه هنوز با نتیجه نهایی ثبت نشده است.</div>'
            : ""
        }
      </article>
    `;
  }

  function validEventDate(event) {
    const time = new Date(event.date).getTime();

    return Number.isFinite(time) ? time : null;
  }

  async function openProfile(teamName, leagueSlug) {
    const section = ensureProfile();
    const content = $("f99-profile-content");

    const requestId =
      String(Date.now()) +
      Math.random().toString(16).slice(2);

    section.dataset.requestId = requestId;
    section.classList.add("is-open");

    content.innerHTML = `
      <p>در حال دریافت اطلاعات ${esc(teamName)}…</p>
    `;

    section.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

    const leagueCode = LEAGUE_CODES[leagueSlug];

    if (!leagueCode) {
      content.innerHTML = `
        <div class="f99-profile-head">
          <h3>${esc(teamName)}</h3>
        </div>

        <p class="f99-profile-muted">
          برای این لیگ هنوز منبع دادهٔ قابل اتکایی به سایت متصل نشده است.
          اطلاعات حدسی نمایش داده نمی‌شود و لیگ برتر ایران از فهرست سایت حذف نشده است.
        </p>
      `;

      return;
    }

    try {
      const team = await findTeam(leagueCode, teamName);

      if (section.dataset.requestId !== requestId) return;

      if (!team?.id) {
        throw new Error(
          "تیم با نام دقیق و یکتا در فهرست منبع پیدا نشد."
        );
      }

      const base =
        `${API}/${encodeURIComponent(leagueCode)}/teams/${encodeURIComponent(team.id)}`;

      const [
        rosterResult,
        scheduleResult,
        detailResult
      ] = await Promise.allSettled([
        fetchJson(`${base}/roster?limit=500`),
        fetchJson(`${base}/schedule`),
        fetchJson(base)
      ]);

      if (section.dataset.requestId !== requestId) return;

      const rosterData =
        rosterResult.status === "fulfilled"
          ? rosterResult.value
          : {};

      const scheduleData =
        scheduleResult.status === "fulfilled"
          ? scheduleResult.value
          : {};

      const detailData =
        detailResult.status === "fulfilled"
          ? detailResult.value
          : {};

      const details = detailData.team || detailData;

      const players = collectPlayers(rosterData);

      const events = getEvents(scheduleData)
        .map(event => ({
          event,
          time: validEventDate(event)
        }))
        .filter(item => item.time !== null)
        .sort((a, b) => a.time - b.time);

      const now = Date.now();

      const previous = events
        .filter(item =>
          item.time < now &&
          eventIsCompleted(item.event)
        )
        .slice(-3)
        .reverse();

      const upcoming = events
        .filter(item =>
          item.time >= now &&
          !eventIsCompleted(item.event)
        )
        .slice(0, 2);

      const logo =
        details.logos?.[0]?.href ||
        details.logo ||
        team.logos?.[0]?.href ||
        "";

      const venue =
        details.venue?.fullName ||
        details.venue?.name ||
        team.venue?.fullName ||
        team.venue?.name ||
        "در منبع موجود نیست";

      const founded =
        details.founded ||
        details.established ||
        team.founded ||
        "در منبع موجود نیست";

      content.innerHTML = `
        <div class="f99-profile-head">

          ${
            logo
              ? `<img src="${esc(logo)}"
                   alt="لوگوی ${esc(teamName)}"
                   onerror="this.remove()">`
              : ""
          }

          <div>
            <h3>
              ${esc(details.displayName || details.name || team.displayName || teamName)}
            </h3>

            <div>
              ورزشگاه: ${esc(venue)}
            </div>

            <div>
              سال تأسیس: ${esc(founded)}
            </div>
          </div>
        </div>

        <h3 class="f99-profile-section-title">
          بازیکنان بزرگسال
        </h3>

        ${
          rosterResult.status === "fulfilled"
            ? renderPlayers(players)
            : '<p class="f99-profile-muted">دریافت فهرست بازیکنان از منبع ناموفق بود.</p>'
        }

        <div class="f99-profile-grid">

          <div>
            <h3 class="f99-profile-section-title">
              سه مسابقه قبلی
            </h3>

            ${
              previous.length
                ? previous.map(item => eventCard(item.event)).join("")
                : '<p class="f99-profile-muted">مسابقهٔ قبلیِ پایان‌یافته در منبع پیدا نشد.</p>'
            }
          </div>

          <div>
            <h3 class="f99-profile-section-title">
              دو مسابقه آینده
            </h3>

            ${
              upcoming.length
                ? upcoming.map(item => eventCard(item.event)).join("")
                : '<p class="f99-profile-muted">مسابقهٔ آینده‌ای در منبع پیدا نشد.</p>'
            }
          </div>

        </div>

        <p class="f99-profile-muted">
          اطلاعات فقط از داده‌های دریافتی نمایش داده شده‌اند.
          افتخارات و ظرفیت ورزشگاه در این نسخه از منبع تأیید نشده‌اند.
        </p>
      `;

      if (
        rosterResult.status === "rejected" &&
        scheduleResult.status === "rejected" &&
        detailResult.status === "rejected"
      ) {
        throw new Error(
          "هیچ‌یک از سرویس‌های اطلاعات تیم پاسخ ندادند."
        );
      }

    } catch (error) {
      if (section.dataset.requestId !== requestId) return;

      content.innerHTML = `
        <div class="f99-profile-head">
          <h3>${esc(teamName)}</h3>
        </div>

        <p class="f99-profile-error">
          دریافت اطلاعات این تیم موفق نبود:
          ${esc(error.message || "خطای نامشخص")}
        </p>

        <button type="button" id="f99-profile-retry">
          تلاش دوباره
        </button>
      `;

      $("f99-profile-retry", section).addEventListener(
        "click",
        () => openProfile(teamName, leagueSlug)
      );
    }
  }

  function init() {
    addStyles();

    const teamList = $("teamList");

    if (!teamList) {
      console.error(
        "Football 99: عنصر #teamList در index.html پیدا نشد."
      );
      return;
    }

    teamList.addEventListener("click", event => {
      const button = event.target.closest(
        "button[data-team-name][data-league-slug]"
      );

      if (!button || !teamList.contains(button)) return;

      openProfile(
        button.dataset.teamName,
        button.dataset.leagueSlug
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
