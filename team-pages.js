/* Football 99 - team profiles (compatible with football99_news_connected.html) */
(() => {
  "use strict";
  const API = "https://site.api.espn.com/apis/site/v2/sports/soccer";
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const leagueCodes = {
    "english-premier-league":"eng.1",
    "spanish-la-liga":"esp.1",
    "bundesliga":"ger.1",
    "italian-serie-a":"ita.1",
    "french-ligue-1":"fra.1",
    "uefa-champions-league":"uefa.champions"
  };
  const normalize = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

  function styles() {
    if ($("f99ProfileStyles")) return;
    const style = document.createElement("style");
    style.id = "f99ProfileStyles";
    style.textContent = `
      #f99-team-profile{margin:18px 0;padding:18px;border:1px solid #dce7f3;border-radius:14px;background:#fff;display:none}
      #f99-team-profile.open{display:block}
      .f99-team-button{border:0;background:none;color:#0756a5;font:inherit;font-weight:700;cursor:pointer;text-align:right;padding:4px}
      .f99-team-button:hover{text-decoration:underline}
      .f99-profile-head{display:flex;align-items:center;gap:14px;flex-wrap:wrap;background:#073f83;color:white;padding:16px;border-radius:12px}
      .f99-profile-head img{width:64px;height:64px;object-fit:contain;background:white;border-radius:50%;padding:5px}
      .f99-profile-head h3{margin:0;color:white}
      .f99-profile-muted{color:#718096;font-size:13px}
      .f99-profile-close{margin-bottom:12px}
      .f99-profile-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}
      .f99-profile-card{padding:12px;border:1px solid #e1eaf4;border-radius:10px;margin:8px 0}
    `;
    document.head.appendChild(style);
  }

  function profileSection() {
    let section = $("f99-team-profile");
    if (section) return section;
    section = document.createElement("section");
    section.id = "f99-team-profile";
    section.innerHTML = `<button type="button" class="f99-profile-close" id="f99-profile-close">← بستن پروفایل</button><div id="f99-profile-content"></div>`;
    const teams = $("teams");
    if (teams) teams.insertBefore(section, $("teamList"));
    else document.querySelector("main")?.appendChild(section);
    $("f99-profile-close").addEventListener("click", () => section.classList.remove("open"));
    return section;
  }

  async function getTeam(leagueCode, name) {
    const url = `${API}/${encodeURIComponent(leagueCode)}/teams?limit=500`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`ESPN HTTP ${response.status}`);
    const data = await response.json();
    const teams = data.sports?.[0]?.leagues?.[0]?.teams || data.teams || [];
    const entries = teams.map(item => item.team || item).filter(Boolean);
    const wanted = normalize(name);
    return entries.find(team => normalize(team.displayName || team.name) === wanted)
      || entries.find(team => normalize(team.displayName || team.name).includes(wanted) || wanted.includes(normalize(team.displayName || team.name)))
      || null;
  }

  async function fetchJson(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  }

  function extractPlayers(data) {
    const roster = data.athletes || data.roster || data.items || [];
    const groups = Array.isArray(roster) ? roster : [];
    return groups.map(item => item.athlete || item).filter(p => p && (p.fullName || p.displayName || p.name));
  }

  function playerMarkup(players) {
    if (!players.length) return `<p class="f99-profile-muted">فهرست بازیکنان از منبع در دسترس دریافت نشد.</p>`;
    return `<div class="f99-profile-list">${players.map(p => {
      const pos = p.position?.displayName || p.position?.name || p.position?.abbreviation || "پست ثبت نشده";
      const num = p.jersey || p.jerseyNumber || "—";
      return `<div class="f99-profile-card"><strong>${esc(num)} · ${esc(p.fullName || p.displayName || p.name)}</strong><div class="f99-profile-muted">${esc(pos)}</div></div>`;
    }).join("")}</div>`;
  }

  async function openProfile(name, league) {
    const section = profileSection();
    const content = $("f99-profile-content");
    section.classList.add("open");
    content.innerHTML = `<p>در حال دریافت اطلاعات ${esc(name)}…</p>`;
    section.scrollIntoView({behavior:"smooth", block:"start"});
    const code = leagueCodes[league.slug];
    if (!code) {
      content.innerHTML = `<div class="f99-profile-head"><h3>${esc(name)}</h3></div><p class="f99-profile-muted">برای این رقابت هنوز اتصال مستقیم به منبع ESPN تعریف نشده است. اطلاعات حدسی نمایش داده نمی‌شود.</p>`;
      return;
    }
    try {
      const team = await getTeam(code, name);
      if (!team) throw new Error("تیم در فهرست ESPN پیدا نشد");
      const id = team.id;
      const logo = team.logos?.[0]?.href || team.logo || "";
      const base = `${API}/${encodeURIComponent(code)}/teams/${encodeURIComponent(id)}`;
      const [rosterResult, scheduleResult] = await Promise.allSettled([
        fetchJson(`${base}/roster?limit=500`),
        fetchJson(`${base}/schedule`)
      ]);
      const roster = rosterResult.status === "fulfilled" ? rosterResult.value : {};
      const schedule = scheduleResult.status === "fulfilled" ? scheduleResult.value : {};
      const players = extractPlayers(roster);
      const venue = team.venue?.fullName || team.venue?.name || "در منبع موجود نیست";
      const events = Array.isArray(schedule.events) ? schedule.events : [];
      const now = Date.now();
      const previous = events.filter(e => new Date(e.date).getTime() < now).slice(-3).reverse();
      const next = events.filter(e => new Date(e.date).getTime() >= now).slice(0, 2);
      const match = e => {
        const c = e.competitions?.[0];
        const sides = c?.competitors || [];
        const home = sides.find(x => x.homeAway === "home") || sides[0];
        const away = sides.find(x => x.homeAway === "away") || sides[1];
        const score = x => x?.score ?? "";
        const hasScore = score(home) !== "" && score(away) !== "";
        const label = x => x?.team?.displayName || "تیم";
        const date = e.date ? new Date(e.date).toLocaleString("fa-IR", {dateStyle:"medium", timeStyle:"short"}) : "زمان نامشخص";
        return `<div class="f99-profile-card"><strong>${esc(label(home))} ${hasScore ? esc(score(home)) : ""} - ${hasScore ? esc(score(away)) : ""} ${esc(label(away))}</strong><div class="f99-profile-muted">${esc(date)}</div></div>`;
      };
      content.innerHTML = `
        <div class="f99-profile-head">${logo ? `<img src="${esc(logo)}" alt="" onerror="this.remove()">` : ""}<div><h3>${esc(team.displayName || name)}</h3><div>ورزشگاه: ${esc(venue)}</div></div></div>
        <h3>بازیکنان بزرگسال</h3>${playerMarkup(players)}
        <div class="f99-profile-list"><div><h3>سه مسابقه قبلی</h3>${previous.length ? previous.map(match).join("") : `<p class="f99-profile-muted">اطلاعات مسابقات قبلی موجود نیست.</p>`}</div><div><h3>دو مسابقه آینده</h3>${next.length ? next.map(match).join("") : `<p class="f99-profile-muted">اطلاعات مسابقات آینده موجود نیست.</p>`}</div></div>
        <p class="f99-profile-muted">اطلاعات فقط در صورت دریافت از منبع نمایش داده شده‌اند؛ افتخارات و سال تأسیس هنوز از پایگاه داده سایت تأمین نمی‌شوند.</p>`;
    } catch
