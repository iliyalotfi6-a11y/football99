/* Football 99 — career goals for selected players
 * Add this file after football99-live.js in index.html.
 * Data is a dated snapshot from the sources listed per player; it is not a live feed.
 */
(() => {
  'use strict';

  const RECORDS = [
    { key: 'messi', names: ['Lionel Messi', 'Lionel Andrés Messi', 'لیونل مسی', 'مسی'], total: 937, club: 811, national: 126, asOf: '2026-12-12', source: 'MessiStat', url: 'https://www.messistat.com/en' },
    { key: 'ronaldo', names: ['Cristiano Ronaldo', 'Cristiano Ronaldo dos Santos Aveiro', 'کریستیانو رونالدو', 'رونالدو'], total: 989, club: 843, national: 146, asOf: '2026-12-13', source: 'Ronaldo Goal Tracker', url: 'https://ronaldogoaltracker.com/' },
    { key: 'mbappe', names: ['Kylian Mbappe', 'Kylian Mbappé', 'کیلیان امباپه', 'امباپه'], total: 460, club: 393, national: 67, asOf: '2026-12-13', source: 'Footlab AI', url: 'https://footlab.ai/player/278' },
    { key: 'yamal', names: ['Lamine Yamal', 'لامین یامال', 'یامال'], total: 75, club: 64, national: 11, asOf: '2026-12-12', source: 'GOAT Numbers', url: 'https://goatnumbers.com/football/players/lamine-yamal/' },
    { key: 'raphinha', names: ['Raphinha', 'Raphael Dias Belloli', 'رافینیا'], total: 166, club: 154, national: 12, asOf: '2026-12-13', source: 'Footlab AI', url: 'https://footlab.ai/player/1496' },
    { key: 'bellingham', names: ['Jude Bellingham', 'Jude Victor William Bellingham', 'جود بلینگام', 'بلینگهام'], total: 97, club: 83, national: 14, asOf: '2026-12-13', source: 'Footlab AI', url: 'https://footlab.ai/player/129718' },
    { key: 'asani', names: ['Jasir Asani', 'جاسیر آسنی', 'جاسیر آسانی', 'آسنی', 'اسانی'], total: 99, club: 87, national: 12, asOf: '2026-12-11', source: 'Footlab AI', url: 'https://footlab.ai/player/3464' },
    { key: 'alipour', names: ['Ali Alipour', 'علی علیپور', 'علیپور'], total: 124, club: 123, national: 1, asOf: '2026-12-13', source: 'Career statistics compilation', url: 'https://en.wikipedia.org/wiki/Ali_Alipour' },
    { key: 'haaland', names: ['Erling Haaland', 'Erling Braut Haaland', 'ارلینگ هالند', 'هالند'], total: 385, asOf: '2026-12-08', source: 'Haaland 1000', url: 'https://www.haaland1000.com/en' },
    { key: 'pedri', names: ['Pedri', 'Pedro González López', 'Pedro Gonzalez Lopez', 'پدری'], total: 37, club: 32, national: 5, asOf: '2026-12-12', source: 'Footlab AI', url: 'https://footlab.ai/player/133609' },
    { key: 'rodri', names: ['Rodri', 'Rodrigo Hernández Cascante', 'Rodrigo Hernandez Cascante', 'رودری'], total: 39, club: 34, national: 5, asOf: '2026-12-13', source: 'Footlab AI', url: 'https://footlab.ai/player/44' },
    { key: 'vinicius', names: ['Vinicius Junior', 'Vinícius Júnior', 'Vinicius Jr', 'وینیسیوس', 'وینیسیوس جونیور'], total: 167, club: 148, national: 19, asOf: '2026-11-28', source: 'La Liga News career profile', url: 'https://thelaliganews.com/vinicius-junior-biography/' },
    { key: 'dembele', names: ['Ousmane Dembele', 'Ousmane Dembélé', 'Masour Ousmane Dembele', 'عثمان دمبله', 'دمبله'], total: 147, club: 134, national: 13, asOf: '2026-12-13', source: 'Footlab AI', url: 'https://footlab.ai/player/153' },
    { key: 'olise', names: ['Michael Olise', 'Michael Akpovie Olise', 'مایکل اولیسه', 'اولیسه'], total: 92, club: 80, national: 12, asOf: '2026-12-11', source: 'Footlab AI', url: 'https://footlab.ai/player/19617' },
    { key: 'kane', names: ['Harry Kane', 'هری کین'], total: 535, club: 444, national: 91, asOf: '2026-12-10', source: 'GOAT Numbers', url: 'https://goatnumbers.com/football/players/harry-kane/' },
    { key: 'isak', names: ['Alexander Isak', 'الکساندر ایساک', 'ایساک'], total: 171, club: 155, national: 16, asOf: '2026-12-12', source: 'SportPremi', url: 'https://sportpremi.com/player/alexander-isak-2864/stats/career' },
    { key: 'lautaro', names: ['Lautaro Martinez', 'Lautaro Martínez', 'Lautaro Javier Martinez', 'لائوتارو مارتینز', 'مارتینز'], total: 245, club: 199, national: 46, asOf: '2026-12-12', source: 'SportPremi', url: 'https://sportpremi.com/player/lautaro-martinez-217/stats/career' },
    { key: 'odegaard', names: ['Martin Odegaard', 'Martin Ødegaard', 'مارتین اودگارد', 'اودگارد'], total: 80, club: 73, national: 7, asOf: '2026-12-11', source: 'SportPremi (first-team club total; reserve and youth excluded)', url: 'https://sportpremi.com/player/martin-degaard-37127/stats/all-seasons' },
    { key: 'gyokeres', names: ['Viktor Gyokeres', 'Viktor Gyökeres', 'ویکتور گیوکرش', 'گیوکرش'], total: 226, club: 199, national: 27, asOf: '2026-12-12', source: 'SportPremi (senior first-team and senior national totals)', url: 'https://sportpremi.com/player/viktor-gyokeres-18979/stats/career' },
    { key: 'adeyemi', names: ['Karim Adeyemi', 'Karim-David Adeyemi', 'کریم ادیمی', 'ادیمی'], total: 90, club: 89, national: 1, asOf: '2026-12-12', source: 'SportPremi (senior club teams and Germany senior team)', url: 'https://sportpremi.com/player/karim-david-adeyemi-7334/stats/career' },
    { key: 'gordon', names: ['Anthony Gordon', 'Anthony Michael Gordon', 'آنتونی گوردون', 'گوردون'], total: 59, asOf: '2026-12-12', source: 'BallerBase (updated senior-career ledger)', url: 'https://theballerbase.com/players/anthony-gordon/' },
    { key: 'diomande', names: ['Yan Diomande', 'یان دیومانده', 'دیومانده'], total: 23, club: 20, national: 3, asOf: '2026-12-09', source: 'Real Madrid / career-statistics record', url: 'https://www.realmadrid.com/en-US/football/first-team/players/yan-diomande' }
  ];

  function normalizeName(value) {
    return String(value ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[يى]/g, 'ی')
      .replace(/ك/g, 'ک')
      .replace(/[\u200c\s\-_.،,.'’']/g, '')
      .toLocaleLowerCase();
  }

  const INDEX = new Map();
  for (const record of RECORDS) {
    for (const name of record.names) INDEX.set(normalizeName(name), record);
  }

  function findRecord(name) {
    return INDEX.get(normalizeName(name)) || null;
  }

  function faDate(iso) {
    const date = new Date(`${iso}T00:00:00Z`);
    if (Number.isNaN(date.getTime())) return iso;
    return new Intl.DateTimeFormat('fa-IR', {
      year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC'
    }).format(date);
  }

  function injectCareerGoals(name) {
    const record = findRecord(name);
    const modal = document.getElementById('f99-player-profile-modal');
    const panel = modal?.querySelector('.f99-player-profile-panel');
    if (!panel) return false;

    panel.querySelector('.f99-career-goals')?.remove();
    if (!record) return false;

    const split = Number.isFinite(record.club) && Number.isFinite(record.national)
      ? `<div><small>باشگاهی</small><strong>${record.club.toLocaleString('fa-IR')} گل</strong></div>
         <div><small>تیم ملی بزرگسالان</small><strong>${record.national.toLocaleString('fa-IR')} گل</strong></div>`
      : '';

    const html = `<section class="f99-player-profile-section f99-career-goals" dir="rtl">
      <h4>گل‌های دوران حرفه‌ای</h4>
      <div class="f99-career-goals-total">${record.total.toLocaleString('fa-IR')} گل</div>
      ${split ? `<div class="f99-career-goals-split">${split}</div>` : ''}
      <div class="f99-career-goals-meta">آخرین آمار ثبت‌شده: ${faDate(record.asOf)} · منبع: <a href="${record.url}" target="_blank" rel="noopener noreferrer">${record.source}</a></div>
      <p class="f99-career-goals-note">این عدد یک snapshot از آمار ثبت‌شده است و به‌صورت زنده به‌روزرسانی نمی‌شود.</p>
    </section>`;

    const facts = panel.querySelector('.f99-player-profile-facts');
    const season = panel.querySelector('.f99-player-profile-section');
    if (facts) facts.insertAdjacentHTML('afterend', html);
    else if (season) season.insertAdjacentHTML('beforebegin', html);
    else panel.insertAdjacentHTML('beforeend', html);
    return true;
  }

  function addStyles() {
    if (document.getElementById('f99-career-goals-style')) return;
    const style = document.createElement('style');
    style.id = 'f99-career-goals-style';
    style.textContent = `
      .f99-career-goals-total{font-size:30px;font-weight:900;color:#8bdcff;line-height:1.5;margin:2px 0 8px}
      .f99-career-goals-split{display:flex;flex-wrap:wrap;gap:9px;margin:8px 0}
      .f99-career-goals-split>div{flex:1 1 130px;padding:9px;border:1px solid rgba(135,180,232,.18);border-radius:9px;background:#0d2035}
      .f99-career-goals-split small{display:block;color:#aebfd2;margin-bottom:4px}
      .f99-career-goals-split strong{color:#f4f8ff}
      .f99-career-goals-meta{font-size:11px;color:#aebfd2;margin-top:8px;line-height:1.8}
      .f99-career-goals-meta a{color:#8bdcff;text-decoration:underline}
      .f99-career-goals-note{font-size:11px;color:#8398b0;margin:5px 0 0}
    `;
    document.head.appendChild(style);
  }

  addStyles();

  // football99-live.js registers its profile-opening click handler first.
  // This handler runs afterwards and enriches the already-open modal.
  document.addEventListener('click', event => {
    const target = event.target instanceof Element ? event.target : null;
    const button = target?.closest('.f99-player-profile-open');
    if (!button) return;
    const playerName = (button.textContent || '').trim();
    window.setTimeout(() => injectCareerGoals(playerName), 0);
  }, true);

  // Public, read-only helper for diagnostics and future manual updates.
  window.F99CareerGoals = Object.freeze({
    count: RECORDS.length,
    find: name => findRecord(name),
    records: RECORDS.map(({ key, names, total, club, national, asOf, source }) => ({ key, names, total, club, national, asOf, source }))
  });
})();
