(()=>{
'use strict';
const host=document.getElementById('article');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const title=new URLSearchParams(location.search).get('title')||'';
function normalize(x){return String(x||'').trim().toLocaleLowerCase();}
function render(item){
if(!item){host.innerHTML='<section class="error-state"><h1>این خبر پیدا نشد</h1><p>ممکن است خبر از فهرست سایت حذف یا به‌روزرسانی شده باشد.</p></section>';return;}
const headline=item.title_fa||item.title||'خبر فوتبال';
const body=item.full_text_fa||item.content_fa||item.article_fa||item.description_fa||item.description||item.summary_fa||item.summary||'برای این خبر متن تکمیلی در پایگاه داده ثبت نشده است.';
const image=item.image||item.image_url||item.thumbnail||'';
const source=item.source||item.source_domain||'Football 99';
const date=item.date||item.pubDate||item.published||'';
let safeImage='';
try{const u=new URL(image,location.href);if(['https:','http:'].includes(u.protocol))safeImage=u.href;}catch(_){}
const paragraphs=String(body).split(/\n{2,}|(?<=[.!؟])\s{2,}/).map(t=>t.trim()).filter(Boolean);
host.innerHTML=`<div class="article-kicker">FOOTBALL 99 <span>／</span> روایت فوتبال</div>
<h1 class="article-title">${esc(headline)}</h1>
<div class="article-meta"><span>${esc(source)}</span>${date?'<i class="meta-dot"></i><time>'+esc(date)+'</time>':''}<i class="meta-dot"></i><span>اخبار فوتبال</span></div>
${safeImage?'<img class="hero-image" src="'+esc(safeImage)+'" alt="تصویر خبر: '+esc(headline)+'" loading="eager" decoding="async">':'<section class="f99-signature-card" aria-label="تصویر اختصاصی Football 99"><div class="f99-card-frame"><div class="f99-card-top"><span>F99 / EXCLUSIVE FEED</span><b>99</b></div><div class="f99-card-watermark" aria-hidden="true">99</div><img class="f99-card-ball" src="./images/football99-signature-ball.png" alt="توپ اختصاصی Football 99"><div class="f99-card-bottom"><strong>THE GAME</strong><span>NEVER STOPS</span></div></div></section>'}
<div class="article-body">${paragraphs.map(p=>'<p>'+esc(p)+'</p>').join('')}</div>
<div class="article-rule"></div><div class="article-source"><span>روایت‌شده در <strong>Football 99</strong></span><span>${esc(source)}</span></div>`;
document.title=headline+' | Football 99';
}
async function start(){
let stored=null;try{stored=JSON.parse(sessionStorage.getItem('f99.openNews')||'null');}catch(_){}
if(stored&&normalize(stored.title_fa||stored.title)===normalize(title)){render(stored);return;}
try{
const r=await fetch('./data/news.json',{cache:'no-store'});if(!r.ok)throw Error('news unavailable');
const payload=await r.json();const list=Array.isArray(payload)?payload:(payload.news||payload.items||[]);
render(list.find(x=>normalize(x.title_fa||x.title)===normalize(title)));
}catch(_){render(null);}
}
start();
})();
