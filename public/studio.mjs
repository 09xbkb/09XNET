import {reserved,validName,limits,themes,sitePath,seed,netAddress,editionNames,address,paymentLink} from './model.mjs';
import {request,cloudUpload} from './api.mjs';
import {studioCodeLimits} from './studio-code.mjs';
let connection; function database(){return connection??=new Promise((ok,no)=>{const r=indexedDB.open('09xnet-studio',1);r.onupgradeneeded=()=>{r.result.createObjectStore('state');r.result.createObjectStore('files')};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}
const defaults=()=>({sites:[],credits:100,unlocked:[],files:{}});
async function job(store,mode,action){const d=await database();return new Promise((ok,no)=>{const tx=d.transaction(store,mode);const req=action(tx.objectStore(store));tx.oncomplete=()=>ok(req.result);tx.onabort=tx.onerror=()=>no(tx.error||req.error)})}
export const db={read:async()=>await job('state','readonly',s=>s.get('studio'))||defaults(),save:state=>job('state','readwrite',s=>s.put(state,'studio')),putFile:(id,file)=>job('files','readwrite',s=>s.put(file,id)),getFile:id=>job('files','readonly',s=>s.get(id)),deleteFile:id=>job('files','readwrite',s=>s.delete(id))};
let siteId,pageId='home';
export async function openStudio({el,nav,toast,go,renderPage,panel,refresh,wordmark}){
 let me,state;try{me=await request('me');if(me.profile)state=await request('studio')}catch(e){return panel('Studio','Studio is offline',e.message)}
 if(!me.profile)return panel('Creator Studio','Set up your creator account','Sign in or create a CYBERNET account to save your Studio work across devices.',nav('?view=account&next=studio','Open Account','primary'));
 let older;try{older=await db.read()}catch{}

 let revealEditor=false, editorMode='blocks', previewWidth='desktop'; const stage=el('div',{class:'studio-stage'});const layout=el('section',{class:'screen studio-screen'},el('h1',{class:'sr-only'},'Creator Studio'),stage);
 const button=(label,fn,cls='subtle',disabled=false)=>{const b=el('button',{type:'button',class:cls,click:async()=>{if(b.disabled)return;b.disabled=true;try{await fn()}catch(err){toast(err.message||'Could not save that change.')}finally{b.disabled=disabled}}},label);b.disabled=disabled;return b};
 const referenced=()=>new Set(state.sites.flatMap(s=>[s.draft,s.published,...(s.history||[]).map(v=>v.site)].filter(Boolean).flatMap(site=>site.pages.flatMap(p=>p.blocks.flatMap(b=>b.file?[b.file.id]:b.files?b.files.map(f=>f.id):[])))));
 let prior=referenced();
 let saveQueue=Promise.resolve();
 function save(message,update=true,publish=null){
  const result=saveQueue.catch(()=>{}).then(async()=>{
   const saved=await request('studio',{method:'PUT',data:{sites:state.sites.map(({draft,published})=>({draft,published})),revision:state.revision,publish}});
   state.revision=saved.revision;
   if(saved.history)for(const entry of state.sites)entry.history=saved.history[entry.draft.id]||[];
   const now=referenced();for(const id of prior){if(now.has(id))continue;try{const r=await request('upload/'+id,{method:'DELETE'});if(r.deleted)delete state.files[id]}catch{}}prior=now;if(update)draw();if(message)toast(message)});
  saveQueue=result;return result
 }
 let draftTimer, draftRequest, dirty=false, saveState='Draft saved', saveLabel;
 function updateStatus(status){saveState=status;if(saveLabel)saveLabel.textContent=status}
 function flushDraft(){
  clearTimeout(draftTimer);
  if(!dirty)return draftRequest||Promise.resolve();
  dirty=false;
  updateStatus('Saving draft…');
  const result=draftRequest=save('',false);
  result.then(()=>{if(draftRequest!==result)return;draftRequest=null;if(!dirty)updateStatus('Draft saved')},()=>{if(draftRequest!==result)return;draftRequest=null;if(!dirty){dirty=true;updateStatus('Draft not saved')}});
  return result;
 }
 const queueDraft=()=>{
  dirty=true;
  updateStatus('Unsaved changes');
  clearTimeout(draftTimer);
  draftTimer=setTimeout(()=>flushDraft().catch(e=>toast(e.message||'Draft could not be saved')),530);
 };
 const draftImport=async()=>{
  const imported=[];
  if(!older?.sites.length)return;
  const room=limits.sites-state.sites.length;
  if(!room)throw new Error('Both cloud site slots are in use.');
  for(const o of older.sites.filter(o=>!state.sites.some(s=>s.draft.id===o.draft.id)).slice(0,room)){
   const d=structuredClone(o.draft);
   if(d.theme==='amber'&&!state.unlocked.includes('amber'))d.theme='violet';
   for(const page of d.pages)for(const b of page.blocks){if(!b.file)continue;const f=await db.getFile(b.file.id);if(!f)throw new Error('A local attachment is missing. The old draft is unchanged.');b.file=await cloudUpload(f,b.file.name);state.files[b.file.id]=b.file;imported.push(b.file.id)}
   state.sites.push({draft:d,published:null});
  }
  try{await save('Local work copied as drafts. Nothing was published.')}catch(e){state=await request('studio');for(const id of imported)await request('upload/'+id,{method:'DELETE'}).catch(()=>{});state=await request('studio');draw();throw e}
 };
 const reportInbox=async()=>{const {reports}=await request('reports');const dialog=el('dialog',{},el('form',{method:'dialog',class:'stack'},el('h2',{},'Reports on your sites'),...(reports.length?reports.map(r=>el('p',{},netAddress(r.slug,state.editions?.[r.slug],r.page)+' · '+r.reason+(r.details?' · '+r.details:''))):[el('p',{},'No reports yet.')]),el('button',{class:'subtle'},'Done')));document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal()};
 function input(label,value,onChange,opts={}){const field=el(opts.multiline?'textarea':'input',{'aria-label':label,maxlength:opts.max||160,name:opts.name||label,placeholder:opts.placeholder||null,spellcheck:opts.code?'false':null,autocapitalize:opts.code?'off':null,autocomplete:opts.code?'off':null,class:opts.code?'studio-source':null,rows:opts.code?6:null,oninput:e=>onChange(e.currentTarget.value)});field.value=value||'';return el('label',{class:'field'},el('span',{},label),field)}
 function draw(){
  const site=state.sites.find(s=>s.draft.id===siteId)||state.sites[0];if(site)siteId=site.draft.id;
  const d=site?.draft,p=d&&(d.pages.find(p=>p.id===pageId)||d.pages[0]);if(p)pageId=p.id;
  const used=Object.values(state.files).reduce((n,f)=>n+f.size,0);
  const name=el('input',{required:'',maxlength:'32',placeholder:'e.g. observatory',name:'address','aria-label':'New 09X address'}),title=el('input',{required:'',maxlength:'60',placeholder:'Site title',name:'title','aria-label':'Site title'});
  const form=el('form',{class:'stack',onsubmit:async e=>{e.preventDefault();const id=name.value.trim().toLowerCase(),label=title.value.trim();if(!label||!validName(id)||reserved.has(id)||state.sites.some(s=>s.draft.id===id)){toast('Choose an unused name with letters, numbers, or single hyphens.');return}if(state.sites.length>=limits.sites)return;state.sites.push({draft:{id,name:label,tag:'Creator',description:'An independent CYBERNET site.',theme:'violet',pages:[{id:'home',title:label,blocks:[]}]},published:null});siteId=id;pageId='home';try{await save(netAddress(id)+' draft created')}catch(e){state=await request('studio');draw();toast(e.message)}}},el('h2',{},'Claim an address'),el('div',{class:'suffix'},el('span',{},'09X.'),name,el('span',{},'.AG')),title,el('button',{type:'submit',class:'primary'},'Create draft'));
  const caption=el('p',{class:'studio-notice'},'Signed in as '+me.profile.handle+' · Studio saves to your account.');
  const storage=el('div',{class:'studio-storage'},el('div',{},el('strong',{},(used/1e6).toFixed(2)+' / 100 MB'),el('small',{},'10 MB per file')),el('progress',{'aria-label':'Storage used',value:used,max:limits.storage}),el('span',{},Math.round(100*used/limits.storage)+'%'));
  const buy=(item,label,cost)=>button(label,async()=>{const w=await request('buy',{method:'POST',data:{item}});state.credits=w.credits;state.unlocked=w.unlocked;draw();toast('Cosmetic unlocked')},'subtle',state.credits<cost);
  const wallet=el('details',{class:'studio-wallet'},el('summary',{},el('span',{class:'orbit-glyph','aria-hidden':'true'}),el('div',{},el('strong',{},String(state.credits)),el('small',{},'Cyber Units'))),el('div',{class:'wallet-pop'},el('p',{},'Fictional units. No cash value.'),nav('?site=bank&tier=CEO','Open Bank','subtle'),state.unlocked.includes('amber')?el('p',{},'Amber theme owned'):buy('amber','Amber theme · 25',25),state.unlocked.includes('badge')?el('p',{},'Orbit badge owned'):buy('badge','Orbit badge · 50',50)));
  const bottom=el('div',{class:'studio-bottom'},storage,wallet);
  const switcher=el('div',{class:'stack workspace'},el('h3',{},'Your sites'),...state.sites.map(s=>button(netAddress(s.draft.id,state.editions?.[s.draft.id]),async()=>{await flushDraft();siteId=s.draft.id;pageId='home';draw()},s===site?'primary':'subtle')),state.sites.length<2?form:el('p',{class:'hint'},'2 / 2 site slots used'),button('Reports',reportInbox),nav('?view=foundation','09X address tiers','subtle'),older?.sites.some(o=>!state.sites.some(s=>s.draft.id===o.draft.id))&&state.sites.length<limits.sites?button('Import old local drafts',draftImport):null);
  const header=(...items)=>el('div',{class:'studio-bar'},el('div',{class:'studio-brand'},wordmark(),'Studio'),el('div',{class:'studio-tools'},items));
  if(!d){stage.replaceChildren(header(el('span',{class:'draft-label'},'Sample site'),nav('?site=cybernews&tier=CEO','Open CYBERNEWS','subtle')),el('div',{class:'studio-board'},el('aside',{class:'studio-sidebar'},el('h3',{},'Pages'),nav(sitePath('cybernews','home','CEO'),'CYBERNEWS','sample selected'),el('h3',{},'Blocks'),el('p',{class:'muted'},'Text · Image · Link'),switcher),el('div',{class:'studio-canvas'},renderPage(seed[0],seed[0].pages[0],true))),bottom,caption);return}
  const edition=state.editions?.[d.id]||'AG';
  const allowed=state.role==='founder'?['AG','FD','CEO']:state.role==='foundation'?['AG','FD']:['AG'];
  const withEdition=()=>({...d,edition});
  const preview=el('div',{class:'live-preview '+(previewWidth==='mobile'?'studio-device-mobile':''),onclick:e=>{if(e.target.closest('a')){e.preventDefault();e.stopPropagation()}}},renderPage(withEdition(),p,true));
  const repaint=()=>preview.replaceChildren(renderPage(withEdition(),p,true));
  let repaintTimer;function change(fn){return v=>{fn(v);clearTimeout(repaintTimer);repaintTimer=setTimeout(repaint,115);queueDraft()}}
  const sizeButton=(mode,label)=>el('button',{type:'button',class:'subtle','aria-pressed':String(previewWidth===mode),click:e=>{
    previewWidth=mode;preview.classList.toggle('studio-device-mobile',mode==='mobile');
    for(const b of e.currentTarget.parentElement.querySelectorAll('[aria-pressed]'))b.setAttribute('aria-pressed',String(b===e.currentTarget));
  }},label);
  const deviceBar=el('div',{class:'studio-device-bar'},el('span',{class:'muted'},'Draft preview'),el('div',{class:'inline'},sizeButton('desktop','Desktop'),sizeButton('mobile','Mobile')));
  saveLabel=el('span',{class:'studio-save-indicator',role:'status'},saveState);
  const addPage=el('input',{placeholder:'e.g. field-log',maxlength:'32','aria-label':'New page address',required:''});
  const pages=el('div',{class:'stack'},el('h3',{},'Pages'),el('div',{class:'pills'},d.pages.map(x=>button(x.id==='home'?'Home':x.title,async()=>{await flushDraft();pageId=x.id;draw()},x===p?'primary':'subtle'))),d.pages.length<limits.pages?el('form',{class:'inline',onsubmit:async e=>{e.preventDefault();await flushDraft();const id=addPage.value.trim().toLowerCase();if(!validName(id)||d.pages.some(x=>x.id===id)){toast('Enter an unused page slug');return}d.pages.push({id,title:id.split('-').map(w=>w[0].toUpperCase()+w.slice(1)).join(' '),blocks:[]});pageId=id;await save('Page added')}},addPage,el('button',{class:'subtle'},'Add page')):el('p',{class:'hint'},'20 / 20 pages'));
  const picker=el('input',{type:'file',multiple:'',accept:'image/png,image/jpeg,image/webp,image/gif,application/pdf','aria-label':'Upload image or PDF',onchange:async e=>{
   const chosen=[...e.currentTarget.files];if(!chosen.length)return;
   try{await flushDraft();if(p.blocks.length>=40)throw new Error('This page already has 40 blocks.');
    if(chosen.length>8||chosen.length>1&&chosen.some(f=>f.type==='application/pdf'))throw new Error('Choose 1–8 images for a gallery, or one PDF.');
    if(chosen.some(f=>f.size>limits.file)||used+chosen.reduce((n,f)=>n+f.size,0)>limits.storage)throw new Error('Choose files within your storage limits.');
    const added=[];
    try{for(const f of chosen){const data=await cloudUpload(f);state.files[data.id]=data;added.push(data)}}
    catch(e){for(const a of added){await request('upload/'+a.id,{method:'DELETE'}).catch(()=>{});delete state.files[a.id]}throw e}
    const block=added.length===1?{type:'file',file:added[0]}:{type:'gallery',files:added};
    p.blocks.push(block);
    try{await save(added.length===1?'File added':'Gallery added')}catch(e){p.blocks.pop();for(const a of added){await request('upload/'+a.id,{method:'DELETE'}).catch(()=>{});delete state.files[a.id]}throw e}
   }catch(e){toast(e.message||'Upload failed.')}
  }});
  const controls=el('div',{class:'inline'},...['text','link','button'].map(type=>button(type==='text'?'Add text':type==='link'?'Add link':'Add button',async()=>{await flushDraft();if(p.blocks.length>=40){toast('This page already has 40 blocks.');return}revealEditor=true;p.blocks.push(type==='text'?{type,text:'New text'}:{type:'link',button:type==='button',text:'Read CYBERNEWS',url:'09X.CYBERNEWS.CEO'});await save()})),el('label',{class:'upload subtle'},'Add image or PDF',picker));
  const list=el('div',{class:'stack'},...p.blocks.map((b,i)=>el('div',{class:'edit-block'},b.type==='file'?el('span',{},b.file.name):b.type==='gallery'?el('span',{},'Gallery · '+b.files.length+' images'):input(b.type==='link'?'Link label':'Text',b.text,change(v=>b.text=v),{max:b.type==='text'?2000:120,multiline:b.type==='text'}),b.type==='link'?input('Destination or CYBERPAY code',b.url,change(v=>b.url=v)):null,button('Remove block '+(i+1),async()=>{await flushDraft();p.blocks.splice(i,1);await save()}))));
  const themeSelect=el('select',{'aria-label':'Site theme',onchange:e=>change(v=>d.theme=v)(e.target.value)},...Object.keys(themes).filter(t=>t!=='amber'||state.unlocked.includes('amber')).map(t=>el('option',{value:t},t)));themeSelect.value=d.theme;
  const editionSelect=el('select',{'aria-label':'Address tier',onchange:async e=>{
   const target=e.currentTarget,choice=target.value;target.disabled=true;
   try{await flushDraft();await request('editions/project',{method:'PUT',data:{slug:d.id,edition:choice}});state.editions??={};state.editions[d.id]=choice;draw();toast('Address changed to '+netAddress(d.id,choice))}
   catch(error){toast(error.message);state=await request('studio');draw()}
   finally{target.disabled=false}
  }},...allowed.map(x=>el('option',{value:x,selected:edition===x?'':null},'.'+x+' · '+editionNames[x])));
  const editionControl=el('div',{class:'stack'},el('p',{class:'muted'},netAddress(d.id,edition)),allowed.length>1?el('label',{class:'field'},el('span',{},'Address tier'),editionSelect,el('small',{class:'muted'},'Changes the address immediately.')):null,
   edition!=='AG'&&allowed.includes(edition)?el('label',{class:'inline'},el('input',{type:'checkbox',checked:d.wide?'':null,onchange:e=>change(v=>d.wide=v)(e.currentTarget.checked)}),'Use a wider page layout'):null);
  const editSettings=el('details',{class:'edit-settings',open:revealEditor?'':null,ontoggle:e=>{revealEditor=e.currentTarget.open}},el('summary',{},'Edit page & theme'),el('div',{class:'stack'},editionControl,input('Site title',d.name,change(v=>d.name=v),{max:60}),input('Search description',d.description,change(v=>d.description=v),{max:180}),el('label',{class:'field'},el('span',{},'Theme'),themeSelect),el('p',{class:'muted'},'Payment button format: cyberpay:1234567-123-12:25 opens Bank to review a 25 CU payment.'),state.unlocked.includes('badge')?el('label',{class:'inline'},el('input',{type:'checkbox',checked:d.badge?'':null,onchange:e=>change(v=>d.badge=v)(e.currentTarget.checked)}),'Show Orbit badge'):null,input('Page title',p.title,change(v=>p.title=v),{max:60})));
  const codeInput=(key,label,placeholder)=>input(label,p.code?.[key],change(v=>{
   p.code??={html:'',css:''};p.code[key]=v;
  }),{max:studioCodeLimits[key],multiline:true,code:true,placeholder});
  const codePane=el('div',{class:'studio-code-pane stack'},el('h3',{},'Custom canvas'),el('p',{class:'muted'},'Your HTML and CSS appear below your blocks, in an isolated canvas. Scripts, forms, external resources and links are disabled. Use a Link or Button block for navigation.'),
    codeInput('html','HTML','<section class="intro"><h2>Hello, CYBERNET</h2></section>'),
    codeInput('css','CSS','.intro { padding: 2rem; border: 1px solid #a887ff; }'));
  const modeSwitcher=el('div',{class:'inline studio-modes',role:'group','aria-label':'Editor mode'},...['blocks','code'].map(value=>el('button',{type:'button',class:'subtle','aria-pressed':String(editorMode===value),click:()=>{editorMode=value;draw()}},value==='blocks'?'Blocks':'Code')));
  const useSnapshot=async snapshot=>{
   await flushDraft();
   const priorDraft=site.draft, priorPage=pageId;
   site.draft=structuredClone(snapshot);
   if(!site.draft.pages.some(x=>x.id===pageId))pageId='home';
   try{await save('Version restored to draft. Your published site is unchanged.')}
   catch(e){site.draft=priorDraft;pageId=priorPage;throw e}
  };
  const versionLabel=timestamp=>new Date(timestamp).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
  const history=el('details',{class:'studio-version-history',open:''},el('summary',{},'Version history'),
   site.published?el('div',{class:'studio-revision'},el('small',{},'Current published version'),button('Restore to draft',()=>useSnapshot(site.published))):el('p',{class:'muted'},'The first version appears after publishing.'),
   ...(site.history||[]).map(v=>el('div',{class:'studio-revision'},el('small',{},'Archived '+versionLabel(v.archived)),button('Restore to draft',()=>useSnapshot(v.site)))));
  const publishDraft=async()=>{
   await flushDraft();
   const prior=site.published;
   site.published=structuredClone(d);
   try{await save('Published to CYBERNET',true,d.id)}catch(e){site.published=prior;throw e}
  };
  const checklist=async()=>{
   await flushDraft();
   if(site.published){await publishDraft();return}
   const titlesOk=!!d.name.trim()&&d.pages.every(x=>x.title.trim());
   const linksOk=d.pages.every(x=>x.blocks.every(b=>b.type!=='link'||address(b.url)||paymentLink(b.url)));
   const status=el('p',{role:'status',class:'muted'});
   const confirmed=el('input',{type:'checkbox',required:'',onchange:e=>{commit.disabled=!titlesOk||!linksOk||!e.currentTarget.checked}});
   const commit=el('button',{type:'submit',class:'primary',disabled:''},'Publish site');
   const dialog=el('dialog',{class:'studio-checklist'});
   const form=el('form',{class:'stack',onsubmit:async e=>{
    e.preventDefault();if(!titlesOk||!linksOk||!confirmed.checked)return;
    commit.disabled=true;
    try{await publishDraft();dialog.close()}
    catch(e){status.textContent=e.message;commit.disabled=false}
   }},el('p',{class:'eyebrow'},'Draft to Publish'),el('h2',{},'First publish checklist'),el('p',{class:'muted'},'Publishing makes this site discoverable in CYBERNET Search, Directory, and Map.'),
   el('ul',{},el('li',{},'Address: '+netAddress(d.id,edition)),el('li',{},titlesOk?'Site and page titles are ready':'Give the site and every page a title'),el('li',{},linksOk?'All links have valid destinations':'Fix any unfinished links before publishing')),
   el('label',{class:'inline'},confirmed,'I checked the mobile preview'),status,
   el('div',{class:'inline'},button('Back to preview',()=>{dialog.close();preview.scrollIntoView({block:'nearest'})}),commit));
   dialog.append(form);document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
  };
  const bar=header(el('span',{class:'draft-label'},netAddress(d.id,edition)),saveLabel,
   button('Preview',()=>{preview.scrollIntoView({behavior:'smooth',block:'start'});toast('Showing the current draft')}),
   button('Publish',checklist,'primary'),
   site.published?nav(sitePath(d.id,'home',edition),'Open published site','subtle'):null);
  const sidebar=el('aside',{class:'studio-sidebar'},pages,modeSwitcher,
   editorMode==='blocks'?el('div',{class:'stack studio-block-controls'},el('h3',{},'Add a block'),controls):null,
   el('details',{class:'workspace'},el('summary',{},'Site workspace'),switcher));
  const canvas=el('div',{class:'studio-canvas'},deviceBar,preview,editorMode==='code'?codePane:el('details',{class:'studio-block-list',open:''},el('summary',{},'Page blocks'),p.blocks.length?list:el('p',{class:'muted'},'Add a block to start building this page.')));
  const inspector=el('aside',{class:'studio-inspector'},el('h3',{},'Properties'),editSettings,history);
  stage.replaceChildren(bar,el('div',{class:'studio-board studio-v10-board'},sidebar,canvas,inspector),bottom,caption);

 }
 draw();return layout
}
