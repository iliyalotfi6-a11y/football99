/* Football 99 — Public Team of the Week viewer
 * Read-only client for public.team_of_the_week. Does not modify other site data.
 * Configure with <meta name="f99-supabase-url" ...> and
 * <meta name="f99-supabase-key" ...> (publishable/anon key only).
 */
(() => {
  'use strict';
  const TABLE = 'team_of_the_week';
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
  const $ = (root, selector) => root.querySelector(selector);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const leagueName = id => LEAGUES.find(x => x[0] === id)?.[1] || id;

  function styles() {
    if (document.getElementById('f99-tow-public-style')) return;
    const s = document.createElement('style'); s.id = 'f99-tow-public-style';
    s.textContent = `
      #f99-team-of-week{direction:rtl;color:#f4f8ff;background:linear-gradient(145deg,#19251d,#19251d);border:1px solid rgba(151,190,235,.2);border-radius:22px;padding:20px;box-shadow:0 18px 45px #0003}
      #f99-team-of-week *{box-sizing:border-box}#f99-team-of-week .tow-head{display:flex;justify-content:space-between;align-items:end;gap:14px;flex-wrap:wrap;margin-bottom:16px}
      #f99-team-of-week h2{margin:0;font-size:21px}#f99-team-of-week .tow-sub,#f99-tow-status{color:#a9df3d;font-size:11px;line-height:1.9;margin:5px 0 0}
      #f99-team-of-week .tow-controls{display:flex;gap:9px;flex-wrap:wrap}#f99-team-of-week select{background:#19251d;color:#fff;border:1px solid #405347;border-radius:10px;padding:10px;font:inherit;min-width:145px}
      #f99-team-of-week .tow-layout{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(230px,.7fr);gap:15px;align-items:start}
      #f99-team-of-week .tow-pitch{min-height:450px;position:relative;overflow:hidden;border:2px solid #6aa68d;border-radius:15px;background:repeating-linear-gradient(0deg,#176044 0 55px,#1b6a4c 55px 110px);padding:16px 10px;display:flex;flex-direction:column;justify-content:space-around;gap:12px}
      #f99-team-of-week .tow-pitch:before{content:"";position:absolute;inset:10px;border:1px solid #ffffff80;border-radius:9px;pointer-events:none}
      #f99-team-of-week .tow-line{position:absolute;left:0;right:0;top:50%;border-top:1px solid #ffffff80}#f99-team-of-week .tow-circle{position:absolute;width:100px;height:100px;border:1px solid #ffffff80;border-radius:50%;left:50%;top:50%;transform:translate(-50%,-50%)}
      #f99-team-of-week .tow-row{position:relative;z-index:1;display:flex;justify-content:space-evenly;align-items:center;gap:6px;flex-wrap:nowrap}
      #f99-team-of-week .tow-player{width:88px;min-width:0;text-align:center;text-shadow:0 1px 3px #000;font-size:10px;line-height:1.5}
      #f99-team-of-week .tow-avatar{width:40px;height:40px;margin:0 auto 4px;border-radius:50%;background:#e8f1ff;color:#26382c;border:2px solid #fff;display:grid;place-items:center;overflow:hidden;font-size:18px;font-weight:900}
      #f99-team-of-week .tow-avatar img{width:100%;height:100%;object-fit:cover}#f99-team-of-week .tow-player b{display:block;overflow-wrap:anywhere}
      #f99-team-of-week .tow-rating{display:inline-block;background:#19251dd9;border-radius:6px;padding:1px 5px;color:#ffe08b;font-weight:800}
      #f99-team-of-week .tow-side{background:#19251d;border:1px solid #26382c;border-radius:14px;padding:14px}
      #f99-team-of-week .tow-side h3{margin:0 0 10px;font-size:14px}#f99-team-of-week .tow-mvp{border:1px solid #b98c3f;background:#382f20;border-radius:10px;padding:10px;margin-bottom:12px}
      #f99-team-of-week .tow-mvp strong{color:#ffdc91}#f99-team-of-week .tow-list{display:grid;gap:7px;max-height:340px;overflow:auto}
      #f99-team-of-week .tow-list button{display:flex;justify-content:space-between;gap:8px;width:100%;text-align:right;background:#26382c;color:#edf5ff;border:1px solid #26382c;border-radius:8px;padding:9px;font:inherit;font-size:11px;cursor:pointer}
      #f99-team-of-week .tow-list button[aria-pressed="true"]{border-color:#c8f169;background:#26382c}
      #f99-team-of-week .tow-empty{padding:24px;text-align:center;color:#a9df3d;background:#19251d;border:1px dashed #405347;border-radius:12px}#f99-team-of-week .tow-retry{display:block;margin:12px auto 0;padding:10px 18px;border:1px solid #8eae56;border-radius:9px;background:#c8f169;color:#17231c;font:inherit;font-weight:900;cursor:pointer}#f99-team-of-week .tow-retry:disabled{opacity:.6;cursor:wait}
      @media(max-width:760px){#f99-team-of-week .tow-layout{grid-template-columns:1fr}#f99-team-of-week .tow-pitch{min-height:410px}#f99-team-of-week .tow-player{width:70px;font-size:9px}#f99-team-of-week .tow-avatar{width:35px;height:35px}}
    `;
    document.head.appendChild(s);
  }

  function rowsForFormation(players, formation) {
    const nums = String(formation || '4-3-3').split('-').map(Number).filter(n => Number.isInteger(n) && n > 0);
    if (!nums.length || nums.reduce((a,b) => a+b, 0) !== 10) return [players.slice(0,1), players.slice(1)];
    const rows = [players.slice(0,1)]; let cursor = 1;
    nums.forEach(n => { rows.push(players.slice(cursor, cursor+n)); cursor += n; });
    if (cursor < players.length) rows[rows.length-1].push(...players.slice(cursor));
    return rows;
  }

  function init() {
    const root = document.getElementById('f99-team-of-week');
    if (!root || root.dataset.ready === '1') return;
    root.dataset.ready = '1'; styles();
    root.innerHTML = `<div class="tow-head"><div><h2>تیم منتخب هفته</h2><p class="tow-sub">ترکیب‌های ثبت‌شده در آرشیو فوتبال ۹۹</p></div><div class="tow-controls"><select id="f99-tow-league" aria-label="انتخاب رقابت"></select><select id="f99-tow-week" aria-label="انتخاب هفته" disabled><option value="">انتخاب هفته</option></select></div></div><div id="f99-tow-status" role="status" aria-live="polite">در حال اتصال به آرشیو...</div><div id="f99-tow-content"></div>`;
    const league = $('#f99-team-of-week','#f99-tow-league');
    const week = $('#f99-team-of-week','#f99-tow-week');
    const status = $('#f99-team-of-week','#f99-tow-status');
    const content = $('#f99-team-of-week','#f99-tow-content');
    LEAGUES.forEach(([id,name]) => league.add(new Option(name,id)));
    const url = document.querySelector('meta[name="f99-supabase-url"]')?.content?.trim();
    const key = document.querySelector('meta[name="f99-supabase-key"]')?.content?.trim();
    if (!url || !key || !/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)) {
      status.textContent = 'تنظیمات اتصال عمومی Supabase هنوز در صفحه اصلی ثبت نشده است.';
      content.innerHTML = '<div class="tow-empty">آرشیو تیم منتخب پس از تکمیل تنظیمات اتصال نمایش داده می‌شود.</div>';
      return;
    }
    let records = [];
    const loadArchive = async () => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000);
      try {
        const endpoint = url.replace(/\/$/,'') + '/rest/v1/' + TABLE +
          '?select=id,competition_id,week_number,formation,players,mvp_player_key,created_at,updated_at&order=week_number.desc';
        const request = fetch(endpoint, {
          method: 'GET',
          headers: { apikey: key, Authorization: 'Bearer ' + key, Accept: 'application/json' },
          cache: 'no-store', signal: controller.signal
        });
        let hardTimeout;
        const response = await Promise.race([request, new Promise((_, reject) => {
          hardTimeout = setTimeout(() => { controller.abort(); reject(new Error('مهلت اتصال به آرشیو تمام شد.')); }, 15500);
        })]).finally(() => clearTimeout(hardTimeout));
        if (!response.ok) {
          let detail = '';
          try { const body = await response.json(); detail = body.message || body.error || ''; } catch (_) {}
          throw new Error(`HTTP ${response.status}${detail ? ' · ' + detail : ''}`);
        }
        const data = await response.json();
        if (!Array.isArray(data)) throw new Error('ساختار پاسخ آرشیو معتبر نیست.');
        return data;
      } catch (error) {
        if (error.name === 'AbortError') throw new Error('پاسخ آرشیو در ۱۵ ثانیه دریافت نشد؛ اتصال یا دسترسی جدول بررسی شود.');
        throw error;
      } finally { clearTimeout(timeoutId); }
    };
    function showRecord(record) {
      const players = Array.isArray(record.players) ? record.players.slice(0,11) : [];
      if (!players.length) { content.innerHTML='<div class="tow-empty">اطلاعات بازیکنان این ترکیب موجود نیست.</div>'; return; }
      const mvp = players.find(p => p.key === record.mvp_player_key);
      const rows = rowsForFormation(players, record.formation);
      const playerHtml = p => `<div class="tow-player"><div class="tow-avatar">${p.image ? `<img src="${esc(p.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : '⚽'}</div><b>${esc(p.name)}</b><span>${esc(p.team_name || '')}</span><span class="tow-rating">${Number(p.rating).toFixed(1)}</span></div>`;
      content.innerHTML = `<div class="tow-layout"><div class="tow-pitch"><i class="tow-line"></i><i class="tow-circle"></i>${rows.map(row=>`<div class="tow-row">${row.map(playerHtml).join('')}</div>`).join('')}</div><aside class="tow-side"><h3>${esc(leagueName(record.competition_id))} · هفته ${esc(record.week_number)} · ${esc(record.formation)}</h3>${mvp ? `<div class="tow-mvp">⭐ <strong>MVP هفته:</strong><br>${esc(mvp.name)} <span class="tow-rating">${Number(mvp.rating).toFixed(1)}</span></div>` : ''}<h3>بازیکنان منتخب</h3><div class="tow-list">${players.map(p=>`<button type="button" data-player-key="${esc(p.key)}" aria-pressed="false"><span>${esc(p.name)}<small> · ${esc(p.position || '')}</small></span><b>${Number(p.rating).toFixed(1)}</b></button>`).join('')}</div></aside></div>`;
      content.querySelectorAll('[data-player-key]').forEach(button => button.addEventListener('click',()=>{
        const p = players.find(x=>x.key===button.dataset.playerKey); if(!p) return;
        content.querySelectorAll('[data-player-key]').forEach(x=>x.setAttribute('aria-pressed',String(x===button)));
        status.textContent = `${p.name} · ${p.team_name || ''} · ${p.position || 'نامشخص'} · امتیاز ${Number(p.rating).toFixed(1)}`;
      }));
    }
    function refreshWeeks() {
      const found = [...new Map(records.filter(r=>r.competition_id===league.value).sort((a,b)=>Number(b.week_number)-Number(a.week_number)).map(r=>[String(r.week_number),r])).values()];
      week.innerHTML='<option value="">انتخاب هفته</option>';
      found.forEach(r=>week.add(new Option(`هفته ${r.week_number}`,String(r.week_number))));
      week.disabled = !found.length;
      if(found.length){ week.value=String(found[0].week_number); showRecord(found[0]); status.textContent='آخرین ترکیب ثبت‌شده نمایش داده می‌شود.'; }
      else { content.innerHTML='<div class="tow-empty">برای این رقابت هنوز ترکیبی ثبت نشده است.</div>'; status.textContent='آرشیو این رقابت خالی است.'; }
    }
    league.addEventListener('change',refreshWeeks);
    week.addEventListener('change',()=>{ const r=records.find(x=>x.competition_id===league.value && String(x.week_number)===week.value); if(r) showRecord(r); });
    content.addEventListener('click', async event => {
      const button=event.target.closest('#f99-tow-retry'); if(!button)return;
      button.disabled=true;button.textContent='در حال تلاش…';status.textContent='در حال اتصال دوباره به آرشیو…';
      try{records=await loadArchive();refreshWeeks();}
      catch(error){console.error('[Football 99] Team of the Week retry:',error);status.textContent=`دریافت آرشیو ناموفق بود: ${error.message||'خطای نامشخص'}`;content.innerHTML='<div class="tow-empty">اتصال برقرار نشد. مجوز SELECT عمومی جدول team_of_the_week و تنظیمات Supabase را بررسی کن.</div><button type="button" id="f99-tow-retry" class="tow-retry">تلاش دوباره</button>';}
    });
    loadArchive().then(data=>{records=data;refreshWeeks();}).catch(error=>{
      console.error('[Football 99] Team of the Week archive:', error);
      status.textContent=`دریافت آرشیو ناموفق بود: ${error.message || 'خطای نامشخص'}`;
      content.innerHTML='<div class="tow-empty">آرشیو در دسترس نیست. اگر خطا مربوط به مجوز باشد، مدیر پایگاه داده باید دسترسی خواندن عمومی (SELECT) را برای جدول team_of_the_week بررسی کند.</div><button type="button" id="f99-tow-retry" class="tow-retry">تلاش دوباره</button>';
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',init,{once:true}); else init();
})();
