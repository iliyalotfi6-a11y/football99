/* Football 99 — Team of the Week Admin
 * مستقل از سیستم‌های فعلی؛ فقط پس از ورود مدیر و با فراخوانی init اجرا شود.
 * نیازمند Supabase JS v2 و جدول public.team_of_the_week است.
 */
(() => {
  'use strict';

  const LEAGUES = [
    ['iran-pro-league', 'لیگ برتر ایران'],
    ['english-premier-league', 'لیگ برتر انگلیس'],
    ['spanish-la-liga', 'لالیگا'],
    ['bundesliga', 'بوندس‌لیگا'],
    ['italian-serie-a', 'سری آ ایتالیا'],
    ['french-ligue-1', 'لیگ ۱ فرانسه'],
    ['uefa-champions-league', 'لیگ قهرمانان اروپا'],
    ['afc-champions-league-elite', 'لیگ نخبگان آسیا'],
    ['united-states-major-league-soccer', 'لیگ MLS آمریکا'],
    ['saudi-professional-league', 'لیگ حرفه‌ای عربستان']
  ];

  const FORMATIONS = ['4-3-3', '4-2-3-1', '4-4-2', '3-5-2', '3-4-3', '4-1-4-1', '5-3-2'];

  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));

  const slug = value => String(value ?? '')
    .normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  function playerKey(leagueId, teamId, playerName) {
    return `${leagueId}::${teamId}::${slug(playerName)}`;
  }

  function normalizeTeams(data) {
    const output = [];
    const leagues = data && data.leagues;
    if (!leagues || typeof leagues !== 'object') {
      throw new Error('ساختار data/teams.json قابل شناسایی نیست.');
    }

    for (const [leagueId, league] of Object.entries(leagues)) {
      if (!LEAGUES.some(item => item[0] === leagueId)) continue;
      for (const team of (Array.isArray(league.teams) ? league.teams : [])) {
        for (const player of (Array.isArray(team.players) ? team.players : [])) {
          if (!player || !player.name) continue;
          output.push({
            key: playerKey(leagueId, team.id || team.name, player.name),
            leagueId,
            leagueName: league.name || LEAGUES.find(x => x[0] === leagueId)[1],
            teamId: team.id || '',
            teamName: team.nameFa || team.name || 'باشگاه نامشخص',
            name: player.name,
            position: player.position || 'نامشخص',
            image: player.image || player.photo || ''
          });
        }
      }
    }
    return output;
  }

  function normalizeTeamDirectory(data) {
    const output = [];
    for (const [leagueId, league] of Object.entries(data?.leagues || {})) {
      if (!LEAGUES.some(item => item[0] === leagueId)) continue;
      for (const team of (Array.isArray(league.teams) ? league.teams : [])) {
        const name = String(team?.nameFa || team?.name || '').trim();
        if (!name) continue;
        output.push({
          leagueId,
          teamId: String(team.id || `${leagueId}-${slug(name)}`),
          teamName: name
        });
      }
    }
    return output;
  }

  function injectStyles() {
    if (document.getElementById('f99-tow-admin-style')) return;
    const style = document.createElement('style');
    style.id = 'f99-tow-admin-style';
    style.textContent = `
      .f99-tow{direction:rtl;text-align:right;font-family:Vazirmatn,Tahoma,sans-serif;color:#eaf2ff;background:#071a33;border:1px solid #24466f;border-radius:18px;padding:18px;margin-top:18px}
      .f99-tow *{box-sizing:border-box}.f99-tow h2{margin:0 0 8px;font-size:21px}.f99-tow p{color:#a9bfdc;font-size:12px;line-height:1.9}
      .f99-tow .tow-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}
      .f99-tow label{display:block;font-size:12px;margin:10px 0 6px}.f99-tow input,.f99-tow select{width:100%;min-width:0;background:#102b4d;color:#fff;border:1px solid #35577f;border-radius:9px;padding:10px;font:inherit}
      .f99-tow button{border:0;border-radius:9px;padding:10px 15px;font:inherit;font-weight:700;cursor:pointer;margin:8px 5px 0 0;background:#2878ee;color:#fff}
      .f99-tow button.secondary{background:#29415f}.f99-tow button.danger{background:#a93649}.f99-tow button:disabled{opacity:.55;cursor:wait}
      .f99-tow .tow-players{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:9px;margin-top:12px}
      .f99-tow .tow-player{display:grid;grid-template-columns:1fr 82px;gap:8px;align-items:center;background:#102744;border:1px solid #29496c;padding:9px;border-radius:10px}
      .f99-tow .tow-player small{display:block;color:#a9bfdc;font-size:11px;margin-top:4px}.f99-tow .tow-player input{padding:7px}
      .f99-tow .tow-list{margin-top:20px;border-top:1px solid #29496c;padding-top:12px}.f99-tow .tow-record{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid #29496c}
      .f99-tow .tow-msg{padding:10px;border-radius:9px;background:#102b4d;margin-top:12px;font-size:12px}.f99-tow .tow-error{background:#542635;color:#ffe1e6}
      @media(max-width:520px){.f99-tow{padding:12px}.f99-tow .tow-record{align-items:flex-start;flex-direction:column}}
    `;
    document.head.appendChild(style);
  }

  function mergeLaLigaSupplement(players, teamsData, supplement) {
    // The supplemental file is the authoritative roster for LaLiga.
    // Do not try to match English source names against Persian nameFa values:
    // that fuzzy match caused clubs to be silently grouped/missed.
    const nonLaLigaPlayers = players.filter(p => p.leagueId !== 'spanish-la-liga');
    const supplementalPlayers = [];
    const seenTeams = new Set();
    const seenPlayers = new Set();

    for (const sourceTeam of supplement.teams) {
      const sourceName = String(sourceTeam?.name || '').trim();
      if (!sourceName || !Array.isArray(sourceTeam.players)) continue;
      const teamSlug = slug(sourceName);
      if (!teamSlug || seenTeams.has(teamSlug)) continue;
      seenTeams.add(teamSlug);
      const teamId = `laliga-${teamSlug}`;

      for (const player of sourceTeam.players) {
        const playerName = String(player?.name || '').trim();
        if (!playerName) continue;
        const uniquePlayer = `${teamSlug}::${slug(playerName)}`;
        if (seenPlayers.has(uniquePlayer)) continue;
        seenPlayers.add(uniquePlayer);
        supplementalPlayers.push({
          key: playerKey('spanish-la-liga', teamId, playerName),
          leagueId: 'spanish-la-liga',
          leagueName: 'لالیگا',
          teamId,
          teamName: sourceName,
          name: playerName,
          position: player.position || 'نامشخص',
          image: player.image || player.photo || ''
        });
      }
    }

    if (seenTeams.size !== 20) {
      throw new Error(`فهرست تکمیلی باید دقیقاً ۲۰ باشگاه داشته باشد؛ ${seenTeams.size} باشگاه شناسایی شد.`);
    }
    if (!supplementalPlayers.length) {
      throw new Error('هیچ بازیکنی از فایل تکمیلی لالیگا خوانده نشد.');
    }
    return nonLaLigaPlayers.concat(supplementalPlayers);
  }

  async function init({ db, root, teamsUrl = './data/teams.json', laLigaSupplementUrl = './data/la-liga-players.json' } = {}) {
    if (!db || typeof db.from !== 'function') throw new Error('اتصال Supabase معتبر نیست.');
    if (!root) throw new Error('محل نمایش پنل تیم منتخب هفته مشخص نشده است.');

    injectStyles();
    root.innerHTML = `
      <section class="f99-tow">
        <h2>مدیریت تیم منتخب هفته</h2>
        <p>اطلاعات این بخش در جدول مستقل ذخیره می‌شود و داده‌های خودکار سایت را تغییر نمی‌دهد.</p>
        <div class="tow-grid">
          <div><label for="tow-league">رقابت</label><select id="tow-league"></select></div>
          <div><label for="tow-week">شماره هفته</label><input id="tow-week" type="number" min="1" step="1" value="1"></div>
          <div><label for="tow-formation">آرایش</label><select id="tow-formation"></select></div>
        </div>
        <div class="tow-grid">
          <div><label for="tow-team-filter">فیلتر باشگاه</label><select id="tow-team-filter"><option value="">همه باشگاه‌ها</option></select></div>
          <div><label for="tow-player-search">جست‌وجوی بازیکن</label><input id="tow-player-search" type="search" placeholder="نام بازیکن..."></div>
        </div>
        <p id="tow-selected-count">۰ بازیکن انتخاب شده‌اند؛ باید دقیقاً ۱۱ بازیکن انتخاب شود.</p>
        <div id="tow-player-list" class="tow-players"></div>
        <div class="tow-grid">
          <div><label for="tow-mvp">بهترین بازیکن هفته (MVP)</label><select id="tow-mvp"><option value="">ابتدا بازیکنان را انتخاب کن</option></select></div>
        </div>
        <button id="tow-save" type="button">ذخیره ترکیب</button>
        <button id="tow-reset" class="secondary" type="button">پاک‌کردن فرم</button>
        <div id="tow-message" class="tow-msg" role="status" aria-live="polite">در حال بارگذاری فهرست بازیکنان...</div>
        <div class="tow-list"><h3>ترکیب‌های ثبت‌شده</h3><div id="tow-records">در حال دریافت آرشیو...</div></div>
      </section>`;

    const $ = id => root.querySelector(`#${id}`);
    const leagueSelect = $('tow-league');
    const weekInput = $('tow-week');
    const formationSelect = $('tow-formation');
    const teamFilter = $('tow-team-filter');
    const searchInput = $('tow-player-search');
    const playerList = $('tow-player-list');
    const mvpSelect = $('tow-mvp');
    const message = $('tow-message');
    const saveButton = $('tow-save');
    const recordsBox = $('tow-records');

    LEAGUES.forEach(([id, name]) => leagueSelect.add(new Option(name, id)));
    FORMATIONS.forEach(value => formationSelect.add(new Option(value, value)));

    let allPlayers = [];
    // Club directory is independent from player rows, so clubs with incomplete
    // rosters still appear in the club filter.
    let allTeams = [];
    let selected = new Map();
    let editingId = null;
    let records = [];

    const say = (text, error = false) => {
      message.textContent = text;
      message.classList.toggle('tow-error', error);
    };

    function currentLeaguePlayers() {
      return allPlayers.filter(p => p.leagueId === leagueSelect.value);
    }

    function refreshTeams() {
      const previous = teamFilter.value;
      teamFilter.innerHTML = '<option value="">همه باشگاه‌ها</option>';
      const teams = new Map();
      allTeams.filter(team => team.leagueId === leagueSelect.value)
        .forEach(team => teams.set(team.teamId, team.teamName));
      // Include any roster team not present in the directory as a safe fallback.
      currentLeaguePlayers().forEach(player => {
        if (!teams.has(player.teamId)) teams.set(player.teamId, player.teamName);
      });
      [...teams.entries()].sort((a,b) => a[1].localeCompare(b[1], 'fa')).forEach(([id,name]) => {
        teamFilter.add(new Option(name, id));
      });
      if ([...teamFilter.options].some(o => o.value === previous)) teamFilter.value = previous;
    }

    function refreshMvp() {
      const old = mvpSelect.value;
      mvpSelect.innerHTML = '<option value="">انتخاب MVP</option>';
      for (const player of selected.values()) {
        mvpSelect.add(new Option(`${player.name} — ${player.teamName}`, player.key));
      }
      if ([...mvpSelect.options].some(o => o.value === old)) mvpSelect.value = old;
    }

    function renderPlayers() {
      const q = searchInput.value.trim().toLocaleLowerCase();
      const base = currentLeaguePlayers();
      // Keep archived snapshot players visible while editing, even if the live roster changed.
      for (const p of selected.values()) {
        if (!base.some(item => item.key === p.key)) base.push(p);
      }
      const candidates = base.filter(p =>
        (!teamFilter.value || p.teamId === teamFilter.value) &&
        (!q || `${p.name} ${p.teamName} ${p.position}`.toLocaleLowerCase().includes(q))
      );
      playerList.innerHTML = '';
      candidates.forEach(player => {
        const card = document.createElement('label');
        card.className = 'tow-player';
        const info = document.createElement('span');
        info.innerHTML = `<strong>${esc(player.name)}</strong><small>${esc(player.teamName)} · ${esc(player.position)}</small>`;
        const controls = document.createElement('span');
        const check = document.createElement('input');
        check.type = 'checkbox';
        check.checked = selected.has(player.key);
        check.setAttribute('aria-label', `انتخاب ${player.name}`);
        check.addEventListener('change', () => {
          if (check.checked) {
            if (selected.size >= 11) {
              check.checked = false;
              say('حداکثر ۱۱ بازیکن می‌توان انتخاب کرد.', true);
              return;
            }
            selected.set(player.key, { ...player, rating: 7 });
          } else selected.delete(player.key);
          refreshMvp();
          renderPlayers();
          updateCount();
        });
        controls.appendChild(check);
        card.append(info, controls);
        if (selected.has(player.key)) {
          const ratingWrap = document.createElement('label');
          ratingWrap.textContent = 'امتیاز (۰ تا ۱۰)';
          const rating = document.createElement('input');
          rating.type = 'number'; rating.min = '0'; rating.max = '10'; rating.step = '0.1';
          rating.value = selected.get(player.key).rating;
          rating.addEventListener('change', () => {
            const n = Number(rating.value);
            if (!Number.isFinite(n) || n < 0 || n > 10) {
              rating.value = selected.get(player.key).rating;
              say('امتیاز باید بین ۰ تا ۱۰ باشد.', true);
              return;
            }
            selected.get(player.key).rating = n;
          });
          ratingWrap.appendChild(rating);
          card.appendChild(ratingWrap);
        }
        playerList.appendChild(card);
      });
      updateCount();
    }

    function updateCount() {
      $('tow-selected-count').textContent = `${selected.size} بازیکن انتخاب شده‌اند؛ باید دقیقاً ۱۱ بازیکن انتخاب شود.`;
    }

    function resetForm() {
      selected.clear();
      editingId = null;
      saveButton.textContent = 'ذخیره ترکیب';
      weekInput.value = '1';
      formationSelect.value = '4-3-3';
      mvpSelect.innerHTML = '<option value="">ابتدا بازیکنان را انتخاب کن</option>';
      renderPlayers();
    }

    function snapshotPlayer(p) {
      return {
        key: p.key,
        league_id: p.leagueId || '',
        name: p.name,
        team_id: p.teamId,
        team_name: p.teamName,
        position: p.position,
        image: p.image || '',
        rating: Number(p.rating)
      };
    }

    async function loadRecords() {
      recordsBox.textContent = 'در حال دریافت آرشیو...';
      const { data, error } = await db.from('team_of_the_week')
        .select('id,competition_id,week_number,formation,players,mvp_player_key,created_at,updated_at')
        .order('week_number', { ascending: false });
      if (error) throw error;
      records = data || [];
      renderRecords();
    }

    function renderRecords() {
      const leagueName = id => LEAGUES.find(x => x[0] === id)?.[1] || id;
      const visible = records.filter(r => r.competition_id === leagueSelect.value);
      if (!visible.length) {
        recordsBox.textContent = 'برای این رقابت هنوز ترکیبی ثبت نشده است.';
        return;
      }
      recordsBox.innerHTML = '';
      visible.forEach(record => {
        const row = document.createElement('div');
        row.className = 'tow-record';
        const title = document.createElement('strong');
        title.textContent = `${leagueName(record.competition_id)} · هفته ${record.week_number} · ${record.formation}`;
        const actions = document.createElement('span');
        const edit = document.createElement('button');
        edit.className = 'secondary'; edit.textContent = 'ویرایش';
        edit.addEventListener('click', () => editRecord(record));
        const remove = document.createElement('button');
        remove.className = 'danger'; remove.textContent = 'حذف';
        remove.addEventListener('click', async () => {
          if (!window.confirm(`ترکیب هفته ${record.week_number} حذف شود؟`)) return;
          remove.disabled = true;
          try {
            const { error } = await db.from('team_of_the_week').delete().eq('id', record.id);
            if (error) throw error;
            say('ترکیب حذف شد.');
            await loadRecords();
          } catch (error) {
            say(`حذف ناموفق بود: ${error.message}`, true);
            remove.disabled = false;
          }
        });
        actions.append(edit, remove);
        row.append(title, actions);
        recordsBox.appendChild(row);
      });
    }

    function editRecord(record) {
      editingId = record.id;
      leagueSelect.value = record.competition_id;
      refreshTeams();
      weekInput.value = record.week_number;
      formationSelect.value = record.formation;
      selected.clear();
      for (const p of (Array.isArray(record.players) ? record.players : [])) {
        if (!p.key || !p.name) continue;
        selected.set(p.key, {
          key: p.key, leagueId: p.league_id || record.competition_id, name: p.name, teamId: p.team_id || '',
          teamName: p.team_name || '', position: p.position || 'نامشخص',
          image: p.image || '', rating: Number(p.rating)
        });
      }
      refreshMvp();
      mvpSelect.value = record.mvp_player_key;
      saveButton.textContent = 'ذخیره ویرایش';
      renderPlayers();
      say('ترکیب برای ویرایش بارگذاری شد.');
      root.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    async function save() {
      const week = Number(weekInput.value);
      if (!Number.isInteger(week) || week < 1) return say('شماره هفته باید عدد صحیح مثبت باشد.', true);
      if (selected.size !== 11) return say('برای ذخیره باید دقیقاً ۱۱ بازیکن انتخاب شود.', true);
      if (!mvpSelect.value || !selected.has(mvpSelect.value)) return say('یک MVP از میان ۱۱ بازیکن انتخاب کن.', true);

      const players = [...selected.values()].map(snapshotPlayer);
      if (players.some(p => !Number.isFinite(p.rating) || p.rating < 0 || p.rating > 10)) {
        return say('امتیاز همه بازیکنان باید بین ۰ تا ۱۰ باشد.', true);
      }

      const { data: authData, error: authError } = await db.auth.getUser();
      if (authError) return say(`بررسی حساب مدیر ناموفق بود: ${authError.message}`, true);
      const payload = {
        updated_by: authData?.user?.id || null,
        competition_id: leagueSelect.value,
        week_number: week,
        formation: formationSelect.value,
        players,
        mvp_player_key: mvpSelect.value,
        updated_at: new Date().toISOString()
      };

      saveButton.disabled = true;
      try {
        let query;
        if (editingId) {
          query = db.from('team_of_the_week').update(payload).eq('id', editingId);
        } else {
          query = db.from('team_of_the_week').upsert(payload, {
            onConflict: 'competition_id,week_number'
          });
        }
        const { error } = await query;
        if (error) throw error;
        say('ترکیب با موفقیت ذخیره شد. آرشیوهای دیگر تغییر نکردند.');
        resetForm();
        await loadRecords();
      } catch (error) {
        say(`ذخیره ناموفق بود: ${error.message}`, true);
      } finally {
        saveButton.disabled = false;
      }
    }

    leagueSelect.addEventListener('change', () => {
      refreshTeams(); renderPlayers(); renderRecords();
    });
    teamFilter.addEventListener('change', renderPlayers);
    searchInput.addEventListener('input', renderPlayers);
    saveButton.addEventListener('click', save);
    $('tow-reset').addEventListener('click', resetForm);

    try {
      const response = await fetch(teamsUrl, { cache: 'no-store' });
      if (!response.ok) throw new Error(`دریافت فهرست بازیکنان ناموفق بود (${response.status}).`);
      const teamsData = await response.json();
      allPlayers = normalizeTeams(teamsData);
      allTeams = normalizeTeamDirectory(teamsData);
      // Supplement LaLiga only; all other competitions remain sourced from teams.json.
      try {
        const supplementResponse = await fetch(laLigaSupplementUrl, { cache: 'no-store' });
        if (supplementResponse.ok) {
          const supplement = await supplementResponse.json();
          if (Array.isArray(supplement.teams) && supplement.teams.length === 20) {
            allPlayers = mergeLaLigaSupplement(allPlayers, teamsData, supplement);
            const laLigaTeams = supplement.teams
              .map(team => ({
                leagueId: 'spanish-la-liga',
                teamId: `laliga-${slug(team.name)}`,
                teamName: String(team.name || '').trim()
              }))
              .filter(team => team.teamName);
            if (laLigaTeams.length !== 20) {
              throw new Error(`فهرست باشگاه‌های لالیگا باید ۲۰ مورد باشد؛ ${laLigaTeams.length} مورد معتبر است.`);
            }
            allTeams = allTeams.filter(team => team.leagueId !== 'spanish-la-liga').concat(laLigaTeams);
          }
        } else {
          throw new Error('فایل تکمیلی لالیگا باید شامل ۲۰ باشگاه باشد.');
        }
      } catch (supplementError) {
        throw new Error(`بارگذاری فهرست تکمیلی لالیگا ناموفق بود: ${supplementError.message}`);
      }
      if (!allPlayers.length) throw new Error('بازیکنی برای ۱۰ رقابت تعریف‌شده پیدا نشد.');
      refreshTeams();
      renderPlayers();
      await loadRecords();
      say(`فهرست ${allPlayers.length.toLocaleString('fa-IR')} بازیکن بارگذاری شد.`);
    } catch (error) {
      say(`راه‌اندازی بخش تیم منتخب هفته ناموفق بود: ${error.message}`, true);
      throw error;
    }

    return {
      reload: loadRecords,
      destroy() { root.innerHTML = ''; }
    };
  }

  window.F99TeamOfWeekAdmin = Object.freeze({ init });
})();
