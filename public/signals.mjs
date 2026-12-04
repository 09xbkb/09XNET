import {request} from './api.mjs';

const format=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
const relative=new Intl.RelativeTimeFormat(undefined,{numeric:'auto'});
function timestamp(value){
 const minutes=Math.floor(Math.max(0,Date.now()-value)/60000);
 return minutes===0?'Just now':minutes<60?relative.format(-minutes,'minute'):minutes<1440?relative.format(-Math.floor(minutes/60),'hour'):format.format(value);
}
function waveform(){
 const svgNS='http://www.w3.org/2000/svg',svg=document.createElementNS(svgNS,'svg'),path=document.createElementNS(svgNS,'path');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 path.setAttribute('d','M2 12h4l2.5-4 3.5 9 4-12 3 7h3');svg.append(path);
 return svg;
}
export function mountSignals({el,nav}){
 const actions=document.querySelector('.network-header .top-actions');
 if(!actions)return {refreshBadge(){}};
 const dot=el('span',{class:'signal-badge','aria-hidden':'true',hidden:''});
 const trigger=el('button',{id:'signal-trigger',class:'subtle signal-trigger','aria-label':'Signals','aria-haspopup':'dialog','aria-controls':'signal-inbox',type:'button'},waveform(),el('span',{class:'signals-label'},'Signals'),dot);
 const close=el('button',{class:'subtle signal-close','aria-label':'Close Signals',type:'button'},'×');
 const info=el('p',{class:'signal-status',role:'status'});
 const feed=el('ol',{class:'signal-list','aria-label':'Published updates'});
 const more=el('button',{class:'subtle signal-more',hidden:'',type:'button'},'Load earlier updates');
 const all=el('button',{type:'button','aria-pressed':'true'},'All'),unread=el('button',{type:'button','aria-pressed':'false'},'Unread');
 const markAll=el('button',{class:'signal-mark-all',type:'button'},'Mark all read');
 const controls=el('div',{class:'signal-tools'},el('div',{class:'signal-filters',role:'group','aria-label':'Show Signals'},all,unread),markAll);
 const d=el('dialog',{id:'signal-inbox',class:'signal-drawer','aria-labelledby':'signal-title'},
   el('div',{class:'signal-inner'},
     el('header',{class:'signal-head'},el('div',{},el('p',{class:'signal-kicker'},'CYBERNET / INBOX'),el('h2',{id:'signal-title'},'Signals')),close),
     controls,info,feed,more));
 actions.prepend(trigger);document.body.append(d);
 let mode='all',next=null,through=0,epoch=0,badgeEpoch=0;
 async function refreshBadge(){
  const i=++badgeEpoch;
  try{
   const body=await request('signals/badge');
   if(i!==badgeEpoch)return;
   dot.hidden=!body.unread;
   const count=body.unread>=100?'99+':body.unread;
   trigger.setAttribute('aria-label',body.unread?'Signals, '+count+' unread':'Signals');
  }catch{if(i===badgeEpoch){dot.hidden=true;trigger.setAttribute('aria-label','Signals')}}
 }
 const dismiss=()=>d.close();
 function filter(value){
  mode=value;
  all.setAttribute('aria-pressed',String(value==='all'));
  unread.setAttribute('aria-pressed',String(value==='unread'));
  load();
 }
 function row(s){
  const a=nav(s.href,[
   el('span',{class:'signal-source'},el('strong',{},s.name),el('time',{datetime:new Date(s.created).toISOString()},timestamp(s.created))),
   el('span',{class:'signal-event'},s.title||s.kind),
   s.title?el('span',{class:'signal-type'},s.kind):null,
   s.unread?el('span',{class:'sr-only'},'Unread'):null
  ],'signal-record');
  a.addEventListener('click',ev=>{
   if(ev.button!==0||ev.ctrlKey||ev.metaKey||ev.shiftKey||ev.altKey)return;
   if(s.unread)request('signals/read',{method:'PUT',data:{id:s.id}}).then(refreshBadge).catch(()=>{});
   dismiss();
  });
  return el('li',{class:'signal-entry'+(s.unread?' signal-unread':'')+(s.slug==='cybernews'?' signal-news':'')},a);
 }
 async function load(append=false){
  const start=++epoch,params=new URLSearchParams({filter:mode});
  if(append&&next!==null)params.set('before',String(next));
  if(!append){feed.replaceChildren();through=0;next=null}
  info.textContent='Loading updates…';markAll.disabled=true;more.hidden=true;
  try{
   const body=await request('signals/inbox?'+params);
   if(start!==epoch||!d.open)return;
   through=body.through||through;next=body.next;
   feed.append(...body.items.map(row));controls.hidden=false;more.hidden=next===null;
   info.replaceChildren();
   if(!feed.children.length){
    if(mode==='unread')info.textContent='You’re caught up.';
    else info.append('Nothing’s come through yet. ',nav('?view=directory','Find sites to follow.'));
   }
   markAll.disabled=!through;
  }catch(e){
   if(start!==epoch||!d.open)return;
   controls.hidden=e.status===401;
   info.textContent=e.status===401?'Sign in to see published updates from the sites you follow. ':e.message+' ';
   if(e.status===401)info.append(nav('?view=account','Open Account'));
   else info.append(el('button',{type:'button',class:'subtle',click:()=>load(append)},'Retry'));
  }
 }
 trigger.onclick=()=>{if(!d.open){d.showModal();load();close.focus()}};
 close.onclick=dismiss;
 all.onclick=()=>filter('all');unread.onclick=()=>filter('unread');
 more.onclick=()=>load(true);
 markAll.onclick=async()=>{
  if(!through)return;
  markAll.disabled=true;
  try{await request('signals/read',{method:'PUT',data:{through}});refreshBadge();if(d.open)load()}
  catch(e){if(d.open){info.textContent=e.message;markAll.disabled=false}}
 };
 d.addEventListener('click',event=>{
  if(event.target===d){
   const bounds=d.getBoundingClientRect();
   if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)dismiss();
  }else if(event.target.closest('a[data-nav]')&&d.open&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey)dismiss();
 });
 d.addEventListener('close',()=>{epoch++;feed.replaceChildren();info.textContent='';trigger.focus()});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshBadge()});
 addEventListener('online',refreshBadge);
 setInterval(()=>{if(!document.hidden&&navigator.onLine)refreshBadge()},60000);
 return {refreshBadge};
}

export function makeOfficialSignalFollow({el,nav},slug){
 const wrap=el('div',{class:'signal-portal-follow'});
 const endpoint='signals/official-follow?site='+encodeURIComponent(slug);
 const state=el('span',{class:'signal-portal-status',role:'status'});
 const follow=el('button',{class:'subtle',type:'button','aria-pressed':'false'},'Follow site');
 function draw(value){
  follow.textContent=value?'Following site':'Follow site';
  follow.setAttribute('aria-pressed',String(value));
 }
 follow.onclick=async()=>{
  follow.disabled=true;
  try{
   const body=await request(endpoint,{method:'PUT',data:{follow:follow.getAttribute('aria-pressed')!=='true'}});
   draw(body.following);
   state.textContent=body.following?'New published updates will appear in Signals.':'Unfollowed.';
  }catch(e){state.textContent=e.message}
  finally{follow.disabled=false}
 };
 request(endpoint).then(body=>{draw(body.following);wrap.replaceChildren(follow,state)}).catch(e=>{
  if(e.status===401)wrap.append(nav('?view=account','Sign in to follow','subtle'));
 });
 return wrap;
}
