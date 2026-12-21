(()=>{
'use strict';

const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>[...r.querySelectorAll(s)];

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({
'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));

const leagues=[
['iran-pro-league','لیگ برتر ایران'],
['english-premier-league','لیگ برتر انگلیس'],
['spanish-la-liga','لالیگا'],
['bundesliga','بوندس‌لیگا'],
['italian-serie-a','سری آ ایتالیا'],
['french-ligue-1','لیگ ۱ فرانسه'],
['uefa-champions-league','لیگ قهرمانان اروپا'],
['afc-champions-league-elite','لیگ نخبگان آسیا'],
['united-states-major-league-soccer','لیگ MLS آمریکا'],
['saudi-professional-league','لیگ حرفه‌ای عربستان']
];

let teams=[];
let matches=[];
let news=[];
let filter='all';
let leagueFilter='all';
let allMatchesExpanded=false;
let activeTeam=null;
let activeLeagueSlug='iran-pro-league';
let matchDetailsRequest=0;


/* تیم‌های محبوب: ذخیره‌سازی محلی در همین مرورگر */
const FAVORITES_STORAGE_KEY='football99.favoriteTeams.v1';

function favoriteTeamKey(t){
if(!t)return '';
const league=String(t.league||'');
const id=String(t.id??'').trim();
return id?`${league}::id::${id}`:`${league}::name::${teamName(t).trim().toLocaleLowerCase()}`;
}

function getFavoriteKeys(){
try{
const value=JSON.parse(localStorage.getItem(FAVORITES_STORAGE_KEY)||'[]');
return Array.isArray(value)?[...new Set(value.filter(x=>typeof x==='string'))]:[];
}catch(error){
console.warn('[Football 99] خواندن تیم‌های محبوب ممکن نشد:',error);
return [];
}
}

function saveFavoriteKeys(keys){
try{
localStorage.setItem(FAVORITES_STORAGE_KEY,JSON.stringify([...new Set(keys)]));
return true;
}catch(error){
console.error('[Football 99] ذخیره تیم‌های محبوب ممکن نشد:',error);
return false;
}
}

function isFavoriteTeam(t){
return getFavoriteKeys().includes(favoriteTeamKey(t));
}

function ensureFavoritesUI(){
if(document.getElementById('f99-favorites-panel'))return;
const clubs=$('#clubs');
if(!clubs)return;
const profile=$('#f99-team-profile');
const panel=document.createElement('section');
panel.className='panel f99-favorites-panel';
panel.id='f99-favorites-panel';
panel.style.marginTop='18px';
panel.innerHTML=`
 <div class="panel-head f99-favorites-head">
  <div class="f99-favorites-heading">
   <span class="f99-favorites-kicker">FOOTBALL 99 · PERSONAL PICKS</span>
   <h3>تیم‌های محبوب من</h3>
   <p>باشگاه‌هایی که دنبال می‌کنی، همیشه در دسترس تو هستند.</p>
  </div>
  <span class="f99-favorites-count">★ <b id="f99-favorites-count">۰</b> تیم</span>
 </div>
 <div id="f99-favorites-list">
  <div class="f99-favorites-empty">
   <div>⭐</div><h4>هنوز تیم محبوبی انتخاب نکرده‌ای!</h4>
   <p>از پروفایل هر باشگاه، آن را به فهرست محبوب‌ها اضافه کن.</p>
  </div>
 </div>`;
if(profile&&profile.parentElement===clubs)clubs.insertBefore(panel,profile);
else clubs.appendChild(panel);

if(!document.getElementById('f99-favorites-styles')){
const style=document.createElement('style');
style.id='f99-favorites-styles';
style.textContent=`
/* FAVORITES — Football 99 blue / graphite visual system */
.f99-favorites-panel{position:relative;margin-top:22px;padding:22px 23px 20px;overflow:hidden;background:radial-gradient(ellipse at 100% 0%,rgba(36,126,255,.16),transparent 38%),linear-gradient(145deg,#1d344c 0%,#14283d 58%,#102235 100%);border:1px solid rgba(147,190,239,.2);border-radius:22px;box-shadow:0 18px 42px rgba(0,0,0,.2),inset 0 1px rgba(255,255,255,.045)}
.f99-favorites-panel:before{content:"99";position:absolute;left:16px;top:-35px;font-size:125px;line-height:1;font-weight:1000;letter-spacing:-10px;color:rgba(143,190,255,.045);pointer-events:none}
.f99-favorites-panel .f99-favorites-head{position:relative;z-index:1;display:flex;align-items:center;justify-content:space-between;gap:14px;padding:0 0 17px;border-bottom:1px solid rgba(165,194,226,.14)}
.f99-favorites-heading{min-width:0}.f99-favorites-kicker{display:block;margin-bottom:6px;color:#75b5ff;font-size:8px;font-weight:900;letter-spacing:1.7px;direction:ltr;text-align:right}
.f99-favorites-panel .panel-head h3{display:flex;align-items:center;gap:9px;margin:0;color:#f5f8ff;font-size:17px;font-weight:900;letter-spacing:-.3px}
.f99-favorites-panel .panel-head h3:before{content:"★";width:31px;height:31px;display:grid;place-items:center;flex:none;border-radius:10px;color:#9bcaff;background:linear-gradient(145deg,rgba(35,119,255,.25),rgba(35,119,255,.08));border:1px solid rgba(111,174,255,.25);font-size:14px;box-shadow:0 5px 15px rgba(23,105,255,.12)}
.f99-favorites-heading p{margin:6px 0 0 40px;color:#aebfd2;font-size:10px;line-height:1.9}
.f99-favorites-panel .f99-favorites-count{display:inline-flex;align-items:center;gap:7px;flex:none;padding:8px 12px;border:1px solid rgba(111,174,255,.22);border-radius:12px;background:rgba(23,105,255,.11);color:#a9cfff;font-size:10px;font-weight:800;white-space:nowrap}
.f99-favorites-panel .f99-favorites-count b{color:#fff;font-size:14px}
#f99-favorites-list{position:relative;z-index:1;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;padding-top:17px}
.f99-favorite-card{position:relative;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px;border:1px solid rgba(165,194,226,.15);border-radius:16px;background:linear-gradient(135deg,rgba(48,72,98,.78),rgba(27,45,65,.92));min-width:0;overflow:hidden;transition:border-color .2s,transform .2s,box-shadow .2s}
.f99-favorite-card:before{content:"";position:absolute;right:0;top:13px;bottom:13px;width:3px;border-radius:3px;background:linear-gradient(#65c9ff,#1769ff);opacity:.85}
.f99-favorite-card:hover{border-color:rgba(105,173,255,.5);transform:translateY(-2px);box-shadow:0 12px 25px rgba(0,0,0,.2)}
.f99-favorite-info{display:flex;align-items:center;gap:11px;min-width:0;padding-right:5px}
.f99-favorite-icon{width:44px;height:44px;flex:none;display:grid;place-items:center;background:linear-gradient(145deg,rgba(37,126,255,.28),rgba(34,70,111,.65));border:1px solid rgba(112,177,255,.23);border-radius:13px;font-size:20px;box-shadow:inset 0 1px rgba(255,255,255,.07)}
.f99-favorite-info h4{margin:0;color:#f4f8ff;font-size:12px;font-weight:900;line-height:1.8;overflow-wrap:anywhere}
.f99-favorite-info small{display:block;margin-top:3px;font-size:9px;color:#a8bbd1;line-height:1.8}
.f99-favorite-actions{display:flex;align-items:center;gap:7px;flex:none}
.f99-favorite-actions button{border:1px solid transparent;border-radius:10px;padding:9px 11px;font-size:9px;font-weight:850;cursor:pointer;white-space:nowrap;transition:background .2s,border-color .2s,transform .2s}
.f99-favorite-open{background:linear-gradient(135deg,#287ff0,#1555ad);border-color:rgba(126,185,255,.25)!important;color:#fff;box-shadow:0 5px 13px rgba(15,100,220,.16)}
.f99-favorite-open:hover{filter:brightness(1.13);transform:translateY(-1px)}
.f99-favorite-remove{background:rgba(222,89,105,.09);border-color:rgba(235,120,133,.18)!important;color:#ffb1ba}
.f99-favorite-remove:hover{background:rgba(222,89,105,.2);border-color:rgba(235,120,133,.38)!important}
.f99-favorites-empty{grid-column:1/-1;text-align:center;padding:32px 14px;border:1px dashed rgba(139,177,220,.27);border-radius:16px;background:rgba(12,29,47,.34)}
.f99-favorites-empty>div{width:48px;height:48px;margin:0 auto 10px;display:grid;place-items:center;border-radius:15px;background:rgba(35,119,255,.13);border:1px solid rgba(111,174,255,.2);font-size:23px;filter:drop-shadow(0 5px 12px rgba(23,119,255,.18))}
.f99-favorites-empty h4{font-size:13px;color:#edf5ff;margin:0 0 5px}.f99-favorites-empty p{font-size:10px;color:#a8bbd1;line-height:2;margin:0}
@media(max-width:700px){.f99-favorites-panel{padding:18px 16px}.f99-favorites-panel .f99-favorites-head{align-items:flex-start}.f99-favorites-panel .panel-head h3{font-size:15px}.f99-favorites-heading p{max-width:250px}}
@media(max-width:600px){#f99-favorites-list{grid-template-columns:1fr}.f99-favorite-card{align-items:center;flex-wrap:wrap}.f99-favorite-actions{width:100%;padding-right:5px}.f99-favorite-actions button{flex:1}.f99-favorites-panel .f99-favorites-count{padding:7px 9px}}
@media(max-width:380px){.f99-favorites-panel{padding:16px 12px}.f99-favorites-kicker{font-size:7px}.f99-favorites-panel .panel-head h3{font-size:13px}.f99-favorites-heading p{font-size:9px;margin-left:0}.f99-favorite-card{padding:12px}.f99-favorite-info h4{font-size:11px}}
`;
document.head.appendChild(style);
}
}

function renderFavoriteTeams(){
const list=$('#f99-favorites-list');
const count=$('#f99-favorites-count');
if(!list)return;
const keys=getFavoriteKeys();
const favorites=keys.map(key=>teams.find(t=>favoriteTeamKey(t)===key)).filter(Boolean);
// کلیدهای مربوط به تیم‌هایی که دیگر در دیتابیس نیستند، در شمارش نشان داده نمی‌شوند.
if(count)count.textContent=String(favorites.length).replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
updateGoalAlertControls();
if(!favorites.length){
list.innerHTML=`<div class="f99-favorites-empty"><div>⭐</div><h4>هنوز تیم محبوبی انتخاب نکرده‌ای!</h4><p>از پروفایل هر باشگاه، آن را به فهرست محبوب‌ها اضافه کن.</p></div>`;
return;
}
list.innerHTML=favorites.map(t=>{
const key=favoriteTeamKey(t);
const league=t.leagueName||leagues.find(x=>x[0]===t.league)?.[1]||'باشگاه فوتبال';
return `<article class="f99-favorite-card">
 <div class="f99-favorite-info"><div class="f99-favorite-icon">⚽</div><div><h4>${esc(teamName(t))}</h4><small>${esc(league)}</small></div></div>
 <div class="f99-favorite-actions">
  <button type="button" class="f99-favorite-open" data-favorite-key="${esc(key)}">مشاهده پروفایل</button>
  <button type="button" class="f99-favorite-remove" data-favorite-key="${esc(key)}" aria-label="حذف ${esc(teamName(t))} از محبوب‌ها">حذف</button>
 </div>
</article>`;
}).join('');
}

function toggleFavoriteTeam(t){
if(!t)return;
const key=favoriteTeamKey(t);
let keys=getFavoriteKeys();
keys=keys.includes(key)?keys.filter(x=>x!==key):[...keys,key];
if(!saveFavoriteKeys(keys))return;
renderFavoriteTeams();
const button=$('#f99-favorite-toggle');
if(button){
const active=isFavoriteTeam(t);
button.classList.toggle('active',active);
button.textContent=active?'★ حذف از تیم‌های محبوب':'☆ افزودن به تیم‌های محبوب';
button.setAttribute('aria-pressed',String(active));
}
}

function setupFavorites(){
if(document.documentElement.dataset.f99FavoritesReady==='1')return;
document.documentElement.dataset.f99FavoritesReady='1';
document.addEventListener('click',e=>{
const toggle=e.target.closest('#f99-favorite-toggle');
if(toggle){toggleFavoriteTeam(activeTeam);return;}
const open=e.target.closest('.f99-favorite-open');
if(open){
const key=open.dataset.favoriteKey;
const team=teams.find(t=>favoriteTeamKey(t)===key);
if(team)openTeam(team);
return;
}
const remove=e.target.closest('.f99-favorite-remove');
if(remove){
const key=remove.dataset.favoriteKey;
if(saveFavoriteKeys(getFavoriteKeys().filter(x=>x!==key))){
renderFavoriteTeams();
if(activeTeam){
const button=$('#f99-favorite-toggle');
if(button){
const active=isFavoriteTeam(activeTeam);
button.classList.toggle('active',active);
button.textContent=active?'★ حذف از تیم‌های محبوب':'☆ افزودن به تیم‌های محبوب';
button.setAttribute('aria-pressed',String(active));
}
}
}
}
});
}

const validDate=v=>{
if(v==null||v==='')return null;
const d=new Date(v);
return Number.isNaN(d.getTime())?null:d;
};
const faDate=v=>{
const d=validDate(v);
return d?d.toLocaleDateString('fa-IR',{month:'short',day:'numeric'}):'تاریخ نامشخص';
};
const faTime=v=>{
const d=validDate(v);
return d?d.toLocaleTimeString('fa-IR',{hour:'2-digit',minute:'2-digit'}):'';
};

const F99_SUPABASE_URL='https://wwfjyatbyozwcupkklir.supabase.co';
const F99_SUPABASE_KEY='sb_publishable_wlt99ysOK2ljRjprhve2wA_gjy92g4c';
let F99_MANUAL_CONTENT={};
let F99_OVERRIDE_CLIENT=null;
async function f99LoadSupabaseLibrary(){
 if(window.supabase?.createClient)return;
 for(const src of ['https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2','https://unpkg.com/@supabase/supabase-js@2']){
  try{await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.onload=resolve;s.onerror=reject;document.head.appendChild(s)});if(window.supabase?.createClient)return;}catch(e){console.warn('[Football 99] Supabase CDN unavailable:',e)}
 }
 throw new Error('Supabase library unavailable');
}
async function f99LoadManualContent(){
 try{
  await f99LoadSupabaseLibrary();
  F99_OVERRIDE_CLIENT=window.supabase.createClient(F99_SUPABASE_URL,F99_SUPABASE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await F99_OVERRIDE_CLIENT.from('site_content').select('id,content,mode').eq('mode','manual');
  if(error)throw error;
  F99_MANUAL_CONTENT=Object.fromEntries((data||[]).filter(x=>x&&x.mode==='manual').map(x=>[x.id,x.content]));
  console.info('[Football 99] Manual overrides loaded:',Object.keys(F99_MANUAL_CONTENT));
 }catch(e){F99_MANUAL_CONTENT={};console.info('[Football 99] Manual overrides unavailable; automatic data remains active.',e)}
}
function f99LeagueOverride(slug){
 const value=F99_MANUAL_CONTENT.leagues;
 if(!value||typeof value!=='object')return undefined;
 if(Object.prototype.hasOwnProperty.call(value,slug))return value[slug];
 if(value.leagues&&Object.prototype.hasOwnProperty.call(value.leagues,slug))return value.leagues[slug];
 return undefined;
}
async function json(url){
 const clean=String(url).split('?')[0];
 if(clean.endsWith('/data/teams.json')||clean==='./data/teams.json'){
  if(F99_MANUAL_CONTENT.teams!==undefined)return F99_MANUAL_CONTENT.teams;
 }
 if(clean.endsWith('/data/news.json')||clean==='./data/news.json'){
  // خبرهای دستی پنل را با خبرهای خودکار ادغام می‌کنیم؛ هیچ‌کدام جای دیگری را نمی‌گیرد.
  let automatic=[];
  try{
   const response=await fetch(url+(url.includes('?')?'&':'?')+'t='+Date.now(),{cache:'no-store'});
   if(!response.ok)throw Error('HTTP '+response.status+' '+url);
   const payload=await response.json();
   automatic=Array.isArray(payload)?payload:(payload.news||payload.items||[]);
  }catch(error){
   console.warn('[Football 99] Automatic news unavailable; showing manual news if available.',error);
  }
  const manualValue=F99_MANUAL_CONTENT.news;
  const manual=Array.isArray(manualValue)?manualValue:(manualValue&&Array.isArray(manualValue.news)?manualValue.news:(manualValue&&Array.isArray(manualValue.items)?manualValue.items:[]));
  const normalizedManual=manual.filter(item=>item&&typeof item==='object'&&!Array.isArray(item)).map(item=>({
   ...item,
   title_fa:item.title_fa||item.title||'',
   summary_fa:item.summary_fa||item.description_fa||item.summary||item.description||'',
   url:item.url||item.link||'',
   source:item.source||'Football 99',
   date:item.date||item.published||new Date().toISOString().slice(0,10),
   __f99Manual:true
  }));
  const automaticItems=Array.isArray(automatic)?automatic:[];
  const manualKeys=new Set(normalizedManual.map(item=>String(item.title_fa).trim().toLocaleLowerCase()).filter(Boolean));
  return [...normalizedManual,...automaticItems.filter(item=>!manualKeys.has(String(item?.title_fa||item?.title||'').trim().toLocaleLowerCase()))];
 }
 const standingMatch=clean.match(/(?:^|\/)data\/standings\/([^/]+)\.json$/);
 if(standingMatch){const value=f99LeagueOverride(standingMatch[1]);if(value!==undefined)return value;}
 const r=await fetch(url+(url.includes('?')?'&':'?')+'t='+Date.now(),{cache:'no-store'});
 if(!r.ok)throw Error('HTTP '+r.status+' '+url);
 return r.json();
}

// Merge profile edits saved from the admin panel without rewriting data/teams.json.
function f99PlayerProfileNorm(value){
 return String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ');
}
function f99PlayerProfileKey(leagueId,teamId,playerName){
 return `${String(leagueId)}::${String(teamId)}::${f99PlayerProfileNorm(playerName)}`;
}
async function f99ApplyPlayerProfileOverrides(){
 try{
  if(!F99_OVERRIDE_CLIENT||!Array.isArray(teams))return;
  const {data,error}=await F99_OVERRIDE_CLIENT.from('player_profile_overrides').select('player_key,overrides');
  if(error)throw error;
  const map=new Map((data||[]).filter(row=>row&&row.player_key&&row.overrides&&typeof row.overrides==='object'&&!Array.isArray(row.overrides)).map(row=>[row.player_key,row.overrides]));
  if(!map.size){console.info('[Football 99] No player profile overrides found.');return;}
  let matched=0;
  teams=teams.map(team=>{
   const leagueId=team.league||'';
   const teamId=String(team.id||team.name||team.nameFa||'');
   if(!Array.isArray(team.players))return team;
   const players=team.players.map(player=>{
    const name=player.name||player.fullName||player.displayName||player.nameFa||'';
    const override=map.get(f99PlayerProfileKey(leagueId,teamId,name));
    if(!override)return player;
    matched++;
    return {...player,...override};
   });
   return {...team,players};
  });
  console.info(`[Football 99] Player profile overrides loaded: ${matched} matched from ${map.size} saved record(s).`);
  if(!matched)console.warn('[Football 99] Saved player profile overrides did not match current team/player keys.');
 }catch(e){console.warn('[Football 99] Player profile overrides unavailable; source profiles remain active.',e);}
}
function f99ApplyManualPlayers(){
 const raw=F99_MANUAL_CONTENT.players;
 if(!raw||typeof raw!=='object'||!Array.isArray(teams))return;
 const byTeam=raw.teams&&typeof raw.teams==='object'?raw.teams:raw;
 teams=teams.map(team=>{
  const keys=[String(team.id??''),String(team.name??''),String(team.nameFa??''),String(team.persianName??'')].filter(Boolean);
  const roster=keys.map(key=>byTeam[key]).find(Array.isArray);
  return roster?{...team,players:roster}:team;
 });
}
function f99ManualMatchValue(section,match){
 const root=F99_MANUAL_CONTENT[section];
 if(!root||typeof root!=='object')return undefined;
 const map=root.matches&&typeof root.matches==='object'?root.matches:root;
 for(const key of [String(match?.id??''),String(match?.apiId??''),String(match?.matchId??''),String(match?.raw?.id??''),String(match?.raw?.matchId??''),String(match?.raw?.match_id??'')]){
  if(key&&Object.prototype.hasOwnProperty.call(map,key))return map[key];
 }
 return undefined;
}
function allTeams(db){
const out=[];
for(const [slug,l] of Object.entries(db.leagues||{})){
(l.teams||[]).forEach(t=>out.push({
...t,
league:t.league||slug,
leagueName:l.name||leagues.find(x=>x[0]===slug)?.[1]
}));
}
return out;
}

function teamName(t){
return t.nameFa||t.persianName||t.name||t.id||'ثبت نشده';
}

function safeLink(s){
try{
const u=new URL(s);
return ['https:','http:'].includes(u.protocol)?u.href:'#';
}catch{
return '#';
}
}

/* اخبار */

function renderTicker(){
const el=$('.ticker-track');
if(!el)return;

el.innerHTML=news.length
?news.slice(0,8).map(n=>`<span>${esc(n.title_fa||n.title||'')}</span>`).join('')
:'<span>خبر معتبر فوتبال برای نمایش ثبت نشده است</span>';
}


const F99_LATEST_NEWS_CSS = `/* FOOTBALL 99 — universal latest-news feature card */
.content-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:18px;align-items:stretch}
.news-feature{position:relative;display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,.95fr);min-height:390px;border:1px solid rgba(86,164,255,.55);border-radius:25px;overflow:hidden;background:linear-gradient(125deg,#07172b,#102d4c 58%,#071a31);box-shadow:0 0 0 1px rgba(48,133,255,.12),0 18px 48px rgba(0,0,0,.28),0 0 28px rgba(22,119,255,.13)}
.news-feature:before{content:"";position:absolute;inset:0;pointer-events:none;border-radius:inherit;background:linear-gradient(115deg,transparent 42%,rgba(72,151,255,.12) 42.2%,transparent 43%),radial-gradient(ellipse at 82% 10%,rgba(32,122,255,.2),transparent 42%);z-index:1}
.news-visual{min-height:390px;position:relative;overflow:hidden;background-position:center;background-size:cover;background-image:radial-gradient(circle at 50% 45%,rgba(46,128,235,.65),transparent 38%),linear-gradient(135deg,#07172b,#0d3d78 65%,#1769d8)}
.news-visual:before{background:linear-gradient(90deg,rgba(5,18,35,.05),rgba(5,18,35,.42)),repeating-linear-gradient(135deg,transparent 0 48px,rgba(255,255,255,.045) 49px 50px)}
.news-visual:after{inset:14px;border:1px solid rgba(160,205,255,.32);box-shadow:inset 0 0 35px rgba(8,28,54,.16)}
.news-visual .big-number{font-size:clamp(120px,17vw,220px);left:20px;top:10px;color:rgba(255,255,255,.18);text-shadow:0 8px 35px rgba(0,0,0,.22)}
.news-visual .footballer{font-size:clamp(100px,13vw,165px);filter:drop-shadow(0 18px 18px rgba(0,0,0,.45))}
.news-visual .visual-caption{z-index:2;right:28px;bottom:28px;color:#d9ecff;font-weight:800;letter-spacing:1.5px;text-shadow:0 2px 8px #06172b}
.news-copy{position:relative;z-index:2;align-items:flex-start;justify-content:center;padding:35px 36px;min-width:0}
.news-copy .tag{font-size:11px;padding:8px 13px;border-radius:999px;background:linear-gradient(135deg,#1769df,#0d3b80);color:#fff;border:1px solid rgba(125,190,255,.35);box-shadow:0 6px 18px rgba(13,91,201,.24)}
.news-copy h3{font-size:clamp(23px,2.4vw,36px);line-height:1.75;margin:18px 0 12px;color:#fff;letter-spacing:-.5px}
.news-copy p{font-size:clamp(12px,1.1vw,15px);line-height:2.2;color:#c7d7e9;display:-webkit-box;-webkit-line-clamp:5;-webkit-box-orient:vertical;overflow:hidden}
.news-meta{margin-top:20px;padding-top:14px;color:#a9c2df;font-size:11px;gap:12px;flex-wrap:wrap}
.news-read-link{display:inline-flex;align-items:center;justify-content:center;gap:9px;margin-top:22px;padding:12px 21px;border-radius:999px;background:linear-gradient(135deg,#1677ff,#0b4ba5);border:1px solid rgba(127,190,255,.6);color:#fff!important;font-size:13px;font-weight:900;text-decoration:none;box-shadow:0 8px 22px rgba(14,101,224,.3);transition:transform .2s,box-shadow .2s}
.news-read-link:hover{transform:translateY(-2px);box-shadow:0 12px 28px rgba(14,101,224,.42)}
.news-read-link[aria-disabled="true"]{opacity:.5;pointer-events:none}
.news-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;padding:0;border:0;background:transparent;border-radius:0}
.news-row.news-card{position:relative;display:grid;grid-template-columns:116px minmax(0,1fr) 32px;align-items:center;gap:14px;min-height:112px;padding:0 13px 0 0;border:1px solid rgba(104,160,222,.25);border-radius:19px;background:linear-gradient(135deg,rgba(25,47,70,.96),rgba(12,29,49,.98));text-decoration:none;color:#f4f8ff;overflow:hidden;transition:transform .2s,border-color .2s,box-shadow .2s}
.news-row.news-card:hover{transform:translateY(-3px);border-color:rgba(73,157,255,.7);box-shadow:0 12px 28px rgba(0,0,0,.22),0 0 18px rgba(25,119,255,.12)}
.news-thumb{display:block;width:116px;height:110px;overflow:hidden;background:#102e50}
.news-thumb img{width:100%;height:100%;object-fit:cover;display:block;transition:transform .35s}
.news-card:hover .news-thumb img{transform:scale(1.06)}
.news-thumb-fallback{display:grid;place-items:center;position:relative;background:radial-gradient(circle at 50% 40%,#2367b5,#071a31 72%)}
.news-thumb-fallback b{font-size:48px;color:rgba(255,255,255,.16);direction:ltr}
.news-thumb-fallback i{position:absolute;font-style:normal;font-size:28px;filter:drop-shadow(0 5px 8px #06172b)}
.news-row-copy{display:block;min-width:0;padding:10px 0}
.news-row-copy strong{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:14px;line-height:1.9;font-weight:900;color:#f5f8ff}
.news-row-copy small{display:block;margin-top:8px;color:#9eb4ce;font-size:10px;line-height:1.8}
.news-row-arrow{display:grid;place-items:center;width:30px;height:30px;border-radius:50%;background:linear-gradient(135deg,#1677ff,#0c438f);color:#fff;font-size:25px;line-height:1}
.news-index{display:none}
@media(max-width:850px){.news-feature{grid-template-columns:1fr 1fr;min-height:350px}.news-visual{min-height:350px}.news-copy{padding:25px}.news-list{grid-template-columns:1fr 1fr}.news-row.news-card{grid-template-columns:92px minmax(0,1fr) 28px;min-height:96px}.news-thumb{width:92px;height:94px}.news-row-copy strong{font-size:12px}}
@media(max-width:620px){.content-grid{gap:13px}.news-feature{grid-template-columns:1fr;min-height:0}.news-visual{min-height:205px;order:0}.news-copy{padding:22px 20px;order:1}.news-copy h3{font-size:23px;margin:14px 0 8px}.news-copy p{-webkit-line-clamp:4;font-size:12px}.news-meta{margin-top:14px}.news-read-link{margin-top:17px}.news-list{grid-template-columns:1fr;gap:9px}.news-row.news-card{grid-template-columns:94px minmax(0,1fr) 28px;min-height:94px;padding-right:0}.news-thumb{width:94px;height:92px}.news-row-copy strong{font-size:12px}.news-row-copy small{font-size:9px}}`;
function f99EnsureLatestNewsStyles(){
 if(document.getElementById('f99-latest-news-card-styles'))return;
 const style=document.createElement('style');
 style.id='f99-latest-news-card-styles';
 style.textContent=F99_LATEST_NEWS_CSS;
 document.head.appendChild(style);
}

function renderNews(){
f99EnsureLatestNewsStyles();
const list=$('#newsItems');
const valid=news.filter(n=>(n.title_fa||n.title)&&(n.__f99Manual||safeLink(n.url||n.link)!=='#'));
if(!list)return;
const feature=document.querySelector('.news-feature');
const visual=feature?.querySelector('.news-visual');
const copy=feature?.querySelector('.news-copy');
if(!valid.length){
 if(copy){
  const h=copy.querySelector('h3'),p=copy.querySelector('p'),meta=copy.querySelector('.news-meta');
  if(h)h.textContent='خبر معتبری برای نمایش ثبت نشده است';
  if(p)p.textContent='پس از دریافت خبرهای معتبر، تازه‌ترین خبر در این بخش نمایش داده می‌شود.';
  if(meta)meta.textContent='Football 99 · اخبار فوتبال';
 }
 if(list)list.innerHTML='';
 renderTicker();
 return;
}
const n=valid[0];
const title=n.title_fa||n.title||'';
const summary=n.summary_fa||n.description_fa||n.summary||n.description||'خلاصه‌ای برای این خبر ثبت نشده است.';
const date=n.date||n.published||n.pubDate||'';
const source=n.source||'اخبار فوتبال';
const imageUrl=safeLink(n.image||n.image_url||n.thumbnail||n.imageUrl||'');
if(visual){
 visual.classList.toggle('has-news-image',imageUrl!=='#');
 visual.style.backgroundImage=imageUrl!=='#'?`linear-gradient(90deg,rgba(4,17,34,.08),rgba(4,17,34,.45)),url("${imageUrl.replace(/["\\]/g,'')}")`:'';
 const number=visual.querySelector('.big-number');
 const caption=visual.querySelector('.visual-caption');
 const ball=visual.querySelector('.footballer');
 if(number)number.textContent='99';
 if(caption)caption.textContent='FOOTBALL 99  /  THE LATEST STORY';
 if(ball)ball.style.display=imageUrl!=='#'?'none':'';
}
if(copy){
 const tag=copy.querySelector('.tag');
 const h=copy.querySelector('h3');
 const p=copy.querySelector('p');
 const meta=copy.querySelector('.news-meta');
 if(tag)tag.textContent=n.__f99Manual?'یادداشت تحلیلی':'آخرین خبر';
 if(h)h.textContent=title;
 if(p)p.textContent=summary;
 if(meta)meta.innerHTML=`<span>${esc(source)}</span><span>•</span><span>${esc(date)}</span>`;
 let action=copy.querySelector('.news-read-link');
 if(!action){action=document.createElement('a');action.className='news-read-link';action.textContent='مطالعه خبر ←';copy.appendChild(action);}
 const target=safeLink(n.url||n.link);
 if(target!=='#'){
  action.href=target;action.target='_blank';action.rel='noopener noreferrer';action.removeAttribute('aria-disabled');
 }else{
  action.removeAttribute('href');action.removeAttribute('target');action.setAttribute('aria-disabled','true');
 }
}
list.innerHTML=valid.slice(1,7).map((x,i)=>{
 const thumb=safeLink(x.image||x.image_url||x.thumbnail||x.imageUrl||'');
 const thumbMarkup=thumb!=='#'?`<span class="news-thumb"><img src="${esc(thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer"></span>`:'<span class="news-thumb news-thumb-fallback"><b>99</b><i>⚽</i></span>';
 const itemTitle=esc(x.title_fa||x.title||'');
 const itemSource=esc(x.source||'اخبار فوتبال');
 const itemDate=esc(x.date||x.published||x.pubDate||'');
 const href=safeLink(x.url||x.link);
 const inner=`${thumbMarkup}<span class="news-row-copy"><strong>${itemTitle}</strong><small>${itemSource} · ${itemDate}</small></span><span class="news-row-arrow">‹</span>`;
 return href!=='#'?`<a class="news-row news-card" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${inner}</a>`:`<div class="news-row news-card f99-manual-news">${inner}</div>`;
}).join('');
renderTicker();
}
/* جست‌وجوی تیم */

function findTeam(name,slug){
const q=String(name||'').toLocaleLowerCase();

return teams.find(t=>
(!slug||t.league===slug)&&
[teamName(t),t.name,t.id,...(t.aliases||[])]
.filter(Boolean)
.some(x=>String(x).toLocaleLowerCase()===q)
)||
teams.find(t=>
[teamName(t),t.name,...(t.aliases||[])]
.filter(Boolean)
.some(x=>String(x).toLocaleLowerCase()===q)
);
}

/* مسابقات باشگاه */

function teamFixturesMarkup(t){

const keys=[
teamName(t),
t.name,
...(t.aliases||[])
].filter(Boolean).map(v=>String(v).toLocaleLowerCase());

const related=matches.filter(m=>
[m.home,m.away].some(n=>
keys.some(k=>
n.toLocaleLowerCase()===k||
n.toLocaleLowerCase().includes(k)||
k.includes(n.toLocaleLowerCase())
))
);

const recent=related
.filter(m=>m.done||(/پایان/.test(m.status)))
.sort((a,b)=>new Date(b.date)-new Date(a.date))
.slice(0,3);

const upcoming=related
.filter(m=>!m.done&&!/پایان/.test(m.status))
.sort((a,b)=>new Date(a.date)-new Date(b.date))
.slice(0,2);

const rows=[...recent,...upcoming];

if(!rows.length){
return '<p>مسابقات معتبر این باشگاه در داده‌های دریافت‌شده موجود نیست.</p>';
}

return '<div class="event-list">'+rows.map(m=>`
<div class="event">
<div class="event-date">
<b>${esc(faDate(m.date))}</b>
<small>${esc(faTime(m.date))}</small>
</div>
<div>
<h4>${esc(m.home)} ${esc(m.score)} ${esc(m.away)}</h4>
<p>${esc(m.league)} · ${esc(m.status)}</p>
</div>
<span class="event-type">${m.done?'اخیر':m.live?'زنده':'آینده'}</span>
</div>
`).join('')+'</div>';
}

/* پروفایل باشگاه */

function openTeam(t){
if(!t)return;

activeTeam=t;

const box=$('#f99-team-profile');
const content=$('#f99-profile-content');
const title=$('#f99-team-title');

if(!box||!content||!title)return;

title.textContent=teamName(t);

const players=Array.isArray(t.players)?t.players:[];
const honours=Array.isArray(t.honors)?t.honors:[];

content.innerHTML=`
<div class="f99-favorite-toolbar">
 <button type="button" id="f99-favorite-toggle" class="f99-favorite-toggle ${isFavoriteTeam(t)?'active':''}" aria-pressed="${String(isFavoriteTeam(t))}">${isFavoriteTeam(t)?'★ حذف از تیم‌های محبوب':'☆ افزودن به تیم‌های محبوب'}</button>
 <span>فهرست شخصی باشگاه‌ها</span>
</div>
<div class="event-list">

<div class="event">
<div class="event-date"><b>لیگ</b></div>
<div>
<h4>${esc(t.leagueName||leagues.find(x=>x[0]===t.league)?.[1]||'ثبت نشده')}</h4>
<p>${esc(t.country||'')}</p>
</div>
</div>

<div class="event">
<div class="event-date"><b>تأسیس</b></div>
<div>
<h4>${esc(t.founded||'ثبت نشده')}</h4>
<p>${esc(t.city||'')}</p>
</div>
</div>

<div class="event">
<div class="event-date"><b>ورزشگاه</b></div>
<div>
<h4>${esc(t.stadium||'ثبت نشده')}</h4>
<p>ظرفیت: ${esc(t.stadiumCapacity||'ثبت نشده')}</p>
</div>
</div>

</div>

<h4>افتخارات ثبت‌شده</h4>

${honours.length
?'<div class="event-list">'+honours.map(x=>`
<div class="event">
<div class="event-date"><b>🏆</b></div>
<div>
<h4>${esc(x.title||'')}</h4>
<p>${esc(x.count??'')}</p>
</div>
</div>
`).join('')+'</div>'
:'<p>افتخاری در دیتابیس ثبت نشده است.</p>'}

<h4>بازیکنان</h4>

${players.length
?'<div class="event-list f99-roster-list">'+players.map((p,index)=>`
<article class="event f99-roster-card">
<div class="event-date"><b>${esc(p.number??p.jerseyNumber??'⚽')}</b></div>
<div class="f99-roster-main">
<button type="button" class="f99-player-profile-open" data-player-index="${index}">${esc(p.nameFa||p.name||p.fullName||'نام ثبت نشده')}</button>
<p>${esc(p.positionFa||p.position||p.positionName||'پست ثبت نشده')}${p.nationality?` · ${esc(p.nationality)}`:''}</p>
</div>
<span class="f99-roster-arrow" aria-hidden="true">‹</span>
</article>
`).join('')+'</div>'
:'<p>فهرست بازیکنان این تیم در دیتابیس فعلی موجود نیست؛ این به معنی نداشتن بازیکن نیست.</p>'}

<h4>مسابقات اخیر و آینده</h4>

${teamFixturesMarkup(t)}
`;

box.hidden=false;
box.scrollIntoView({behavior:'smooth',block:'start'});
}

/* پروفایل بازیکن — فقط بر پایه اطلاعات موجود در بانک محلی */
function renderPlayerProfile(player,team){
 const value=(...items)=>items.find(v=>v!==undefined&&v!==null&&String(v).trim()!=='');
 const name=value(player.nameFa,player.name,player.fullName,player.displayName)||'نام ثبت نشده';
 const position=value(player.positionFa,player.position,player.positionName)||'ثبت نشده';
 const teamLabel=teamName(team);
 const leagueLabel=team.leagueName||leagues.find(x=>x[0]===team.league)?.[1]||team.league||'ثبت نشده';
 const birth=value(player.dateOfBirth,player.birthDate,player.dob);
 const ageValue=()=>{
  const raw=value(player.age,player.ageYears);
  if(raw!==undefined&&raw!==null&&String(raw).trim()!==''&&Number.isFinite(Number(raw)))return Number(raw);
  if(!birth)return undefined;
  const m=String(birth).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if(!m)return undefined;
  const y=Number(m[1]),mo=Number(m[2])-1,d=Number(m[3]);
  const now=new Date();let a=now.getFullYear()-y;
  if(now.getMonth()<mo||(now.getMonth()===mo&&now.getDate()<d))a--;
  return a>=0&&a<=100?a:undefined;
 };
 const dateValue=()=>{
  if(!birth)return undefined;
  const m=String(birth).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if(!m)return birth;
  const dt=new Date(Date.UTC(Number(m[1]),Number(m[2])-1,Number(m[3])));
  return new Intl.DateTimeFormat('fa-IR',{year:'numeric',month:'long',day:'numeric',timeZone:'UTC'}).format(dt);
 };
 const heightValue=()=>{
  const raw=value(player.height,player.displayHeight,player.display_height);
  if(raw===undefined)return undefined;
  if(typeof raw==='number'){
   if(raw>=45&&raw<=90)return `${Math.round(raw*2.54)} سانتی‌متر`;
   if(raw>=130&&raw<=230)return `${raw} سانتی‌متر`;
  }
  const str=String(raw).trim();
  const feet=str.match(/^(\d+)\s*['′]\s*(\d+)?/);
  if(feet){const cm=Math.round((Number(feet[1])*12+Number(feet[2]||0))*2.54);return `${cm} سانتی‌متر`;}
  return str;
 };
 const footValue=()=>{
  const raw=value(player.preferredFoot,player.preferred_foot,player.foot,player.dominantFoot);
  if(raw===undefined)return undefined;
  const f=String(raw).toLowerCase();
  if(/left|چپ/.test(f))return 'چپ‌پا';
  if(/right|راست/.test(f))return 'راست‌پا';
  if(/both|two.?foot|دوپا/.test(f))return 'دوپا';
  return raw;
 };
 const facts=[
  ['نام کامل',name],['پست تخصصی',position],['باشگاه',teamLabel],['رقابت',leagueLabel],
  ['شماره پیراهن',value(player.number,player.jerseyNumber,player.jersey,player.uniformNumber)],
  ['ملیت',value(player.nationality,player.citizenship,player.country,player.nationalTeam)],
  ['تاریخ تولد',dateValue()],['سن',ageValue()],['قد',heightValue()],
  ['پای تخصصی',footValue()],['وضعیت',value(player.status,player.rosterStatus,player.availabilityStatus)]
 ];
 const factHtml=facts.map(([label,val])=>`<div class="f99-player-fact"><small>${esc(label)}</small><strong>${esc(val===undefined?'ثبت نشده':val)}</strong></div>`).join('');
 const stats=player.seasonStats||player.statistics||player.stats||{};
 const statMap=[['بازی',['appearances','apps','matches']],['حضور در ترکیب اصلی',['starts']],['دقایق بازی',['minutes','minutesPlayed']],['گل',['goals']],['پاس گل',['assists']],['کلین‌شیت',['cleanSheets']],['کارت زرد',['yellowCards']],['کارت قرمز',['redCards']]];
 const statRows=statMap.map(([label,keys])=>{const key=keys.find(k=>stats[k]!==undefined&&stats[k]!==null&&stats[k]!=='');return key?`<tr><th>${esc(label)}</th><td>${esc(stats[key])}</td></tr>`:''}).filter(Boolean).join('');
 const honors=Array.isArray(player.honors)?player.honors:(Array.isArray(player.achievements)?player.achievements:[]);
 const honorsHtml=honors.length?`<ul>${honors.map(x=>`<li>${esc(typeof x==='string'?x:(x.title||x.name||x.competition||'افتخار'))}${typeof x==='object'&&x.year?` — ${esc(x.year)}`:''}</li>`).join('')}</ul>`:'<p>افتخار فردی معتبری در بانک اطلاعاتی ثبت نشده است.</p>';
 const image='<div class="f99-player-profile-fallback" aria-hidden="true">⚽</div>';
 const styleId='f99-player-profile-style';
 if(!document.getElementById(styleId)){
  const style=document.createElement('style');style.id=styleId;style.textContent=`
  .f99-roster-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:9px}
  .f99-roster-card{display:flex;align-items:center;gap:12px;margin:0;min-width:0}
  .f99-roster-main{min-width:0;flex:1}.f99-roster-main p{margin:4px 0 0;color:#aebfd2;font-size:11px}
  .f99-player-profile-open{padding:0;border:0;background:transparent;color:#f5f8ff;font:inherit;font-weight:900;text-align:right;cursor:pointer;overflow-wrap:anywhere}
  .f99-player-profile-open:hover{color:#75b5ff}.f99-roster-arrow{color:#75b5ff;font-size:24px}
  .f99-player-profile-panel{margin-top:14px;padding:16px;border:1px solid rgba(135,180,232,.22);border-radius:16px;background:linear-gradient(145deg,#172f49,#102235)}
  .f99-player-profile-top{display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:14px;border-radius:13px;background:linear-gradient(120deg,#0b4a96,#0878d1);color:white}
  .f99-player-profile-top h3{margin:0;color:white;font-size:19px}.f99-player-profile-top p{margin:5px 0 0;color:#e3f1ff}
  .f99-player-profile-image,.f99-player-profile-fallback{width:82px;height:82px;flex:none;border-radius:50%;object-fit:cover;border:2px solid #8bdcff;background:#0b1b30}
  .f99-player-profile-fallback{display:grid;place-items:center;font-size:34px}
  .f99-player-profile-facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:9px;margin-top:12px}
  .f99-player-profile-facts>div{padding:10px;border:1px solid rgba(135,180,232,.18);border-radius:10px;background:#10243a;min-width:0;overflow-wrap:anywhere}
  .f99-player-profile-facts small{display:block;color:#aebfd2;margin-bottom:5px}.f99-player-profile-facts strong{color:#f4f8ff;font-size:12px}
  .f99-player-profile-section{margin-top:14px;padding:13px;border:1px solid rgba(135,180,232,.18);border-radius:12px;background:#10243a}
  .f99-player-profile-section h4{margin:0 0 9px;color:#8bdcff}.f99-player-profile-section table{width:100%;border-collapse:collapse}
  .f99-player-profile-section td,.f99-player-profile-section th{padding:8px;text-align:right;border-bottom:1px solid rgba(135,180,232,.16)}
  .f99-player-profile-back{margin-top:12px;padding:9px 14px;border:1px solid #47719a;border-radius:9px;background:#173653;color:white;font:inherit;cursor:pointer}
  `;document.head.appendChild(style);
 }
 return `<section class="f99-player-profile-panel" aria-live="polite">
  <button type="button" class="f99-player-profile-back">← بازگشت به فهرست بازیکنان</button>
  <header class="f99-player-profile-top">${image}<div><h3>${esc(name)}</h3><p>${esc(position)} · ${esc(teamLabel)}</p><small>پروفایل بازیکن در فوتبال ۹۹</small></div></header>
  <div class="f99-player-profile-facts">${factHtml}</div>
  <section class="f99-player-profile-section"><h4>آمار فصل</h4>${statRows?`<table><tbody>${statRows}</tbody></table>`:'<p>آمار فصل در بانک اطلاعاتی ثبت نشده است.</p>'}</section>
  <section class="f99-player-profile-section"><h4>افتخارات فردی</h4>${honorsHtml}</section>
  <p class="f99-team-muted">فقط اطلاعات ثبت‌شده نمایش داده می‌شود؛ موارد ناموجود حدس زده نشده‌اند.</p>
 </section>`;
}

/* تبدیل مسابقات */

// شناسهٔ جزئیات SportScore را از URL یا فیلدهای اختصاصی مسابقه پیدا می‌کند.
// شناسه‌های عددی عمومی fixture به‌تنهایی به‌عنوان شناسهٔ API استفاده نمی‌شوند.
function getSportScoreMatchId(fixture){
 if(!fixture||typeof fixture!=='object')return '';
 const objects=[fixture,fixture.match,fixture.fixture,fixture.event,fixture.data,fixture.result]
  .filter(value=>value&&typeof value==='object');
 const urls=[];
 for(const obj of objects){
  urls.push(obj.url,obj.match_url,obj.matchUrl,obj.link,obj.match_link,obj.matchLink);
 }
 for(const value of urls){
  if(typeof value!=='string')continue;
  const match=value.match(/\/football\/match\/[^/?#]+\/([a-z0-9]{8,})\/?(?:[?#].*)?$/i);
  if(match)return match[1];
 }
 const explicit=[];
 for(const obj of objects){
  explicit.push(
   obj.sportscore_match_id,obj.sportScoreMatchId,obj.match_id,obj.matchId,
   obj.widget_match_id,obj.widgetMatchId,obj.tracker?.id,
   obj.ids?.match,obj.ids?.match_id,obj.match?.ids?.match
  );
 }
 const direct=explicit.find(value=>value!==undefined&&value!==null&&String(value).trim()!=='');
 if(direct!==undefined)return String(direct).trim();
 // فقط شناسه‌های متنی شبیه شناسهٔ واقعی SportScore را به‌عنوان fallback می‌پذیریم.
 for(const obj of objects){
  const candidates=[obj.id,obj.ids?.id,obj.match?.id,obj.fixture?.id,obj.event?.id];
  for(const value of candidates){
   if(typeof value==='string'&&/^(?=.*[a-z])(?=.*\d)[a-z0-9]{10,}$/i.test(value.trim()))return value.trim();
  }
 }
 return '';
}

function normalizeFixture(x,slug){
const source=x?.match||x?.fixture||x?.event||x;
const home=source.home_team||source.homeTeam||source.home||source.localteam||{};
const away=source.away_team||source.awayTeam||source.away||source.visitorteam||{};

const name=v=>typeof v==='string'
?v
:(v?.name||v?.display_name||v?.short_name||'');

const rawStatus=String(source.status_text||source.status||source.state||source.match_status||'').toLowerCase();
const live=/live|in.?play|1st|2nd|half|نیمه|زنده/.test(rawStatus);
const done=/finished|complete|ended|full.?time|ft\b|پایان|تمام/.test(rawStatus);

const hs=source.home_score??source.homeScore??source.scores?.home??source.score?.home??null;
const as=source.away_score??source.awayScore??source.scores?.away??source.score?.away??null;

// تاریخ و ساعت را جداگانه هم می‌خوانیم؛ در پاسخ SportScore ممکن است
// date شامل روز و time فقط شامل ساعت باشد.
const rawDate=source.date??source.start_date??source.match_date??source.kickoff_date??null;
const rawTime=source.time??source.start_time??source.startTime??source.kickoff_time??source.datetime??null;
let date=null;
const asDateValue=v=>{
 if(v==null||v==='')return null;
 if(typeof v==='number'||/^\d{10,13}$/.test(String(v))){
  const n=Number(v);return new Date(n<1e12?n*1000:n).toISOString();
 }
 return String(v);
};
if(rawTime && typeof rawTime==='object'){
 date=rawTime.timestamp??rawTime.datetime??rawTime.date_time??rawTime.utc??null;
 if(!date&&rawTime.date&&rawTime.time)date=`${rawTime.date}T${rawTime.time}`;
 date=asDateValue(date??rawTime.date);
}else if(rawDate && rawTime && /^\d{1,2}:\d{2}/.test(String(rawTime))){
 date=asDateValue(`${rawDate}T${rawTime}`);
}else{
 date=asDateValue(rawDate??rawTime);
}

const apiId=getSportScoreMatchId(x)||getSportScoreMatchId(source)||'';

return{
id:apiId?String(apiId):(source.id!==undefined&&source.id!==null&&String(source.id).trim()?String(source.id):`${date}-${name(home)}-${name(away)}`),
apiId:apiId?String(apiId):'',
raw:x,
home:name(home)||'ثبت نشده',
away:name(away)||'ثبت نشده',
homeLogo:typeof home==='object'?(home.logo||home.image||''):(source.home_logo||''),
awayLogo:typeof away==='object'?(away.logo||away.image||''):(source.away_logo||''),
date:date||null,
slug,
league:leagues.find(l=>l[0]===slug)?.[1]||source.competition||slug,
live,
done,
score:hs!=null&&as!=null?`${hs} - ${as}`:'— : —',
status:live?'زنده':done?'پایان‌یافته':'شروع‌نشده'
};
}

// شناسه‌های رقابت در SportScore با شناسه‌های داخلی فیلترهای سایت یکسان نیستند.
const sportScoreLeagueSlugs={
'iran-pro-league':'iran-pro-league',
'english-premier-league':'english-premier-league',
'spanish-la-liga':'spanish-la-liga',
'bundesliga':'bundesliga',
'italian-serie-a':'italian-serie-a',
'french-ligue-1':'french-ligue-1',
'uefa-champions-league':'uefa-champions-league',
'afc-champions-league-elite':'afc-champions-league-elite'
};

async function fetchFixtures(slug,date){

const u=new URL('https://sportscore.com/api/v1/fixtures/');
u.search=new URLSearchParams({
sport:'football',date,
competition:sportScoreLeagueSlugs[slug]||slug,
limit:'100'
});

const d=await json(u.href);
const arr=Array.isArray(d)?d:d.fixtures||d.matches||d.data||d.results||[];
if(arr.length)console.debug('[Football 99] نمونهٔ دادهٔ مسابقه:',arr[0]);
return arr.map(x=>normalizeFixture(x,slug))
.filter(x=>x.home!=='ثبت نشده'&&x.away!=='ثبت نشده');
}

/* جزئیات مسابقه — پنجره داخلی و جدول زمانی رویدادها */

function ensureMatchDetailsUI(){
 if($('#f99-match-modal'))return;
 const modal=document.createElement('div');
 modal.id='f99-match-modal';
 modal.hidden=true;
 modal.innerHTML=`
  <div class="f99-match-backdrop" data-f99-match-close></div>
  <section class="f99-match-dialog" role="dialog" aria-modal="true" aria-labelledby="f99-match-dialog-title" tabindex="-1">
   <button type="button" class="f99-match-close" data-f99-match-close aria-label="بستن پنجره">×</button>
   <div id="f99-match-content"></div>
  </section>`;
 document.body.appendChild(modal);
 if(!$('#f99-match-styles')){
  const style=document.createElement('style');
  style.id='f99-match-styles';
  style.textContent=`
  #f99-match-modal{position:fixed;inset:0;z-index:100000;display:grid;place-items:center;padding:14px}
  #f99-match-modal[hidden]{display:none}
  .f99-match-backdrop{position:absolute;inset:0;background:rgba(2,10,22,.84);backdrop-filter:blur(7px)}
  .f99-match-dialog{position:relative;width:min(680px,100%);max-height:88vh;overflow:auto;padding:23px;background:radial-gradient(ellipse at 50% 0%,rgba(44,125,225,.16),transparent 42%),linear-gradient(145deg,#1d344c,#102235);border:1px solid rgba(147,190,239,.25);border-radius:22px;color:#f5f8ff;box-shadow:0 25px 80px #0009;outline:none}
  .f99-match-close{position:sticky;float:left;top:0;z-index:2;width:36px;height:36px;margin:-8px -8px 0 0;border:1px solid #ffffff25;border-radius:11px;background:#ffffff12;color:white;font-size:25px;line-height:1;cursor:pointer}
  .f99-match-title{text-align:center;margin:3px 42px 12px;color:#f5f8ff;font-size:16px;font-weight:900}
  .f99-match-teams{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:12px;align-items:center;text-align:center;padding:20px 0;border-bottom:1px solid #ffffff20;direction:ltr}.f99-match-team{direction:rtl}
  .f99-match-team{font-size:14px;font-weight:900;overflow-wrap:anywhere;line-height:1.9}
  .f99-match-score{font-size:23px;font-weight:1000;color:#8fc4ff;direction:ltr;white-space:nowrap}
  .f99-match-meta{text-align:center;color:#b5c8dd;font-size:11px;line-height:2.2;margin:12px 0 18px}
  .f99-match-section{margin-top:20px}
  .f99-match-section h3{font-size:14px;margin:0 0 12px;color:#9bcaff}
  .f99-match-event{display:grid;grid-template-columns:58px 25px minmax(0,1fr);gap:9px;align-items:center;padding:11px 10px;margin:7px 0;border:1px solid #ffffff15;border-radius:12px;background:#ffffff08}
  .f99-match-minute{color:#8fc4ff;font-size:11px;font-weight:900;direction:ltr;text-align:center;white-space:nowrap}
  .f99-match-event-icon{text-align:center;font-size:17px}
  .f99-match-event-text{font-size:11px;line-height:1.9;overflow-wrap:anywhere}
  .f99-match-event-text small{display:block;color:#aebfd2}
  .f99-match-empty{padding:17px;text-align:center;border:1px dashed #ffffff30;border-radius:12px;color:#b5c8dd;font-size:11px;line-height:2}
  .f99-match-error{color:#ffd0d0}
  .f99-lineups-status{text-align:center;padding:11px;margin-bottom:14px;border-radius:12px;background:#ffffff0b;color:#a9e8bc;font-size:11px;font-weight:900}
  .f99-lineups-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
  .f99-lineup-team{min-width:0;padding:13px;border:1px solid #ffffff18;border-radius:15px;background:#ffffff08}
  .f99-lineup-team-heading{display:flex;flex-direction:column;gap:6px;margin-bottom:14px;text-align:center}
  .f99-lineup-team-heading strong{color:#fff;font-size:12px;line-height:1.9}
  .f99-lineup-team-heading span{color:#8fc4ff;font-size:11px;font-weight:900;direction:ltr}
  .f99-lineup-team h4{margin:14px 0 9px;color:#9bcaff;font-size:11px}
  .f99-lineup-sub-title{padding-top:12px;border-top:1px solid #ffffff18}
  .f99-lineup-players{display:grid;gap:6px}
  .f99-lineup-player{display:flex;align-items:center;gap:8px;min-width:0;padding:8px;border:1px solid #ffffff12;border-radius:10px;background:#ffffff08}
  .f99-lineup-number{display:grid;place-items:center;flex:none;width:27px;height:27px;border-radius:8px;background:#287ff0;color:white;font-size:10px;font-weight:900}
  .f99-lineup-player-info{display:grid;min-width:0;gap:3px}
  .f99-lineup-player-info strong{color:#f5f8ff;font-size:10px;overflow-wrap:anywhere;line-height:1.7}
  .f99-lineup-player-info small{color:#aebfd2;font-size:9px}
  .f99-lineup-captain{margin-right:auto;color:#ffd77b;font-size:8px;flex:none}
  .f99-match-stats-content{display:grid;gap:12px;margin-top:12px}
  .f99-stat-team-names{display:grid;grid-template-columns:1fr 1fr;gap:10px;text-align:center;color:#f5f8ff;font-size:10px;line-height:1.8}
  .f99-stat-row{padding:10px 11px;border:1px solid #ffffff18;border-radius:12px;background:#ffffff08}
  .f99-stat-values{display:grid;grid-template-columns:minmax(35px,1fr) minmax(90px,1.5fr) minmax(35px,1fr);align-items:center;gap:7px;text-align:center}
  .f99-stat-values strong{color:#f5f8ff;font-size:11px;font-weight:900;direction:ltr;unicode-bidi:isolate}
  .f99-stat-values span{color:#b5c8dd;font-size:10px;line-height:1.7}
  .f99-stat-bars{display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-top:8px;direction:ltr}
  .f99-stat-bar{height:6px;overflow:hidden;border-radius:8px;background:#ffffff20}
  .f99-stat-bar span{display:block;height:100%;border-radius:8px;background:linear-gradient(90deg,#287ff0,#78bdff)}
  .f99-stat-away span{margin-left:auto;background:linear-gradient(90deg,#d99735,#ffd078)}
  @media(max-width:480px){.f99-lineups-grid{grid-template-columns:1fr}}
  .f99-match-credit{display:block;margin-top:16px;text-align:center;color:#8fa9c4;font-size:9px}
  .f99-match-credit a{color:#9bcaff;text-decoration:underline}
  .f99-match-card{cursor:pointer;transition:transform .18s,border-color .18s,box-shadow .18s}
  .f99-match-card:hover,.f99-match-card:focus-visible{transform:translateY(-2px);border-color:rgba(105,173,255,.55);box-shadow:0 10px 24px rgba(0,0,0,.2);outline:none}
  .f99-match-card:focus-visible{outline:2px solid #75b5ff;outline-offset:3px}
  @media(max-width:480px){.f99-match-dialog{padding:18px 13px}.f99-match-teams{gap:6px}.f99-match-team{font-size:12px}.f99-match-score{font-size:19px}.f99-match-event{grid-template-columns:51px 22px minmax(0,1fr);gap:6px}}
  `;
  document.head.appendChild(style);
 }
 if(!$('#f99-lineup-pitch-styles')){
  const pitchStyle=document.createElement('style');
  pitchStyle.id='f99-lineup-pitch-styles';
  pitchStyle.textContent=`
   .f99-lineup-team-pitch{min-width:0}
   .f99-pitch{position:relative;isolation:isolate;overflow:hidden;min-height:390px;padding:24px 10px 22px;border:2px solid rgba(255,255,255,.82);border-radius:13px;background:repeating-linear-gradient(0deg,#167b43 0,#167b43 48px,#19864a 48px,#19864a 96px);box-shadow:inset 0 0 0 1px rgba(0,0,0,.12)}
   .f99-pitch-center-circle{position:absolute;top:50%;left:50%;width:82px;height:82px;transform:translate(-50%,-50%);border:1px solid rgba(255,255,255,.75);border-radius:50%;pointer-events:none}
   .f99-pitch-halfway{position:absolute;top:50%;left:0;right:0;border-top:1px solid rgba(255,255,255,.7);pointer-events:none}
   .f99-pitch-goal{position:absolute;left:34%;width:32%;height:13px;border:1px solid rgba(255,255,255,.8);background:rgba(255,255,255,.08);pointer-events:none}
   .f99-pitch-goal-top{top:0;border-top:0}.f99-pitch-goal-bottom{bottom:0;border-bottom:0}
   .f99-pitch-rows{position:relative;z-index:1;min-height:340px;display:flex;flex-direction:column;justify-content:space-around;gap:12px}
   .f99-pitch-row{display:flex;justify-content:space-evenly;align-items:center;gap:5px;flex-wrap:nowrap;direction:ltr}
   .f99-pitch-player{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-width:0;max-width:23%;text-align:center;direction:rtl;color:#fff;text-shadow:0 1px 3px #001b0d}
   .f99-pitch-shirt{display:grid;place-items:center;width:34px;height:34px;border:2px solid #fff;border-radius:50% 50% 42% 42%;background:linear-gradient(145deg,#176bd1,#073e91);box-shadow:0 3px 8px #002b1b99;color:#fff;font-size:10px;font-weight:1000;direction:ltr}
   .f99-pitch-player strong{max-width:100%;font-size:9px;line-height:1.55;overflow-wrap:anywhere}
   .f99-pitch-player small{color:#ffe49a;font-size:8px}
   .f99-pitch-no-positions{align-self:center;padding:12px;text-align:center;color:#fff;font-size:10px}
   .f99-lineup-unassigned{margin-top:10px;padding:9px;border:1px dashed #ffffff35;border-radius:10px}
   .f99-lineup-unassigned>strong{display:block;margin-bottom:8px;color:#ffd98a;font-size:10px}
   @media(max-width:480px){.f99-pitch{min-height:350px;padding-inline:5px}.f99-pitch-rows{min-height:300px;gap:8px}.f99-pitch-shirt{width:29px;height:29px;font-size:9px}.f99-pitch-player strong{font-size:8px}.f99-pitch-player{max-width:25%}}
  `;
  document.head.appendChild(pitchStyle);
 }

}

function matchDetailRoot(payload){
 let root=payload;
 for(let i=0;i<3;i++){
  if(!root||typeof root!=='object'||Array.isArray(root))break;
  const next=root.match??root.fixture??root.data??root.result;
  if(!next||next===root)break;
  root=next;
 }
 return root||{};
}

function getMatchStats(root,payload){
 const candidates=[
  root?.stats,root?.statistics,root?.match_stats,root?.matchStats,
  payload?.stats,payload?.statistics,payload?.match_stats,payload?.matchStats
 ];
 for(const value of candidates){
  if(Array.isArray(value))return value;
  if(value&&typeof value==='object'){
   if(Array.isArray(value.items))return value.items;
   if(Array.isArray(value.stats))return value.stats;
   if(Array.isArray(value.statistics))return value.statistics;
  }
 }
 return [];
}

function getLineupSide(lineups,side){
 if(!lineups||typeof lineups!=='object')return {xi:[],subs:[],formation:''};
 const nested=lineups[side]&&typeof lineups[side]==='object'&&!Array.isArray(lineups[side])?lineups[side]:{};
 const firstArray=(...values)=>values.find(Array.isArray)||[];
 const xi=firstArray(Array.isArray(lineups[side])?lineups[side]:null,lineups[`${side}_xi`],lineups[`${side}_starting_xi`],lineups[`${side}_startingXI`],nested.xi,nested.starting_xi,nested.startingXI,nested.starting,nested.players,nested.lineup);
 const subs=firstArray(lineups[`${side}_subs`],lineups[`${side}_substitutes`],nested.subs,nested.substitutes,nested.bench);
 const formation=lineups[`${side}_formation`]??nested.formation??nested.formation_name??'';
 return {xi,subs,formation};
}


function hasUsableLineups(lineups){
 if(!lineups||typeof lineups!=='object')return false;
 return ['home','away'].some(side=>{
  const data=getLineupSide(lineups,side);
  return data.xi.length>0||data.subs.length>0;
 });
}

function findMatchEvents(payload){
 const keys=['events','timeline','incidents','match_events','matchEvents','commentary'];
 const seen=new Set();
 const queue=[{value:payload,depth:0}];
 while(queue.length){
  const {value,depth}=queue.shift();
  if(!value||typeof value!=='object'||seen.has(value)||depth>4)continue;
  seen.add(value);
  for(const key of keys){
   if(Array.isArray(value[key]))return value[key];
  }
  for(const [key,child] of Object.entries(value)){
   if(child&&typeof child==='object')queue.push({value:child,depth:depth+1});
  }
 }
 return [];
}

function matchPlayerName(value){
 if(value==null)return '';
 if(typeof value==='string'||typeof value==='number')return String(value).trim();
 if(Array.isArray(value))return value.map(matchPlayerName).filter(Boolean).join('، ');
 if(typeof value==='object'){
  const direct=value.name??value.display_name??value.displayName??value.full_name??value.fullName??value.short_name??value.player_name??value.playerName??value.subparticipant_name??value.subparticipantName;
  if(direct!=null&&String(direct).trim())return String(direct).trim();
  return matchPlayerName(value.player??value.participant??value.person??value.athlete??value.subparticipant);
 }
 return '';
}

function parseMatchEvent(event){
 if(!event||typeof event!=='object')return null;
 const timeObj=event.time&&typeof event.time==='object'?event.time:{};
 const minuteRaw=event.minute??event.elapsed??event.elapsed_time??event.event_time??event.match_time??event.time_minute??(typeof event.time==='string'||typeof event.time==='number'?event.time:undefined)??timeObj.minute??timeObj.elapsed??timeObj.value??timeObj.display??'';
 const extraRaw=event.extra_minute??event.addedMinute??event.added_minute??timeObj.extra??'';
 const minuteText=String(minuteRaw||'').trim();
 const minuteNumber=Number((minuteText.match(/\d+/)||[])[0]||0);
 const minute=minuteText?(minuteText.includes("′")?minuteText:`${minuteText}${extraRaw&&!minuteText.includes('+')?`+${extraRaw}`:''}′`):'—';
 const type=String([event.type,event.kind,event.event_type,event.incident_type,event.action,event.name,event.description,event.detail,event.incident_name,event.card,event.card_type].filter(Boolean).join(' ')).toLowerCase();
 const sub=event.substitution&&typeof event.substitution==='object'?event.substitution:{};
 const players=Array.isArray(event.players)?event.players:[];
 const inPlayer=players.find(p=>/in|substituted_in|player_in/i.test(String(p?.type||p?.role||p?.kind||'')));
 const outPlayer=players.find(p=>/out|substituted_out|player_out/i.test(String(p?.type||p?.role||p?.kind||'')));
 const player=matchPlayerName(event.player_name??event.playerName??event.player??event.scorer_name??event.scorer??event.actor??event.participant??event.subparticipant_name??event.subparticipantName);
 const assist=matchPlayerName(event.assist??event.assist_name??event.assist_player??event.assists?.[0]);
 const incoming=matchPlayerName(event.player_in??event.playerIn??event.in_player??event.substitute??event.incoming_player??event.player_in_name??event.playerInName??event.subparticipant_in??event.substitution_in??sub.player_in??sub.playerIn??inPlayer);
 const outgoing=matchPlayerName(event.player_out??event.playerOut??event.out_player??event.outgoing_player??event.player_out_name??event.playerOutName??event.subparticipant_out??event.substitution_out??sub.player_out??sub.playerOut??outPlayer);
 const team=matchPlayerName(event.team??event.team_name??event.competitor??event.participant_name??event.teamName);
 let icon='',title='';
 if(/substitut|substitution|تعویض|\bsub[ _-]?(in|out)\b/.test(type)||incoming||outgoing){
  icon='🔄';
  const isIn=/substitut(ed)?[_ -]?in|sub[ _-]?in|player[_ -]?in|وارد/.test(type);
  const isOut=/substitut(ed)?[_ -]?out|sub[ _-]?out|player[_ -]?out|خارج/.test(type);
  if(incoming||outgoing){
   title=`ورود: ${incoming||'ثبت نشده'} · خروج: ${outgoing||'ثبت نشده'}`;
  }else if(isIn){
   title=`ورود: ${player||'نام بازیکن ثبت نشده'}`;
  }else if(isOut){
   title=`خروج: ${player||'نام بازیکن ثبت نشده'}`;
  }else{
   title=`تعویض · ${player||'نام بازیکن ثبت نشده'}`;
  }
 }else if(/red.?card|second.?yellow|کارت قرمز/.test(type)){
  icon='🟥';title=`کارت قرمز · ${player||'نام بازیکن ثبت نشده'}`;
 }else if(/yellow.?card|کارت زرد/.test(type)){
  icon='🟨';title=`کارت زرد · ${player||'نام بازیکن ثبت نشده'}`;
 }else if(/goal|penalty.?scored|own.?goal|گل/.test(type)){
  icon='⚽';title=`گل · ${player||'نام گل‌زن ثبت نشده'}`;
  if(/own.?goal/.test(type))title+=' (گل‌به‌خودی)';
  if(assist)title+=` · پاس گل: ${assist}`;
 }else{return null;}
 return {icon,title,minute,minuteNumber,team};
}
function renderMatchTimeline(events){
 const parsed=(Array.isArray(events)?events:[]).map(parseMatchEvent).filter(Boolean)
  .sort((a,b)=>a.minuteNumber-b.minuteNumber);
 if(!parsed.length)return '<div class="f99-match-empty">اطلاعات گل‌ها، گل‌زنان، تعویض‌ها و کارت‌های این مسابقه در داده‌های دریافتی موجود نیست.</div>';
 return parsed.map(item=>`
  <div class="f99-match-event">
   <span class="f99-match-minute">${esc(item.minute)}</span>
   <span class="f99-match-event-icon" aria-hidden="true">${item.icon}</span>
   <div class="f99-match-event-text">${esc(item.title)}${item.team?`<small>${esc(item.team)}</small>`:''}</div>
  </div>`).join('');
}

/* اعلان گل — فقط بر اساس رویداد واقعی دریافتی از SportScore */
const GOAL_ALERT_STORAGE_KEY='football99.goalAlerts.seen.v1';
const GOAL_ALERT_SETTINGS_KEY='football99.goalAlerts.settings.v1';
let goalAlertSeen={};
let goalAlertSettings={enabled:true,sound:false,browser:false,favoriteOnly:false};
let goalAlertQueue=[];
let goalAlertToastTimer=null;
let goalAlertCheckRunning=false;
let goalAlertRefreshRunning=false;
let goalAlertAudioContext=null;
const recentlyLiveMatches=new Map();

function loadGoalAlertState(){
 try{
  const seen=JSON.parse(localStorage.getItem(GOAL_ALERT_STORAGE_KEY)||'{}');
  if(seen&&typeof seen==='object'&&!Array.isArray(seen))goalAlertSeen=seen;
 }catch(error){console.warn('[Football 99] خواندن سابقهٔ اعلان گل ناموفق بود:',error);}
 try{
  const settings=JSON.parse(localStorage.getItem(GOAL_ALERT_SETTINGS_KEY)||'{}');
  if(settings&&typeof settings==='object')goalAlertSettings={...goalAlertSettings,...settings};
 }catch(error){console.warn('[Football 99] خواندن تنظیمات اعلان گل ناموفق بود:',error);}
}

function saveGoalAlertState(){
 try{localStorage.setItem(GOAL_ALERT_STORAGE_KEY,JSON.stringify(goalAlertSeen));}catch(error){console.warn('[Football 99] ذخیرهٔ سابقهٔ اعلان گل ناموفق بود:',error);}
}

function saveGoalAlertSettings(){
 try{localStorage.setItem(GOAL_ALERT_SETTINGS_KEY,JSON.stringify(goalAlertSettings));}catch(error){console.warn('[Football 99] ذخیرهٔ تنظیمات اعلان گل ناموفق بود:',error);}
}

function updateGoalAlertControls(){
 const enabled=$('#f99-goal-alert-toggle');
 const sound=$('#f99-goal-sound-toggle');
 const browser=$('#f99-goal-browser-toggle');
 const favoriteOnly=$('#f99-favorite-goal-toggle');
 const favoriteCount=$('#f99-favorite-goal-count');
 if(enabled){enabled.textContent=`اعلان گل: ${goalAlertSettings.enabled?'روشن':'خاموش'}`;enabled.setAttribute('aria-pressed',String(goalAlertSettings.enabled));}
 if(sound){sound.textContent=`صدای اعلان: ${goalAlertSettings.sound?'روشن':'خاموش'}`;sound.setAttribute('aria-pressed',String(goalAlertSettings.sound));}
 if(favoriteOnly){favoriteOnly.textContent=`اعلان تیم‌های مورد علاقه من: ${goalAlertSettings.favoriteOnly?'روشن':'خاموش'}`;favoriteOnly.setAttribute('aria-pressed',String(goalAlertSettings.favoriteOnly));}
 if(favoriteCount){const count=getFavoriteKeys().length;favoriteCount.textContent=count?`تیم محبوب ثبت‌شده: ${count}`:'هنوز تیم محبوبی انتخاب نشده است؛ از بخش تیم‌های محبوب، تیم اضافه کن.';}
 if(browser){
  const permission=typeof Notification==='undefined'?'unsupported':Notification.permission;
  browser.textContent=permission==='granted'?(goalAlertSettings.browser?'اعلان مرورگر: روشن':'اعلان مرورگر: خاموش'):permission==='denied'?'اعلان مرورگر: مسدود':'فعال‌سازی اعلان مرورگر';
  browser.disabled=permission==='unsupported'||permission==='denied';
 }
}

function ensureGoalAlertsUI(){
 if($('#f99-goal-alert-controls'))return;
 const grid=$('#scoreGrid');
 if(!grid||!grid.parentElement)return;
 const panel=document.createElement('div');
 panel.id='f99-goal-alert-controls';
 panel.className='f99-goal-alert-controls';
 panel.innerHTML=`
  <div class="f99-goal-alert-copy"><strong>اعلان گل</strong><small>گل‌های مسابقات زنده را دنبال کن</small></div>
  <div class="f99-goal-alert-actions">
   <button type="button" id="f99-goal-alert-toggle" aria-pressed="true">اعلان گل: روشن</button>
   <button type="button" id="f99-goal-sound-toggle" aria-pressed="false">صدای اعلان: خاموش</button>
   <button type="button" id="f99-goal-browser-toggle">فعال‌سازی اعلان مرورگر</button>
  </div>`;
 const favoritePanel=document.createElement('section');
 favoritePanel.id='f99-favorite-goal-controls';
 favoritePanel.className='f99-favorite-goal-controls';
 favoritePanel.innerHTML=`
  <div class="f99-goal-alert-copy"><strong>★ اعلان تیم‌های مورد علاقه من</strong><small id="f99-favorite-goal-count">تیم‌های محبوبت را انتخاب کن تا فقط گل‌های آن‌ها اعلام شود.</small></div>
  <div class="f99-goal-alert-actions"><button type="button" id="f99-favorite-goal-toggle" aria-pressed="false">اعلان تیم‌های مورد علاقه من: خاموش</button></div>`;
 const row=document.createElement('div');
 row.id='f99-goal-alerts-row';
 row.className='f99-goal-alerts-row';
 grid.parentElement.insertBefore(row,grid);
 row.append(panel,favoritePanel);
 if(!$('#f99-goal-alert-styles')){
  const style=document.createElement('style');
  style.id='f99-goal-alert-styles';
  style.textContent=`
  .f99-goal-alerts-row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:0 0 14px}
  .f99-goal-alert-controls,.f99-favorite-goal-controls{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;min-width:0;margin:0;padding:13px 15px;border:1px solid rgba(80,145,220,.25);border-radius:15px;background:linear-gradient(120deg,rgba(18,54,91,.92),rgba(8,29,53,.94));color:#f5f8ff}
  .f99-favorite-goal-controls{border-color:rgba(111,174,255,.3);background:linear-gradient(120deg,rgba(25,63,93,.96),rgba(12,39,62,.96))}
  .f99-goal-alert-copy{display:grid;gap:4px}.f99-goal-alert-copy strong{font-size:13px}.f99-goal-alert-copy small{font-size:10px;color:#a9c2dd}
  .f99-goal-alert-actions{display:flex;gap:7px;flex-wrap:wrap}
  .f99-goal-alert-actions button{border:1px solid #ffffff2b;border-radius:9px;padding:8px 10px;background:#ffffff10;color:#eaf4ff;font:inherit;font-size:10px;font-weight:800;cursor:pointer}
  .f99-goal-alert-actions button[aria-pressed="true"]{border-color:#69b5ff;background:#1765ad;color:#fff}
  .f99-goal-alert-actions button:disabled{opacity:.55;cursor:not-allowed}
  #f99-goal-alert-toast{position:fixed;z-index:100005;left:14px;right:14px;bottom:18px;max-width:440px;margin:auto;padding:14px 16px;border:1px solid #62b4ff66;border-radius:16px;background:linear-gradient(135deg,#173e63,#0a2139);color:#fff;box-shadow:0 15px 45px #0008;direction:rtl;animation:f99GoalToastIn .25s ease-out}
  #f99-goal-alert-toast[hidden]{display:none}
  #f99-goal-alert-toast strong{display:block;color:#9bd0ff;font-size:13px;margin-bottom:5px}
  #f99-goal-alert-toast span{display:block;font-size:11px;line-height:1.9}
  #f99-goal-alert-toast button{margin-top:9px;border:1px solid #ffffff35;border-radius:8px;background:#ffffff12;color:white;padding:6px 10px;font:inherit;font-size:10px;cursor:pointer}
  @keyframes f99GoalToastIn{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}
  @media(max-width:700px){.f99-goal-alerts-row{grid-template-columns:minmax(0,1fr)}}
  @media(max-width:480px){.f99-goal-alert-controls,.f99-favorite-goal-controls{align-items:flex-start}.f99-goal-alert-actions{width:100%}.f99-goal-alert-actions button{flex:1}}
  `;
  document.head.appendChild(style);
 }
 if(!$('#f99-goal-alert-toast')){
  const toast=document.createElement('div');
  toast.id='f99-goal-alert-toast';toast.hidden=true;
  toast.innerHTML='<strong>⚽ گل!</strong><span id="f99-goal-alert-toast-text"></span><button type="button" id="f99-goal-alert-open">مشاهدهٔ جزئیات مسابقه</button>';
  document.body.appendChild(toast);
 }
 updateGoalAlertControls();
}

function playGoalAlertSound(){
 if(!goalAlertSettings.sound)return;
 try{
  const AudioContextClass=window.AudioContext||window.webkitAudioContext;
  if(!AudioContextClass)return;
  goalAlertAudioContext=goalAlertAudioContext||new AudioContextClass();
  if(goalAlertAudioContext.state==='suspended')goalAlertAudioContext.resume();
  const start=goalAlertAudioContext.currentTime;
  [660,880].forEach((frequency,index)=>{
   const oscillator=goalAlertAudioContext.createOscillator();
   const gain=goalAlertAudioContext.createGain();
   oscillator.type='sine';oscillator.frequency.value=frequency;
   gain.gain.setValueAtTime(.0001,start+index*.13);
   gain.gain.exponentialRampToValueAtTime(.12,start+index*.13+.025);
   gain.gain.exponentialRampToValueAtTime(.0001,start+index*.13+.19);
   oscillator.connect(gain);gain.connect(goalAlertAudioContext.destination);
   oscillator.start(start+index*.13);oscillator.stop(start+index*.13+.2);
  });
 }catch(error){console.info('[Football 99] پخش صدای اعلان در این مرورگر ممکن نشد:',error);}
}

function normalizeFavoriteTeamLabel(value){
 const raw=value&&typeof value==='object'?teamName(value):String(value??'');
 return raw.toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[\u200c\s\-_.،,]+/g,'').replace(/[^\p{L}\p{N}]/gu,'');
}

function isFavoriteGoalEvent(match,event){
 const eventTeam=normalizeFavoriteTeamLabel(event?.team);
 if(!eventTeam)return false;
 const favoriteKeys=new Set(getFavoriteKeys());
 const favorites=teams.filter(team=>favoriteKeys.has(favoriteTeamKey(team)));
 return favorites.some(team=>{
  const labels=[teamName(team),team.name,team.nameEn,team.englishName,team.shortName,team.slug,team.id];
  return labels.some(label=>{
   const normalized=normalizeFavoriteTeamLabel(label);
   return normalized&&(normalized===eventTeam||normalized.includes(eventTeam)||eventTeam.includes(normalized));
  });
 });
}

function showGoalAlert(match,event){
 if(!goalAlertSettings.enabled)return;
 if(goalAlertSettings.favoriteOnly&&!isFavoriteGoalEvent(match,event))return;
 const team=event.team||'تیم گل‌زننده';
 const detail=[event.title,event.minute&&event.minute!=='—'?event.minute:''].filter(Boolean).join(' · ');
 const score=match.score&& !String(match.score).includes('—')?`نتیجه: ${match.score}`:'';
 const message=[detail,score,`${match.home} — ${match.away}`].filter(Boolean).join(' | ');
 goalAlertQueue.push({match,event,team,message});
 if(goalAlertSettings.browser&&typeof Notification!=='undefined'&&Notification.permission==='granted'&&document.hidden){
  try{
   const notification=new Notification(`⚽ گل برای ${team}`,{body:message,tag:`f99-goal-${match.id}-${event.minute}-${event.title}`,renotify:false});
   notification.onclick=()=>{window.focus();const target=matches.find(m=>String(m.id)===String(match.id));if(target)openMatchDetails(target);notification.close();};
  }catch(error){console.info('[Football 99] اعلان سیستم در دسترس نبود:',error);}
 }
 playGoalAlertSound();
 showNextGoalToast();
}

function showNextGoalToast(){
 const toast=$('#f99-goal-alert-toast');
 if(!toast||toast.hidden===false||!goalAlertQueue.length)return;
 const item=goalAlertQueue.shift();
 const title=toast.querySelector('strong');
 const textEl=$('#f99-goal-alert-toast-text');
 if(title)title.textContent=`⚽ گل برای ${item.team}!`;
 if(textEl)textEl.textContent=item.message;
 const button=$('#f99-goal-alert-open');
 if(button)button.dataset.matchId=String(item.match.id);
 toast.hidden=false;
 clearTimeout(goalAlertToastTimer);
 goalAlertToastTimer=setTimeout(()=>{toast.hidden=true;showNextGoalToast();},7000);
}

function goalEventSignature(raw,parsed){
 const id=raw?.id??raw?.event_id??raw?.eventId??raw?.incident_id??raw?.incidentId??raw?.uid;
 if(id!=null&&String(id).trim())return `id:${String(id).trim()}`;
 return JSON.stringify([parsed.minute,parsed.team,parsed.title,raw?.timestamp??raw?.created_at??raw?.time_stamp??'']);
}

async function checkLiveGoalEvents(){
 if(goalAlertCheckRunning)return;
 goalAlertCheckRunning=true;
 try{
  const now=Date.now();
  const candidates=matches.filter(m=>{
   if(m.live)recentlyLiveMatches.set(String(m.id),now);
   const last=recentlyLiveMatches.get(String(m.id));
   return !!m.apiId&&(m.live||(last&&now-last<5*60*1000));
  });
  for(let i=0;i<candidates.length;i+=4){
   const batch=candidates.slice(i,i+4);
   const results=await Promise.allSettled(batch.map(async match=>{
    const url=new URL('https://sportscore.com/api/widget/match/');
    url.search=new URLSearchParams({sport:'football',id:match.apiId});
    const payload=await json(url.href);
    const detailRoot=matchDetailRoot(payload);
    const detailHomeScore=detailRoot?.home_score??detailRoot?.homeScore??detailRoot?.scores?.home??detailRoot?.score?.home;
    const detailAwayScore=detailRoot?.away_score??detailRoot?.awayScore??detailRoot?.scores?.away??detailRoot?.score?.away;
    if(detailHomeScore!=null&&detailAwayScore!=null)match.score=`${detailHomeScore} - ${detailAwayScore}`;
    const rawEvents=findMatchEvents(payload);
    if(!rawEvents.length)return;
    const goals=rawEvents.map(raw=>{
     const parsed=parseMatchEvent(raw);
     return parsed?{raw,parsed}:null;
    }).filter(item=>item&&item.parsed.icon==='⚽');
    if(!goals.length)return;
    const signatures=goals.map(item=>goalEventSignature(item.raw,item.parsed));
    const key=String(match.apiId);
    const previous=Array.isArray(goalAlertSeen[key])?goalAlertSeen[key]:null;
    if(previous){
     const known=new Set(previous);
     goals.forEach((item,index)=>{
      if(!known.has(signatures[index]))showGoalAlert(match,item.parsed);
     });
    }
    goalAlertSeen[key]=[...new Set([...(previous||[]),...signatures])].slice(-80);
    saveGoalAlertState();
   }));
   results.forEach((result,index)=>{if(result.status==='rejected')console.info('[Football 99] بررسی اعلان گل برای این مسابقه ناموفق بود:',batch[index]?.id,result.reason);});
  }
  for(const [id,time] of recentlyLiveMatches){if(now-time>5*60*1000)recentlyLiveMatches.delete(id);}
 }finally{goalAlertCheckRunning=false;}
}

async function refreshTodayFixturesForGoalAlerts(){
 if(goalAlertRefreshRunning)return;
 goalAlertRefreshRunning=true;
 try{
  const d=new Date();
  const date=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const results=await Promise.allSettled(leagues.map(([slug])=>fetchFixtures(slug,date)));
  const updates=results.filter(r=>r.status==='fulfilled').flatMap(r=>r.value);
  if(updates.length){
   const byId=new Map(matches.map(m=>[String(m.id),m]));
   updates.forEach(m=>byId.set(String(m.id),m));
   matches=[...byId.values()].sort((a,b)=>new Date(a.date)-new Date(b.date));
   renderScores();renderEvents();
  }
 }catch(error){console.info('[Football 99] تازه‌سازی مسابقات زنده ناموفق بود:',error);}
 finally{goalAlertRefreshRunning=false;}
}

function setupGoalAlerts(){
 loadGoalAlertState();
 ensureGoalAlertsUI();
 document.addEventListener('click',async e=>{
  if(e.target.closest('#f99-goal-alert-toggle')){
   goalAlertSettings.enabled=!goalAlertSettings.enabled;saveGoalAlertSettings();updateGoalAlertControls();return;
  }
  if(e.target.closest('#f99-goal-sound-toggle')){
   goalAlertSettings.sound=!goalAlertSettings.sound;saveGoalAlertSettings();updateGoalAlertControls();
   if(goalAlertSettings.sound)playGoalAlertSound();return;
  }
  if(e.target.closest('#f99-favorite-goal-toggle')){
   goalAlertSettings.favoriteOnly=!goalAlertSettings.favoriteOnly;
   saveGoalAlertSettings();updateGoalAlertControls();return;
  }
  if(e.target.closest('#f99-goal-browser-toggle')){
   if(typeof Notification==='undefined')return;
   if(Notification.permission==='granted'){
    goalAlertSettings.browser=!goalAlertSettings.browser;
   }else if(Notification.permission==='default'){
    try{goalAlertSettings.browser=(await Notification.requestPermission())==='granted';}catch(error){console.info('[Football 99] اجازهٔ اعلان مرورگر دریافت نشد:',error);}
   }
   saveGoalAlertSettings();updateGoalAlertControls();return;
  }
  const open=e.target.closest('#f99-goal-alert-open');
  if(open){
   const match=matches.find(m=>String(m.id)===open.dataset.matchId);
   const toast=$('#f99-goal-alert-toast');if(toast)toast.hidden=true;
   if(match)openMatchDetails(match);
   showNextGoalToast();
  }
 });
 updateGoalAlertControls();
}

function getLineupPlayerPosition(player){
 const raw=player?.position??player?.position_name??player?.positionName??player?.role??player?.type??'';
 const value=typeof raw==='object'?(raw.name??raw.short_name??raw.code??''):raw;
 const p=String(value).trim().toLowerCase();
 if(/^(g|gk|goalkeeper|keeper)$/.test(p)||/goal.?keeper|دروازه.?بان/.test(p))return 'G';
 if(/^(d|df|def)$/.test(p)||/defen|back|centre.?back|center.?back|مدافع/.test(p))return 'D';
 if(/^(m|mf|mid)$/.test(p)||/midfield|هافبک/.test(p))return 'M';
 if(/^(f|fw|att)$/.test(p)||/forward|striker|winger|attack|مهاجم/.test(p))return 'F';
 return '';
}

function lineupPosition(position){
 const positions={G:'دروازه‌بان',D:'مدافع',M:'هافبک',F:'مهاجم'};
 return positions[String(position||'').toUpperCase()]||'پست ثبت نشده';
}

function lineupPlayerData(player){
 const value=(...items)=>items.find(v=>v!==undefined&&v!==null&&String(v).trim()!=='');
 const rawNumber=value(player?.number,player?.shirt_number,player?.shirtNumber,player?.jersey_number,player?.jerseyNumber,player?.shirt);
 const rawName=typeof player==='string'||typeof player==='number'?String(player):value(player?.name,player?.display_name,player?.displayName,player?.full_name,player?.fullName,player?.player_name,player?.playerName);
 return {name:rawName??'نام ثبت نشده',number:rawNumber??'—',position:getLineupPlayerPosition(player),captain:Boolean(player?.captain||player?.is_captain||player?.isCaptain)};
}

function renderLineupPlayers(players){
 if(!Array.isArray(players)||!players.length)return '<div class="f99-match-empty">اطلاعات بازیکنان موجود نیست.</div>';
 return `<div class="f99-lineup-players">${players.map(raw=>{
  const player=lineupPlayerData(raw);
  return `<div class="f99-lineup-player"><span class="f99-lineup-number">${esc(player.number)}</span><div class="f99-lineup-player-info"><strong>${esc(player.name)}</strong><small>${esc(lineupPosition(player.position))}</small></div>${player.captain?'<span class="f99-lineup-captain">کاپیتان</span>':''}</div>`;
 }).join('')}</div>`;
}

function renderPitchTeam(team){
 const players=Array.isArray(team.xi)?team.xi:[];
 if(!players.length)return '<div class="f99-match-empty">ترکیب اصلی این تیم در داده‌های دریافتی موجود نیست؛ بازیکنی به‌صورت حدسی نمایش داده نمی‌شود.</div>';
 const groups=[['F','مهاجمان'],['M','هافبک‌ها'],['D','مدافعان'],['G','دروازه‌بان']];
 const rows=groups.map(([key,label])=>{
  const row=players.filter(p=>getLineupPlayerPosition(p)===key);
  if(!row.length)return '';
  return `<div class="f99-pitch-row" aria-label="${label}">${row.map(raw=>{
   const p=lineupPlayerData(raw);
   return `<div class="f99-pitch-player" title="${esc(p.name)} · ${esc(lineupPosition(p.position))}"><span class="f99-pitch-shirt">${esc(p.number)}</span><strong>${esc(p.name)}</strong>${p.captain?'<small>کاپیتان</small>':''}</div>`;
  }).join('')}</div>`;
 }).filter(Boolean).join('');
 const unknown=players.filter(p=>!getLineupPlayerPosition(p));
 return `<div class="f99-pitch" role="group" aria-label="زمین فوتبال ${esc(team.name||'تیم')}"><div class="f99-pitch-goal f99-pitch-goal-top"></div><div class="f99-pitch-halfway"></div><div class="f99-pitch-center-circle"></div><div class="f99-pitch-rows">${rows||'<div class="f99-pitch-no-positions">پست بازیکنان در داده‌ها ثبت نشده است.</div>'}</div><div class="f99-pitch-goal f99-pitch-goal-bottom"></div></div>${unknown.length?`<div class="f99-lineup-unassigned"><strong>بازیکنان با پست نامشخص</strong>${renderLineupPlayers(unknown)}</div>`:''}`;
}

function renderMatchLineups(lineups,root,match){
 if(!lineups||typeof lineups!=='object')return '<div class="f99-match-empty">اطلاعات ترکیب این مسابقه در داده‌های دریافتی موجود نیست.</div>';
 const sides=['home','away'].map(side=>{
  const data=getLineupSide(lineups,side);
  return {name:side==='home'?(root.home||match.home):(root.away||match.away),formation:data.formation,xi:data.xi,subs:data.subs};
 });
 if(!sides.some(team=>team.xi.length||team.subs.length))return '<div class="f99-match-empty">اطلاعات ترکیب اصلی یا ذخیره‌ها در داده‌های دریافتی موجود نیست.</div>';
 const confirmed=Boolean(lineups.confirmed||lineups.is_confirmed||lineups.isConfirmed||lineups.status==='confirmed');
 return `<div class="f99-lineups-status">${confirmed?'🟢 ترکیب رسمی تأیید شده':'ترکیب دریافتی از منبع مسابقه'}</div><div class="f99-lineups-grid">${sides.map(team=>`<div class="f99-lineup-team f99-lineup-team-pitch"><div class="f99-lineup-team-heading"><strong>${esc(team.name||'تیم')}</strong><span>${esc(team.formation||'آرایش ثبت نشده')}</span></div><h4>⚽ ترکیب اصلی روی زمین</h4>${renderPitchTeam(team)}<h4 class="f99-lineup-sub-title">🔄 بازیکنان ذخیره</h4>${renderLineupPlayers(team.subs)}</div>`).join('')}</div>`;
}

function renderMatchStats(stats,match){
 if(!Array.isArray(stats)||!stats.length){
  return '<div class="f99-match-empty">اطلاعات آمار این مسابقه در دسترس نیست.</div>';
 }
 const labels={
  'ball possession':'مالکیت توپ',
  'possession':'مالکیت توپ',
  'shots on target':'شوت در چارچوب',
  'shots off target':'شوت خارج از چارچوب',
  'attacks':'حملات',
  'dangerous attacks':'حملات خطرناک'
 };
 const toPercent=value=>{
  if(value==null||value==='')return NaN;
  const n=Number(String(value).replace('%','').trim());
  return Number.isFinite(n)?Math.max(0,Math.min(100,n)):NaN;
 };
 const rows=stats.map(item=>{
  if(!item||typeof item!=='object')return '';
  const label=labels[String(item.label||'').trim().toLowerCase()];
  if(!label)return '';
  const home=item.home,away=item.away;
  const homeValue=home==null||home===''?'—':String(home);
  const awayValue=away==null||away===''?'—':String(away);
  const suffix=String(item.suffix||'');
  let homeWidth=toPercent(item.home_pct),awayWidth=toPercent(item.away_pct);
  if(!Number.isFinite(homeWidth)||!Number.isFinite(awayWidth)){
   const h=Number(home),a=Number(away),total=h+a;
   if(home!=null&&away!=null&&home!==''&&away!==''&&Number.isFinite(total)&&total>0){
    homeWidth=Math.max(0,Math.min(100,h/total*100));
    awayWidth=Math.max(0,Math.min(100,a/total*100));
   }else{homeWidth=0;awayWidth=0;}
  }
  return `
   <div class="f99-stat-row">
    <div class="f99-stat-values">
     <strong>${esc(homeValue)}${esc(suffix)}</strong>
     <span>${esc(label)}</span>
     <strong>${esc(awayValue)}${esc(suffix)}</strong>
    </div>
    <div class="f99-stat-bars" aria-hidden="true">
     <div class="f99-stat-bar"><span style="width:${homeWidth}%"></span></div>
     <div class="f99-stat-bar f99-stat-away"><span style="width:${awayWidth}%"></span></div>
    </div>
   </div>`;
 }).filter(Boolean).join('');
 if(!rows)return '<div class="f99-match-empty">آمار قابل‌نمایشی برای این مسابقه دریافت نشد.</div>';
 return `<div class="f99-match-stats-content">
  <div class="f99-stat-team-names"><strong>${esc(match.home)}</strong><strong>${esc(match.away)}</strong></div>
  ${rows}
 </div>`;
}

function closeMatchDetails(){
 matchDetailsRequest++;
 const modal=$('#f99-match-modal');
 if(!modal||modal.hidden)return;
 modal.hidden=true;
 document.body.style.overflow=modal.dataset.previousOverflow||'';
}

async function openMatchDetails(match){
 if(!match)return;
 const requestId=++matchDetailsRequest;
 ensureMatchDetailsUI();
 const modal=$('#f99-match-modal');
 const content=$('#f99-match-content');
 const dialog=$('.f99-match-dialog',modal);
 if(!modal||!content)return;
 modal.dataset.previousOverflow=document.body.style.overflow||'';
 modal.hidden=false;
 document.body.style.overflow='hidden';
 dialog?.focus();
 const basicMeta=`${esc(match.league)}<br>${esc(faDate(match.date))}${faTime(match.date)?` · ${esc(faTime(match.date))}`:''}<br>وضعیت: ${esc(match.status)}`;
 content.innerHTML=`<h2 class="f99-match-title" id="f99-match-dialog-title">جزئیات مسابقه</h2><div class="f99-match-teams"><div class="f99-match-team">${esc(match.home)}</div><div class="f99-match-score">${esc(match.score)}</div><div class="f99-match-team">${esc(match.away)}</div></div><div class="f99-match-meta">${basicMeta}</div><section class="f99-match-section"><h3>⚽ رویدادهای مسابقه</h3><div class="f99-match-loading">در حال دریافت گل‌ها، تعویض‌ها و کارت‌ها...</div></section><a class="f99-match-credit" href="https://sportscore.com/" rel="dofollow" target="_blank">Powered by SportScore</a>`;
 try{
  // مسابقات دستی ممکن است دادهٔ خام یا شناسهٔ SportScore نداشته باشند؛
  // رویدادها و آمار ذخیره‌شده باید مستقل از پاسخ API قابل نمایش باشند.
  let payload=match.raw||{};
  // فهرست مسابقات معمولاً آمار و ترکیب کامل ندارد؛ حتی آرایهٔ خالی هم دادهٔ کامل محسوب نمی‌شود.
  const localRoot=matchDetailRoot(match.raw);
  const localLineups=localRoot?.lineups||match.raw?.lineups;
  const localStats=getMatchStats(localRoot,match.raw);
  const apiId=match.apiId||getSportScoreMatchId(match.raw);
  if((!hasUsableLineups(localLineups)||!localStats.length)&&apiId){
   const url=new URL('https://sportscore.com/api/widget/match/');
   url.search=new URLSearchParams({sport:'football',id:apiId});
   try{
    const detailPayload=await json(url.href);
    if(detailPayload&&typeof detailPayload==='object')payload=detailPayload;
   }catch(fetchError){
    console.warn('[Football 99] دریافت جزئیات کامل مسابقه ناموفق بود؛ دادهٔ اولیه بررسی می‌شود:',fetchError);
   }
  }else if((!hasUsableLineups(localLineups)||!localStats.length)&&!apiId){
   console.warn('[Football 99] شناسهٔ اختصاصی SportScore برای این مسابقه پیدا نشد:',match.raw);
  }
  if(modal.hidden||requestId!==matchDetailsRequest)return;
  const root=matchDetailRoot(payload);
  const savedEvents=f99ManualMatchValue('events',match);
  const events=Array.isArray(savedEvents)?savedEvents:findMatchEvents(payload);
  const savedMatchStats=f99ManualMatchValue('stats',match);
  const savedLineups=f99ManualMatchValue('lineups',match)??(savedMatchStats&&typeof savedMatchStats==='object'&&!Array.isArray(savedMatchStats)?savedMatchStats.lineups:undefined);
  const lineups=savedLineups??root.lineups??root.lineup??payload?.lineups??payload?.lineup??null;
  const hs=root.home_score??root.homeScore??root.scores?.home??root.score?.home;
  const as=root.away_score??root.awayScore??root.scores?.away??root.score?.away;
  const score=hs!=null&&as!=null?`${hs} - ${as}`:match.score;
  const timeline=content.querySelector('.f99-match-section');
  const scoreEl=content.querySelector('.f99-match-score');
  if(scoreEl)scoreEl.textContent=score;
  if(timeline)timeline.innerHTML=`<h3>⚽ رویدادهای مسابقه</h3>${renderMatchTimeline(events)}`;
  let statsSection=content.querySelector('.f99-match-stats');
  if(!statsSection){
   statsSection=document.createElement('section');
   statsSection.className='f99-match-section f99-match-stats';
   const credit=content.querySelector('.f99-match-credit');
   content.insertBefore(statsSection,credit||null);
  }
  const savedStats=Array.isArray(savedMatchStats)?savedMatchStats:(Array.isArray(savedMatchStats?.stats)?savedMatchStats.stats:undefined);
  const stats=savedStats!==undefined?savedStats:getMatchStats(root,payload);
  statsSection.innerHTML=`<h3>📊 آمار مسابقه</h3>${renderMatchStats(stats,match)}`;
  let lineupSection=content.querySelector('.f99-match-lineups');
  if(!lineupSection){
   lineupSection=document.createElement('section');
   lineupSection.className='f99-match-section f99-match-lineups';
   const credit=content.querySelector('.f99-match-credit');
   content.insertBefore(lineupSection,credit||null);
  }
  lineupSection.innerHTML=`<h3>👥 ترکیب و بازیکنان مسابقه</h3>${renderMatchLineups(lineups,root,match)}`;
 }catch(error){
  console.error('[Football 99] دریافت جزئیات مسابقه ناموفق بود:',error);
  if(!modal.hidden&&requestId===matchDetailsRequest){
   const section=content.querySelector('.f99-match-section');
   if(section)section.innerHTML='<h3>⚽ رویدادهای مسابقه</h3><div class="f99-match-empty f99-match-error">دریافت جزئیات این مسابقه از منبع ناموفق بود. لطفاً کمی بعد دوباره تلاش کن.</div>';
  }
 }
}

function setupMatchDetails(){
 if(document.documentElement.dataset.f99MatchDetailsReady==='1')return;
 document.documentElement.dataset.f99MatchDetailsReady='1';
 ensureMatchDetailsUI();
 document.addEventListener('click',e=>{
  if(e.target.closest('[data-f99-match-close]')){closeMatchDetails();return;}
  const card=e.target.closest('.f99-match-card');
  if(!card)return;
  const match=matches.find(m=>String(m.id)===card.dataset.matchId);
  if(match)openMatchDetails(match);
 });
 document.addEventListener('keydown',e=>{
  const modal=$('#f99-match-modal');
  if(e.key==='Escape'&&modal&&!modal.hidden){closeMatchDetails();return;}
  const card=e.target.closest?.('.f99-match-card');
  if(card&&(e.key==='Enter'||e.key===' ')){
   e.preventDefault();
   const match=matches.find(m=>String(m.id)===card.dataset.matchId);
   if(match)openMatchDetails(match);
  }
 });
}

/* نمایش نتایج مسابقات */

function renderScores(){

const el=$('#scoreGrid');
if(!el)return;

let list=matches.filter(m=>{
const statusMatch=
filter==='all'||
(filter==='live'&&m.live)||
(filter==='upcoming'&&!m.live&&!m.done)||
(filter==='past'&&m.done)||
(filter==='today'&&new Date(m.date).toDateString()===new Date().toDateString())||
(filter==='iran'&&m.slug==='iran-pro-league');
const leagueMatch=leagueFilter==='all'||m.slug===leagueFilter;
return statusMatch&&leagueMatch;
});

if(!allMatchesExpanded){
const seen=new Set();
list=list.filter(m=>{
if(seen.has(m.slug))return false;
seen.add(m.slug);
return true;
}).slice(0,5);
}

el.innerHTML=list.length
?list.map(m=>`
<article class="score-card f99-match-card" data-match-id="${esc(m.id)}" data-kind="${m.live?'live':m.done?'finished':'upcoming'}" tabindex="0" role="button" aria-label="جزئیات مسابقه ${esc(m.home)} و ${esc(m.away)}">

<div class="score-meta">
<span>${esc(m.league)}</span>
<span class="${m.live?'live':''}">
${m.live?'● زنده':esc(faDate(m.date)+' '+faTime(m.date))}
</span>
</div>

<div class="teams" dir="ltr" style="display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);direction:ltr;align-items:center">
<div class="team home-team" dir="rtl" style="direction:rtl;unicode-bidi:isolate">${esc(m.home)}</div>
<div class="score ${m.score.includes('—')?'pending':''}" dir="ltr" style="direction:ltr;unicode-bidi:isolate;white-space:nowrap">${esc(m.score)}</div>
<div class="team away-team" dir="rtl" style="direction:rtl;unicode-bidi:isolate">${esc(m.away)}</div>
</div>

<div class="score-foot">${esc(m.status)}</div>

</article>
`).join('')
:`
<div class="score-card">
<div class="score-meta">
<span>مرکز مسابقات</span>
<span>اطلاعات معتبر</span>
</div>
<div class="teams">
<div class="team">مسابقه‌ای</div>
<div class="score pending">— : —</div>
<div class="team">ثبت نشده</div>
</div>
<div class="score-foot">در بازهٔ دریافت‌شده مسابقه‌ای پیدا نشد.</div>
</div>
`;
}

/* رویدادهای پیش رو */

function renderEvents(){

const box=$('.event-list');
if(!box)return;

const upcoming=matches
.filter(m=>!m.done)
.sort((a,b)=>new Date(a.date)-new Date(b.date))
.slice(0,3);

box.innerHTML=upcoming.length
?upcoming.map(m=>`
<div class="event">
<div class="event-date">
<b>${esc(faDate(m.date))}</b>
<small>${esc(faTime(m.date))}</small>
</div>
<div>
<h4>${esc(m.home)} — ${esc(m.away)}</h4>
<p>${esc(m.league)}</p>
</div>
<span class="event-type">${m.live?'زنده':'مسابقه'}</span>
</div>
`).join('')
:`
<div class="event">
<div class="event-date"><b>—</b><small>تاریخ</small></div>
<div>
<h4>رویداد معتبر ثبت نشده است</h4>
<p>پس از دریافت برنامهٔ مسابقات نمایش داده می‌شود.</p>
</div>
<span class="event-type">—</span>
</div>
`;
}

async function loadMatches(){

if(Array.isArray(F99_MANUAL_CONTENT.matches)){
 matches=F99_MANUAL_CONTENT.matches.slice();
 renderScores();
 renderEvents();
 if(activeTeam&&!$('#f99-team-profile')?.hidden)openTeam(activeTeam);
 const note=$('.scores-wrap>div:last-child');
 if(note)note.textContent=`${matches.length} مسابقه از پنل مدیریت بارگذاری شد.`;
 return;
 }

const today=new Date();
const dates=[];

for(let i=-1;i<=5;i++){
const d=new Date(today);
d.setDate(d.getDate()+i);
const y=d.getFullYear();
const m=String(d.getMonth()+1).padStart(2,'0');
const day=String(d.getDate()).padStart(2,'0');
dates.push(`${y}-${m}-${day}`);
}

const jobs=[];

for(const slug of leagues.map(x=>x[0])){
for(const date of dates){
jobs.push({slug,date});
}
}

let all=[];
let failedRequests=0;

for(let i=0;i<jobs.length;i+=6){

const batch=jobs.slice(i,i+6);
const results=await Promise.allSettled(
 batch.map(job=>fetchFixtures(job.slug,job.date))
);

results.forEach((r,index)=>{
if(r.status==='fulfilled'){
all.push(...r.value);
}else{
failedRequests++;
const job=batch[index];
console.error(
`[Football 99] دریافت مسابقات ناموفق بود | لیگ: ${job.slug} | تاریخ: ${job.date}`,
r.reason
);
}
});
}

if(failedRequests){
console.warn(`[Football 99] تعداد درخواست‌های ناموفق مسابقات: ${failedRequests} از ${jobs.length}`);
}else{
console.info(`[Football 99] همهٔ ${jobs.length} درخواست مسابقات با موفقیت پاسخ دادند.`);
}

matches=[...new Map(all.map(m=>[String(m.id),m])).values()]
.sort((a,b)=>new Date(a.date)-new Date(b.date));

renderScores();
renderEvents();

if(activeTeam&&!$('#f99-team-profile')?.hidden){
openTeam(activeTeam);
}

const note=$('.scores-wrap>div:last-child');

if(note){
note.textContent=matches.length
?`${matches.length} مسابقه از ${leagues.length} رقابت دریافت شد.`
:'اطلاعات مسابقات در دسترس نیست؛ اتصال منبع مسابقات بررسی شود.';
}
}

/* جدول کامل لیگ‌ها */

function getStandingGroups(payload){

if(Array.isArray(payload)){
return[{name:'',teams:payload}];
}

if(Array.isArray(payload.regions)){
return payload.regions.map(region=>({
name:region.name||'',
teams:Array.isArray(region.teams)?region.teams:[]
}));
}

const rows=payload.teams||
payload.rows||
payload.standings||
[];

return[{name:'',teams:rows}];
}

function renderStandings(slug=activeLeagueSlug){

const table=$('.standings');
const body=$('.standings tbody');

if(!table||!body)return;

activeLeagueSlug=slug;

const league=leagues.find(x=>x[0]===slug);
const panel=table.closest('.panel');
const heading=panel?.querySelector('.panel-head h3');

if(heading){
heading.textContent=league
?`جدول ${league[1]}`
:'جدول مسابقات';
}

body.innerHTML=`
<tr>
<td colspan="5">در حال دریافت جدول کامل لیگ...</td>
</tr>
`;

json('./data/standings/'+slug+'.json')
.then(payload=>{

const groups=getStandingGroups(payload);

if(!groups.some(g=>g.teams.length)){
body.innerHTML=`
<tr>
<td colspan="5">جدول این رقابت در دیتابیس خالی است.</td>
</tr>`;
return;
}

let html='';

groups.forEach(group=>{

if(group.name){
html+=`
<tr class="f99-region-row">
<td colspan="5">${esc(group.name)}</td>
</tr>
`;
}

html+=group.teams.map((r,i)=>{

const teamObject=typeof r.team==='object'
?r.team
:null;

const team=teamObject
?(teamObject.name||teamObject.display_name||'ثبت نشده')
:r.team||r.name||'ثبت نشده';

const t=findTeam(team,slug);

const logo=
r.team_logo||
r.logo||
teamObject?.logo||
t?.logo||
'';

const validLogo=safeLink(logo);

const crest=validLogo!=='#'
?`
<img
src="${esc(validLogo)}"
alt=""
loading="lazy"
onerror="this.style.display='none';this.parentElement.textContent='⚽'">
`
:'⚽';

return`
<tr>
<td>${esc(r.pos??r.position??r.rank??i+1)}</td>

<td>
<div class="club">
<span class="mini-crest">${crest}</span>

<button
type="button"
class="f99-team-open"
data-team-id="${esc(t?.id||'')}"
data-team-name="${esc(team)}">

${esc(t?teamName(t):team)}

</button>
</div>
</td>

<td>${esc(r.p??r.played??r.matches??'—')}</td>

<td>${esc(r.gd??r.goal_difference??'—')}</td>

<td class="pts">${esc(r.pts??r.points??'—')}</td>
</tr>
`;

}).join('');

});

body.innerHTML=html;

})
.catch(error=>{

console.error('Standings error:',error);

body.innerHTML=`
<tr>
<td colspan="5">دریافت جدول ناموفق بود. فایل داده را بررسی کن.</td>
</tr>
`;

});
}

/* جست‌وجو */

function setupSearch(){

const overlay=$('#searchOverlay');
const input=$('#searchInput');

$('#openSearch')?.addEventListener('click',()=>{
overlay?.classList.add('open');
setTimeout(()=>input?.focus(),60);
});

$('#closeSearch')?.addEventListener('click',()=>{
overlay?.classList.remove('open');
});

overlay?.addEventListener('click',e=>{
if(e.target===overlay)overlay.classList.remove('open');
});

document.addEventListener('keydown',e=>{
if(e.key==='Escape')overlay?.classList.remove('open');
});

input?.addEventListener('input',()=>{

const q=input.value.trim().toLocaleLowerCase();
const hint=$('.search-hint');

if(!hint)return;

if(!q){
hint.textContent='جست‌وجو در تیم‌ها و بازیکنان دیتابیس محلی';
return;
}

const t=teams.find(x=>
[teamName(x),x.name,x.id,...(x.aliases||[])]
.some(v=>String(v||'').toLocaleLowerCase().includes(q))
);

const p=teams.flatMap(x=>
(x.players||[]).map(y=>({player:y,team:x}))
).find(x=>
[x.player.name,x.player.nameFa]
.some(v=>String(v||'').toLocaleLowerCase().includes(q))
);

if(t){

hint.innerHTML=`
باشگاه:
<button type="button" id="searchTeamResult">
${esc(teamName(t))}
</button>`;

$('#searchTeamResult')?.addEventListener('click',()=>{
overlay?.classList.remove('open');
openTeam(t);
});

}else if(p){

hint.innerHTML=`
بازیکن:
<button type="button" id="searchPlayerResult">
${esc(p.player.nameFa||p.player.name)} · ${esc(teamName(p.team))}
</button>`;

$('#searchPlayerResult')?.addEventListener('click',()=>{
overlay?.classList.remove('open');
openTeam(p.team);
});

}else{
hint.textContent='نتیجه‌ای در دیتابیس محلی پیدا نشد.';
}

});
}

/* کلیک روی کارت لیگ */

function setupLeagueCards(){

$$('.league-card').forEach((card,i)=>{

card.addEventListener('click',e=>{

e.preventDefault();

const slug=leagues[i]?.[0];

if(!slug)return;

renderStandings(slug);

$('#events')?.scrollIntoView({
behavior:'smooth',
block:'start'
});

});

});
}

/* فیلتر مسابقات */

function setupFilters(){

const showAll=$('#showAllMatches');
showAll?.addEventListener('click',e=>{
 e.preventDefault();
 allMatchesExpanded=true;
 showAll.setAttribute('aria-expanded','true');
 showAll.hidden=true;
 const leagueFilters=$('.score-league-filters');
 const statusFilters=$('.score-status-filters');
 if(leagueFilters)leagueFilters.hidden=false;
 if(statusFilters)statusFilters.hidden=false;
 filter='all';
 leagueFilter='all';
 $$('.filter[data-filter]').forEach(x=>x.classList.toggle('active',x.dataset.filter==='all'));
 $$('.filter[data-league-filter]').forEach(x=>x.classList.toggle('active',x.dataset.leagueFilter==='all'));
 renderScores();
});

$$('.filter[data-filter]').forEach(b=>
b.addEventListener('click',()=>{

filter=b.dataset.filter;

$$('.filter[data-filter]').forEach(x=>
x.classList.toggle('active',x===b)
);

renderScores();

})
);

$$('.filter[data-league-filter]').forEach(b=>
b.addEventListener('click',()=>{

leagueFilter=b.dataset.leagueFilter;

$$('.filter[data-league-filter]').forEach(x=>
x.classList.toggle('active',x===b)
);

renderScores();

})
);
}

/* باز کردن پروفایل با کلیک روی نام تیم */

document.addEventListener('click',e=>{

const b=e.target.closest('.f99-team-open');

if(!b)return;

const t=teams.find(x=>x.id===b.dataset.teamId)||
findTeam(b.dataset.teamName);

openTeam(t);

});

/* پروفایل بازیکن به‌صورت پنجرهٔ مستقل و قابل مشاهده */
function openF99PlayerProfile(player,team){
 if(!player||!team)return;
 document.getElementById('f99-player-profile-modal')?.remove();
 const modal=document.createElement('div');
 modal.id='f99-player-profile-modal';
 modal.setAttribute('role','dialog');
 modal.setAttribute('aria-modal','true');
 modal.setAttribute('aria-label','پروفایل بازیکن');
 modal.style.cssText='position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:14px;background:rgba(2,9,20,.88);overflow:auto;';
 modal.innerHTML=`<div style="width:min(760px,100%);max-height:92vh;overflow:auto;background:#0d1d30;border:1px solid #31577c;border-radius:18px;padding:12px;box-shadow:0 24px 80px #0009"><button type="button" class="f99-player-profile-back" style="display:block;margin:0 0 10px auto">✕ بستن پروفایل</button>${renderPlayerProfile(player,team)}</div>`;
 document.body.appendChild(modal);
 modal.querySelector('.f99-player-profile-panel .f99-player-profile-back')?.remove();
 modal.querySelector('button')?.focus();
}

document.addEventListener('click',e=>{
 const target=e.target instanceof Element?e.target:null;
 if(!target)return;
 const playerButton=target.closest('.f99-player-profile-open');
 if(playerButton){
  e.preventDefault();
  const team=activeTeam;
  const index=Number(playerButton.getAttribute('data-player-index'));
  const player=Number.isInteger(index)&&index>=0?team?.players?.[index]:null;
  if(!player||!team){console.warn('[Football 99] اطلاعات این بازیکن در بانک محلی پیدا نشد.');return;}
  openF99PlayerProfile(player,team);
  return;
 }
 if(target.closest('#f99-player-profile-modal .f99-player-profile-back')){
  document.getElementById('f99-player-profile-modal')?.remove();
  return;
 }
 if(target.id==='f99-player-profile-modal'){
  target.remove();
 }
},true);

/* بستن پروفایل */

document.addEventListener('click',e=>{

if(e.target.closest('#f99-profile-close')){
const box=$('#f99-team-profile');
if(box)box.hidden=true;
}

});

/* مقایسه دو باشگاه — فقط بر پایه داده‌های موجود در دیتابیس محلی */
function ensureTeamCompareUI(){
 if(document.getElementById('f99-team-compare-panel'))return;
 const clubs=$('#clubs');
 if(!clubs)return;
 const panel=document.createElement('section');
 panel.className='panel f99-team-compare-panel';
 panel.id='f99-team-compare-panel';
 panel.innerHTML=`
  <div class="f99-compare-heading">
   <div><span class="f99-compare-kicker">FOOTBALL 99 · CLUB FACE-OFF</span><h3>مقایسه دو تیم</h3><p>دو باشگاه را انتخاب کن و اطلاعات ثبت‌شده‌شان را کنار هم ببین.</p></div>
   <span class="f99-compare-mark">VS</span>
  </div>
  <div class="f99-compare-pickers">
   <label>تیم اول<select id="f99-compare-team-a"><option value="">انتخاب باشگاه اول</option></select></label>
   <span class="f99-compare-vs">VS</span>
   <label>تیم دوم<select id="f99-compare-team-b"><option value="">انتخاب باشگاه دوم</option></select></label>
  </div>
  <button type="button" class="f99-compare-submit" id="f99-compare-submit">⚖️ مقایسه دو تیم</button>
  <div id="f99-compare-result" class="f99-compare-result" aria-live="polite"><div class="f99-compare-empty"><span>⚽</span><b>آمادهٔ شروع مقایسه‌ای؟</b><small>دو باشگاه را انتخاب کن تا اطلاعات موجود نمایش داده شود.</small></div></div>`;
 const favorites=$('#f99-favorites-panel');
 const profile=$('#f99-team-profile');
 if(favorites&&favorites.parentElement===clubs)favorites.insertAdjacentElement('afterend',panel);
 else if(profile&&profile.parentElement===clubs)clubs.insertBefore(panel,profile);
 else clubs.appendChild(panel);
 const style=document.createElement('style');
 style.id='f99-team-compare-styles';
 style.textContent=`
 .f99-team-compare-panel{position:relative;overflow:hidden;margin-top:20px;padding:22px;background:radial-gradient(ellipse at 100% 0%,rgba(38,126,255,.16),transparent 40%),linear-gradient(145deg,#1d344c,#102235);border:1px solid rgba(147,190,239,.2);border-radius:22px;box-shadow:0 18px 42px rgba(0,0,0,.18)}
 .f99-compare-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-bottom:16px;border-bottom:1px solid rgba(165,194,226,.14)}
 .f99-compare-kicker{display:block;color:#75b5ff;font-size:8px;font-weight:900;letter-spacing:1.6px;direction:ltr;text-align:right}
 .f99-compare-heading h3{margin:5px 0;color:#f5f8ff;font-size:17px;font-weight:900}.f99-compare-heading p{margin:0;color:#aebfd2;font-size:10px;line-height:1.9}
 .f99-compare-mark{width:48px;height:48px;display:grid;place-items:center;flex:none;border-radius:15px;background:linear-gradient(145deg,#287ff0,#164b91);border:1px solid rgba(126,185,255,.3);color:#fff;font-size:15px;font-weight:1000;font-style:italic;box-shadow:0 8px 20px rgba(15,100,220,.2)}
 .f99-compare-pickers{display:grid;grid-template-columns:minmax(0,1fr) 42px minmax(0,1fr);align-items:end;gap:12px;margin:18px 0}
 .f99-compare-pickers label{display:grid;gap:8px;color:#c5d5e8;font-size:10px;font-weight:800}
 .f99-compare-pickers select{width:100%;min-width:0;padding:12px 11px;border:1px solid rgba(135,180,232,.25);border-radius:12px;background:#172d44;color:#f4f8ff;font:inherit;font-size:11px;outline:none}
 .f99-compare-pickers select:focus{border-color:#65aaff;box-shadow:0 0 0 3px rgba(45,133,255,.13)}
 .f99-compare-vs{align-self:end;margin-bottom:12px;text-align:center;color:#75b5ff;font-size:12px;font-weight:1000}
 .f99-compare-submit{width:100%;padding:12px 16px;border:1px solid rgba(126,185,255,.25);border-radius:12px;background:linear-gradient(120deg,#287ff0,#1555ad);color:#fff;font:inherit;font-size:11px;font-weight:900;cursor:pointer;box-shadow:0 7px 17px rgba(15,100,220,.16);transition:filter .2s,transform .2s}
 .f99-compare-submit:hover{filter:brightness(1.1);transform:translateY(-1px)}
 .f99-compare-result{margin-top:16px}.f99-compare-empty{display:grid;justify-items:center;gap:7px;padding:25px 12px;border:1px dashed rgba(139,177,220,.27);border-radius:15px;background:rgba(12,29,47,.34);text-align:center}.f99-compare-empty span{font-size:25px}.f99-compare-empty b{color:#edf5ff;font-size:12px}.f99-compare-empty small{color:#a8bbd1;font-size:10px;line-height:1.9}
 .f99-compare-teams{display:grid;grid-template-columns:minmax(0,1fr) 42px minmax(0,1fr);gap:10px;align-items:center;margin-bottom:13px}
 .f99-compare-team{min-width:0;padding:13px 9px;border:1px solid rgba(165,194,226,.16);border-radius:14px;background:linear-gradient(135deg,rgba(48,72,98,.78),rgba(27,45,65,.92));text-align:center}
 .f99-compare-team strong{display:block;color:#f4f8ff;font-size:12px;line-height:1.9;overflow-wrap:anywhere}.f99-compare-team small{display:block;color:#a8bbd1;font-size:9px;line-height:1.8}.f99-compare-vs-badge{color:#75b5ff;text-align:center;font-size:12px;font-weight:1000}
 .f99-compare-table{width:100%;border-collapse:separate;border-spacing:0 6px;font-size:10px}.f99-compare-table th{padding:8px 5px;color:#8fbfff;font-weight:800}.f99-compare-table td{padding:10px 7px;background:rgba(10,26,43,.52);color:#e8f1fc;text-align:center;line-height:1.8}.f99-compare-table td:first-child{border-radius:0 9px 9px 0;color:#aebfd2;text-align:right}.f99-compare-table td:last-child{border-radius:9px 0 0 9px}.f99-compare-table .f99-compare-better{color:#9fe0b5;font-weight:900}.f99-compare-note{margin:10px 2px 0;color:#9eb2ca;font-size:9px;line-height:1.9}
 .f99-h2h{margin-top:16px;padding:13px;border:1px solid rgba(135,180,232,.17);border-radius:14px;background:rgba(10,26,43,.35)}.f99-h2h h4{margin:0 0 10px;color:#eaf3ff;font-size:11px}.f99-h2h-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}.f99-h2h-item{padding:9px 4px;border-radius:10px;background:rgba(41,72,105,.45);text-align:center}.f99-h2h-item b{display:block;color:#fff;font-size:15px}.f99-h2h-item small{color:#aebfd2;font-size:8px}
 @media(max-width:600px){.f99-team-compare-panel{padding:17px 13px}.f99-compare-pickers{grid-template-columns:minmax(0,1fr);gap:10px}.f99-compare-vs{display:none}.f99-compare-teams{grid-template-columns:minmax(0,1fr) 30px minmax(0,1fr);gap:6px}.f99-compare-team{padding:11px 6px}.f99-compare-table{font-size:9px}.f99-compare-table td{padding:8px 4px}}
 `;
 document.head.appendChild(style);
 populateCompareSelects();
}

function populateCompareSelects(){
 const a=$('#f99-compare-team-a'),b=$('#f99-compare-team-b');
 if(!a||!b)return;
 const options=teams.map((t,i)=>`<option value="${i}">${esc(teamName(t))} — ${esc(t.leagueName||leagues.find(x=>x[0]===t.league)?.[1]||'')}</option>`).join('');
 a.innerHTML='<option value="">انتخاب باشگاه اول</option>'+options;
 b.innerHTML='<option value="">انتخاب باشگاه دوم</option>'+options;
}

function compareTeamNames(t){
 return [teamName(t),t.name,t.id,...(Array.isArray(t.aliases)?t.aliases:[])].filter(Boolean).map(v=>String(v).trim().toLocaleLowerCase());
}
function isFixtureTeam(name,t){
 const n=String(name||'').trim().toLocaleLowerCase();
 return !!n&&compareTeamNames(t).some(alias=>alias===n||alias.length>3&&(n.includes(alias)||alias.includes(n)));
}
function getHeadToHead(a,b){
 const rows=matches.filter(m=>m.done&&((isFixtureTeam(m.home,a)&&isFixtureTeam(m.away,b))||(isFixtureTeam(m.home,b)&&isFixtureTeam(m.away,a))));
 let winsA=0,winsB=0,draws=0,goalsA=0,goalsB=0,scored=0;
 rows.forEach(m=>{
  const match=String(m.score||'').match(/(\d+)\s*[-–:]\s*(\d+)/);
  if(!match)return;
  const home=Number(match[1]),away=Number(match[2]);
  const aHome=isFixtureTeam(m.home,a);
  const ga=aHome?home:away,gb=aHome?away:home;
  goalsA+=ga;goalsB+=gb;scored++;
  if(ga>gb)winsA++;else if(gb>ga)winsB++;else draws++;
 });
 return {matches:scored,winsA,winsB,draws,goalsA,goalsB};
}
function compareMetric(label,aValue,bValue,kind='text'){
 const av=aValue==null||aValue===''?'—':String(aValue);
 const bv=bValue==null||bValue===''?'—':String(bValue);
 let aClass='',bClass='';
 if(kind==='number'&&Number.isFinite(Number(aValue))&&Number.isFinite(Number(bValue))){
  if(Number(aValue)>Number(bValue))aClass='f99-compare-better';
  else if(Number(bValue)>Number(aValue))bClass='f99-compare-better';
 }
 return `<tr><td>${esc(label)}</td><td class="${aClass}">${esc(av)}</td><td class="${bClass}">${esc(bv)}</td></tr>`;
}
function renderTeamComparison(){
 const aSelect=$('#f99-compare-team-a'),bSelect=$('#f99-compare-team-b'),out=$('#f99-compare-result');
 if(!aSelect||!bSelect||!out)return;
 if(!aSelect.value||!bSelect.value){out.innerHTML='<div class="f99-compare-empty"><span>⚠️</span><b>لطفاً هر دو باشگاه را انتخاب کن.</b><small>برای شروع مقایسه باید دو تیم مشخص شده باشند.</small></div>';return;}
 const a=teams[Number(aSelect.value)],b=teams[Number(bSelect.value)];
 if(!a||!b){out.innerHTML='<div class="f99-compare-empty"><b>اطلاعات یکی از باشگاه‌ها در دسترس نیست.</b></div>';return;}
 if(a===b){out.innerHTML='<div class="f99-compare-empty"><b>برای مقایسه، دو باشگاه متفاوت انتخاب کن.</b></div>';return;}
 const playersA=Array.isArray(a.players)?a.players:[],playersB=Array.isArray(b.players)?b.players:[];
 const honoursA=Array.isArray(a.honors)?a.honors:[],honoursB=Array.isArray(b.honors)?b.honors:[];
 const leagueA=a.leagueName||leagues.find(x=>x[0]===a.league)?.[1]||'—';
 const leagueB=b.leagueName||leagues.find(x=>x[0]===b.league)?.[1]||'—';
 const h=getHeadToHead(a,b);
 const year=v=>{const m=String(v??'').match(/\b(\d{4})\b/);return m?m[1]:(v||'—');};
 out.innerHTML=`
  <div class="f99-compare-teams"><div class="f99-compare-team"><strong>${esc(teamName(a))}</strong><small>${esc(leagueA)}</small></div><div class="f99-compare-vs-badge">VS</div><div class="f99-compare-team"><strong>${esc(teamName(b))}</strong><small>${esc(leagueB)}</small></div></div>
  <table class="f99-compare-table"><thead><tr><th>شاخص</th><th>${esc(teamName(a))}</th><th>${esc(teamName(b))}</th></tr></thead><tbody>
   ${compareMetric('سال تأسیس',year(a.founded),year(b.founded))}
   ${compareMetric('کشور',a.country||'—',b.country||'—')}
   ${compareMetric('شهر',a.city||'—',b.city||'—')}
   ${compareMetric('ورزشگاه',a.stadium||'—',b.stadium||'—')}
   ${compareMetric('تعداد بازیکنان ثبت‌شده',playersA.length||'ثبت نشده',playersB.length||'ثبت نشده','number')}
   ${compareMetric('موارد افتخار ثبت‌شده',honoursA.length||'ثبت نشده',honoursB.length||'ثبت نشده','number')}
  </tbody></table>
  <div class="f99-h2h"><h4>⚔️ آمار رودررو در مسابقات دریافت‌شده</h4>
   ${h.matches?`<div class="f99-h2h-grid"><div class="f99-h2h-item"><b>${h.winsA}</b><small>برد ${esc(teamName(a))}</small></div><div class="f99-h2h-item"><b>${h.draws}</b><small>مساوی</small></div><div class="f99-h2h-item"><b>${h.winsB}</b><small>برد ${esc(teamName(b))}</small></div></div><p class="f99-compare-note">در ${h.matches} مسابقهٔ پایان‌یافتهٔ دارای نتیجه، گل‌ها: ${esc(teamName(a))} ${h.goalsA} — ${h.goalsB} ${esc(teamName(b))}.</p>`:'<p class="f99-compare-note">مسابقهٔ رودرروی پایان‌یافته با نتیجهٔ قابل‌خواندن برای این دو تیم در داده‌های فعلی پیدا نشد.</p>'}
  </div>
  <p class="f99-compare-note">فقط اطلاعات ثبت‌شده در دیتابیس محلی و مسابقات دریافت‌شده نمایش داده شده‌اند. «ثبت نشده» به معنی صفر یا نداشتن آن ویژگی نیست؛ تعداد افتخارات، تعداد موارد ثبت‌شده در دیتابیس است نه لزوماً مجموع قهرمانی‌های تاریخی.</p>`;
}

/* جدول گلزنان و پاس‌گل‌دهندگان — دادهٔ واقعی SportScore */
const f99LeaderCache=new Map();
let f99LeaderLeague='english-premier-league';
let f99LeaderStat='goals';
let f99LeaderRequest=0;

function f99LeaderValue(obj,keys){
 if(!obj||typeof obj!=='object')return undefined;
 for(const key of keys){
  const value=obj[key];
  if(value!==undefined&&value!==null&&value!=='')return value;
 }
 return undefined;
}

function f99LeaderName(value){
 if(typeof value==='string')return value.trim();
 if(value&&typeof value==='object')return String(f99LeaderValue(value,['name','display_name','displayName','full_name','fullName','player_name','title','name_fa'])||'').trim();
 return '';
}

function f99LeaderRows(payload,stat){
 const keys=stat==='goals'?['goals','goal','total_goals','goals_count','goal_count','goals_scored','value','total','count','stat_value']:['assists','assist','total_assists','assists_count','assist_count','assists_made','value','total','count','stat_value'];
 const arrays=[];
 const seen=new Set();
 function walk(node,depth=0){
  if(!node||depth>6)return;
  if(Array.isArray(node)){
   if(node.length&&node.some(x=>x&&typeof x==='object'&&(x.player||x.team||x.player_name||x.name||x.full_name)))arrays.push(node);
   node.forEach(x=>walk(x,depth+1));
   return;
  }
  if(typeof node!=='object')return;
  for(const [key,value] of Object.entries(node)){
   if(Array.isArray(value)&&/player|scorer|assist|goal|rank|leader|result|item|data/i.test(key))arrays.push(value);
   walk(value,depth+1);
  }
 }
 walk(payload);
 const source=arrays.sort((a,b)=>b.length-a.length)[0]||[];
 const out=[];
 for(const row of source){
  if(!row||typeof row!=='object')continue;
  const playerObj=row.player||row.athlete||row;
  const teamObj=row.team||row.club||row.squad||{};
  const player=f99LeaderName(playerObj)||f99LeaderName(row.player_name)||f99LeaderName(row.name);
  const team=f99LeaderName(teamObj)||f99LeaderName(row.team_name)||f99LeaderName(row.club_name);
  const raw=f99LeaderValue(row,keys)??f99LeaderValue(row.stats,keys)??f99LeaderValue(row.statistics,keys);
  const amount=Number(raw);
  if(!player||!Number.isFinite(amount)||amount<0)continue;
  const rank=Number(f99LeaderValue(row,['position','rank','rank_no','pos','place'])||out.length+1);
  const key=(player+'|'+team).toLocaleLowerCase();
  if(seen.has(key))continue;
  seen.add(key);
  out.push({rank:Number.isFinite(rank)?rank:out.length+1,player,team:team||'ثبت نشده',value:amount,photo:f99LeaderValue(playerObj,['photo','image','logo'])||''});
 }
 return out.sort((a,b)=>a.rank-b.rank||b.value-a.value).slice(0,20);
}

function ensurePlayerLeadersUI(){
 if($('#f99-player-leaders'))return;
 const leaguesSection=$('#leagues');
 if(!leaguesSection)return;
 const section=document.createElement('section');
 section.className='section';
 section.id='player-leaders';
 section.innerHTML=`
  <div class="wrap">
   <div class="section-head">
    <div class="section-title"><span class="bar"></span><div><h2>آمار بازیکنان</h2><p>برترین گلزنان و پاس‌گل‌دهندگان رقابت‌ها</p></div></div>
    <span class="more">فصل جاری</span>
   </div>
   <div class="panel f99-leaders-panel" id="f99-player-leaders">
    <div class="f99-leaders-controls">
     <label for="f99-leaders-league">انتخاب رقابت</label>
     <select id="f99-leaders-league">${leagues.map(([slug,name])=>`<option value="${esc(slug)}">${esc(name)}</option>`).join('')}</select>
    </div>
    <div class="f99-leaders-tabs" role="tablist" aria-label="نوع آمار بازیکنان">
     <button type="button" class="filter active" data-f99-leader-stat="goals" role="tab" aria-selected="true">⚽ گلزنان برتر</button>
     <button type="button" class="filter" data-f99-leader-stat="assists" role="tab" aria-selected="false">🎯 پاس‌گل‌دهندگان</button>
    </div>
    <div class="f99-leaders-caption" id="f99-leaders-caption">در حال دریافت آمار معتبر...</div>
    <div class="f99-leaders-table-wrap"><table class="f99-leaders-table"><thead><tr><th>رتبه</th><th>بازیکن</th><th>تیم</th><th id="f99-leaders-value-head">گل</th></tr></thead><tbody id="f99-leaders-body"><tr><td colspan="4">در حال دریافت اطلاعات...</td></tr></tbody></table></div>
    <div class="f99-leaders-credit">داده‌ها از SportScore دریافت می‌شوند · <a href="https://sportscore.com/" target="_blank" rel="noopener noreferrer">Powered by SportScore</a></div>
   </div>
  </div>`;
 leaguesSection.insertAdjacentElement('afterend',section);
 if(!$('#f99-player-leaders-style')){
  const style=document.createElement('style');style.id='f99-player-leaders-style';
  style.textContent=`
  .f99-leaders-panel{padding:18px 20px}.f99-leaders-controls{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px}.f99-leaders-controls label{font-size:11px;font-weight:800;color:#526781}.f99-leaders-controls select{min-width:210px;max-width:100%;border:1px solid #dce6f3;border-radius:10px;background:#f9fbff;padding:10px 13px;color:#183454;font:inherit;font-size:11px;outline:none}.f99-leaders-tabs{display:flex;gap:8px;flex-wrap:wrap;border-bottom:1px solid #eaf0f7;padding-bottom:13px}.f99-leaders-tabs .filter{font-size:11px;padding:9px 14px}.f99-leaders-caption{font-size:10px;color:#7e8da2;padding:13px 2px 8px}.f99-leaders-table-wrap{overflow-x:auto}.f99-leaders-table{width:100%;border-collapse:collapse;min-width:420px;font-size:11px}.f99-leaders-table th{background:#f5f8fd;color:#8190a4;font-weight:700;padding:11px 9px;text-align:right;white-space:nowrap}.f99-leaders-table td{padding:12px 9px;border-bottom:1px solid #edf1f6;text-align:right}.f99-leaders-table tr:last-child td{border-bottom:0}.f99-leaders-table td:first-child{width:48px;color:#2168c9;font-weight:900}.f99-leaders-table td:last-child{font-weight:900;color:#155fc5;text-align:center}.f99-leaders-player{font-weight:900;color:#0645ad !important}.f99-leaders-empty{text-align:center!important;color:#8998ab;padding:24px!important}.f99-leaders-credit{font-size:9px;color:#9aa7b8;margin-top:12px}.f99-leaders-credit a{color:#2469c8;text-decoration:underline}@media(max-width:620px){.f99-leaders-panel{padding:14px}.f99-leaders-controls{align-items:flex-start;flex-direction:column;gap:7px}.f99-leaders-controls select{width:100%}.f99-leaders-table{font-size:10px}.f99-leaders-table td,.f99-leaders-table th{padding:10px 7px}}
  `;
  document.head.appendChild(style);
 }
 const nav=$('.mainnav');
 if(nav&&!nav.querySelector('a[href="#player-leaders"]')){
  const link=document.createElement('a');link.href='#player-leaders';link.textContent='آمار بازیکنان';nav.appendChild(link);
 }
 $('#f99-leaders-league')?.addEventListener('change',e=>{f99LeaderLeague=e.target.value;loadPlayerLeaders();});
 $$('.f99-leaders-tabs [data-f99-leader-stat]').forEach(button=>button.addEventListener('click',()=>{
  f99LeaderStat=button.dataset.f99LeaderStat;
  $$('.f99-leaders-tabs [data-f99-leader-stat]').forEach(x=>{const active=x===button;x.classList.toggle('active',active);x.setAttribute('aria-selected',String(active));});
  loadPlayerLeaders();
 }));
 loadPlayerLeaders();
}

async function loadPlayerLeaders(){
 const body=$('#f99-leaders-body'),caption=$('#f99-leaders-caption'),head=$('#f99-leaders-value-head');
 if(!body||!caption)return;
 const request=++f99LeaderRequest;
 const league=leagues.find(x=>x[0]===f99LeaderLeague);
 const stat=f99LeaderStat;
 if(head)head.textContent=stat==='goals'?'گل':'پاس گل';
 caption.textContent=`${league?.[1]||'رقابت انتخاب‌شده'} · ${stat==='goals'?'جدول گلزنان':'جدول پاس‌گل‌دهندگان'}`;
 body.innerHTML='<tr><td colspan="4" class="f99-leaders-empty">در حال دریافت اطلاعات از منبع...</td></tr>';
 const cacheKey=f99LeaderLeague+'|'+stat;
 try{
  let rows=f99LeaderCache.get(cacheKey);
  if(!rows){
   const url=new URL('https://sportscore.com/api/widget/topscorers/');
   url.search=new URLSearchParams({sport:'football',slug:f99LeaderLeague,limit:'20',stat});
   const response=await fetch(url.href,{headers:{Accept:'application/json'},cache:'no-store'});
   if(!response.ok)throw new Error('HTTP '+response.status);
   const payload=await response.json();
   rows=f99LeaderRows(payload,stat);
   if(!rows.length)throw new Error('No validated player rows in response');
   f99LeaderCache.set(cacheKey,rows);
  }
  if(request!==f99LeaderRequest)return;
  body.innerHTML=rows.map((row,i)=>`<tr><td>${esc(row.rank||i+1)}</td><td><span class="f99-leaders-player">${esc(row.player)}</span></td><td>${esc(row.team)}</td><td>${esc(row.value)}</td></tr>`).join('');
  caption.textContent=`${league?.[1]||''} · ${rows.length} بازیکن برتر · اطلاعات دریافت‌شده از SportScore`;
 }catch(error){
  if(request!==f99LeaderRequest)return;
  console.warn('[Football 99] player leaders unavailable:',error);
  body.innerHTML='<tr><td colspan="4" class="f99-leaders-empty">اطلاعات این جدول در حال حاضر از منبع دریافت نشد. کمی بعد دوباره تلاش کن.</td></tr>';
 }
}


/* صفحات داخلی رنکینگ تیمی و ملی فوتبال ۹۹ */
let f99RankingPreviousHash = '#home';
let f99RankingCurrent = '';
let f99RankingRows = [];

function ensureF99RankingPagesUI(){
 if(document.getElementById('f99-ranking-overlay'))return;
 const worldCol=$$('.footer-col').find(col=>/دنیای فوتبال/.test(col.querySelector('h4')?.textContent||''));
 if(worldCol){
  const links=document.createElement('div');
  links.className='f99-ranking-footer-links';
  links.innerHTML='<a href="#club-ranking" data-f99-ranking="clubs">رنکینگ تیمی</a><a href="#national-ranking" data-f99-ranking="national">رنکینگ ملی</a>';
  worldCol.appendChild(links);
 }
 const overlay=document.createElement('section');
 overlay.id='f99-ranking-overlay';
 overlay.hidden=true;
 overlay.setAttribute('aria-modal','true');
 overlay.setAttribute('role','dialog');
 overlay.setAttribute('aria-labelledby','f99-ranking-title');
 overlay.innerHTML=`
  <div class="f99-ranking-shell">
   <div class="f99-ranking-topbar">
    <button type="button" class="f99-ranking-back" id="f99-ranking-back">← بازگشت</button>
    <span class="f99-ranking-brand">FOOTBALL <b>99</b></span>
   </div>
   <div class="f99-ranking-heading"><span class="f99-ranking-kicker">FOOTBALL 99 / RANKINGS</span><h2 id="f99-ranking-title">رنکینگ فوتبال</h2><p id="f99-ranking-subtitle">رتبه‌بندی بر اساس داده‌های منتشرشده</p></div>
   <div class="f99-ranking-tools"><input id="f99-ranking-search" type="search" placeholder="جست‌وجوی تیم..." aria-label="جست‌وجوی تیم"><button type="button" id="f99-ranking-refresh">تازه‌سازی</button></div>
   <div id="f99-ranking-meta" class="f99-ranking-meta" aria-live="polite">در حال دریافت اطلاعات...</div>
   <div class="f99-ranking-table-wrap"><table class="f99-ranking-table"><thead id="f99-ranking-head"></thead><tbody id="f99-ranking-body"><tr><td>در حال دریافت اطلاعات...</td></tr></tbody></table></div>
   <p class="f99-ranking-source" id="f99-ranking-source"></p>
   <p class="f99-ranking-note">این فهرست، آخرین نسخهٔ ذخیره‌شده در داده‌های سایت است؛ در صورت انتشار رتبه‌بندی جدید، فایل داده باید به‌روزرسانی شود.</p>
  </div>`;
 document.body.appendChild(overlay);
 const style=document.createElement('style');
 style.id='f99-ranking-style';
 style.textContent=`
 #f99-ranking-overlay{position:fixed;inset:0;z-index:99999;overflow:auto;background:#f4f8ff;color:#102b4b;padding:0 0 34px;direction:rtl}
 #f99-ranking-overlay[hidden]{display:none!important}
 .f99-ranking-shell{max-width:1080px;margin:auto;padding:18px 20px 36px}
 .f99-ranking-topbar{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #dce8f8;padding:8px 0 16px}
 .f99-ranking-back,.f99-ranking-tools button{border:0;border-radius:10px;background:#0756bd;color:#fff;padding:10px 16px;font:inherit;font-weight:800;cursor:pointer}
 .f99-ranking-brand{font-weight:1000;letter-spacing:1px;color:#153a66}.f99-ranking-brand b{color:#075bd2}
 .f99-ranking-heading{padding:30px 0 18px}.f99-ranking-kicker{font-size:10px;font-weight:900;letter-spacing:2px;color:#2874d3}.f99-ranking-heading h2{margin:8px 0;color:#073f91;font-size:clamp(25px,5vw,38px);font-weight:1000}.f99-ranking-heading p{margin:0;color:#637995;font-size:13px}
 .f99-ranking-tools{display:flex;gap:10px;margin:12px 0;flex-wrap:wrap}.f99-ranking-tools input{flex:1;min-width:190px;border:1px solid #d3e1f3;border-radius:10px;padding:12px 14px;font:inherit;background:#fff;color:#12375f;outline:none}
 .f99-ranking-meta{font-size:12px;color:#607793;padding:10px 2px}.f99-ranking-table-wrap{overflow:auto;background:#fff;border:1px solid #e0eafa;border-radius:14px;box-shadow:0 8px 26px #174b8010}
 .f99-ranking-table{width:100%;border-collapse:collapse;min-width:480px;font-size:13px}.f99-ranking-table th{background:#eaf2ff;color:#476483;padding:13px 12px;text-align:right;white-space:nowrap}.f99-ranking-table td{padding:13px 12px;border-bottom:1px solid #edf2f9;text-align:right}.f99-ranking-table tr:last-child td{border-bottom:0}.f99-ranking-table td:first-child{width:58px;color:#075bc9;font-weight:1000}.f99-ranking-team{font-weight:950;color:#0645ad}.f99-ranking-score{font-weight:950;color:#075bc9;direction:ltr;unicode-bidi:isolate;white-space:nowrap}.f99-ranking-note,.f99-ranking-source{font-size:10px;line-height:1.9;color:#71849d;margin:12px 2px}.f99-ranking-empty{text-align:center!important;color:#788ba4;padding:26px!important}
 .f99-ranking-footer-links{display:grid;gap:8px;margin-top:8px}.f99-ranking-footer-links a{color:inherit;text-decoration:none}.f99-ranking-footer-links a:hover{color:#075bc9}
 @media(max-width:600px){.f99-ranking-shell{padding:12px 12px 28px}.f99-ranking-table{font-size:11px}.f99-ranking-table th,.f99-ranking-table td{padding:11px 8px}.f99-ranking-back{padding:9px 12px}}
 `;
 document.head.appendChild(style);
 const close=()=>closeF99RankingPage();
 $('#f99-ranking-back')?.addEventListener('click',close);
 overlay.addEventListener('click',e=>{if(e.target===overlay)close();});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!overlay.hidden)close();});
 document.addEventListener('click',e=>{
  const link=e.target.closest('[data-f99-ranking]');
  if(!link)return;
  e.preventDefault();
  openF99RankingPage(link.dataset.f99Ranking);
 });
 $('#f99-ranking-search')?.addEventListener('input',renderF99RankingRows);
 $('#f99-ranking-refresh')?.addEventListener('click',()=>loadF99Ranking(f99RankingCurrent));
}

function openF99RankingPage(type){
 const overlay=$('#f99-ranking-overlay');if(!overlay)return;
 f99RankingPreviousHash=location.hash||'#home';
 f99RankingCurrent=type;
 overlay.hidden=false;
 document.body.style.overflow='hidden';
 history.pushState({f99Ranking:true},'',type==='clubs'?'#club-ranking':'#national-ranking');
 loadF99Ranking(type);
}
function closeF99RankingPage(){
 const overlay=$('#f99-ranking-overlay');if(!overlay||overlay.hidden)return;
 overlay.hidden=true;document.body.style.overflow='';
 history.replaceState(null,'',f99RankingPreviousHash||'#home');
}

async function loadF99Ranking(type){
 if(!type)return;
 const title=$('#f99-ranking-title'),subtitle=$('#f99-ranking-subtitle'),meta=$('#f99-ranking-meta'),head=$('#f99-ranking-head'),body=$('#f99-ranking-body'),source=$('#f99-ranking-source');
 const isClub=type==='clubs';
 title.textContent=isClub?'رنکینگ جهانی باشگاه‌ها':'رنکینگ جهانی تیم‌های ملی';
 subtitle.textContent=isClub?'قدرت باشگاه‌های فوتبال جهان بر اساس Opta Power Rankings':'رده‌بندی رسمی تیم‌های ملی مردان بر اساس امتیاز فیفا';
 head.innerHTML=isClub?'<tr><th>رتبه</th><th>باشگاه</th><th>امتیاز قدرت</th></tr>':'<tr><th>رتبه</th><th>تیم ملی</th><th>کنفدراسیون</th><th>امتیاز فیفا</th></tr>';
 meta.textContent='در حال خواندن داده‌های رنکینگ...';
 body.innerHTML='<tr><td colspan="4" class="f99-ranking-empty">در حال دریافت اطلاعات...</td></tr>';
 try{
  const path=isClub?'./data/rankings/clubs.json':'./data/rankings/national.json';
  const response=await fetch(path,{cache:'no-store',headers:{Accept:'application/json'}});
  if(!response.ok)throw new Error('HTTP '+response.status);
  const payload=await response.json();
  if(f99RankingCurrent!==type)return;
  f99RankingRows=Array.isArray(payload.rows)?payload.rows:[];
  if(!f99RankingRows.length)throw new Error('Empty ranking data');
  meta.textContent=`${payload.title||title.textContent} · تاریخ داده: ${payload.updated||'نامشخص'} · ${f99RankingRows.length} تیم نمایش داده می‌شود`;
  source.textContent=`منبع داده: ${payload.source||'منبع ثبت‌شده در فایل داده'}${payload.method?' · '+payload.method:''}`;
  renderF99RankingRows();
 }catch(error){
  console.warn('[Football 99] ranking data unavailable:',error);
  meta.textContent='دریافت اطلاعات رنکینگ ناموفق بود.';
  source.textContent='برای نمایش رتبه‌بندی، فایل JSON مربوط به این بخش باید در مسیر data/rankings قرار داشته باشد.';
  body.innerHTML='<tr><td colspan="4" class="f99-ranking-empty">اطلاعات این رنکینگ در دسترس نیست. لطفاً فایل‌های پوشهٔ data/rankings را بررسی کن.</td></tr>';
 }
}
function renderF99RankingRows(){
 const body=$('#f99-ranking-body');if(!body)return;
 const query=String($('#f99-ranking-search')?.value||'').trim().toLocaleLowerCase();
 const isClub=f99RankingCurrent==='clubs';
 const rows=f99RankingRows.filter(row=>!query||[row.name,row.confederation].some(v=>String(v||'').toLocaleLowerCase().includes(query)));
 if(!rows.length){body.innerHTML=`<tr><td colspan="4" class="f99-ranking-empty">موردی پیدا نشد.</td></tr>`;return;}
 body.innerHTML=rows.map(row=>isClub
  ?`<tr><td>${esc(row.rank)}</td><td><span class="f99-ranking-team">${esc(row.name)}</span></td><td><span class="f99-ranking-score">${esc(row.score)}</span></td></tr>`
  :`<tr><td>${esc(row.rank)}</td><td><span class="f99-ranking-team">${esc(row.name)}</span></td><td>${esc(row.confederation||'—')}</td><td><span class="f99-ranking-score">${esc(row.score)}</span></td></tr>`).join('');
}

/* شروع سایت */

async function init(){

await f99LoadManualContent();
setupSearch();
setupLeagueCards();
setupFilters();
setupFavorites();
setupMatchDetails();
ensurePlayerLeadersUI();
ensureF99RankingPagesUI();
document.addEventListener('click',e=>{if(e.target.closest('#f99-compare-submit'))renderTeamComparison();});

try{
teams=allTeams(await json('./data/teams.json'));
f99ApplyManualPlayers();
await f99ApplyPlayerProfileOverrides();
populateCompareSelects();
}catch(e){
console.error('teams database',e);
}

ensureFavoritesUI();
renderFavoriteTeams();
ensureTeamCompareUI();
setupGoalAlerts();

try{

const p=await json('./data/news.json');

news=Array.isArray(p)?p:p.news||p.items||[];

news=news.filter(n=>{

const source=String(n?.source||'').trim();

return n&&
(n.title_fa||n.title)&&
(n.__f99Manual||!source||[
'فوتبالی',
'فوتبال ۱۱',
'سرپوش'
].some(x=>source===x||source.startsWith(x+' ')));

});

renderNews();

}catch(e){

renderNews();
console.info('No local news file yet',e);

}

try{
await loadMatches();
}catch(e){
console.warn('fixtures',e);
renderScores();
renderEvents();
}

renderStandings('iran-pro-league');

setInterval(()=>{
loadMatches().catch(()=>{});
},15*60*1000);

// پایش رویدادهای واقعی مسابقات زنده؛ رویدادهای قدیمی هنگام بارگذاری نخست اعلان نمی‌شوند.
setTimeout(()=>checkLiveGoalEvents().catch(()=>{}),2500);
setInterval(()=>refreshTodayFixturesForGoalAlerts().then(()=>checkLiveGoalEvents()).catch(()=>{}),90*1000);
setInterval(()=>checkLiveGoalEvents().catch(()=>{}),30*1000);

}

if(document.readyState==='loading'){
document.addEventListener('DOMContentLoaded',init);
}else{
init();
}

})();
