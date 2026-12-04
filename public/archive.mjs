import {request} from './api.mjs';

const collections={photos:'Photos',videos:'Videos',pdfs:'PDFs',documents:'Documents',books:'Books',files:'Files'};
const types='.png,.jpg,.jpeg,.webp,.gif,.mp4,.webm,.pdf,.txt,.md,.csv,.docx,.epub,.zip';
const stamp=ms=>new Intl.DateTimeFormat(undefined,{dateStyle:'medium'}).format(ms);
const mb=n=>(n/1_000_000).toLocaleString(undefined,{maximumFractionDigits:2});
const fileURL=id=>'./api/network/archive/file/'+encodeURIComponent(id);
const head=(el,tag,text,attrs={})=>el(tag,attrs,text);

export async function openArchive({el,nav,toast,panel}){
 let access;
 try{access=await request('archive/access')}catch(error){return panel('09X.ARCHIVE.CEO','THE ARCHIVE',error.message)}
 const title=el('h1',{},'THE ARCHIVE');
 const hero=el('div',{class:'arc-hero'},el('div',{class:'arc-eyebrow'},'09X.ARCHIVE.CEO',el('span',{},'FOUNDATION COLLECTION')),title,
  el('p',{},'A library for CYBERNET: photographs, footage, documents, books, and the files worth keeping.'));
 const notice=el('p',{class:'arc-notice'},access.canUpload?'Contributors can add files to the collection.':'Reading and downloads are open in the preview. Uploads are invite-only.');
 const q=el('input',{type:'search','aria-label':'Search the Archive',placeholder:'Search titles, descriptions, or files',maxlength:'80'});
 const selection=el('select',{'aria-label':'Archive collection'},el('option',{value:''},'All collections'),
  ...Object.entries(collections).map(([key,label])=>el('option',{value:key},label)));
 const state=el('p',{role:'status','aria-live':'polite',class:'arc-state'});
 const items=el('div',{class:'arc-grid'});
 const more=el('button',{class:'subtle',type:'button',hidden:''},'Load more');
 let reqID=0,next=null;
 function card(entry){
  const url=fileURL(entry.id);
  const details=el('div',{class:'arc-entry-copy'},el('small',{class:'arc-label'},collections[entry.category]),el('h2',{},entry.title),
   entry.description?el('p',{},entry.description):null,el('p',{class:'arc-caption'},'@'+entry.author+' · '+stamp(entry.created)+' · '+mb(entry.size)+' MB'),
   el('a',{class:'subtle',href:url+'?download=1',download:entry.name},'Download'));
  let cover=null;
  if(entry.category==='photos')cover=el('img',{class:'arc-thumbnail',src:url,alt:entry.title,loading:'lazy'});
  if(entry.category==='videos')cover=el('video',{class:'arc-thumbnail',src:url,controls:'',preload:'none','aria-label':entry.title});
  return el('article',{class:'arc-card'},cover,details);
 }
 async function render(append=false){
  const id=++reqID,query=new URLSearchParams({q:q.value.trim(),category:selection.value,offset:String(append?next:0)});
  more.hidden=true;state.textContent='Loading collection…';
  if(!append)items.replaceChildren();
  try{
   const info=await request('archive/list?'+query);if(id!==reqID)return;
   items.append(...info.entries.map(card));next=info.next;more.hidden=next===null;
   if(!append&&info.entries.length===0)state.textContent=q.value||selection.value?'Nothing matched this search.':'The collection is empty. New entries will appear here.';
   else state.textContent='';
  }catch(e){if(id===reqID)state.textContent=e.message}
 }
 const search=el('form',{class:'arc-controls',onsubmit:e=>{e.preventDefault();render()}},q,selection,el('button',{type:'submit',class:'primary'},'Search'));
 selection.onchange=()=>render();more.onclick=()=>render(true);
 const tools=[];
 if(access.canUpload){
  const uploadStatus=el('p',{role:'status',class:'arc-state'}),quota=el('p',{class:'arc-caption'},mb(access.used)+' / '+mb(access.limits.total)+' MB used · '+access.entries+' / '+access.limits.entries+' files');
  async function updateQuota(){try{const r=await request('archive/access');quota.textContent=mb(r.used)+' / '+mb(r.limits.total)+' MB used · '+r.entries+' / '+r.limits.entries+' files'}catch{}}
  const name=el('input',{name:'title',required:'',maxlength:'90',placeholder:'e.g. Early CYBERNET sketches'});
  const description=el('textarea',{name:'description',maxlength:'400',rows:'2'});
  const file=el('input',{name:'file',type:'file',accept:types,required:''});
  const category=el('select',{name:'category'},el('option',{value:''},'Automatic from file type'),
   ...Object.entries(collections).map(([key,label])=>el('option',{value:key},label)));
  const submit=el('button',{type:'submit',class:'primary'},'Publish to Archive');
  const form=el('form',{class:'arc-form',onsubmit:async e=>{
   e.preventDefault();if(submit.disabled)return;const chosen=file.files[0];if(!chosen)return;
   if(chosen.size>access.limits.file){uploadStatus.textContent='This file is over the 20 MB limit.';return}
   submit.disabled=true;uploadStatus.textContent='Uploading…';
   try{
    const headers={'Content-Type':'application/octet-stream','X-Archive-Name':encodeURIComponent(chosen.name),'X-Archive-Title':encodeURIComponent(name.value),'X-Archive-Description':encodeURIComponent(description.value),'X-Archive-Category':category.value};
    await request('archive/upload',{method:'POST',body:chosen,headers});
    form.reset();uploadStatus.textContent='Added to THE ARCHIVE.';toast?.('Archive entry published.');
    selection.value='';q.value='';await Promise.all([render(),updateQuota()]);
   }catch(error){uploadStatus.textContent=error.message}
   finally{submit.disabled=false}
  }},el('label',{},'Title',name),el('label',{},'Description',description),el('label',{},'Collection',category),
   el('label',{},'File (up to '+mb(access.limits.file)+' MB)',file),
   el('p',{class:'arc-caption'},'PNG, JPG, WebP, GIF, MP4, WebM, PDF, TXT, Markdown, CSV, DOCX, EPUB, or ZIP. PDFs can also be filed under Books or Documents.'),
   submit,quota,uploadStatus);
  tools.push(el('details',{class:'arc-tool'},el('summary',{},'Add to THE ARCHIVE'),form));
 }
 if(access.canManage){
  const label=el('input',{name:'username',required:'',maxlength:'25',placeholder:'@username',autocomplete:'off',autocapitalize:'none',spellcheck:'false'});
  const grant=el('button',{type:'submit',class:'primary'},'Grant upload access');
  const note=el('p',{role:'status',class:'arc-state'}),memberList=el('div',{class:'arc-members'});
  async function drawMembers(source){memberList.replaceChildren(...source.map(name=>{
   const revoke=el('button',{type:'button',class:'subtle',onclick:async e=>{
    const button=e.currentTarget;button.disabled=true;
    try{await request('archive/contributor',{method:'PUT',data:{username:name,grant:false}});const fresh=await request('archive/access');drawMembers(fresh.contributors);note.textContent='Removed upload access for @'+name+'. Existing entries stay published.'}
    catch(error){note.textContent=error.message;button.disabled=false}
   }},'Revoke upload access');
   return el('div',{},el('span',{},'@'+name),revoke);
  }));if(!source.length)memberList.append(el('p',{class:'arc-caption'},'No invited contributors yet.'))}
  const form=el('form',{class:'arc-form',onsubmit:async e=>{
   e.preventDefault();if(grant.disabled)return;grant.disabled=true;
   try{await request('archive/contributor',{method:'PUT',data:{username:label.value,grant:true}});label.value='';const fresh=await request('archive/access');drawMembers(fresh.contributors);note.textContent='Upload access granted.'}
   catch(error){note.textContent=error.message}
   finally{grant.disabled=false}
  }},el('label',{},'Exact CYBERNET username',label),grant);
  drawMembers(access.contributors);
  tools.push(el('details',{class:'arc-tool'},el('summary',{},'Manage contributors'),el('p',{class:'arc-caption'},'Granting contributor access lets that account publish files into this collection.'),form,memberList,note));
 }
 await render();
 return el('section',{class:'cy-archive'},hero,notice,...tools,search,state,items,more,nav('?view=directory','Back to Directory','subtle arc-back'));
}
