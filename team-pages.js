/* Football 99 - Team profile pages
   Team rows must have data-team-id, data-team-league, data-team-name attributes.
*/
(() => {
  "use strict";

  const API = "https://site.api.espn.com/apis/site/v2/sports/soccer";
  const $ = (selector, root = document) => root.querySelector(selector);

  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[ch]);

  const dateText = value => {
    if (!value) return "زمان نامشخص";
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? "زمان نامشخص"
      : date.toLocaleString("fa-IR", { dateStyle: "medium", timeStyle: "short" });
  };

  function addStyles() {
    if ($("#f99-team-style")) return;
    const style = document.createElement("style");
    style.id = "f99-team-style";
    style.textContent = `
      .f99-team-open{border:0;background:transparent;color:#0756a5;font:inherit;font-weight:700;cursor:pointer;text-decoration:underline;text-underline-offset:3px;padding:4px}
      .f99-team-open:hover{color:#0878d1}
      #f99-team-profile{display:none}
      #f99-team-profile.active{display:block}
      .f99-team-hero{display:flex;align-items:center;gap:18px;flex-wrap:wrap;padding:18px;border-radius:14px;background:linear-gradient(135deg,#063b83,#0878d1);color:white}
      .f99-team-hero img{width:88px;height:88px;object-fit:contain;background:#fff;border-radius:50%;padding:8px}
      .f99-team-hero h2{color:white;border:0;padding:0;margin:0}
      .f99-team-meta{display:flex;gap:10px;flex-wrap:wrap;margin-top:8px;font-size:13px;color:#e5f1ff}
      .f99-team-columns{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px}
      .f99-team-match,.f99-player-row{border:1px solid #e1eaf4;border-radius:10px;padding:11px;margin:8px 0;background:#fbfdff}
      .f99-team-match strong{display:block;color:#0756a5}
      .f99-team-back{margin-bottom:12px}
      .f99-team-error{color:#9b1c1c;background:#fff1f1;padding:12px;border-radius:9px}
      .f99-team-muted{color:#77869a;font-size:13px}
      .f99-team-player-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:8px}
      .f99-team-player-grid .f99-player-row{margin:0}
    `;
    document.head.appendChild(style);
  }

  function ensureProfile() {
    let section = $("#f99-team-profile");
    if (section) return section;
    section = document.createElement("section");
    section.id = "f99-team-profile";
    section.innerHTML = `
      <button type="button" class="f99-team-back" id="f99-team-back">← بازگشت به سایت</button>
      <div id="f99-team-content"><p class="loading">در حال دریافت اطلاعات تیم...</p></div>
    `;
    const anchor = $("#teams") || $("#tables");
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(section, anchor.nextSibling);
    else $(".container")?.appendChild(section);
    $("#f99-team-back", section).addEventListener("click", () => {
      section.classList.remove("active");
      const target = $("#teams") || $("#tables");
      target?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    return section;
  }

  function collectPlayers(data) {
    const found = new Map();
    const visit = obj => {
      if (!obj || typeof obj !== "object") return;
      if (Array.isArray(obj)) {
        obj.forEach(visit);
        return;
      }
      const looksLikePlayer = obj.id && (obj.fullName || obj.displayName || obj.firstName || obj.lastName);
      if (looksLikePlayer) found.set(String(obj.id), obj);
      Object.values(obj).forEach(value => {
        if (value && typeof value === "object") visit(value);
      });
    };
    visit(data);
    return [...found.values()];
  }

  function collectEvents(data) {
    if (Array.isArray(data?.events)) return data.events;
    if (Array.isArray(data?.schedule)) return data.schedule;
    const result = [];
    const visit = obj => {
      if (!obj || typeof obj !== "object") return;
      if (Array.isArray(obj)) return obj.forEach(visit);
      if (obj.date && (obj.competitions || obj.competitors)) result.push(obj);
      Object.values(obj).forEach(value => {
        if (value && typeof value === "object") visit(value);
      });
    };
    visit(data);
    return [...new Map(result.map(e => [e.id || `${e.date}-${e.name}`, e])).values()];
  }

  function matchCard(event, teamId) {
    const competition = event.competitions?.[0] || event;
    const competitors = competition.competitors || [];
    const home = competitors.find(c => c.homeAway === "home") || competitors[0];
    const away = competitors.find(c => c.homeAway === "away") || competitors[1];
    const teamName = c => c?.team?.displayName || c?.team?.name || "تیم";
    const score = c => c?.score ?? "";
    const status = event.status?.type?.detail || competition.status?.type?.detail || "";
    const hasScore = score(home) !== "" && score(away) !== "";
    return `
      <article class="f99-team-match">
        <strong>${esc(teamName(home))} ${hasScore ? esc(score(home)) : ""} - ${hasScore ? esc(score(away)) : ""} ${esc(teamName(away))}</strong>
        <div class="f99-team-muted">${esc(dateText(event.date))}</div>
        <div class="f99-team-muted">${esc(status || (event.name || ""))}</div>
      </article>`;
  }

  async function loadHonors(teamId) {
    try {
      const response = await fetch("data/team-honors.json", { cache: "no-store" });
      if (!response.ok) return [];
      const data = await response.json();
      const honors = data[String(teamId)];
      return Array.isArray(honors) ? honors : [];
    } catch {
      return [];
    }
  }

  async function openTeam(button) {
    const league = button.dataset.teamLeague;
    const id = button.dataset.teamId;
    const fallbackName = button.dataset.teamName || "تیم";
    if (!league || !id) {
      alert("شناسه این تیم هنوز به اطلاعات مسابقات متصل نشده است.");
      return;
    }

    const section = ensureProfile();
    const content = $("#f99-team-content", section);
    section.classList.add("active");
    section.scrollIntoView({ behavior: "smooth", block: "start" });
    content.innerHTML = '<p class="loading">در حال دریافت اطلاعات تیم...</p>';

    try {
      const base = `${API}/${encodeURIComponent(league)}/teams/${encodeURIComponent(id)}`;
      const requests = await Promise.allSettled([
        fetch(`${base}?enable=roster`).then(r => { if (!r.ok) throw new Error("team"); return r.json(); }),
        fetch(`${base}/roster?limit=500`).then(r => { if (!r.ok) throw new Error("roster"); return r.json(); }),
        fetch(`${base}/schedule`).then(r => { if (!r.ok) throw new Error("schedule"); return r.json(); }),
        loadHonors(id)
      ]);

      const teamData = requests[0].status === "fulfilled" ? requests[0].value : {};
      const rosterData = requests[1].status === "fulfilled" ? requests[1].value : {};
      const scheduleData = requests[2].status === "fulfilled" ? requests[2].value : {};
      const honors = requests[3].status === "fulfilled" ? requests[3].value : [];

      const team = teamData.team || teamData;
      const name = team.displayName || team.name || fallbackName;
      const logo = team.logos?.[0]?.href || team.logo || button.dataset.teamLogo || "";
      const venue = team.venue?.fullName || team.venue?.name || "اطلاعات ورزشگاه موجود نیست";
      const coach = team.coach?.fullName || team.coach?.displayName || "اطلاعات سرمربی موجود نیست";
      const founded = team.founded || team.established || "—";
      const players = collectPlayers(rosterData);
      const events = collectEvents(scheduleData).sort((a,b) => new Date(a.date) - new Date(b.date));
      const now = Date.now();
      const previous = events.filter(e => new Date(e.date).getTime() < now).slice(-3).reverse();
      const upcoming = events.filter(e => new Date(e.date).getTime() >= now).slice(0,2);

      const previousHtml = previous.length
        ? previous.map(e => matchCard(e, id)).join("")
        : '<p class="f99-team-muted">سه مسابقه قبلی در منبع داده پیدا نشد.</p>';
      const upcomingHtml = upcoming.length
        ? upcoming.map(e => matchCard(e, id)).join("")
        : '<p class="f99-team-muted">دو مسابقه آینده در منبع داده پیدا نشد.</p>';

      const playersHtml = players.length
        ? players.map(p => {
            const fullName = p.fullName || p.displayName || [p.firstName,p.lastName].filter(Boolean).join(" ") || "بازیکن";
            const position = p.position?.displayName || p.position?.name || p.position?.abbreviation || "پست ثبت نشده";
            const number = p.jersey || p.jerseyNumber || "—";
            return `<div class="f99-player-row"><strong>${esc(number)} · ${esc(fullName)}</strong><div class="f99-team-muted">${esc(position)}</div></div>`;
          }).join("")
        : '<p class="f99-team-muted">فهرست بازیکنان از منبع فعلی دریافت نشد.</p>';

      const honorsHtml = honors.length
        ? `<ul>${honors.map(h => `<li>${esc(typeof h === "string" ? h : `${h.title || h.name || "افتخار"}${h.year ? " - " + h.year : ""}`)}</li>`).join("")}</ul>`
        : '<p class="f99-team-muted">افتخارات این تیم هنوز در پایگاه داده فوتبال ۹۹ ثبت نشده است؛ برای جلوگیری از نمایش اطلاعات نادرست، فعلاً موردی درج نشده.</p>';

      content.innerHTML = `
        <div class="f99-team-hero">
          ${logo ? `<img src="${esc(logo)}" alt="لوگوی ${esc(name)}" onerror="this.hidden=true">` : ""}
          <div>
            <h2>${esc(name)}</h2>
            <div class="f99-team-meta">
              <span>🏟️ ${esc(venue)}</span>
              <span>👔 ${esc(coach)}</span>
              <span>📅 تأسیس: ${esc(founded)}</span>
            </div>
          </div>
        </div>
        <div class="f99-team-columns">
          <div><h3>⏮️ سه بازی قبلی</h3>${previousHtml}</div>
          <div><h3>⏭️ دو بازی آینده</h3>${upcomingHtml}</div>
        </div>
        <h3>👥 بازیکنان و پست‌ها</h3>
        <div class="f99-team-player-grid">${playersHtml}</div>
        <h3>🏆 افتخارات تیم</h3>
        ${honorsHtml}
        <p class="f99-team-muted">اطلاعات زنده از منبع داده مسابقات دریافت می‌شود؛ مواردی که منبع ارائه نکند، حدس زده نمی‌شوند.</p>
      `;
    } catch (error) {
      content.innerHTML = '<p class="f99-team-error">دریافت اطلاعات تیم با مشکل روبه‌رو شد. کمی بعد دوباره تلاش کن.</p>';
    }
  }

  function decorateStandingsRows() {
    const leagueSelect = $("#leagueSelect");
    const league = leagueSelect?.value;
    const body = $("#tableBody");
    if (!league || !body) return;
    body.querySelectorAll("tr").forEach(row => {
      if (row.dataset.f99Decorated === "1") return;
      const cells = row.querySelectorAll("td");
      if (cells.length < 2) return;
      const teamCell = cells[1];
      const teamName = teamCell.textContent.trim();
      if (!teamName || teamName === "تیم") return;
      const id = row.dataset.teamId || teamCell.dataset.teamId;
      if (!id) return;
      const logo = row.dataset.teamLogo || "";
      teamCell.innerHTML = `<button type="button" class="f99-team-open" data-team-id="${esc(id)}" data-team-league="${esc(league)}" data-team-name="${esc(teamName)}" data-team-logo="${esc(logo)}">${esc(teamName)}</button>`;
      row.dataset.f99Decorated = "1";
    });
  }

  document.addEventListener("click", event => {
    const button = event.target.closest(".f99-team-open");
    if (button) openTeam(button);
  });

  document.addEventListener("DOMContentLoaded", () => {
    addStyles();
    ensureProfile();
    const body = $("#tableBody");
    if (body) new MutationObserver(decorateStandingsRows).observe(body, { childList: true, subtree: true });
    $("#leagueSelect")?.addEventListener("change", () => setTimeout(decorateStandingsRows, 300));
    decorateStandingsRows();
  });
})();
