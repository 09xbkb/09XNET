import {request} from './api.mjs';
import {netAddress,sitePath} from './model.mjs';

const labels={spam:'Spam',abuse:'Harassment or abuse',unsafe:'Unsafe content',other:'Something else'};
const date=new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'});
const when=ms=>ms?date.format(ms):'';
const actions={hide:'Site hidden',restore:'Site restored',dismiss:'Report dismissed'};
const displayed=x=>netAddress(x.slug,x.edition||'AG');

export async function openModeration({el,nav,toast,panel}){
 const reportRows=el('div',{class:'mod-rows'}),detail=el('div',{class:'mod-detail'}),statusLine=el('p',{class:'mod-status',role:'status'});
 const hidden=el('section',{class:'mod-hidden'}),history=el('section',{class:'mod-history'});
 const search=el('input',{type:'search',maxlength:'128','aria-label':'Search reports and sites',placeholder:'Search site, address, or report'});
 const paging=el('div',{class:'mod-paging'}),title=el('h1',{},'Founder Console');
 const results=el('section',{class:'mod-console wrap'},el('div',{class:'mod-header'},el('div',{},
  el('p',{class:'eyebrow'},'CYBERNET · MODERATION'),title,
  el('p',{class:'mod-caption'},'Review reports and manage site visibility.')),nav('?view=beta-feedback','Beta feedback','subtle')));
 let filter='new',page=0,query='',selection=null,generation=0,current=null,writing=false;
 const buttons=el('div',{class:'mod-tabs','aria-label':'Report filters'},...['new','reviewed'].map(name=>el('button',{
  type:'button','aria-pressed':name===filter?'true':'false',click:()=>{if(filter===name)return;filter=name;page=0;selection=null;reload().catch(()=>{})}
 },name==='new'?'New':'Reviewed')));
 const form=el('form',{class:'mod-search',role:'search',onsubmit:e=>{e.preventDefault();query=search.value.trim();page=0;selection=null;reload().catch(()=>{})}},
  search,el('button',{type:'submit',class:'subtle'},'Search'));
 search.addEventListener('search',()=>{if(!search.value&&query){query='';page=0;selection=null;reload().catch(()=>{})}});
 results.append(el('div',{class:'mod-main'},
  el('section',{class:'mod-queue'},el('h2',{},'Report queue'),buttons,form,reportRows,paging),
  el('section',{class:'mod-selected'},detail,statusLine)),el('div',{class:'mod-lower'},hidden,history));

 function confirmAction(data,titleText,copy,buttonText){
  if(writing)return;
  const close=el('button',{class:'subtle',type:'button'},'Cancel');
  const confirm=el('button',{class:data.action==='hide'?'mod-warn':'primary',type:'submit'},buttonText);
  const feedback=el('p',{role:'status'});
  const heading=el('h2',{id:'mod-confirm-title'},titleText);
  const dialog=el('dialog',{'aria-labelledby':'mod-confirm-title'});
  close.onclick=()=>dialog.close();
  dialog.addEventListener('cancel',e=>{if(writing)e.preventDefault()});
  dialog.append(el('form',{class:'stack',onsubmit:async e=>{
   e.preventDefault();if(writing)return;
   writing=true;confirm.disabled=true;close.disabled=true;feedback.textContent='';
   try{await request('moderation/action',{method:'POST',data});toast(actions[data.action]);selection=null;dialog.close();await reload()}
   catch(err){feedback.textContent=err.message;if(err.status===409)await reload().catch(()=>{})}
   finally{writing=false;confirm.disabled=false;close.disabled=false}
  }},heading,el('p',{},copy),feedback,el('div',{class:'mod-action-row'},confirm,close)));
  document.body.append(dialog);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  dialog.showModal();
  close.focus();
 }
 function restore(x){confirmAction({action:'restore',slug:x.slug},'Restore '+displayed(x)+'?',
  x.live?'The site will reappear in Search, Directory, and Map.':'This removes the moderation hold. There is no published version to show until its creator publishes again.','Restore site')}
 function review(x,action){
  confirmAction({action,id:x.id,created:x.created},(action==='hide'?'Hide ':'Dismiss report for ')+displayed(x)+'?',
   action==='hide'?'The whole site will be hidden from visitors, including Search, Directory, and Map. Drafts and publication are kept intact.':'This moves the report to Reviewed without changing site visibility.',
   action==='hide'?'Hide site':'Dismiss report');
 }

 function draw(){
  if(!current)return;
  const {reports}=current;
  const chosen=reports.find(x=>x.id===selection)||reports[0];
  selection=chosen?.id??null;
  [...buttons.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(filter===(i===0?'new':'reviewed'))));
  reportRows.replaceChildren(...(!reports.length?[el('p',{class:'mod-caption'},query?'No reports match this search.':filter==='new'?'No new reports.':'No reviewed reports.')]:
   reports.map(x=>el('button',{type:'button',class:'mod-report','aria-pressed':String(x.id===selection),click:()=>{
       selection=x.id;draw();
       if(globalThis.matchMedia?.('(max-width:46rem)').matches)detail.querySelector('h2')?.focus();
       else reportRows.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
      }},
     el('strong',{},displayed(x)),el('small',{},labels[x.reason]||'Report'),el('time',{dateTime:new Date(x.created).toISOString()},when(x.created))))));
  paging.replaceChildren(...[
   page>0?el('button',{type:'button',class:'subtle',click:()=>{page--;selection=null;reload().catch(()=>{})}},'Previous'):null,
   current.more?el('button',{type:'button',class:'subtle',click:()=>{page++;selection=null;reload().catch(()=>{})}},'Next'):null,
  ].filter(Boolean));
  if(!chosen){
   detail.replaceChildren(el('p',{class:'eyebrow'},'SITE REVIEW'),el('h2',{},'No report selected'),el('p',{class:'mod-caption'},'New reports on published CYBERNET sites appear here.'));
  }else{
   const x=chosen,visible=x.live&&!x.hiddenAt;
   detail.replaceChildren(...[el('div',{class:'mod-detail-heading'},el('p',{class:'eyebrow'},'SITE REVIEW'),el('span',{class:'mod-tag'},x.decision?'Reviewed':'New')),
    el('h2',{tabindex:'-1'},displayed(x)),x.name?el('p',{class:'mod-caption mod-site-name'},x.name):null,
    el('p',{class:'mod-reason'},labels[x.reason]||'Report'),el('dl',{class:'mod-fields'},
     el('dt',{},'Page'),el('dd',{},'/' + x.page),
     el('dt',{},'Reported'),el('dd',{},when(x.created)),
     el('dt',{},'Visibility'),el('dd',{},x.hiddenAt?'Hidden by Founder':x.live?'Published':'Not published')),
    el('h3',{},'Visitor’s note'),el('p',{class:'mod-note'},x.details||'No extra details.'),
    el('div',{class:'mod-action-row'},
     !x.decision&&visible?el('button',{type:'button',class:'mod-warn',click:()=>review(x,'hide')},'Hide site'):null,
     !x.decision?el('button',{type:'button',class:'subtle',click:()=>review(x,'dismiss')},'Dismiss report'):null,
     x.hiddenAt?el('button',{type:'button',class:'subtle',click:()=>restore(x)},'Restore site'):null,
     visible?nav(sitePath(x.slug,'home',x.edition),'Open published site','subtle'):null)].filter(Boolean));
  }
  hidden.replaceChildren(el('h2',{},'Hidden sites'),...(current.hidden.length?current.hidden.map(x=>el('div',{class:'mod-log-row'},
   el('div',{},el('strong',{},displayed(x)),el('small',{},'Hidden '+when(x.hiddenAt))),
   el('button',{type:'button',class:'subtle',click:()=>restore(x)},'Restore'))):[el('p',{class:'mod-caption'},query?'No hidden sites match.':'No sites are hidden.')]));
  history.replaceChildren(el('h2',{},'Moderation history'),...(current.history.length?current.history.map(x=>el('div',{class:'mod-log-row'},
   el('div',{},el('strong',{},actions[x.action]||'Moderated'),el('small',{},displayed(x)+(x.page?' / '+x.page:''))),
   el('time',{dateTime:new Date(x.created).toISOString()},when(x.created)))):[el('p',{class:'mod-caption'},query?'No matching history.':'Moderation actions will appear here.')]));
 }
 async function reload(){
  const load=++generation;
  statusLine.textContent='Loading reports…';
  reportRows.setAttribute('aria-busy','true');
  try{
   const value=await request('moderation/queue?'+new URLSearchParams({status:filter,page:String(page),q:query}));
   if(load!==generation)return;
   current=value;statusLine.textContent='';draw();
  }catch(e){if(load!==generation)return;statusLine.textContent=e.message;throw e}
  finally{if(load===generation)reportRows.removeAttribute('aria-busy')}
 }
 try{await reload()}catch(e){
  if(e.status===401||e.status===403)return panel('Founder Console','Founder access required','Only the CYBERNET Founder can review reports.',nav('?view=account','Back to Account','subtle'));
  return panel('Founder Console','Reports unavailable',e.message,nav('?view=moderation','Reload reports','subtle'));
 }
 return results;
}
