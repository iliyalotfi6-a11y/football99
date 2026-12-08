/* Football 99 — local-only club profiles. No third-party data requests. */
(() => {
  'use strict';

  const DATA_URL = new URL('./data/teams.json', document.baseURI).href;
  const $ = (s, r = document) => r.querySelector(s);

  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;',
    '"': '&quot;', "'": '&#39;'
  }[c]));

  const normalize = v => String(v ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff]/g, '');

  const LEAGUE_ALIASES = {
    'iranproleague': 'iran-pro-league',
    'iran-pro-league': 'iran-pro-league',
    'englishpremierleague': 'english-premier-league',
    'english-premier-league': 'english-premier-league',
    'premierleague': 'english-premier-league',
    'epl': 'english-premier-league',
    'spanishlaliga': 'spanish-la-liga',
    'spanish-la-liga': 'spanish-la-liga',
    'laliga': 'spanish-la-liga',
    'esp1': 'spanish-la-liga',
    'bundesliga': 'bundesliga',
    'germanbundesliga': 'bundesliga',
    'italianseriea': 'italian-serie-a',
    'italian-serie-a': 'italian-serie-a',
    'seriea': 'italian-serie-a',
    'frenchligue1': 'french-ligue-1',
    'french-ligue-1': 'french-ligue-1',
    'ligue1': 'french-ligue-1',
    'uefachampionsleague': 'uefa-champions-league',
    'uefa-champions-league': 'uefa-champions-league',
    'championsleague': 'uefa-champions-league'
  };

  let dbPromise;

  function leagueKey(raw) {
    const value = normalize(raw);
    return LEAGUE_ALIASES[value] || raw;
  }

  function getDB() {
    if (!dbPromise) {
      dbPromise = fetch(DATA_URL, { cache: 'no-store' })
        .then(response => {
          if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
          }
          return response.json();
        })
        .then(data => {
          if (!data || typeof data !== 'object' || Array.isArray(data)) {
            throw new Error('ساختار JSON نامعتبر است.');
          }

          // قالب جدید
          if (
            data.leagues &&
            !Array.isArray(data.leagues) &&
            typeof data.leagues === 'object'
          ) {
            return data;
          }

          // قالب قدیمی
          if (Array.isArray(data.leagues) && data.profiles) {
            const converted = { ...data, leagues: {} };

            for (const item of data.leagues) {
              const key = leagueKey(item.slug || item.id);
              if (!key) continue;

              const raw = data.profiles[item.slug] ||
                          data.profiles[item.id] || {};

              const teams = Array.isArray(raw)
                ? raw
                : Object.entries(raw).map(([id, team]) => ({
                    id,
                    ...team
                  }));

              converted.leagues[key] = {
                name: item.name || key,
                teams
              };
            }

            return converted;
          }

          throw new Error('قالب teams.json شناخته نشد.');
        })
        .catch(error => {
          dbPromise = null;
          throw error;
        });
    }

    return dbPromise;
  }

  function addStyles() {
    if ($('#f99-local-profile-style')) return;

    const style = document.createElement('style');
    style.id = 'f99-local-profile-style';

    style.textContent = `
      #f99-local-profile {
        display:none;
        margin:20px 0;
        padding:16px;
        border:1px solid #dce7f3;
        border-radius:16px;
        background:#fff;
        color:#15263b;
      }

      #f99-local-profile.active {
        display:block;
      }

      .f99p-back {
        margin-bottom:14px;
        padding:8px 13px;
        border:0;
        border-radius:8px;
        background:#e8f1fc;
        color:#0756a5;
        cursor:pointer;
      }

      .f99p-hero {
        display:flex;
        align-items:center;
        gap:14px;
        flex-wrap:wrap;
        padding:16px;
        border-radius:13px;
        background:linear-gradient(120deg,#063b83,#0878d1);
        color:white;
      }

      .f99p-hero h2 {
        margin:0;
        color:white;
      }

      .f99p-meta {
        display:flex;
        gap:12px;
        flex-wrap:wrap;
        margin-top:8px;
        font-size:13px;
      }

      .f99p-grid {
        display:grid;
        grid-template-columns:repeat(auto-fit,minmax(230px,1fr));
        gap:14px;
        margin-top:16px;
      }

      .f99p-card {
        padding:12px;
        border:1px solid #e3eaf2;
        border-radius:11px;
      }

      .f99p-player {
        padding:7px 9px;
        margin:5px 0;
        background:#f5f8fc;
        border-radius:7px;
      }

      .f99p-muted {
        color:#718096;
        font-size:13px;
      }

      .f99p-error {
        padding:12px;
        background:#fff0f0;
        color:#9b1c1c;
        border-radius:9px;
      }
    `;

    document.head.appendChild(style);
  }

  function ensurePanel() {
    let panel = $('#f99-local-profile');
    if (panel) return panel;

    panel = document.createElement('section');
    panel.id = 'f99-local-profile';

    panel.innerHTML = `
      <button type="button" class="f99p-back">
        ← بازگشت
      </button>
      <div id="f99-local-content"></div>
    `;

    const anchor =
      $('#teams') ||
      $('#tables') ||
      $('.container') ||
      document.body;

    anchor.parentNode.insertBefore(panel, anchor.nextSibling);

    $('.f99p-back', panel).addEventListener('click', () => {
      panel.classList.remove('active');
      anchor.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      });
    });

    return panel;
  }

  function findClub(db, league, name, id) {
    const key = leagueKey(league);
    const teams = db.leagues?.[key]?.teams || [];

    const wanted = [name, id]
      .filter(Boolean)
      .map(normalize);

    return teams.find(team => {
      const values = [
        team.name,
        team.nameFa,
        team.id,
        team.slug,
        ...(Array.isArray(team.aliases) ? team.aliases : [])
      ];

      return values
        .filter(Boolean)
        .some(value => wanted.includes(normalize(value)));
    }) || null;
  }

  function matchHTML(match) {
    if (!match) return '';

    const home = match.home || match.homeTeam || '—';
    const away = match.away || match.awayTeam || '—';

    const hasScore =
      match.homeScore !== undefined &&
      match.homeScore !== null &&
      match.awayScore !== undefined &&
      match.awayScore !== null;

    const score = hasScore
      ? ` ${esc(match.homeScore)} - ${esc(match.awayScore)} `
      : ' مقابل ';

    return `
      <article class="f99p-player">
        <strong>${esc(home)}${score}${esc(away)}</strong>
        <div class="f99p-muted">${esc(match.date || '')}</div>
      </article>
    `;
  }

  function render(club, fallback) {
    const panel = ensurePanel();
    const content = $('#f99-local-content', panel);

    panel.classList.add('active');
    panel.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    });

    const name =
      club?.nameFa ||
      club?.name ||
      fallback ||
      'تیم';

    if (!club) {
      content.innerHTML = `
        <div class="f99p-error">
          پروفایل محلی «${esc(name)}» هنوز در بانک اطلاعاتی ثبت نشده است.
          هیچ اطلاعاتی از منبع خارجی درخواست نمی‌شود.
        </div>
      `;
      return;
    }

    const players = Array.isArray(club.players) ? club.players : [];
    const honors = Array.isArray(club.honors) ? club.honors : [];
    const recent = club.matches?.recent || [];
    const upcoming = club.matches?.upcoming || [];

    const capacity = club.stadiumCapacity
      ? `ظرفیت: ${Number(club.stadiumCapacity).toLocaleString('en-US')}`
      : '';

    const playersHTML = players.length
      ? players.map(player => `
          <div class="f99p-player">
            <strong>${esc(player.name || 'نام ثبت نشده')}</strong>
            <div class="f99p-muted">
              ${esc(player.position || 'پست ثبت نشده')}
            </div>
          </div>
        `).join('')
      : '<p class="f99p-muted">فهرست بازیکنان ثبت نشده است.</p>';

    const honorsHTML = honors.length
      ? `<ul>${honors.map(honor => `
          <li>
            ${esc(honor.title || honor.name || 'افتخار')}
            ${honor.count != null ? ` — ${esc(honor.count)} بار` : ''}
          </li>
        `).join('')}</ul>`
      : '<p class="f99p-muted">افتخار تأییدشده‌ای ثبت نشده است.</p>';

    content.innerHTML = `
      <div class="f99p-hero">
        ${club.logo ? `
          <img
            src="${esc(club.logo)}"
            alt="لوگو"
            width="72"
            height="72"
            style="object-fit:contain;background:white;border-radius:50%;padding:5px"
            onerror="this.hidden=true"
          >
        ` : ''}

        <div>
          <h2>${esc(name)}</h2>

          <div class="f99p-meta">
            <span>🏟️ ${esc(club.stadium || 'ورزشگاه ثبت نشده')}</span>
            ${capacity ? `<span>👥 ${esc(capacity)}</span>` : ''}
            <span>📍 ${esc(club.city || club.country || '')}</span>
            <span>📅 تأسیس: ${esc(club.founded || 'ثبت نشده')}</span>
          </div>
        </div>
      </div>

      <div class="f99p-grid">
        <section class="f99p-card">
          <h3>⏮️ سه بازی اخیر</h3>
          ${
            recent.length
              ? recent.slice(0, 3).map(matchHTML).join('')
              : '<p class="f99p-muted">اطلاعات بازی‌های اخیر ثبت نشده است.</p>'
          }
        </section>

        <section class="f99p-card">
          <h3>⏭️ دو بازی آینده</h3>
          ${
            upcoming.length
              ? upcoming.slice(0, 2).map(matchHTML).join('')
              : '<p class="f99p-muted">اطلاعات بازی‌های آینده ثبت نشده است.</p>'
          }
        </section>
      </div>

      <h3>👥 بازیکنان و پست‌ها (${players.length})</h3>
      ${club.rosterNote ? `<p class="f99p-muted">${esc(club.rosterNote)}</p>` : ''}
      <div class="f99p-grid">${playersHTML}</div>

      <h3>🏆 افتخارات</h3>
      ${honorsHTML}

      ${club.honorsNote
        ? `<p class="f99p-muted">${esc(club.honorsNote)}</p>`
        : ''}
    `;
  }

  async function openProfile(element) {
    const league =
      element.dataset.teamLeague ||
      element.dataset.league ||
      element.dataset.competition ||
      '';

    const name =
      element.dataset.teamName ||
      element.dataset.name ||
      element.textContent.trim();

    const id =
      element.dataset.teamId ||
      element.dataset.teamSlug ||
      element.dataset.teamProfile ||
      '';

    const panel = ensurePanel();
    const content = $('#f99-local-content', panel);

    panel.classList.add('active');
    content.innerHTML = '<p>در حال خواندن بانک اطلاعاتی محلی…</p>';

    try {
      const db = await getDB();
      const club = findClub(db, league, name, id);
      render(club, name);
    } catch (error) {
      content.innerHTML = `
        <div class="f99p-error">
          خواندن فایل محلی data/teams.json ناموفق بود.
          مسیر فایل و ساختار JSON را بررسی کن.
        </div>
      `;

      console.error('[Football99 profile]', error);
    }
  }

  document.addEventListener('click', event => {
    const element = event.target.closest(
      '[data-team-profile], .f99-team-open'
    );

    if (!element) return;

    event.preventDefault();
    openProfile(element);
  });

  function initialize() {
    addStyles();
    getDB().catch(error => {
      console.error('[Football99 local data]', error);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize);
  } else {
    initialize();
  }

})();
