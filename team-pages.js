
/* Football 99 — local-only club profiles. No third-party data requests. */
(() => {
  'use strict';
  const DATA_URL = new URL('./data/teams.json', document.baseURI).href;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const normalize = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]/g,'');
  const LEAGUE_ALIASES = {
    'iran-pro-league':'iran-pro-league','iranproleague':'iran-pro-league',
    'english-premier-league':'english-premier-league','premier-league':'english-premier-league','epl':'english-premier-league',
    'spanish-la-liga':'spanish-la-liga','la-liga':'spanish-la-liga','esp.1':'spanish-la-liga',
    'bundesliga':'bundesliga','german-bundesliga':'bundesliga',
    'italian-serie-a':'italian-serie-a','serie-a':'italian-serie-a',
    'french-ligue-1':'french-ligue-1','ligue-1':'french-ligue-1',
    'uefa-champions-league':'uefa-champions-league','champions-league':'uefa-champions-league'
  };
  let dbPromise;
  function getDB(){
    if(!dbPromise) dbPromise=fetch(DATA_URL,{cache:'no-store'}).then(r=>{
      if(!r.ok) throw new Error(`teams.json: HTTP ${r.status} (${DATA_URL})`);
      return r.json();
    }).then(d=>{
      // قبول هر دو قالب بانک اطلاعاتی قدیمی و جدید و تبدیل آن به قالب واحد.
      if(!d || typeof d!=='object' || Array.isArray(d)) throw new Error('محتوای teams.json باید یک شیء JSON باشد.');
      if(d.leagues && !Array.isArray(d.leagues) && typeof d.leagues==='object') {
        for(const [key, league] of Object.entries(d.leagues)) {
          if(!league || typeof league!=='object' || !Array.isArray(league.teams)) {
            throw new Error(`ساختار رقابت ${key} در teams.json معتبر نیست.`);
          }
        }
        return d;
      }
      // قالب قدیمی: leagues آرایه و profiles دیکشنری تیم‌هاست.
      if(Array.isArray(d.leagues) && d.profiles && typeof d.profiles==='object') {
        const converted={...d, leagues:{}};
        for(const item of d.leagues) {
          const key=item.slug || item.id;
          if(!key) continue;
          const raw= d.profiles[key] || {};
          const teams=Array.isArray(raw) ? raw : Object.entries(raw).map(([id,t])=>({id,...t}));
          converted.leagues[key]={name:item.name || key, teams};
        }
        return converted;
      }
      throw new Error('قالب teams.json شناخته نشد؛ فایل data/teams.json را با نسخه همراه جایگزین کن.');
    });
    return dbPromise;
  }
  function addStyles(){
    if($('#f99-local-profile-style'))return;
    const s=document.createElement('style');s.id='f99-local-profile-style';
    s.textContent=`#f99-local-profile{display:none;margin:20px 0;padding:16px;border:1px solid #dce7f3;border-radius:16px;background:#fff;color:#15263b}#f99-local-profile.active{display:block}.f99p-back{margin-bottom:14px;padding:8px 13px;border:0;border-radius:8px;background:#e8f1fc;color:#0756a5;cursor:pointer}.f99p-hero{display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:16px;border-radius:13px;background:linear-gradient(120deg,#063b83,#0878d1);color:white}.f99p-hero h2{margin:0;color:white}.f99p-meta{display:flex;gap:12px;flex-wrap:wrap;margin-top:8px;font-size:13px}.f99p-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px;margin-top:16px}.f99p-card{padding:12px;border:1px solid #e3eaf2;border-radius:11px}.f99p-player{padding:7px 9px;margin:5px 0;background:#f5f8fc;border-radius:7px}.f99p-muted{color:#718096;font-size:13px}.f99p-error{padding:12px;background:#fff0f0;color:#9b1c1c;border-radius:9px}`;
    document.head.appendChild(s);
  }
  function ensurePanel(){
    let p=$('#f99-local-profile');if(p)return p;
    p=document.createElement('section');p.id='f99-local-profile';
    p.innerHTML='<button type="button" class="f99p-back">← بازگشت</button><div id="f99-local-content"></div>';
    const anchor=$('#teams')||$('#tables')||$('.container')||document.body;
    anchor.parentNode.insertBefore(p,anchor.nextSibling);
    $('.f99p-back',p).addEventListener('click',()=>{p.classList.remove('active');anchor.scrollIntoView({behavior:'smooth',block:'start'});});
    return p;
  }
  function leagueKey(raw){const n=normalize(raw);return LEAGUE_ALIASES[raw]||LEAGUE_ALIASES[n]||raw;}
  function findClub(db, league, name, id){
    const key=leagueKey(league);const teams=db.leagues[key]?.teams||[];const wanted=[name,id].filter(Boolean).map(normalize);
    return teams.find(t=>[t.name,t.nameFa,t.id,...(t.aliases||[])].filter(Boolean).some(x=>wanted.includes(normalize(x))))||null;
  }
  function matchHTML(m){
    if(!m)return '';
    const home=m.home||m.homeTeam||'—', away=m.away||m.awayTeam||'—';
    const hasScore=m.homeScore!==undefined&&m.homeScore!==null&&m.awayScore!==undefined&&m.awayScore!==null;
    const score=hasScore?` ${esc(m.homeScore)} - ${esc(m.awayScore)} `:' مقابل ';
    return `<article class="f99p-player"><strong>${esc(home)}${score}${esc(away)}</strong><div class="f99p-muted">${esc(m.date||'')}</div></article>`;
  }
  function render(club, fallback, league){
    const panel=ensurePanel(), content=$('#f99-local-content',panel);panel.classList.add('active');panel.scrollIntoView({behavior:'smooth',block:'start'});
    const name=club?.nameFa||club?.name||fallback||'تیم';
    if(!club){content.innerHTML=`<div class="f99p-error">پروفایل محلی «${esc(name)}» هنوز در بانک اطلاعاتی ثبت نشده است. هیچ اطلاعاتی از منبع خارجی درخواست نمی‌شود.</div>`;return;}
    const players=club.players||[], honors=club.honors||[], recent=club.matches?.recent||[], upcoming=club.matches?.upcoming||[];
    const cap=club.stadiumCapacity?`ظرفیت: ${Number(club.stadiumCapacity).toLocaleString('en-US')}${club.capacityApproximate?' (تقریبی)':''}`:'';
    const playersHTML=players.length?players.map(p=>`<div class="f99p-player"><strong>${esc(p.name)}</strong><div class="f99p-muted">${esc(p.position||'پست ثبت نشده')}</div></div>`).join(''):'<p class="f99p-muted">فهرست بازیکنان ثبت نشده است.</p>';
    const honorsHTML=honors.length?`<ul>${honors.map(h=>`<li>${esc(h.title||h.name||'افتخار')}${h.count!==undefined&&h.count!==null?` — ${esc(h.count)} بار`:''}</li>`).join('')}</ul>`:'<p class="f99p-muted">افتخار تأییدشده‌ای ثبت نشده است.</p>';
    content.innerHTML=`<div class="f99p-hero">${club.logo?`<img src="${esc(club.logo)}" alt="لوگو" width="72" height="72" style="object-fit:contain;background:white;border-radius:50%;padding:5px" onerror="this.hidden=true">`:''}<div><h2>${esc(name)}</h2><div class="f99p-meta"><span>🏟️ ${esc(club.stadium||'ورزشگاه ثبت نشده')}</span>${cap?`<span>👥 ${esc(cap)}</span>`:''}<span>📍 ${esc(club.city||club.country||'')}</span><span>📅 تأسیس: ${esc(club.founded||'ثبت نشده')}</span></div></div></div><div class="f99p-grid"><section class="f99p-card"><h3>⏮️ سه بازی اخیر</h3>${recent.length?recent.slice(0,3).map(matchHTML).join(''):'<p class="f99p-muted">اطلاعات بازی‌های اخیر ثبت نشده است.</p>'}</section><section class="f99p-card"><h3>⏭️ دو بازی آینده</h3>${upcoming.length?upcoming.slice(0,2).map(matchHTML).join(''):'<p class="f99p-muted">اطلاعات بازی‌های آینده ثبت نشده است.</p>'}</section></div><h3>👥 بازیکنان و پست‌ها (${players.length})</h3>${club.rosterNote?`<p class="f99p-muted">${esc(club.rosterNote)}</p>`:''}<div class="f99p-grid">${playersHTML}</div><h3>🏆 افتخارات</h3>${honorsHTML}${club.honorsNote?`<p class="f99p-muted">${esc(club.honorsNote)}</p>`:''}`;
  }
  async function openProfile(el){
    const league=el.dataset.teamLeague||el.dataset.league||el.dataset.competition||'';
    const name=el.dataset.teamName||el.dataset.name||el.textContent.trim();
    const id=el.dataset.teamId||el.dataset.teamSlug||el.dataset.teamProfile||'';
    const panel=ensurePanel(),content=$('#f99-local-content',panel);panel.classList.add('active');content.innerHTML='<p>در حال خواندن بانک اطلاعاتی محلی…</p>';
    try{const db=await getDB();render(findClub(db,league,name,id),name,league);}
    catch(e){content.innerHTML='<div class="f99p-error">خواندن فایل محلی data/teams.json ناموفق بود. مسیر فایل و JSON را بررسی کن.</div>';console.error('[Football99 profile]',e);}
  }
  document.addEventListener('click',e=>{
    const el=e.target.closest('[data-team-profile],.f99-team-open');if(!el)return;
    e.preventDefault();openProfile(el);
  });
  document.addEventListener('DOMContentLoaded',()=>{
    addStyles();
    // Existing profile buttons are handled by delegated click above.
    // Preload only the local JSON so the first profile opens immediately.
    getDB().catch(e=>console.error('[Football99 local data]',e));
  });
})();
