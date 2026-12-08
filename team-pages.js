/* Football 99 - profiles opened from league standings */
(() => {
  "use strict";

  const API = "https://site.api.espn.com/apis/site/v2/sports/soccer";
  const $ = id => document.getElementById(id);

  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));

  const leagueCodes = {
    "iran-pro-league": "irn.1",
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

  const persian = name =>
    window.toPersianTeamName
      ? window.toPersianTeamName(name)
      : name;

  const profile = () => $("f99-team-profile");
  const content = () => $("f99-profile-content");

  const style = document.createElement("style");

  style.textContent = `
    .f99-team-profile-link {
      border: 0;
      background: transparent;
      color: #7dc8ff;
      font: inherit;
      font-weight: 700;
      cursor: pointer;
      padding: 2px 4px;
      text-align: right;
    }

    .f99-team-profile-link:hover {
      text-decoration: underline;
      color: #fff;
    }

    #f99-team-profile {
      margin-top: 18px;
      padding: 18px;
      background: #10233d;
      color: #f4f8ff;
      border: 1px solid #294463;
      border-radius: 16px;
    }

    #f99-team-profile h2,
    #f99-team-profile h3 {
      color: #f4f8ff;
      margin: 8px 0;
    }

    .f99-profile-hero {
      display: flex;
      align-items: center;
      gap: 14px;
      flex-wrap: wrap;
      padding: 16px;
      border-radius: 13px;
      background: linear-gradient(135deg, #073b78, #1265a8);
    }

    .f99-profile-hero img {
      width: 76px;
      height: 76px;
      object-fit: contain;
      background: #fff;
      border-radius: 50%;
      padding: 7px;
    }

    .f99-profile-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
      gap: 10px;
      margin: 12px 0;
    }

    .f99-profile-box {
      padding: 12px;
      border: 1px solid #294463;
      border-radius: 11px;
      background: #142c4b;
      margin: 7px 0;
    }

    .f99-profile-muted {
      color: #a9bad0;
      font-size: 13px;
    }

    .f99-profile-players {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
      gap: 8px;
    }

    .f99-profile-player {
      padding: 9px;
      border: 1px solid #294463;
      border-radius: 9px;
      background: #142c4b;
    }

    .f99-profile-back {
      margin-bottom: 12px;
      padding: 8px 14px;
      border: 0;
      border-radius: 8px;
      cursor: pointer;
    }
  `;

  document.head.appendChild(style);

  async function getTeam(code, name) {
    const response = await fetch(
      `${API}/${encodeURIComponent(code)}/teams?limit=500`
    );

    if (!response.ok) {
      throw new Error(`منبع اطلاعات تیم پاسخ نداد (${response.status})`);
    }

    const data = await response.json();

    const list =
      data.sports?.[0]?.leagues?.[0]?.teams ||
      data.teams ||
      [];

    const teams = list
      .map(x => x.team || x)
      .filter(Boolean);

    const key = normalize(name);

    return teams.find(
      t => normalize(t.displayName || t.name) === key
    ) || teams.find(t =>
      normalize(t.displayName || t.name).includes(key) ||
      key.includes(normalize(t.displayName || t.name))
    ) || null;
  }

  async function json(url) {
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    return response.json();
  }

  function collectPlayers(data) {
    const root =
      data.athletes ||
      data.roster ||
      data.items ||
      [];

    const found = new Map();

    const visit = x => {
      if (!x || typeof x !== "object") return;

      if (Array.isArray(x)) {
        return x.forEach(visit);
      }

      if (
        x.id &&
        (x.fullName || x.displayName || x.firstName || x.lastName)
      ) {
        found.set(String(x.id), x);
      }

      Object.values(x).forEach(v => {
        if (v && typeof v === "object") visit(v);
      });
    };

    visit(root);

    return [...found.values()].filter(p => {
      const dob = p.dateOfBirth || p.birthDate;

      if (!dob) return false;

      const age =
        (Date.now() - new Date(dob).getTime()) /
        31557600000;

      return Number.isFinite(age) && age >= 18;
    });
  }

  function fixtureMarkup(event) {
    const c = event.competitions?.[0] || event;
    const sides = c.competitors || [];

    const home =
      sides.find(x => x.homeAway === "home") ||
      sides[0];

    const away =
      sides.find(x => x.homeAway === "away") ||
      sides[1];

    const score = x => x?.score ?? "";

    const scored =
      score(home) !== "" &&
      score(away) !== "";

    const date = event.date
      ? new Date(event.date).toLocaleString("fa-IR", {
          dateStyle: "medium",
          timeStyle: "short"
        })
      : "زمان نامشخص";

    const label = x =>
      persian(
        x?.team?.displayName ||
        x?.team?.name ||
        "تیم"
      );

    return `
      <div class="f99-profile-box">
        <strong>
          ${esc(label(home))}
          ${scored ? esc(score(home)) : ""}
          -
          ${scored ? esc(score(away)) : ""}
          ${esc(label(away))}
        </strong>

        <div class="f99-profile-muted">
          ${esc(date)}
        </div>
      </div>
    `;
  }

  async function open(name, slug) {
    const panel = profile();

    if (!panel || !content()) {
      console.error("بخش پروفایل تیم در HTML پیدا نشد.");
      return;
    }

    panel.classList.remove("hidden");

    content().innerHTML =
      "<p>در حال دریافت اطلاعات تیم…</p>";

    panel.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

    const code = leagueCodes[slug];

    if (!code) {
      content().textContent =
        "برای این رقابت منبع اطلاعاتی تعریف نشده است.";
      return;
    }

    try {
      const team = await getTeam(code, name);

      if (!team) {
        throw new Error("تیم در منبع داده پیدا نشد");
      }

      const id = team.id;

      const base =
        `${API}/${encodeURIComponent(code)}/teams/${encodeURIComponent(id)}`;

      const [rosterResult, scheduleResult] =
        await Promise.allSettled([
          json(`${base}/roster?limit=500`),
          json(`${base}/schedule`)
        ]);

      const players =
        rosterResult.status === "fulfilled"
          ? collectPlayers(rosterResult.value)
          : [];

      const events =
        scheduleResult.status === "fulfilled"
          ? (scheduleResult.value.events || [])
          : [];

      const now = Date.now();

      const past = events
        .filter(e => new Date(e.date).getTime() < now)
        .slice(-3)
        .reverse();

      const future = events
        .filter(e => new Date(e.date).getTime() >= now)
        .slice(0, 3);

      const logo =
        team.logos?.[0]?.href ||
        team.logo ||
        "";

      const venue =
        team.venue?.fullName ||
        team.venue?.name ||
        "اطلاعات ورزشگاه موجود نیست";

      const country =
        team.location ||
        team.country ||
        "—";

      const teamName =
        persian(team.displayName || name);

      content().innerHTML = `
        <div class="f99-profile-hero">

          ${
            logo
              ? `<img
                  src="${esc(logo)}"
                  alt="لوگوی ${esc(teamName)}"
                  onerror="this.remove()"
                >`
              : ""
          }

          <div>
            <h2>${esc(teamName)}</h2>
            <div>${esc(country)}</div>

            <div class="f99-profile-muted">
              ${esc(slug.replaceAll("-", " "))}
            </div>
          </div>
        </div>

        <div class="f99-profile-grid">

          <div class="f99-profile-box">
            <strong>ورزشگاه</strong>
            <div>${esc(venue)}</div>
          </div>

          <div class="f99-profile-box">
            <strong>نام رسمی</strong>
            <div>
              ${esc(team.displayName || team.name || name)}
            </div>
          </div>

        </div>

        <h3>بازیکنان بزرگسال</h3>

        ${
          players.length
            ? `
              <div class="f99-profile-players">
                ${players.map(p => `
                  <div class="f99-profile-player">

                    <strong>
                      ${esc(p.jersey || p.jerseyNumber || "—")}
                      ·
                      ${esc(p.fullName || p.displayName || p.name)}
                    </strong>

                    <div class="f99-profile-muted">
                      ${esc(
                        p.position?.displayName ||
                        p.position?.name ||
                        "پست ثبت نشده"
                      )}
                    </div>

                  </div>
                `).join("")}
              </div>
            `
            : `
              <p class="f99-profile-muted">
                فهرست بازیکنان بزرگسال از منبع دریافت نشد.
              </p>
            `
        }

        <div class="f99-profile-grid">

          <div>
            <h3>سه مسابقهٔ اخیر</h3>

            ${
              past.length
                ? past.map(fixtureMarkup).join("")
                : `
                  <p class="f99-profile-muted">
                    اطلاعات مسابقات اخیر موجود نیست.
                  </p>
                `
            }
          </div>

          <div>
            <h3>سه مسابقهٔ آینده</h3>

            ${
              future.length
                ? future.map(fixtureMarkup).join("")
                : `
                  <p class="f99-profile-muted">
                    اطلاعات مسابقات آینده موجود نیست.
                  </p>
                `
            }
          </div>

        </div>

        <p class="f99-profile-muted">
          اطلاعاتی که منبع ارائه نکرده، حدس زده نمی‌شود.
          اطلاعات افتخارات و سال تأسیس در این نسخه تأیید نشده‌اند.
        </p>
      `;

    } catch (error) {
      content().innerHTML = `
        <p class="f99-profile-muted">
          اطلاعات پروفایل دریافت نشد:
          ${esc(error.message)}.
          ممکن است منبع برای این لیگ داده‌ای نداشته باشد.
        </p>
      `;
    }
  }

  document.addEventListener("click", event => {
    const button = event.target.closest(
      '[data-team-profile="1"]'
    );

    if (!button) return;

    open(
      button.dataset.teamName,
      button.dataset.teamLeague
    );
  });

  $("f99-profile-close")?.addEventListener(
    "click",
    () => profile()?.classList.add("hidden")
  );

})();
