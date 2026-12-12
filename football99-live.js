(()=>{
'use strict';

/* =========================================
   FOOTBALL 99 LIVE
   ========================================= */

const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>[...r.querySelectorAll(s)];

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({
'&':'&amp;',
'<':'&lt;',
'>':'&gt;',
'"':'&quot;',
"'":'&#39;'
}[c]));

const leagues=[
['iran-pro-league','لیگ برتر ایران'],
['english-premier-league','لیگ برتر انگلیس'],
['spanish-la-liga','لالیگا'],
['bundesliga','بوندس‌لیگا'],
['italian-serie-a','سری آ ایتالیا'],
['french-ligue-1','لیگ ۱ فرانسه'],
['uefa-champions-league','لیگ قهرمانان اروپا'],
['afc-champions-league-elite','لیگ نخبگان آسیا']
];

/*
  شناسه‌های داخلی سایت با شناسه‌های API متفاوت‌اند.
  برای هر رقابت چند نام احتمالی در نظر گرفته شده است.
*/

const apiLeagueSlugs={
'iran-pro-league':[
'iran-pro-league',
'persian-gulf-pro-league'
],
'english-premier-league':[
'premier-league',
'english-premier-league'
],
'spanish-la-liga':[
'la-liga',
'spanish-la-liga'
],
'bundesliga':[
'bundesliga'
],
'italian-serie-a':[
'serie-a',
'italian-serie-a'
],
'french-ligue-1':[
'ligue-1',
'french-ligue-1'
],
'uefa-champions-league':[
'uefa-champions-league',
'champions-league'
],
'afc-champions-league-elite':[
'afc-champions-league-elite',
'afc-champions-league'
]
};

let teams=[];
let matches=[];
let news=[];

let filter='all';
let leagueFilter='all';
let allMatchesExpanded=false;

let activeTeam=null;
let activeLeagueSlug='iran-pro-league';

const validDate=v=>{
if(v==null||v==='')return null;

const d=new Date(v);

return Number.isNaN(d.getTime())?null:d;
};

const faDate=v=>{
const d=validDate(v);

return d
?d.toLocaleDateString('fa-IR',{
month:'short',
day:'numeric'
})
:'تاریخ نامشخص';
};

const faTime=v=>{
const d=validDate(v);

return d
?d.toLocaleTimeString('fa-IR',{
hour:'2-digit',
minute:'2-digit'
})
:'';
};

/* =========================================
   دریافت JSON
   ========================================= */

async function json(url){

const separator=url.includes('?')?'&':'?';

const response=await fetch(
url+separator+'t='+Date.now(),
{
cache:'no-store',
headers:{
'Accept':'application/json'
}
}
);

if(!response.ok){
throw new Error(
'HTTP '+response.status+' '+url
);
}

return response.json();
}

/* =========================================
   دیتابیس تیم‌ها
   ========================================= */

function allTeams(db){

const out=[];

for(const [slug,league] of Object.entries(db.leagues||{})){

(league.teams||[]).forEach(team=>{

out.push({
...team,
league:team.league||slug,
leagueName:
league.name||
leagues.find(x=>x[0]===slug)?.[1]
});

});

}

return out;
}

function teamName(t){

return t.nameFa||
t.persianName||
t.name||
t.id||
'ثبت نشده';
}

function safeLink(s){

try{

const u=new URL(s);

return ['https:','http:'].includes(u.protocol)
?u.href
:'#';

}catch{

return '#';

}

}

/* =========================================
   اخبار
   این قسمت مستقل از مسابقات است.
   ========================================= */

function renderTicker(){

const el=$('.ticker-track');

if(!el)return;

el.innerHTML=news.length
?news.slice(0,8).map(n=>
`<span>${esc(n.title_fa||n.title||'')}</span>`
).join('')
:'<span>خبر معتبر فوتبال برای نمایش ثبت نشده است</span>';

}

function renderNews(){

const list=$('#newsItems');

const valid=news.filter(n=>
(n.title_fa||n.title)&&
safeLink(n.url||n.link)!=='#'
);

if(!list)return;

if(!valid.length){

list.innerHTML=`
<div class="news-row">
<div class="news-index">—</div>
<div>
<h4>خبر معتبری برای نمایش ثبت نشده است</h4>
<small>داده‌های اخبار</small>
</div>
</div>`;

renderTicker();

return;
}

const n=valid[0];

const h=$('.news-copy h3');
const p=$('.news-copy p');
const meta=$('.news-meta');

if(h){
h.textContent=n.title_fa||n.title;
}

if(p){

p.textContent=
n.summary_fa||
n.description_fa||
n.summary||
n.description||
'خلاصه‌ای برای این خبر ثبت نشده است.';

}

if(meta){

meta.innerHTML=`
<span>${esc(n.source||'اخبار فوتبال')}</span>
<span>•</span>
<span>${esc(n.date||n.pubDate||'')}</span>`;

}

list.innerHTML=valid.slice(1,6).map((x,i)=>`

<a class="news-row"
href="${esc(safeLink(x.url||x.link))}"
target="_blank"
rel="noopener">

<div class="news-index">
${String(i+2).padStart(2,'0')}
</div>

<div>
<h4>${esc(x.title_fa||x.title)}</h4>
<small>
${esc(x.source||'اخبار فوتبال')}
·
${esc(x.date||x.pubDate||'')}
</small>
</div>

</a>

`).join('');

renderTicker();

}

/* =========================================
   جست‌وجوی تیم
   ========================================= */

function findTeam(name,slug){

const q=String(name||'').toLocaleLowerCase();

return teams.find(t=>

(!slug||t.league===slug)&&

[
teamName(t),
t.name,
t.id,
...(t.aliases||[])
]
.filter(Boolean)
.some(x=>
String(x).toLocaleLowerCase()===q
)

)||

teams.find(t=>

[
teamName(t),
t.name,
...(t.aliases||[])
]
.filter(Boolean)
.some(x=>
String(x).toLocaleLowerCase()===q
)

);

}

/* =========================================
   مسابقات باشگاه
   ========================================= */

function teamFixturesMarkup(t){

const keys=[
teamName(t),
t.name,
...(t.aliases||[])
]
.filter(Boolean)
.map(v=>String(v).toLocaleLowerCase());

const related=matches.filter(m=>

[m.home,m.away].some(n=>

keys.some(k=>

n.toLocaleLowerCase()===k||
n.toLocaleLowerCase().includes(k)||
k.includes(n.toLocaleLowerCase())

)

)

);

const recent=related
.filter(m=>m.done)
.sort((a,b)=>
new Date(b.date||0)-new Date(a.date||0)
)
.slice(0,3);

const upcoming=related
.filter(m=>!m.done)
.sort((a,b)=>
new Date(a.date||0)-new Date(b.date||0)
)
.slice(0,2);

const rows=[...recent,...upcoming];

if(!rows.length){

return `
<p>
مسابقات معتبر این باشگاه در داده‌های دریافت‌شده موجود نیست.
</p>`;

}

return `
<div class="event-list">

${rows.map(m=>`

<div class="event">

<div class="event-date">
<b>${esc(faDate(m.date))}</b>
<small>${esc(faTime(m.date))}</small>
</div>

<div>
<h4>
${esc(m.home)}
${esc(m.score)}
${esc(m.away)}
</h4>

<p>
${esc(m.league)}
·
${esc(m.status)}
</p>
</div>

<span class="event-type">
${m.done?'اخیر':m.live?'زنده':'آینده'}
</span>

</div>

`).join('')}

</div>`;

}

/* =========================================
   پروفایل باشگاه
   ========================================= */

function openTeam(t){

if(!t)return;

activeTeam=t;

const box=$('#f99-team-profile');
const content=$('#f99-profile-content');
const title=$('#f99-team-title');

if(!box||!content||!title)return;

title.textContent=teamName(t);

const players=Array.isArray(t.players)
?t.players:[];

const honours=Array.isArray(t.honors)
?t.honors:[];

content.innerHTML=`

<div class="event-list">

<div class="event">
<div class="event-date"><b>لیگ</b></div>
<div>
<h4>
${esc(t.leagueName||
leagues.find(x=>x[0]===t.league)?.[1]||
'ثبت نشده')}
</h4>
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
?'<div class="event-list">'+players.map(p=>`

<div class="event">
<div class="event-date"><b>⚽</b></div>
<div>
<h4>${esc(p.nameFa||p.name||'نام ثبت نشده')}</h4>
<p>${esc(p.positionFa||p.position||'')}</p>
</div>
</div>

`).join('')+'</div>'
:'<p>فهرست بازیکنان این تیم در دیتابیس فعلی موجود نیست؛ این به معنی نداشتن بازیکن نیست.</p>'}

<h4>مسابقات اخیر و آینده</h4>

${teamFixturesMarkup(t)}

`;

box.hidden=false;

box.scrollIntoView({
behavior:'smooth',
block:'start'
});

}

/* =========================================
   تبدیل تاریخ API
   ========================================= */

function parseFixtureDate(x){

const candidates=[
x.timestamp,
x.kickoff_timestamp,
x.start_timestamp,
x.start_at,
x.datetime,
x.date_time,
x.start_date,
x.match_date,
x.date,
x.time?.timestamp,
x.time?.datetime,
x.time?.date_time,
x.time?.utc,
x.time?.datetime_utc
];

for(let value of candidates){

if(value==null||value==='')continue;

if(typeof value==='number'||
/^\d{10,13}$/.test(String(value))){

const n=Number(value);

const d=new Date(
n<1e12?n*1000:n
);

if(!Number.isNaN(d.getTime())){
return d.toISOString();
}

continue;

}

if(typeof value==='object'){

if(value.date&&value.time){
value=`${value.date}T${value.time}`;
}else{
continue;
}

}

const d=new Date(value);

if(!Number.isNaN(d.getTime())){
return d.toISOString();
}

}

return null;

}

/* =========================================
   تبدیل وضعیت مسابقه
   ========================================= */

function getMatchState(x){

const raw=String(
x.status_text||
x.status_display||
x.status_name||
x.status||
x.state||
x.match_status||
''
).toLowerCase();

const live=
x.is_live===true||
x.live===true||
/live|in.?play|inprogress|1st|2nd|half|نیمه|زنده/.test(raw);

const done=
x.done===true||
x.finished===true||
/finished|complete|ended|full.?time|ft\b|پایان|تمام/.test(raw);

return{
live,
done
};

}

/* =========================================
   تبدیل مسابقه به ساختار داخلی
   ========================================= */

function normalizeFixture(x,slug){

const home=
x.home_team||
x.homeTeam||
x.home||
x.localteam||
x.teams?.home||
{};

const away=
x.away_team||
x.awayTeam||
x.away||
x.visitorteam||
x.teams?.away||
{};

const name=v=>{

if(typeof v==='string')return v;

return v?.name||
v?.display_name||
v?.short_name||
v?.shortName||
'';

};

const homeName=name(home);
const awayName=name(away);

if(!homeName||!awayName)return null;

const state=getMatchState(x);

const scores=x.scores||
x.score||
{};

const hs=
x.home_score??
x.homeScore??
home?.score??
scores.home_score??
scores.home??
null;

const as=
x.away_score??
x.awayScore??
away?.score??
scores.away_score??
scores.away??
null;

const date=parseFixtureDate(x);

const detailId=
x.id??
x.match_id??
x.fixture_id??
x.event_id??
x.event?.id??
x.match?.id??
null;

const detailSlug=
x.slug||
x.match_slug||
x.event_slug||
x.match?.slug||
x.event?.slug||
(typeof x.url==='string'
?x.url.split('/').filter(Boolean).pop()
:null);

return{

id:detailId==null?'':String(detailId),

detailSlug:detailSlug
?String(detailSlug)
:'',

home:homeName,
away:awayName,

homeSlug:
home?.slug||
x.home_slug||
x.home_team_slug||
x.match?.home?.slug||
'',

awaySlug:
away?.slug||
x.away_slug||
x.away_team_slug||
x.match?.away?.slug||
'',

homeLogo:
typeof home==='object'
?(home.logo||home.image||home.badge||'')
:'',

awayLogo:
typeof away==='object'
?(away.logo||away.image||away.badge||'')
:'',

date,

slug,

league:
leagues.find(l=>l[0]===slug)?.[1]||
x.competition?.name||
x.league?.name||
x.competition||
slug,

live:state.live,
done:state.done,

score:
hs!=null&&as!=null
?`${hs} - ${as}`
:'— : —',

status:
state.live
?'زنده'
:state.done
?'پایان‌یافته'
:'شروع‌نشده'

};

}

/* =========================================
   استخراج آرایه مسابقات از پاسخ API
   ========================================= */

function extractFixtures(payload){

if(Array.isArray(payload))return payload;

const candidates=[
payload?.fixtures,
payload?.matches,
payload?.data,
payload?.results,
payload?.events,
payload?.data?.fixtures,
payload?.data?.matches,
payload?.data?.results,
payload?.result?.fixtures,
payload?.result?.matches
];

for(const item of candidates){

if(Array.isArray(item))return item;

}

return [];

}

/* =========================================
   دریافت مسابقات از SportScore
   ========================================= */

async function fetchFixtures(slug,date){

const candidates=
apiLeagueSlugs[slug]||[slug];

let collected=[];

for(const competition of candidates){

try{

const u=new URL(
'https://sportscore.com/api/v1/fixtures/'
);

u.search=new URLSearchParams({

sport:'football',
date,
competition,
limit:'100'

});

const payload=await json(u.href);

const rows=extractFixtures(payload);

const normalized=rows
.map(x=>normalizeFixture(x,slug))
.filter(Boolean);

if(normalized.length){

collected.push(...normalized);

}

}catch(error){

console.warn(
'[Football 99] خطا در دریافت رقابت:',
slug,
competition,
date,
error
);

}

}

/*
  مسابقات با شناسه‌های متفاوت حذف نمی‌شوند.
  حذف تکراری‌ها در loadMatches انجام می‌شود.
*/

return collected;

}

/* =========================================
   نمایش مسابقات
   ========================================= */

function renderScores(){

const el=$('#scoreGrid');

if(!el)return;

let list=matches.filter(m=>{

const today=new Date().toDateString();

const matchDate=m.date
?new Date(m.date).toDateString()
:'';

const statusMatch=

filter==='all'||

(filter==='live'&&m.live)||

(filter==='upcoming'&&!m.live&&!m.done)||

(filter==='past'&&m.done)||

(filter==='today'&&matchDate===today)||

(filter==='iran'&&m.slug==='iran-pro-league');

const leagueMatch=
leagueFilter==='all'||
m.slug===leagueFilter;

return statusMatch&&leagueMatch;

});

/*
  نمایش اولیه حداکثر پنج مسابقه از لیگ‌های مختلف.
  با دکمه نمایش همه، تمام مسابقات نمایش داده می‌شوند.
*/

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

<article
class="score-card f99-match-card"
role="button"
tabindex="0"

data-match-id="${esc(m.id)}"
data-match-slug="${esc(m.detailSlug||'')}"
data-home-slug="${esc(m.homeSlug||'')}"
data-away-slug="${esc(m.awaySlug||'')}"

data-kind="${
m.live?'live':
m.done?'finished':
'upcoming'
}"

aria-label="
جزئیات مسابقه
${esc(m.home)}
و
${esc(m.away)}
">

<div class="score-meta">

<span>${esc(m.league)}</span>

<span class="${m.live?'live':''}">

${m.live
?'● زنده'
:esc(faDate(m.date)+' '+faTime(m.date))}

</span>

</div>

<div class="teams">

<div class="team home-team">
${esc(m.home)}
</div>

<div class="score ${
m.score.includes('—')?'pending':''
}">
${esc(m.score)}
</div>

<div class="team away-team">
${esc(m.away)}
</div>

</div>

<div class="score-foot">
${esc(m.status)}
· مشاهده جزئیات مسابقه
</div>

</article>

`).join('')

:`

<div class="score-card">

<div class="score-meta">
<span>مرکز مسابقات</span>
<span>اطلاعات مسابقات</span>
</div>

<div class="teams">
<div class="team">مسابقه‌ای</div>
<div class="score pending">— : —</div>
<div class="team">ثبت نشده</div>
</div>

<div class="score-foot">
در بازه دریافت‌شده مسابقه‌ای پیدا نشد.
</div>

</div>

`;

}

/* =========================================
   جزئیات مسابقه
   ========================================= */

function installMatchDetailLayer(){

if($('#f99-match-detail-style'))return;

const style=document.createElement('style');

style.id='f99-match-detail-style';

style.textContent=`

.f99-match-card{
cursor:pointer;
position:relative;
}

.f99-match-card:focus-visible{
outline:2px solid #65a9ff;
outline-offset:3px;
}

.f99-match-card:after{
content:'جزئیات بازی ←';
display:block;
text-align:center;
margin-top:8px;
font-size:10px;
color:#8fc2ff;
}

#f99-match-modal{
position:fixed;
inset:0;
z-index:9999;
background:rgba(2,10,22,.82);
backdrop-filter:blur(8px);
display:none;
align-items:flex-start;
justify-content:center;
padding:5vh 14px;
overflow:auto;
}

#f99-match-modal.open{
display:flex;
}

.f99-match-dialog{
width:min(760px,100%);
background:linear-gradient(145deg,#263d56,#14283d);
color:#f5f8ff;
border:1px solid rgba(165,200,240,.25);
border-radius:20px;
padding:18px;
box-shadow:0 25px 80px rgba(0,0,0,.45);
margin:auto;
}

.f99-match-dialog-head{
display:flex;
justify-content:space-between;
align-items:center;
gap:12px;
margin-bottom:16px;
}

.f99-match-dialog-head h3{
margin:0;
font-size:17px;
}

.f99-match-close{
border:1px solid rgba(255,255,255,.2);
background:#29445f;
color:#fff;
border-radius:9px;
padding:7px 12px;
cursor:pointer;
}

.f99-match-summary{
display:grid;
grid-template-columns:1fr auto 1fr;
gap:12px;
align-items:center;
text-align:center;
padding:16px 8px;
background:rgba(255,255,255,.045);
border-radius:14px;
}

.f99-match-summary strong{
font-size:14px;
line-height:1.8;
}

.f99-match-summary .f99-big-score{
font-size:25px;
font-weight:900;
white-space:nowrap;
}

.f99-match-state{
text-align:center;
color:#a9c8ef;
font-size:11px;
margin:12px 0 18px;
}

.f99-match-block{
margin-top:16px;
}

.f99-match-block h4{
font-size:13px;
margin:0 0 9px;
color:#9dcaff;
}

.f99-match-row{
display:flex;
justify-content:space-between;
gap:12px;
padding:9px 10px;
border:1px solid rgba(180,205,235,.14);
border-radius:9px;
margin:6px 0;
font-size:11px;
line-height:1.8;
}

.f99-match-muted{
font-size:11px;
color:#b5c5d8;
line-height:2;
}

.f99-match-stats{
display:grid;
gap:8px;
}

.f99-match-stat{
display:grid;
grid-template-columns:42px 1fr 42px;
gap:8px;
align-items:center;
font-size:10px;
text-align:center;
}

.f99-match-stat-label{
grid-column:1/-1;
color:#b9c9dc;
text-align:center;
}

.f99-match-stat-track{
height:6px;
background:#40566e;
border-radius:8px;
overflow:hidden;
display:flex;
direction:ltr;
}

.f99-match-stat-track span:first-child{
background:#5b9fff;
}

.f99-match-stat-track span:last-child{
background:#54d5c1;
}

@media(max-width:520px){

.f99-match-dialog{
padding:13px;
}

.f99-match-summary strong{
font-size:11px;
}

.f99-match-summary .f99-big-score{
font-size:20px;
}

}

`;

document.head.appendChild(style);

const modal=document.createElement('div');

modal.id='f99-match-modal';

modal.innerHTML=`

<div class="f99-match-dialog"
role="dialog"
aria-modal="true"
aria-labelledby="f99-match-title">

<div class="f99-match-dialog-head">

<h3 id="f99-match-title">
جزئیات مسابقه
</h3>

<button
type="button"
class="f99-match-close"
id="f99-match-close">

بستن ✕

</button>

</div>

<div
id="f99-match-content"
class="f99-match-muted">

در حال دریافت اطلاعات مسابقه…

</div>

</div>

`;

document.body.appendChild(modal);

modal.addEventListener('click',e=>{

if(e.target===modal){
closeMatchDetails();
}

});

$('#f99-match-close')?.addEventListener(
'click',
closeMatchDetails
);

document.addEventListener('keydown',e=>{

if(e.key==='Escape'){
closeMatchDetails();
}

});

}

function closeMatchDetails(){

$('#f99-match-modal')?.classList.remove('open');

}

function incidentMarkup(items){

if(!Array.isArray(items)||!items.length){

return `
<p class="f99-match-muted">
رویدادی برای این مسابقه ثبت نشده است.
</p>`;

}

return items
.slice()
.sort((a,b)=>
(Number(a.time)||0)-(Number(b.time)||0)
)
.map(x=>{

const minute=x.time!=null
?`${esc(x.time)}′`
:'—';

const kind=String(x.type||'رویداد');

let detail=x.player||'';

if(x.is_sub){

detail=
`${x.player_in||'—'} ← ${x.player_out||'—'}`;

}

if(x.is_goal&&x.player){

detail=`⚽ ${x.player}`;

}

if(x.is_card&&x.player){

detail=`${kind} · ${x.player}`;

}

return `

<div class="f99-match-row">
<span>${minute}</span>
<span>${esc(kind)}</span>
<span>${esc(detail||'—')}</span>
</div>

`;

}).join('');

}

function statsMarkup(items){

if(!Array.isArray(items)||!items.length){

return `
<p class="f99-match-muted">
آمار مسابقه در دسترس نیست.
</p>`;

}

return `

<div class="f99-match-stats">

${items.map(x=>{

const h=Number(x.home);
const a=Number(x.away);

const total=
Number.isFinite(h)&&
Number.isFinite(a)&&
h+a>0
?h+a
:0;

const hp=total
?Math.max(0,Math.min(100,h/total*100))
:0;

const ap=total?100-hp:0;

return `

<div class="f99-match-stat">

<b>
${esc(x.home??'—')}
${esc(x.suffix||'')}
</b>

<div class="f99-match-stat-label">
${esc(x.label||'آمار')}
</div>

<b>
${esc(x.away??'—')}
${esc(x.suffix||'')}
</b>

<div class="f99-match-stat-track">
<span style="width:${hp}%"></span>
<span style="width:${ap}%"></span>
</div>

</div>

`;

}).join('')}

</div>

`;

}

function lineupMarkup(lineups,side){

const xi=lineups?.[`${side}_xi`];
const subs=lineups?.[`${side}_subs`];

const rows=arr=>

Array.isArray(arr)
?arr.map(p=>`

<div class="f99-match-row">
<span>${esc(p.number??'')}</span>
<span>${esc(p.name||p.player_name||'نام ثبت نشده')}</span>
<span>${esc(p.position||p.position_name||'')}</span>
</div>

`).join('')
:'';

return `

${Array.isArray(xi)&&xi.length
?`
<h5>
ترکیب اصلی ·
${esc(lineups[`${side}_formation`]||'')}
</h5>
${rows(xi)}
`
:''}

${Array.isArray(subs)&&subs.length
?`
<h5>ذخیره‌ها</h5>
${rows(subs)}
`
:''}

`;

}

function pickMatchObject(payload){

const candidates=[

payload?.match,
payload?.data?.match,
payload?.data,
payload?.event,
payload?.data?.event,
payload?.result,
payload?.fixture,
payload?.data?.fixture

];

for(const item of candidates){

if(
item&&
typeof item==='object'&&
!Array.isArray(item)&&
(
item.home||
item.away||
item.home_team||
item.away_team||
item.home_score!=null||
item.score||
item.teams
)
){

return item;

}

}

return null;

}

function matchTeamName(value,fallback){

if(typeof value==='string')return value;

return value?.name||
value?.display_name||
value?.short_name||
fallback;

}

function matchDetailCandidates(card){

const id=card.dataset.matchId||'';
const slug=card.dataset.matchSlug||'';

const homeSlug=card.dataset.homeSlug||'';
const awaySlug=card.dataset.awaySlug||'';

const generated=
homeSlug&&awaySlug
?`${homeSlug}-vs-${awaySlug}`
:'';

const out=[];

if(slug){
out.push({slug});
}

if(id&&!/^\d+$/.test(id)){
out.push({id});
}

if(generated&&generated!==slug){
out.push({slug:generated});
}

if(id&&/^\d+$/.test(id)){
out.push({id});
}

return [
...new Map(
out.map(x=>[JSON.stringify(x),x])
).values()
];

}

async function openMatchDetails(card){

installMatchDetailLayer();

const modal=$('#f99-match-modal');
const content=$('#f99-match-content');

if(!modal||!content||!card)return;

modal.classList.add('open');

content.innerHTML=`
<p class="f99-match-muted">
در حال دریافت جزئیات مسابقه…
</p>`;

try{

const candidates=matchDetailCandidates(card);

if(!candidates.length){

throw new Error(
'شناسه یا نشانی اختصاصی مسابقه در داده فهرست وجود ندارد.'
);

}

let payload=null;
let m=null;
let lastError=null;

for(const key of candidates){

try{

const u=new URL(
'https://sportscore.com/api/widget/match/'
);

u.search=new URLSearchParams({
sport:'football',
...key
});

const result=await json(u.href);

const found=pickMatchObject(result);

if(found){

payload=result;
m=found;

break;

}

lastError=new Error(
'ساختار پاسخ جزئیات مسابقه شناخته نشد.'
);

}catch(err){

lastError=err;

}

}

if(!m){

throw lastError||
new Error('جزئیات مسابقه پیدا نشد.');

}

const home=matchTeamName(
m.home||m.home_team||m.teams?.home,
card.querySelector('.home-team')?.textContent||
'تیم میزبان'
);

const away=matchTeamName(
m.away||m.away_team||m.teams?.away,
card.querySelector('.away-team')?.textContent||
'تیم مهمان'
);

const scores=m.scores||m.score||{};

const homeScore=
m.home_score??
m.homeScore??
scores.home_score??
scores.home??
'—';

const awayScore=
m.away_score??
m.awayScore??
scores.away_score??
scores.away??
'—';

const htHome=
m.home_ht_score??
scores.home_ht_score??
scores.ht_home??
null;

const htAway=
m.away_ht_score??
scores.away_ht_score??
scores.ht_away??
null;

const ht=
htHome!=null&&htAway!=null
?`${htHome} - ${htAway}`
:'ثبت نشده';

const status=
m.status_text||
m.status_name||
m.status||
m.state||
'وضعیت ثبت نشده';

const minute=
m.live_minute??
m.minute??
m.time?.minute;

const clock=
minute!=null
?` · دقیقه ${esc(minute)}`
:'';

const comp=
typeof m.competition==='string'
?m.competition
:(m.competition?.name||m.league?.name||'رقابت ثبت نشده');

const venue=
typeof m.venue==='string'
?m.venue
:(m.venue?.name||m.stadium?.name||'ثبت نشده');

const incidents=
m.incidents||
m.timeline||
m.events||
m.match_events;

const stats=
m.stats||
m.statistics||
m.match_statistics;

const lineups=
m.lineups||
m.lineup||
m.teams_lineups;

content.innerHTML=`

<div class="f99-match-summary">

<strong>${esc(home)}</strong>

<div class="f99-big-score">
${esc(homeScore)} - ${esc(awayScore)}
</div>

<strong>${esc(away)}</strong>

</div>

<div class="f99-match-state">
${esc(comp)}
·
${esc(status)}
${clock}
</div>

<div class="f99-match-row">
<span>نتیجه نیمه اول</span>
<b>${esc(ht)}</b>
</div>

<div class="f99-match-row">
<span>ورزشگاه</span>
<b>${esc(venue)}</b>
</div>

<section class="f99-match-block">
<h4>اتفاقات مسابقه</h4>
${incidentMarkup(incidents)}
</section>

<section class="f99-match-block">
<h4>آمار مسابقه</h4>
${statsMarkup(stats)}
</section>

<section class="f99-match-block">
<h4>ترکیب و بازیکنان</h4>

${lineups
?`
${lineupMarkup(lineups,'home')}
${lineupMarkup(lineups,'away')}
`
:'<p class="f99-match-muted">ترکیب بازیکنان هنوز ثبت نشده است.</p>'}

</section>

<p class="f99-match-muted">
آخرین به‌روزرسانی منبع:
${esc(payload?.updated||'ثبت نشده')}
</p>

<p class="f99-match-muted">

<a
href="https://sportscore.com/"
target="_blank"
rel="dofollow noopener"
style="color:#9dcaff">

Powered by SportScore

</a>

</p>

`;

}catch(err){

console.error(
'[Football 99] جزئیات مسابقه دریافت نشد:',
err
);

content.innerHTML=`

<p class="f99-match-muted">
جزئیات این مسابقه فعلاً از منبع دریافت نشد.
</p>

`;

}

}

function setupMatchDetails(){

installMatchDetailLayer();

document.addEventListener('click',e=>{

const card=e.target.closest('.f99-match-card');

if(card){
openMatchDetails(card);
}

});

document.addEventListener('keydown',e=>{

const card=e.target.closest?.('.f99-match-card');

if(
card&&
(e.key==='Enter'||e.key===' ')
){

e.preventDefault();

openMatchDetails(card);

}

});

}

/* =========================================
   رویدادهای پیش رو
   ========================================= */

function renderEvents(){

const box=$('.event-list');

if(!box)return;

const upcoming=matches
.filter(m=>!m.done)
.sort((a,b)=>
new Date(a.date||0)-new Date(b.date||0)
)
.slice(0,3);

box.innerHTML=upcoming.length

?upcoming.map(m=>`

<div class="event">

<div class="event-date">
<b>${esc(faDate(m.date))}</b>
<small>${esc(faTime(m.date))}</small>
</div>

<div>
<h4>
${esc(m.home)}
—
${esc(m.away)}
</h4>
<p>${esc(m.league)}</p>
</div>

<span class="event-type">
${m.live?'زنده':'مسابقه'}
</span>

</div>

`).join('')

:`

<div class="event">

<div class="event-date">
<b>—</b>
<small>تاریخ</small>
</div>

<div>
<h4>رویداد معتبر ثبت نشده است</h4>
<p>پس از دریافت برنامه مسابقات نمایش داده می‌شود.</p>
</div>

<span class="event-type">—</span>

</div>

`;

}

/* =========================================
   حذف تکراری‌های مسابقات
   ========================================= */

function deduplicateMatches(all){

const unique=new Map();

for(const m of all){

/*
  نکته مهم:
  شناسه خالی نباید کلید مشترک همه مسابقات شود.
*/

const key=m.id

?`${m.slug}:id:${m.id}`

:[
m.slug,
m.date||'',
m.home||'',
m.away||''
].join('|');

if(!unique.has(key)){

unique.set(key,m);

}

}

return [...unique.values()];

}

/* =========================================
   دریافت کامل مسابقات
   ========================================= */

async function loadMatches(){

console.info(
'[Football 99] شروع دریافت مسابقات'
);

const today=new Date();

const dates=[];

for(let i=-1;i<=5;i++){

const d=new Date(today);

d.setDate(d.getDate()+i);

const y=d.getFullYear();

const month=String(
d.getMonth()+1
).padStart(2,'0');

const day=String(
d.getDate()
).padStart(2,'0');

dates.push(
`${y}-${month}-${day}`
);

}

const jobs=[];

for(const league of leagues){

for(const date of dates){

jobs.push({
slug:league[0],
date
});

}

}

let all=[];

let failedRequests=0;

for(let i=0;i<jobs.length;i+=6){

const batch=jobs.slice(i,i+6);

const results=await Promise.allSettled(

batch.map(job=>
fetchFixtures(job.slug,job.date)
)

);

results.forEach((result,index)=>{

if(result.status==='fulfilled'){

all.push(...result.value);

}else{

failedRequests++;

const job=batch[index];

console.error(
'[Football 99] دریافت ناموفق:',
job.slug,
job.date,
result.reason
);

}

});

}

matches=deduplicateMatches(all)
.sort((a,b)=>{

const da=a.date
?new Date(a.date).getTime()
:Infinity;

const db=b.date
?new Date(b.date).getTime()
:Infinity;

return da-db;

});

console.info(
'[Football 99] تعداد مسابقات دریافت‌شده:',
matches.length
);

console.info(
'[Football 99] درخواست‌های ناموفق:',
failedRequests,
'از',
jobs.length
);

renderScores();

renderEvents();

if(
activeTeam&&
!$('#f99-team-profile')?.hidden
){

openTeam(activeTeam);

}

const note=$('.scores-wrap>div:last-child');

if(note){

note.textContent=matches.length

?`${matches.length} مسابقه از ${leagues.length} رقابت دریافت شد.`

:'اطلاعات مسابقات در دسترس نیست؛ اتصال منبع مسابقات بررسی شود.';

}

}

/* =========================================
   جدول لیگ‌ها
   ========================================= */

function getStandingGroups(payload){

if(Array.isArray(payload)){

return[
{
name:'',
teams:payload
}
];

}

if(Array.isArray(payload.regions)){

return payload.regions.map(region=>({

name:region.name||'',

teams:Array.isArray(region.teams)
?region.teams
:[]

}));

}

const rows=
payload.teams||
payload.rows||
payload.standings||
[];

return[
{
name:'',
teams:rows
}
];

}

function renderStandings(
slug=activeLeagueSlug
){

const table=$('.standings');

const body=$('.standings tbody');

if(!table||!body)return;

activeLeagueSlug=slug;

const league=leagues.find(x=>x[0]===slug);

const panel=table.closest('.panel');

const heading=
panel?.querySelector('.panel-head h3');

if(heading){

heading.textContent=league
?`جدول ${league[1]}`
:'جدول مسابقات';

}

body.innerHTML=`

<tr>
<td colspan="5">
در حال دریافت جدول کامل لیگ...
</td>
</tr>

`;

json('./data/standings/'+slug+'.json')

.then(payload=>{

const groups=getStandingGroups(payload);

if(!groups.some(g=>g.teams.length)){

body.innerHTML=`

<tr>
<td colspan="5">
جدول این رقابت در دیتابیس خالی است.
</td>
</tr>

`;

return;

}

let html='';

groups.forEach(group=>{

if(group.name){

html+=`

<tr class="f99-region-row">
<td colspan="5">
${esc(group.name)}
</td>
</tr>

`;

}

html+=group.teams.map((r,i)=>{

const teamObject=
typeof r.team==='object'
?r.team
:null;

const team=teamObject

?(teamObject.name||
teamObject.display_name||
'ثبت نشده')

:r.team||
r.name||
'ثبت نشده';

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
onerror="
this.style.display='none';
this.parentElement.textContent='⚽';
">

`

:'⚽';

return `

<tr>

<td>
${esc(r.pos??r.position??r.rank??i+1)}
</td>

<td>

<div class="club">

<span class="mini-crest">
${crest}
</span>

<button
type="button"
class="f99-team-open"

data-team-id="${esc(t?.id||'')}"

data-team-name="${esc(team)}">

${esc(t?teamName(t):team)}

</button>

</div>

</td>

<td>
${esc(r.p??r.played??r.matches??'—')}
</td>

<td>
${esc(r.gd??r.goal_difference??'—')}
</td>

<td class="pts">
${esc(r.pts??r.points??'—')}
</td>

</tr>

`;

}).join('');

});

body.innerHTML=html;

})

.catch(error=>{

console.error(
'Standings error:',
error
);

body.innerHTML=`

<tr>
<td colspan="5">
دریافت جدول ناموفق بود. فایل داده را بررسی کن.
</td>
</tr>

`;

});

}

/* =========================================
   جست‌وجو
   ========================================= */

function setupSearch(){

const overlay=$('#searchOverlay');

const input=$('#searchInput');

$('#openSearch')?.addEventListener('click',()=>{

overlay?.classList.add('open');

setTimeout(
()=>input?.focus(),
60
);

});

$('#closeSearch')?.addEventListener('click',()=>{

overlay?.classList.remove('open');

});

overlay?.addEventListener('click',e=>{

if(e.target===overlay){

overlay.classList.remove('open');

}

});

document.addEventListener('keydown',e=>{

if(e.key==='Escape'){

overlay?.classList.remove('open');

}

});

input?.addEventListener('input',()=>{

const q=input.value
.trim()
.toLocaleLowerCase();

const hint=$('.search-hint');

if(!hint)return;

if(!q){

hint.textContent=
'جست‌وجو در تیم‌ها و بازیکنان دیتابیس محلی';

return;

}

const t=teams.find(x=>

[
teamName(x),
x.name,
x.id,
...(x.aliases||[])
]
.some(v=>
String(v||'').toLocaleLowerCase().includes(q)
)

);

const p=teams.flatMap(x=>

(x.players||[]).map(y=>({

player:y,
team:x

}))

).find(x=>

[
x.player.name,
x.player.nameFa
].some(v=>
String(v||'').toLocaleLowerCase().includes(q)
)

);

if(t){

hint.innerHTML=`

باشگاه:

<button
type="button"
id="searchTeamResult">

${esc(teamName(t))}

</button>

`;

$('#searchTeamResult')?.addEventListener(
'click',
()=>{

overlay?.classList.remove('open');

openTeam(t);

}
);

}else if(p){

hint.innerHTML=`

بازیکن:

<button
type="button"
id="searchPlayerResult">

${esc(p.player.nameFa||p.player.name)}
·
${esc(teamName(p.team))}

</button>

`;

$('#searchPlayerResult')?.addEventListener(
'click',
()=>{

overlay?.classList.remove('open');

openTeam(p.team);

}
);

}else{

hint.textContent=
'نتیجه‌ای در دیتابیس محلی پیدا نشد.';

}

});

}

/* =========================================
   کارت‌های لیگ
   ========================================= */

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

/* =========================================
   فیلتر مسابقات
   ========================================= */

function setupFilters(){

const showAll=$('#showAllMatches');

showAll?.addEventListener('click',e=>{

e.preventDefault();

allMatchesExpanded=true;

showAll.setAttribute(
'aria-expanded',
'true'
);

showAll.hidden=true;

const leagueFilters=
$('.score-league-filters');

const statusFilters=
$('.score-status-filters');

if(leagueFilters){
leagueFilters.hidden=false;
}

if(statusFilters){
statusFilters.hidden=false;
}

filter='all';

leagueFilter='all';

$$('.filter[data-filter]').forEach(x=>{

x.classList.toggle(
'active',
x.dataset.filter==='all'
);

});

$$('.filter[data-league-filter]').forEach(x=>{

x.classList.toggle(
'active',
x.dataset.leagueFilter==='all'
);

});

renderScores();

});

$$('.filter[data-filter]').forEach(b=>{

b.addEventListener('click',()=>{

filter=b.dataset.filter;

$$('.filter[data-filter]').forEach(x=>{

x.classList.toggle(
'active',
x===b
);

});

renderScores();

});

});

$$('.filter[data-league-filter]').forEach(b=>{

b.addEventListener('click',()=>{

leagueFilter=b.dataset.leagueFilter;

$$('.filter[data-league-filter]').forEach(x=>{

x.classList.toggle(
'active',
x===b
);

});

renderScores();

});

});

}

/* =========================================
   باز کردن پروفایل با کلیک روی نام تیم
   ========================================= */

document.addEventListener('click',e=>{

const b=e.target.closest('.f99-team-open');

if(!b)return;

const t=teams.find(x=>
x.id===b.dataset.teamId
)||
findTeam(b.dataset.teamName);

openTeam(t);

});

/* =========================================
   بستن پروفایل
   ========================================= */

document.addEventListener('click',e=>{

if(e.target.closest('#f99-profile-close')){

const box=$('#f99-team-profile');

if(box){
box.hidden=true;
}

}

});

/* =========================================
   راه‌اندازی
   ========================================= */

async function init(){

console.info(
'[Football 99] راه‌اندازی سایت'
);

setupSearch();

setupLeagueCards();

setupFilters();

setupMatchDetails();

/* تیم‌ها */

try{

teams=allTeams(
await json('./data/teams.json')
);

console.info(
'[Football 99] تعداد تیم‌ها:',
teams.length
);

}catch(error){

console.error(
'[Football 99] خطای دیتابیس تیم‌ها:',
error
);

}

/* اخبار */

try{

const p=await json('./data/news.json');

news=Array.isArray(p)
?p
:p.news||p.items||[];

news=news.filter(n=>{

const source=String(
n?.source||''
).trim();

return n&&
(n.title_fa||n.title)&&
(!source||[
'فوتبالی',
'فوتبال ۱۱',
'سرپوش'
].some(x=>
source===x||
source.startsWith(x+' ')
));

});

renderNews();

}catch(error){

console.info(
'[Football 99] فایل اخبار در دسترس نیست:',
error
);

renderNews();

}

/* مسابقات */

try{

await loadMatches();

}catch(error){

console.error(
'[Football 99] خطای دریافت مسابقات:',
error
);

renderScores();

renderEvents();

}

/* جدول */

renderStandings('iran-pro-league');

/* به‌روزرسانی خودکار هر ۱۵ دقیقه */

setInterval(()=>{

loadMatches().catch(error=>{

console.error(
'[Football 99] به‌روزرسانی مسابقات ناموفق بود:',
error
);

});

},15*60*1000);

}

/* =========================================
   اجرای اولیه
   ========================================= */

if(document.readyState==='loading'){

document.addEventListener(
'DOMContentLoaded',
init
);

}else{

init();

}

})();
