(function(){
'use strict';
const URL='https://wwfjyatbyozwcupkklir.supabase.co';
const KEY='sb_publishable_wlt99ysOK2ljRjprhve2wA_gjy92g4c';
let client=null,lastKey='',busy=false;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function attach(){
 const modal=document.getElementById('f99-match-modal');
 if(!modal||modal.hidden)return;
 const key=modal.dataset.f99MatchKey;
 if(!key||key===lastKey||busy)return;
 const timeline=modal.querySelector('.f99-match-section');
 if(!timeline||!timeline.querySelector('.f99-match-event'))return;
 busy=true;lastKey=key;
 try{
  if(!client){
   if(!window.supabase?.createClient){await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';s.onload=resolve;s.onerror=reject;document.head.append(s);});}
   client=window.supabase.createClient(URL,KEY);
  }
  const {data,error}=await client.from('goal_scenes').select('id,minute,title').eq('match_key',key).eq('published',true);
  if(error)throw error;
  const byMinute=new Map();
  (data||[]).forEach(row=>{const n=Number(row.minute);if(!byMinute.has(n))byMinute.set(n,[]);byMinute.get(n).push(row);});
  timeline.querySelectorAll('.f99-match-event[data-f99-minute]').forEach(event=>{
   const n=Number(event.dataset.f99Minute),rows=byMinute.get(n)||[];
   if(!rows.length||event.querySelector('.f99-goal-scene-link'))return;
   const box=document.createElement('div');box.className='f99-goal-scene-link';
   box.style.cssText='margin-top:7px;display:flex;gap:6px;flex-wrap:wrap';
   rows.forEach(row=>{
    const a=document.createElement('a');a.className='btn';a.href='./goal-scene.html?id='+encodeURIComponent(row.id);
    a.textContent='▶ تماشای صحنه گل';a.style.cssText='display:inline-block;text-decoration:none;padding:6px 10px;font-size:11px';
    box.append(a);
   });
   event.querySelector('.f99-match-event-text')?.append(box);
  });
 }catch(e){console.warn('[Football 99] Goal scene buttons unavailable:',e);lastKey='';}
 finally{busy=false;}
}
const observer=new MutationObserver(()=>{lastKey='';attach();});
function start(){
 observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','data-f99-match-key']});
 document.addEventListener('click',()=>setTimeout(attach,100));
 setInterval(attach,1200);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
