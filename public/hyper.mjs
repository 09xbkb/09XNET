import {studioCodeDocument} from './studio-code.mjs';
const providerNames={gpt:'GPT',gemini:'Gemini',claude:'Claude'};
const element=(tag,cls='',txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e};
const box=(cls,...children)=>{const e=element('div',cls);e.append(...children);return e};
const btn=(s,fn,cls='hx-button')=>{const b=element('button',cls,s);b.type='button';b.onclick=fn;return b};
const link=(s,href)=>{const a=element('a','hx-button',s);a.href=href;a.dataset.nav='';return a};
const field=(s,e)=>{const l=element('label','hx-field',s);l.append(e);return l};
const icon=(label,glyph,fn,cls='')=>{const b=btn(glyph,fn,'hx-icon '+cls);b.setAttribute('aria-label',label);b.title=label;return b};
const input=(type='text',value='',placeholder='',max=0)=>{const e=element(type==='textarea'?'textarea':'input','hx-input');if(type!=='textarea')e.type=type;e.value=value||'';e.placeholder=placeholder;if(max)e.maxLength=max;return e};
function select(items,value){const e=element('select','hx-input');for(const [id,s] of items){const o=element('option','',s);o.value=id;e.append(o)}if(items.some(item=>item[0]===value))e.value=value;return e}
function submit(f,s,fn,cls='hx-button primary'){const b=element('button',cls,s);b.type='submit';b.dataset.hxAction='';f.append(b);f.onsubmit=ev=>{ev.preventDefault();fn(b)};return b}
async function api(path='',method='GET',data){const r=await fetch('/api/network/hyper'+path,{method,cache:'no-store',credentials:'same-origin',...(data!==undefined?{headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})});const j=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(j.error||'HYPERTELIGENCE is unavailable.'),{status:r.status});return j}
function frame(label,code){if(!code?.html)return element('div','hx-preview-empty','No custom canvas on this version.');const i=element('iframe','hx-preview-frame');i.title=label;i.setAttribute('sandbox','');i.referrerPolicy='no-referrer';i.srcdoc=studioCodeDocument(code);return i}

export function renderHyperPage({onBack}={}){
 const page=element('section','hx-page');page.setAttribute('aria-label','HYPERTELIGENCE');
 const side=element('aside','hx-sidebar');side.id='hyper-chats';side.setAttribute('aria-label','Saved conversations');
 const main=element('div','hx-main'),name=element('h1','hx-agent-name','HYPERTELIGENCE'),kind=element('p','hx-muted','Private agent');
 const orbit=element('span','hx-orbit');orbit.setAttribute('aria-hidden','true');
 const toggle=icon('Open chats','☰',()=>draw(!drawer),'hx-drawer-toggle');toggle.setAttribute('aria-controls',side.id);
 const close=icon('Close chats','×',()=>{draw(false);toggle.focus()},'hx-sidebar-close');
 const scrim=btn('',()=>{draw(false);toggle.focus()},'hx-backdrop');scrim.setAttribute('aria-label','Close chats');
 const openSettings=()=>{if(!busy&&agent){screen=screen==='settings'?'chat':'settings';draw(false);paint()}};
 const gear=icon('HYPERTELIGENCE settings','⚙',openSettings);
 const head=box('hx-head',box('hx-identity',toggle,orbit,box('hx-name-stack',name,kind)),gear);
 const room=element('div','hx-room'),status=element('p','hx-status');status.setAttribute('role','status');
 main.append(head,room,status);page.append(side,main,scrim);
 let drawer=false,busy=false,loaded=false,denied=false,agent=null,chats=[],active=null,screen='chat',mode='chat',query='',chatText='',buildText='',studio=null,build='new',slug='',pid='home',newSlug='',newName='',target='both',proposal=null,submittedPrompt='';
 const add=btn('＋  New chat',()=>run(()=>api('/conversations','POST',{}),j=>{state(j);chatText='';screen='chat';mode='chat';draw(false)},'Opening chat…'),'hx-button hx-new');
 const search=input('search','','Search chats',72);search.setAttribute('aria-label','Search chats');search.oninput=()=>{query=search.value;paintChats()};
 const list=element('div','hx-chat-list'),settings=btn('⚙  Settings',openSettings,'hx-button hx-side-settings');
 side.append(close,box('hx-search',element('span','','⌕'),search),add,list,settings);
 function draw(open){drawer=open;page.dataset.drawer=String(open);toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',open?'Close chats':'Open chats');scrim.hidden=!open;main.inert=open;if(open)requestAnimationFrame(()=>close.focus())}
 draw(false);page.addEventListener('keydown',e=>{if(e.key==='Escape'&&drawer){draw(false);toggle.focus()}});
 function state(j){if(Object.hasOwn(j,'agent'))agent=j.agent;if(Array.isArray(j.conversations))chats=j.conversations;if(Object.hasOwn(j,'activeConversationId'))active=j.activeConversationId}
 function note(s,error=false){status.textContent=s||'';status.classList.toggle('error',error)}
 function sync(){add.disabled=busy||!agent?.connected||!agent?.name;gear.disabled=settings.disabled=busy||!agent;room.querySelectorAll('[data-hx-action]').forEach(x=>x.disabled=busy)}
 async function run(work,done,working='Working…'){if(busy)return;busy=true;page.setAttribute('aria-busy','true');sync();note(working);try{const j=await work();loaded=true;note('');done?.(j);paint()}catch(e){loaded=true;if(e.status===401){denied=true;paint()}note(e.message||'Could not finish that request.',true)}finally{busy=false;page.removeAttribute('aria-busy');sync()}}
 function paintChats(){
  list.replaceChildren();const found=chats.filter(c=>(c.title||'New chat').toLowerCase().includes(query.trim().toLowerCase()));
  for(const c of found){
   const row=element('div','hx-chat-row'+(c.id===active?' current':'')),go=btn(c.title,()=>{if(busy)return;run(()=>api('/conversations/'+c.id),j=>{state(j);chatText='';mode='chat';screen='chat';draw(false)},'Loading chat…')},'hx-chat-open');
   if(c.id===active)go.setAttribute('aria-current','true');
   const d=element('details','hx-row-menu'),more=element('summary','','…');more.setAttribute('aria-label','Options for '+c.title);d.append(more,box('hx-row-actions',btn('Rename',()=>{
    if(busy)return;const n=input('text',c.title,'Chat title',72),f=element('form','hx-rename');n.required=true;n.setAttribute('aria-label','Chat title');f.append(n);submit(f,'Save',()=>run(()=>api('/conversations/'+c.id,'POST',{title:n.value.trim()}),state,'Renaming…'));f.append(btn('Cancel',paintChats));row.replaceChildren(f);n.focus()
   }),btn('Delete',()=>{if(!busy&&confirm('Delete this private chat?'))run(()=>api('/conversations/'+c.id,'DELETE'),j=>{state(j);chatText=''},'Deleting…')})));
   row.append(go,d);list.append(row)
  }
  if(!found.length)list.append(element('p','hx-muted',query?'No matching chats.':loaded?'No saved chats yet.':'Loading chats…'));
 }
 function paint(){
  name.textContent=agent?.name||'HYPERTELIGENCE';kind.textContent=agent?.name?'Private agent · '+(providerNames[agent.provider]||''):'CYBERNET / BT-v1';paintChats();room.replaceChildren();
  if(denied){const n=box('hx-intro',element('h2','','Sign in to HYPERTELIGENCE'),element('p','hx-muted','Conversations and your agent are private to your CYBERNET account.'),link('Go to Account','?view=account'));if(onBack)n.append(btn('Back to CYBERNET',onBack));room.append(n)}
  else if(!loaded)room.append(box('hx-intro',element('p','hx-muted','Loading your private workspace…')));
  else if(screen==='connect'||(!agent?.connected&&(screen!=='settings'||!agent)))connection();
  else if(!agent.name||screen==='settings')profile(!agent.name);
  else workspace();
  sync();
 }
 function connection(){
  const f=element('form','hx-controls'),choices=box('hx-actions'),key=input('password','','Enter your provider key',512);
  let chosen=agent?.provider||'gpt';for(const [id,s] of Object.entries(providerNames)){const b=btn(s,()=>{if(!busy){chosen=id;for(const c of choices.children)c.setAttribute('aria-pressed',String(c===b))}});b.setAttribute('aria-pressed',String(id===chosen));choices.append(b)}
  key.required=true;key.minLength=16;key.autocomplete='off';key.spellcheck=false;key.autocapitalize='none';
  f.append(choices,field('API key',key),btn('Paste key',async()=>{try{key.value=(await navigator.clipboard.readText()).trim();key.focus()}catch{note('Clipboard access was blocked. Type the key or paste with a keyboard.',true)}}),element('p','hx-muted','Saved keys are never shown. Your first message tests the connection.'));
  submit(f,'Connect',()=>run(()=>api('/connect','POST',{provider:chosen,key:key.value}),j=>{key.value='';state(j);screen='chat'},'Saving connection…'));
  const card=box('hx-intro',element('h2','','Connect a model'),element('p','hx-muted','Your selected provider receives messages and context for your requests and may charge for usage.'),f);if(agent?.connected)card.append(btn('Back to Settings',()=>{screen='settings';paint()}));room.append(card)
 }
 function profile(initial){
  const f=element('form','hx-controls'),human=input('text',agent.human,'Your name',40),nickname=input('text',agent.name,'e.g. Void',40),brief=input('textarea',agent.brief,'What can I help with?',600),memory=input('textarea',agent.memory,'Remember across chats',1000),allow=input('checkbox');
  human.required=nickname.required=true;allow.checked=!!agent.drafts;
  f.append(field('What should I call you?',human),field('What do you want to call me?',nickname),field('What should I help with?',brief));if(!initial)f.append(field('What should I remember?',memory));
  const extra=element('label','hx-check','Allow Studio draft proposals');extra.prepend(allow);f.append(extra,element('p','hx-muted','Your agent cannot publish, contact other people, or spend Cyber Units.'));
  submit(f,initial?'Save and start chat':'Save settings',()=>run(()=>api('/profile','POST',{human:human.value,name:nickname.value,brief:brief.value,memory:memory.value,drafts:allow.checked}),j=>{state(j);screen='chat'},'Saving settings…'));
  const card=box('hx-intro',element('h2','',initial?'Meet your agent':'Memory & permissions'),f);
  if(!initial){const actions=box('hx-actions',btn(agent.connected?'Switch model or key':'Connect a model',()=>{screen='connect';paint()}),btn('Back to chat',()=>{screen='chat';paint()}));if(agent.connected)actions.append(btn('Disconnect key',()=>{if(confirm('Remove the saved API key? Your profile and chats will stay.'))run(()=>api('/connection','DELETE'),j=>{state(j);screen='chat'})}));card.append(actions)}room.append(card)
 }
 function turn(log,role,text){const a=element('article','hx-turn '+role),b=box('hx-bubble',element('p','',text));if(role!=='user')b.prepend(element('strong','',agent.name));a.append(element('span',role==='user'?'hx-user-symbol':'hx-orbit',role==='user'?'●':undefined),b);log.append(a)}
 function workspace(){
  const log=element('div','hx-log');log.setAttribute('aria-label','Agent conversation');const turns=agent.messages||[];
  if(!turns.length)turn(log,'assistant','Hey, '+agent.human+'. What are we building?');for(const t of turns)turn(log,t.role,t.content);
  if(proposal&&mode==='build'){turn(log,'user',submittedPrompt);turn(log,'assistant','Draft ready. Review it before applying.');log.append(review(proposal))}
  const chat=btn('Chat',()=>{if(!busy){mode='chat';paint()}}),buildBtn=btn('Build in Studio',()=>{if(busy)return;mode='build';if(proposal){paint();return}run(()=>api('/studio'),j=>studio=j,'Loading Studio…')});chat.setAttribute('aria-pressed',String(mode==='chat'));buildBtn.setAttribute('aria-pressed',String(mode==='build'));room.append(log,box('hx-composer',box('hx-modes',chat,buildBtn),mode==='build'?buildComposer():chatComposer()));requestAnimationFrame(()=>{if(log.isConnected)log.scrollTop=log.scrollHeight})
 }
 function chatComposer(){
  const f=element('form','hx-compose'),i=input('textarea',chatText,'Message '+agent.name+'…',2000);i.rows=1;i.required=true;i.setAttribute('aria-label','Message '+agent.name);i.oninput=()=>chatText=i.value;f.append(i);
  const send=submit(f,'➤',()=>{const text=i.value.trim();if(text)run(()=>api('/chat','POST',{text,...(active?{conversationId:active}:{})}),j=>{state(j);chatText=''},'Waiting for '+agent.name+'…')},'hx-button hx-send');
  send.setAttribute('aria-label','Send message');i.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();f.requestSubmit()}};return f
 }
 function buildComposer(){
  const f=element('form','hx-controls hx-build');
  if(!agent.drafts||!studio?.enabled){f.append(element('p','hx-muted',!agent.drafts?'Enable Studio draft proposals in Settings.':'Studio is temporarily unavailable.'));if(!agent.drafts)f.append(btn('Open settings',openSettings));return f}
  if(proposal){f.append(element('p','hx-muted','Apply or discard this proposal before making another.'));return f}
  const sites=studio.sites||[],can=studio.canCreate!==false;
  if(!sites.length&&can)build='new';else if(!can&&build==='new')build='edit';
  const actions=[...(can?[['new','Create a new site draft']]:[]),['edit','Edit an existing page'],['generate','Generate a canvas on an existing page']];
  const type=select(actions,build);type.onchange=()=>{build=type.value;paint()};f.append(field('Action',type));
  if(build==='new'){
   const title=input('text',newName,'Nightshift Racing',60),address=input('text',newSlug,'nightshift-racing',32);title.required=address.required=true;address.pattern='[a-z0-9]+(?:-[a-z0-9]+)*';title.oninput=()=>newName=title.value;address.oninput=()=>newSlug=address.value;f.append(box('hx-build-fields',field('Site name',title),field('Site address · .AG',address)))
  }else{
   if(!sites.length){f.append(link('Open Studio','?view=studio'));return f}
   if(!sites.some(s=>s.slug===slug))slug=sites[0].slug;const pp=sites.find(s=>s.slug===slug).pages||[];if(!pp.some(p=>p.id===pid))pid=pp[0]?.id||'home';
   const s=select(sites.map(s=>[s.slug,s.name]),slug),p=select(pp.map(p=>[p.id,p.title]),pid),scope=select([['both','HTML and CSS'],['html','HTML only'],['css','CSS only']],target);
   s.onchange=()=>{slug=s.value;pid='home';paint()};p.onchange=()=>pid=p.value;scope.onchange=()=>target=scope.value;f.append(box('hx-build-fields',field('Your site',s),field('Page',p),...(build==='edit'?[field('Edit scope',scope)]:[])))
  }
  const p=input('textarea',buildText,'Describe the site, pages, style, or change you want…',1800);p.rows=2;p.required=true;p.oninput=()=>buildText=p.value;f.append(field('Prompt',p),element('p','hx-muted','Review first. Changes never publish automatically.'));
  submit(f,'Preview draft',()=>{const prompt=p.value.trim();if(!prompt)return;const data=build==='new'?{mode:'new',newSite:{slug:newSlug.trim(),name:newName.trim()},prompt}:{mode:build,slug,page:pid,target:build==='edit'?target:'both',prompt};run(()=>api('/studio/propose','POST',data),j=>{if(!j.proposal)throw new Error('No draft was returned.');proposal=j.proposal;submittedPrompt=prompt},'Writing your Studio draft…')});
  return f
 }
 function review(p){
  const card=element('section','hx-review');card.dataset.preview='after';card.setAttribute('aria-label','Review draft');
  card.append(element('span','hx-pill','Draft only'),element('h2','','Review draft'),element('p','hx-muted',p.slug+' · '+(p.pages?.length?p.pages.length+' page'+(p.pages.length===1?'':'s'):p.page)));
  const tabs=box('hx-preview-tabs'),after=box('hx-preview hx-after',element('h3','','After'),frame('Proposed draft canvas',p.pages?.[0]||p));
  for(const label of ['Before','After']){const b=btn(label,()=>{card.dataset.preview=label.toLowerCase();for(const c of tabs.children)c.setAttribute('aria-pressed',String(c===b))});b.setAttribute('aria-pressed',String(label==='After'));tabs.append(b)}
  if(p.pages?.length>1){const chosen=select(p.pages.map(x=>[x.id,x.title||x.id]),p.pages[0].id);chosen.onchange=()=>after.lastChild.replaceWith(frame('Proposed draft canvas',p.pages.find(x=>x.id===chosen.value)));card.append(field('Preview page',chosen))}
  const discard=btn('Discard',()=>run(()=>api('/studio/proposals/'+p.id,'DELETE'),()=>{proposal=null;note('Proposal discarded. Nothing changed.')},'Discarding…'));discard.dataset.hxAction='';
  const apply=btn('Apply to draft',()=>run(()=>api('/studio/apply','POST',{id:p.id}),()=>{proposal=null;buildText='';studio=null;mode='chat';note('Saved to Studio draft. Nothing was published.')},'Applying…'),'hx-button mint');apply.dataset.hxAction='';
  card.append(tabs,box('hx-previews',box('hx-preview hx-before',element('h3','','Before'),frame('Current draft canvas',p.before)),after),box('hx-actions',discard,apply,link('Open Studio','?view=studio')));return card
 }
 paint();void run(()=>api(),state,'');return page;
}
