/* Football 99 - Team profiles */
(() => {
  "use strict";
  const API = "https://site.api.espn.com/apis/site/v2/sports/soccer";
  const LEAGUES = {
    "english-premier-league":"eng.1",
    "spanish-la-liga":"esp.1",
    "bundesliga":"ger.1",
    "italian-serie-a":"ita.1",
    "french-ligue-1":"fra.1",
    "uefa-champions-league":"uefa.champions"
  };
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const norm = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g,"and").replace(/[^a-z0-9]/g,"");
  const fa = {
    arsenal:"آرسنال", afcbournemouth:"بورنموث", astonvilla:"استون ویلا", brentford:"برنتفورد", brightonhovealbion:"برایتون", chelsea:"چلسی", crystalpalace:"کریستال پالاس", everton:"اورتون", fulham:"فولام", leedsunited:"لیدز یونایتد", liverpool:"لیورپول", manchestercity:"منچسترسیتی", manchesterunited:"منچستریونایتد", newcastleunited:"نیوکاسل", nottinghamforest:"ناتینگهام فارست", sunderland:"ساندرلند", tottenhamhotspur:"تاتنهام",
    realmadrid:"رئال مادرید", fcbarcelona:"بارسلونا", barcelona:"بارسلونا", atleticomadrid:"اتلتیکو مادرید", athleticclub:"اتلتیک بیلبائو", realsociedad:"رئال سوسیداد", villarreal:"ویارئال", realbetis:"رئال بتیس", sevillafc:"سویا", valenciacf:"والنسیا",
    fcbayernmunich:"بایرن مونیخ", bayernmunich:"بایرن مونیخ", borussiadortmund:"بروسیا دورتموند", bayer04leverkusen:"بایر لورکوزن", rbleipzig:"لایپزیگ", eintrachtfrankfurt:"آینتراخت فرانکفورت", vfbstuttgart:"اشتوتگارت",
    inter:"اینتر", intermilan:"اینتر", acmilan:"آ.ث. میلان", juventus:"یوونتوس", napoli:"ناپولی", asroma:"رم", roma:"رم", lazio:"لاتزیو", atalanta:"آتالانتا", fiorentina:"فیورنتینا",
    parissaintgermain:"پاری سن ژرمن", psg:"پاری سن ژرمن", olympiquemarseille:"مارسی", marseille:"مارسی", monaco:"موناکو", lyon:"لیون", lille:"لیل", nice:"نیس", lens:"لانس",
    sepahan:"سپاهان", persepolis:"پرسپولیس", esteghlal:"استقلال", tractor:"تراکتور", foolad:"فولاد", zobahan:"ذوب‌آهن"
  };
  const faName = name => fa[norm(name)] || name || "نامشخص";

  function addStyles(){
    if($("f99-profile-style")) return;
    const s=document.createElement("style"); s.id="f99-profile-style";
    s.textContent=`#f99-team-profile{margin-top:18px;padding:16px;border:1px solid #294463;border-radius:16px;background:#10233d;color:#f4f8ff}#f99-team-profile h2,#f99-team-profile h3{color:#f4f8ff}.f99-prof-head{display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:16px;border-radius:13px;background:linear-gradient(135deg,#073b78,#1265a8)}.f99-prof-head img{width:76px;height:76px;object-fit:contain;background:#fff;border-radius:50%;padding:7px}.f99-prof-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;margin:12px 0}.f99-prof-box,.f99-prof-player{padding:11px;border:1px solid #294463;border-radius:10px;background:#142c4b;margin:7px 0}.f99-prof-muted{color:#a9bad0;font-size:13px}.f99-prof-players{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:8px}.f99-prof-error{padding:12px;border:1px solid #805050;background:#3a2020;border-radius:10px;color:#ffe0e0}`;
    document.head.appendChild(s);
  }
  async function getJson(url){
    const response=await fetch(url,{cache:"no-store"});
    if(!response.ok) throw new Error(`HTTP ${response.status}: ${url}`);
    return response.json();
  }
  function unwrapTeams(data){
    const leagues=(data.sports||[]).flatMap(s=>s.leagues||[]);
    const entries=leagues.flatMap(l=>l.teams||[]);
    return (entries.length?entries:(data.teams||[])).map(x=>x.team||x).filter(Boolean);
  }
  async function findTeam(league,name){
    const data=await getJson(`${API}/${league}/teams`);
    const teams=unwrapTeams(data), wanted=norm(name);
    let team=teams.find(t=>[t.displayName,t.name,t.shortDisplayName,t.nickname,t.location].some(v=>norm(v)===wanted));
    if(!team) team=teams.find(t=>[t.displayName,t.name,t.shortDisplayName,t.nickname,t.location].some(v=>{const n=norm(v);return n.length>3&&wanted.length>3&&(n.includes(wanted)||wanted.includes(n));}));
    return team||null;
  }
  function playersFrom(data){
    const found=new Map();
    const visit=x=>{
      if(!x||typeof x!=="object") return;
      if(Array.isArray(x)){x.forEach(visit);return;}
      const p=x.athlete||x;
      if(p.id&&(p.fullName||p.displayName||p.name||p.firstName)) found.set(String(p.id),p);
      Object.values(x).forEach(v=>{if(v&&typeof v==="object")visit(v);});
    };
    visit(data.athletes||data.roster||data.items||data);
    return [...found.values()].filter(p=>{const dob=p.dateOfBirth||p.birthDate;if(!dob)return false;const age=(Date.now()-Date.parse(dob))/31557600000;return Number.isFinite(age)&&age>=18;});
  }
  function eventsFrom(data){return Array.isArray(data.events)?data.events:(Array.isArray(data.schedule)?data.schedule:[]);}
  function eventHtml(e){
    const c=e.competitions?.[0]||e, sides=c.competitors||[];
    const h=sides.find(x=>x.homeAway==="home")||sides[0], a=sides.find(x=>x.homeAway==="away")||sides[1];
    const hn=h?.team?.displayName||h?.team?.name||"میزبان", an=a?.team?.displayName||a?.team?.name||"مهمان";
    const score=h?.score!=null&&a?.score!=null?`${esc(h.score)} - ${esc(a.score)}`:"—";
    const date=e.date?new Date(e.date).toLocaleString("fa-IR",{dateStyle:"medium",timeStyle:"short"}):"زمان نامشخص";
    return `<div class="f99-prof-box"><strong>${esc(faName(hn))} ${score} ${esc(faName(an))}</strong><div class="f99-prof-muted">${esc(date)}</div></div>`;
  }
  async function openProfile(name,slug){
    const panel=$("f99-team-profile"), out=$("f99-profile-content");
    if(!panel||!out)return;
    panel.classList.remove("hidden");
    out.innerHTML=`<p class="f99-prof-muted">در حال دریافت اطلاعات ${esc(faName(name))}…</p>`;
    panel.scrollIntoView({behavior:"smooth",block:"start"});
    const league=LEAGUES[slug];
    if(!league){out.innerHTML=`<div class="f99-prof-error">برای این لیگ منبع دادهٔ متصل‌شده نداریم. اطلاعات لیگ برتر ایران در ESPN ارائه نمی‌شود.</div>`;return;}
    try{
      const team=await findTeam(league,name);
      if(!team){out.innerHTML=`<div class="f99-prof-error">تیم «${esc(name)}» در فهرست این لیگ پیدا نشد. نام تیم در جدول با نام ثبت‌شده در ESPN مطابقت ندارد.</div>`;return;}
      const base=`${API}/${league}/teams/${encodeURIComponent(team.id)}`;
      const [roster,schedule,details]=await Promise.allSettled([getJson(`${base}/roster?limit=500`),getJson(`${base}/schedule`),getJson(base)]);
      const players=roster.status==="fulfilled"?playersFrom(roster.value):[];
      const events=schedule.status==="fulfilled"?eventsFrom(schedule.value):[];
      const detail=details.status==="fulfilled"?(details.value.team||details.value):team;
      const now=Date.now(), past=events.filter(e=>Date.parse(e.date)<now).slice(-3).reverse(), future=events.filter(e=>Date.parse(e.date)>=now).slice(0,3);
      const logo=detail.logos?.[0]?.href||team.logos?.[0]?.href||"";
      const venue=detail.venue?.fullName||detail.venue?.name||team.venue?.fullName||"اطلاعات ورزشگاه موجود نیست";
      out.innerHTML=`<div class="f99-prof-head">${logo?`<img src="${esc(logo)}" alt="لوگوی تیم" onerror="this.remove()">`:""}<div><h2>${esc(faName(detail.displayName||team.displayName||team.name||name))}</h2><div class="f99-prof-muted">${esc(detail.location||team.location||"")}</div></div></div>
      <div class="f99-prof-grid"><div class="f99-prof-box"><b>ورزشگاه</b><div>${esc(venue)}</div></div><div class="f99-prof-box"><b>نام رسمی</b><div>${esc(team.displayName||team.name||name)}</div></div><div class="f99-prof-box"><b>شهر</b><div>${esc(detail.location||team.location||"اطلاعات موجود نیست")}</div></div></div>
      <h3>بازیکنان بزرگسال</h3>${players.length?`<div class="f99-prof-players">${players.map(p=>`<div class="f99-prof-player"><b>${esc(p.jersey||p.jerseyNumber||"—")} · ${esc(p.fullName||p.displayName||p.name)}</b><div class="f99-prof-muted">${esc(p.position?.displayName||p.position?.name||"پست ثبت نشده")}</div></div>`).join("")}</div>`:`<p class="f99-prof-muted">فهرست بازیکنان با تاریخ تولد تأییدشده دریافت نشد.</p>`}
      <div class="f99-prof-grid"><div><h3>سه مسابقهٔ اخیر</h3>${past.length?past.map(eventHtml).join(""):`<p class="f99-prof-muted">اطلاعاتی موجود نیست.</p>`}</div><div><h3>سه مسابقهٔ آینده</h3>${future.length?future.map(eventHtml).join(""):`<p class="f99-prof-muted">اطلاعاتی موجود نیست.</p>`}</div></div>`;
    }catch(error){out.innerHTML=`<div class="f99-prof-error">دریافت اطلاعات ناموفق بود: ${esc(error.message)}. این خطا از درخواست منبع داده برگشته است.</div>`;}
  }
  function init(){
    addStyles();
    document.addEventListener("click",e=>{const b=e.target.closest('[data-team-profile="1"]');if(b)openProfile(b.dataset.teamName,b.dataset.teamLeague);});
    $("f99-profile-close")?.addEventListener("click",()=>$("f99-team-profile")?.classList.add("hidden"));
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
