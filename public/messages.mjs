const base='/api/network/';
function node(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n}
const btn=(label,fn,cls='dm-button')=>{const b=node('button',cls,label);b.type='button';b.onclick=fn;return b};
const panel=(cls,...children)=>{const p=node('div',cls);p.append(...children);return p};
const label=(text,input)=>{const l=node('label','dm-label',text);l.append(input);return l};
async function request(path,body){const file=body instanceof Blob;const r=await fetch(base+path,{cache:'no-store',credentials:'same-origin',...(body!==undefined?{method:'POST',body:file?body:JSON.stringify(body),headers:{'Content-Type':file?body.type:'application/json'}}:{})});const data=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(data.error||'Unable to reach Messages.'),{status:r.status});return data}
const time=ms=>new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'}).format(new Date(ms));
function input(type,max,placeholder){const el=node('input','dm-input');el.type=type;if(max)el.maxLength=max;if(placeholder)el.placeholder=placeholder;return el}
function localTime(ms){const d=new Date(ms);return new Date(ms-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
const path=(route,params)=>route+'?'+new URLSearchParams(params);
let dialog,contents,heading,back,previous,generation=0;
function show(opener){
 if(!dialog){dialog=node('dialog','dm-dialog');dialog.setAttribute('aria-labelledby','cybernet-messages-title');heading=node('h2','dm-title','Messages');heading.id='cybernet-messages-title';const close=btn('×',()=>dialog.close(),'dm-icon-button');close.setAttribute('aria-label','Close Messages');back=btn('‹',()=>openInbox(),'dm-icon-button');back.setAttribute('aria-label','Back to conversations');contents=node('div','dm-contents');dialog.append(panel('dm-head',back,heading,close),contents);document.body.append(dialog);dialog.addEventListener('close',()=>{generation++;previous?.focus();contents.replaceChildren()})}
 if(!dialog.open){previous=opener||document.activeElement;dialog.showModal()}
}
function startView(text,backVisible){heading.textContent=text;back.hidden=!backVisible;contents.replaceChildren(node('p','dm-muted','Loading…'));return ++generation}
function errorBox(container,err){const p=node('p','dm-notice',err.message);container.replaceChildren(p);if(err.status===401){const a=node('a','dm-button','Go to Account');a.href='?view=account';container.append(a)}}
async function task(button,fn,notice){if(button.disabled)return;button.disabled=true;notice.textContent='';try{await fn()}catch(e){notice.textContent=e.message}finally{button.disabled=false}}
function status(){const n=node('p','dm-notice');n.setAttribute('role','status');return n}
function card(c,options={}){
 const phase={pending:'Waiting for a reply',expired:'Request expired',declined:'Declined',cancelled:'Cancelled',setup:'Setting up',scheduled:'Scheduled',live:'Live',ended:'Ended'}[c.phase]||c.phase;
 const box=panel('dm-card',node('span','dm-kicker',phase),node('h3','',c.title),node('p','dm-site-pair',c.left.label+' × '+c.right.label),node('p','dm-muted',time(c.starts)+' – '+time(c.ends)));
 if(options.private&&c.phase==='pending'){const info=status(),actions=panel('dm-actions');const choices=c.mine==='right'?[['accept','Accept'],['decline','Decline']]:[['cancel','Withdraw']];for(const [action,text] of choices){const b=btn(text,()=>task(b,async()=>{await request('collabs/action',{id:c.id,action});if(action==='accept')await openCollabStudio(undefined,c.id);else options.refresh?.()},info),'dm-button'+(action==='accept'?' primary':''));actions.append(b)}box.append(actions,info)}
 else if(options.private&&c.status==='accepted')box.append(btn('Open Collab Studio',()=>openCollabStudio(undefined,c.id)));
 return box
}
async function openInbox(opener){
 show(opener);const token=startView('Messages',false);
 try{const {threads}=await request('messages');if(token!==generation)return;const list=node('div','dm-list'),form=node('form','dm-form dm-new'),who=input('text',24,'@username');who.setAttribute('aria-label','New conversation username');who.autocapitalize='none';who.required=true;const submit=node('button','dm-button primary','New chat');submit.type='submit';form.append(who,submit);form.onsubmit=e=>{e.preventDefault();openThread(who.value)};
 for(const thread of threads){const row=btn(thread.display||thread.username,()=>openThread(thread.username),'dm-thread');row.append(node('small','dm-muted','@'+thread.username));list.append(row)}
 if(!threads.length)list.append(node('p','dm-muted','No conversations yet. Start one with a CYBERNET username.'));
 contents.replaceChildren(form,panel('dm-actions',btn('Collab Studio',()=>openCollabStudio()),btn('My badges',()=>openBadges())),list)}catch(err){if(token===generation)errorBox(contents,err)}
}
async function openThread(raw){
 const to=raw.trim().replace(/^@/,'').toLowerCase();if(!to)return;show();const token=startView('@'+to,true),url=path('messages/thread',{to}),notice=status(),log=node('div','dm-log'),list=node('div','dm-log-list'),controls=panel('dm-thread-tools');log.setAttribute('aria-label','Conversation history');log.append(list);
 const msg=input('text',2000,'Message…');msg.setAttribute('aria-label','Message');msg.autocomplete='off';const attach=btn('+',()=>{menu.hidden=!menu.hidden;attach.setAttribute('aria-expanded',String(!menu.hidden))},'dm-icon-button');attach.setAttribute('aria-label','Add to message');attach.setAttribute('aria-expanded','false');
 const file=input('file');file.hidden=true;file.accept='image/jpeg,image/png,image/webp';file.onchange=()=>{const pic=file.files?.[0];file.value='';if(pic)task(attach,async()=>{await request(path('messages/photo',{to}),pic);await refresh(true)},notice)};
 const menu=panel('dm-menu',btn('Photo',()=>{menu.hidden=true;attach.setAttribute('aria-expanded','false');file.click()}),btn('Request Collab',()=>{menu.hidden=true;attach.setAttribute('aria-expanded','false');openRequest(to,token,refresh)}));menu.hidden=true;
 const send=node('button','dm-button primary','Send');send.type='submit';const form=node('form','dm-compose');form.append(panel('dm-attach',attach,menu,file),msg,send);
 form.onsubmit=e=>{e.preventDefault();if(msg.value.trim())task(send,async()=>{await request('messages/send',{to,text:msg.value});msg.value='';await refresh(true);msg.focus()},notice)};
 contents.replaceChildren(controls,log,notice,form);controls.append(btn('Refresh',()=>refresh(true)));let marker='',historyLoaded=false,locked,fetching=false;
 function fill(messages,parent){for(const m of messages){const row=panel(m.mine?'dm-message mine':'dm-message');if(m.collab)row.append(card(m.collab,{private:true,refresh:()=>refresh(true)}));else if(m.photo){const img=node('img','dm-photo');img.loading='lazy';img.alt='Photo in conversation';img.src=base+'messages/photo/'+encodeURIComponent(m.photo);row.append(img)}else row.append(node('p','dm-bubble',m.text));row.append(node('time','dm-muted',time(m.created)));parent.append(row)}}
 async function refresh(force=false){if(token!==generation||!dialog.open)return;if(fetching){if(force)await fetching;else return}if(token!==generation||!dialog.open)return;fetching=(async()=>{try{const data=await request(url);if(token!==generation)return;
  const lock=data.blocked||data.mineBlocked;for(const field of [msg,attach,send])field.disabled=lock;
  if(locked!==data.mineBlocked||!controls.querySelector('[data-block]')){locked=data.mineBlocked;controls.querySelector('[data-block]')?.remove();const b=btn(locked?'Unblock':'Block creator',()=>task(b,async()=>{if(!locked&&!confirm('Block new messages and cancel open collabs with this creator?'))return;await request('messages/block',{to,blocked:!locked});await refresh(true)},notice));b.dataset.block='';controls.append(b)}
  if(lock)notice.textContent='This conversation cannot accept new messages.';
  const next=JSON.stringify(data.messages);if(!force&&(marker===next||historyLoaded))return;const atEnd=log.scrollHeight-log.scrollTop-log.clientHeight<75;
  marker=next;historyLoaded=false;list.replaceChildren();if(data.before){let page=data.before;const older=btn('Load older messages',()=>task(older,async()=>{const old=await request(url+'&before='+page);if(token!==generation)return;const frag=document.createDocumentFragment();fill(old.messages,frag);older.after(frag);historyLoaded=true;page=old.before;if(!page)older.remove()},notice));list.append(older)}
  fill(data.messages,list);if(!data.messages.length)list.append(node('p','dm-muted','This is the start of your conversation.'));if(atEnd||force)log.scrollTop=log.scrollHeight
 }catch(err){if(token===generation){notice.textContent=err.message;for(const field of [msg,attach,send])field.disabled=true}}})();try{await fetching}finally{fetching=false}}
 await refresh(true);
 const poll=setInterval(()=>{if(token!==generation||!dialog.open){clearInterval(poll);return}if(!document.hidden&&!contents.querySelector('.dm-request'))refresh()},6000);
}
async function openRequest(to,token,refresh){
 if(contents.querySelector('.dm-request'))return;const f=node('form','dm-request dm-card'),notice=status();f.append(node('h3','','Request Collab'),notice);contents.insertBefore(f,contents.lastElementChild);
 try{const data=await request(path('collabs/sites',{to}));if(token!==generation)return;
 if(!data.mine.length||!data.theirs.length){notice.textContent='You need a site, and the other creator needs a published site.';f.append(btn('Close',()=>f.remove()));return}
 const picker=items=>{const select=node('select','dm-input');for(const s of items){const o=node('option','',s.label+' · 09X.'+s.slug+'.'+s.edition);o.value=s.slug;select.append(o)}return select};
 const mine=picker(data.mine),theirs=picker(data.theirs),name=input('text',64,'Lunar Courier'),starts=input('datetime-local'),ends=input('datetime-local');
 name.required=starts.required=ends.required=true;starts.value=localTime(Date.now()+60000);ends.value=localTime(Date.now()+86400000);
 const submit=node('button','dm-button primary','Send request');submit.type='submit';f.append(label('Event name',name),label('Your site',mine),label('Their site',theirs),panel('dm-dates',label('Starts',starts),label('Ends',ends)),node('p','dm-muted','Nothing goes live until both creators are ready.'),panel('dm-actions',submit,btn('Cancel',()=>f.remove())));f.onsubmit=e=>{e.preventDefault();task(submit,async()=>{await request('collabs/request',{to,title:name.value,left:mine.value,right:theirs.value,starts:new Date(starts.value).getTime(),ends:new Date(ends.value).getTime()});if(token===generation){f.remove();await refresh(true)}},notice)};name.focus();
 }catch(err){if(token===generation){notice.textContent=err.message;f.append(btn('Close',()=>f.remove()))}}
}
export async function openCollabStudio(opener,focusId){
 show(opener);const token=startView('Collab Studio',true);
 try{const {collabs}=await request('collabs/studio');if(token!==generation)return;contents.replaceChildren(node('p','dm-muted','Each creator edits their own site. Leave the badge blank for a link-only collab.'));
 const ordered=focusId?[...collabs.filter(c=>c.id===focusId),...collabs.filter(c=>c.id!==focusId)]:collabs;
 if(!ordered.length)contents.append(node('p','dm-muted','Start a collab from the ＋ menu in Messages.'));
 for(const c of ordered){const section=card(c,{private:c.phase==='pending',refresh:()=>openCollabStudio(undefined,focusId)});contents.append(section);if(!['setup','scheduled','live'].includes(c.phase))continue;
 const ready=c.mine==='left'?c.leftReady:c.rightReady,peer=c.mine==='left'?c.rightReady:c.leftReady,notice=status();section.append(node('p','dm-muted','You: '+(ready?'ready':'draft')+' · Partner: '+(peer?'ready':'draft')),notice);
 if(c.phase!=='live'){const badge=input('text',48,'No badge (link only)');badge.value=c[c.mine].badge||'';section.append(label('Optional visitor badge',badge),node('p','dm-muted','Visitors can claim your badge while the collab is live and keep it after.'));for(const [next,title] of ready?[[false,'Return to draft']]:[[false,'Save draft'],[true,'Mark ready']]){const b=btn(title,()=>task(b,async()=>{await request('collabs/action',{id:c.id,action:'configure',badge:badge.value,ready:next});await openCollabStudio(undefined,c.id)},notice),'dm-button'+(next?' primary':''));section.append(b)}}
 const cancel=btn('Cancel collab',()=>task(cancel,async()=>{if(!confirm('End this collab for both sites? Earned badges will remain.'))return;await request('collabs/action',{id:c.id,action:'cancel'});await openCollabStudio(undefined,c.id)},notice));section.append(cancel);
 }}catch(err){if(token===generation)errorBox(contents,err)}
}
async function openBadges(){show();const token=startView('My badges',true);try{const {badges}=await request('collabs/badges');if(token!==generation)return;contents.replaceChildren();for(const b of badges)contents.append(panel('dm-card',node('span','dm-kicker','✧ Earned badge'),node('h3','',b.label),node('p','dm-muted',b.title+' · '+time(b.issued))));if(!badges.length)contents.append(node('p','dm-muted','Badges from live collabs stay here after events end.'))}catch(err){if(token===generation)errorBox(contents,err)}}
export function mountMessages({openButton}){if(!openButton||openButton.dataset.dmMounted)return;openButton.dataset.dmMounted='true';openButton.addEventListener('click',()=>openInbox(openButton))}
export async function renderLiveCollabs(container,{slug,tier}){
 if(!container||!slug||!tier)return;try{const data=await request(path('collabs/live',{slug,tier}));if(!container.isConnected)return;container.replaceChildren();for(const c of data.collabs){const left=c.left.slug===slug,other=left?c.right:c.left,own=left?c.left:c.right,box=card(c),visit=node('a','dm-button','Visit '+other.label);visit.href=path('',{site:other.slug,tier:other.edition});box.append(visit);
  if(own.badge&&data.signedIn){const notice=status(),claim=btn('Claim '+own.badge,()=>task(claim,async()=>{const res=await request('collabs/claim',{id:c.id,slug});notice.textContent=res.new?'Badge earned. Find it in Messages → My badges.':'You already have this badge.'},notice),'dm-button primary');box.append(claim,notice)}
  container.append(box)}
 }catch{/* do not block site reading */}
}
