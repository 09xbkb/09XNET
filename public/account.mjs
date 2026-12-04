import {request,mediaURL} from './api.mjs';
import {sitePath,netAddress,paymentLink,paymentPath} from './model.mjs';

const profilePath=name=>'?view=profile&user='+encodeURIComponent(name);
const showcase={
 profile:{display:'09X',username:'09x',bio:'Building my own corner of the web.',avatar:'violet'},
 uniqueFollowers:0,
 projects:[
  {name:'CYBERNEWS',slug:'cybernews',edition:'CEO',followers:0,sample:'radio'},
  {name:'The Archive',slug:'archive',edition:'CEO',followers:0,sample:'orbit'},
  {name:'CYBERNET Bank',slug:'bank',edition:'CEO',followers:0,sample:'console'}
 ]
};
const fields={
 username:{autocomplete:'username',maxlength:'24',autocapitalize:'off',spellcheck:'false',required:''},
 password:{type:'password',maxlength:'128',autocomplete:'current-password',required:''},
 newPassword:{type:'password',maxlength:'128',minlength:'15',autocomplete:'new-password',required:''}
};
function field(el,label,name,props={},value=''){
 const input=el('input',{...props,name});input.value=value;
 return el('label',{class:'cy-field'},el('span',{},label),input);
}
const button=(el,text,attrs={})=>el('button',{type:'button',class:'subtle',...attrs},text);
const wordBox=(el,wordmark,path)=>el('div',{class:'cy-address'},wordmark(),el('span',{},path));
function actionForm(el,heading,inputs,action,submitText,...extra){
 const status=el('p',{class:'cy-status',role:'status'}),submit=el('button',{type:'submit',class:'primary'},submitText);
 return el('form',{class:'cy-form',onsubmit:async evt=>{
  evt.preventDefault();if(submit.disabled)return;const form=evt.currentTarget;submit.disabled=true;status.textContent='One moment…';
  try{await action(Object.fromEntries(new FormData(form)),form);status.textContent=''}
  catch(error){status.textContent=error.message;form.querySelector('[type=password]')?.focus()}
  finally{submit.disabled=false}
 }},el('h2',{},heading),...inputs,submit,...extra,status);
}
function followButton(ctx,project,signedIn,onUpdate){
 const {el,nav}=ctx;
 if(!signedIn)return nav('?view=account','Sign in to follow','subtle');
 const b=button(el,project.following?'Following':'Follow',{'aria-pressed':String(!!project.following)});
 b.onclick=async()=>{
  b.disabled=true;
  try{const result=await request('social/follow',{method:'PUT',data:{slug:project.slug,follow:!project.following}});Object.assign(project,result);b.textContent=project.following?'Following':'Follow';b.setAttribute('aria-pressed',String(project.following));await onUpdate?.(result)}
  catch(e){ctx.toast(e.message)}
  finally{b.disabled=false}
 };
 return b;
}
function projectCard(ctx,project,opts={}){
 const {el,nav}=ctx;
 const number=el('small',{class:'cy-count'},project.followers+' '+(project.followers===1?'follower':'followers'));
 return el('li',{class:'cy-project'},el('div',{class:'cy-project-art '+(project.sample||project.theme||'violet'),'aria-hidden':'true'},project.thumbnail?el('img',{src:mediaURL(project.thumbnail),alt:'',loading:'lazy'}):!project.sample?el('span',{},project.slug.slice(0,2).toUpperCase()):null),
  el('div',{class:'cy-project-copy'},nav(sitePath(project.slug),project.name,'cy-project-name'),el('span',{class:'muted'},netAddress(project.slug,project.edition)),project.author&&opts.showAuthor?nav(profilePath(project.author),'@'+project.author,'muted'):null,number),
  opts.sample?el('span',{class:'cy-sample-follow','aria-hidden':'true'},'Official'):!opts.self?followButton(ctx,project,opts.signedIn,async r=>{number.textContent=r.followers+' '+(r.followers===1?'follower':'followers');await opts.changed?.()}):null);
}
function maker(ctx,v,opts={}){
 const {el,nav,wordmark}=ctx;
 const initials=v.profile.display.trim().split(/\s+/).slice(0,2).map(s=>s.length<4?s:s[0]).join('').slice(0,3).toUpperCase();
 const tally=el('strong',{},String(v.uniqueFollowers));
 const pins=(v.pins||[]).map(id=>v.projects.find(x=>x.slug===id)).filter(Boolean);
 const cards=opts.sample?v.projects:pins;
 const remaining=opts.sample?[]:v.projects.filter(x=>!pins.includes(x));
 async function changed(){const next=await request('social/profile/'+encodeURIComponent(v.profile.username));tally.textContent=next.uniqueFollowers}
 return el('article',{class:'cy-maker'},wordBox(el,wordmark,'CYBERNET / @'+v.profile.username),
  el('div',{class:'cy-maker-grid'},
   el('aside',{class:'cy-side'},opts.sample&&el('p',{class:'cy-example'},'Example profile'),el('div',{class:'cy-avatar '+v.profile.avatar,'aria-hidden':'true'},initials),
    el('h1',{},v.profile.display),el('p',{class:'cy-handle muted'},'@'+v.profile.username),el('p',{class:'cy-bio'},v.profile.bio||''),
    el('div',{class:'cy-stats'},el('div',{},el('strong',{},String(v.projects.length)),el('span',{},'Published projects')),
     el('div',{},tally,el('span',{},'Unique project followers'))),
    v.self&&el('div',{class:'cy-profile-actions'},button(el,'Edit profile',{click:()=>editProfile(ctx,v)}),nav('?view=studio','Studio','subtle'),nav('?view=following','Following','subtle'))),
   el('div',{class:'cy-projects'},
    el('h2',{},cards.length?'Pinned projects':'Projects'),
    cards.length?el('ul',{},cards.map(p=>projectCard(ctx,p,{sample:opts.sample,self:v.self,signedIn:v.signedIn,changed}))):!remaining.length?el('p',{class:'muted'},v.self?'Publish a project in Studio and pin it here.':'No published projects yet.'):null,
    remaining.length?(cards.length?el('h2',{class:'cy-all-title'},'All projects'):null):null,
    remaining.length?el('ul',{},remaining.map(p=>projectCard(ctx,p,{self:v.self,signedIn:v.signedIn,changed}))):null
  )));
}
function showDialog(el,...children){
 const modal=el('dialog',{class:'cy-dialog'},...children);document.body.append(modal);
 modal.addEventListener('close',()=>modal.remove(),{once:true});modal.showModal();return modal;
}
function editProfile(ctx,v){
 const {el,refresh,toast}=ctx;
 const avatars=['violet','amber','ice','rose'];
 const form=actionForm(el,'Edit profile',[
  field(el,'Display name','display',{maxlength:'40',required:''},v.profile.display),
  field(el,'Bio','bio',{maxlength:'180'},v.profile.bio),
  el('label',{class:'cy-field'},el('span',{},'Avatar color'),el('select',{name:'avatar'},avatars.map(x=>el('option',{value:x,selected:x===v.profile.avatar?'':null},x)))),
  v.projects.length?el('fieldset',{},el('legend',{},'Pin up to 3 projects'),v.projects.map(p=>el('label',{class:'cy-check'},el('input',{type:'checkbox',name:'pins',value:p.slug,checked:v.pins.includes(p.slug)?'':null}),p.name))):null
 ],async (data,form)=>{
  await request('social/profile',{method:'PUT',data:{...data,pins:new FormData(form).getAll('pins')}});
  modal.close();await refresh();toast('Profile updated.');
 },'Save profile',button(el,'Cancel',{click:()=>modal.close()}));
 const modal=showDialog(el,form);
}
function showCode(ctx,result,next){
 const {el,go}=ctx;
 const code=el('input',{readonly:'','aria-label':'Recovery code',value:result.recoveryCode});
 const hint=el('p',{class:'muted',role:'status'},'Save it now. It will not be shown again.');
 const modal=showDialog(el,el('div',{class:'cy-form'},el('h2',{},'Save your recovery code'),el('p',{},'Use this one-time code if you ever forget your password. Nobody else needs it.'),code,hint,
  button(el,'Copy code',{click:async()=>{try{await navigator.clipboard.writeText(result.recoveryCode);hint.textContent='Copied.'}catch{code.select();hint.textContent='Select and copy the code.'}}}),
  button(el,'I saved it',{class:'primary',click:()=>modal.close()})));
 modal.addEventListener('cancel',e=>e.preventDefault());
 modal.addEventListener('close',()=>go(next),{once:true});
}
function recover(ctx,returnTo){
 const {el}=ctx;
 const form=actionForm(el,'Reset password',[
  el('p',{class:'muted'},'Use the recovery code you saved when you created the account. Email resets are not configured in this preview.'),
  field(el,'Username','username',fields.username),
  field(el,'Recovery code','code',{required:'',maxlength:'32',spellcheck:'false',autocapitalize:'off'}),
  field(el,'New password','password',fields.newPassword)
 ],async data=>{const result=await request('auth/recover',{method:'POST',data});modal.close();showCode(ctx,result,returnTo(result.username))},'Reset password',button(el,'Cancel',{click:()=>modal.close()}));
 const modal=showDialog(el,form);
}
export async function openAccount(ctx){
 const {el,nav,panel,wordmark,refresh,go}=ctx;
 const params=new URLSearchParams(location.search),mode=params.get('next');
 const pay=paymentLink('cyberpay:'+(params.get('pay')||'')+':'+(params.get('amount')||''));
 const next=name=>mode==='studio'?'?view=studio':mode==='bank'?(pay?paymentPath(pay):'?site=bank&tier=CEO'):profilePath(name);
 let status;
 try{status=await request('auth/status')}catch(error){return panel('CYBERNET ACCOUNT','Account unavailable',error.message,button(el,'Try again',{class:'primary',click:refresh}))}
 const account=status.account;
 if(account){
  try{
   const [v,units]=await Promise.all([request('social/profile/'+encodeURIComponent(account.username)),request('bank/balance').catch(()=>null)]);
   return el('section',{class:'cy-account cy-owner'},maker(ctx,v),el('aside',{class:'cy-settings cy-form'},
    el('h2',{},'Account'),el('p',{class:'muted'},'Signed in as @'+account.username),
    units&&el('div',{class:'cy-private-units'},el('strong',{},new Intl.NumberFormat().format(units.balance)+' CU'),el('small',{class:'muted'},'Cyber Units · Only you can see this')),
    nav('?site=bank&tier=CEO','Open Bank','subtle'),
    nav(profilePath(account.username),'View profile','subtle'),nav('?view=studio','Open Studio','primary'),nav('?view=foundation','Foundation access','subtle'),nav('?view=beta','Beta desk','subtle'),
    button(el,'Sign out',{click:async()=>{try{await request('auth/logout',{method:'POST'});await refresh()}catch(e){ctx.toast(e.message)}}})
   ));
  }catch(e){return panel('CYBERNET ACCOUNT','Account unavailable',e.message,button(el,'Try again',{click:refresh}))}
 }
 const create=actionForm(el,'Create account',[
  field(el,'Username','username',fields.username,status.previous||''),
  field(el,'Recovery email','email',{type:'email',maxlength:'254',autocomplete:'email',placeholder:'Optional'}),
  field(el,'Password','password',{...fields.newPassword,placeholder:'15 characters or more'}),
  status.previous&&el('label',{class:'cy-check'},el('input',{type:'checkbox',name:'keep',checked:''}),'Keep my existing Studio work')
 ],async data=>{const result=await request('auth/register',{method:'POST',data:{...data,keep:data.keep==='on'}});showCode(ctx,result,next(result.username))},'Create account');
 const sign=actionForm(el,'Sign in',[
  field(el,'Username or verified email','identity',{...fields.username,maxlength:'254'}),
  field(el,'Password','password',fields.password)
 ],async data=>{const result=await request('auth/login',{method:'POST',data});await go(next(result.username))},'Sign in',
 button(el,'Forgot password?',{class:'cy-link',click:()=>recover(ctx,next)}));
 return el('section',{class:'cy-account'},el('h1',{class:'sr-only'},'CYBERNET accounts'),el('aside',{class:'cy-auth'},create,sign,
   el('p',{class:'cy-footnote muted'},'Use your username to sign in, or your email if it matches your verified preview login. Save the one-time recovery code; this preview doesn’t send email resets.')),
  maker(ctx,showcase,{sample:true}));
}
export async function openMaker(ctx,name){
 const {el,panel,nav}=ctx;
 try{const data=await request('social/profile/'+encodeURIComponent(name||''));return el('section',{class:'cy-account cy-public'},maker(ctx,data))}
 catch(e){return panel('CYBERNET PROFILE',e.status===404?'Profile not found':'Profile unavailable',e.message,nav('?view=directory','Browse directory','subtle'))}
}
export async function openFollowing(ctx){
 const {el,panel,nav,refresh}=ctx;
 try{const r=await request('social/following');return panel('CYBERNET','Following','Published projects you follow.',r.projects.length?el('ul',{class:'cy-follow-list'},r.projects.map(p=>projectCard(ctx,p,{signedIn:true,showAuthor:true,changed:refresh}))):nav('?view=directory','Find projects','subtle'))}
 catch(e){return panel('CYBERNET','Following',e.message,nav('?view=account','Open Account','primary'))}
}
export async function openProjectSocial(ctx,slug){
 const {el,nav}=ctx;
 try{
  const item=await request('social/project/'+encodeURIComponent(slug));if(!item.author)return null;
  const count=el('span',{},item.followers+' followers');
  return el('aside',{class:'cy-project-social'},nav(profilePath(item.author),'@'+item.author,'subtle'),count,
   item.self?null:followButton(ctx,{...item,slug},item.signedIn,({followers})=>{count.textContent=followers+' '+(followers===1?'follower':'followers')}));
 }catch{return null}
}

export async function openFoundation(ctx){
 const {el,nav,panel,toast,refresh}=ctx;
 const tiers=el('section',{class:'cy-tiers','aria-label':'Address tiers'},
  ...[
   ['AG','Agency','The default tier for every creator.'],
   ['FD','Foundation','The 09X Foundation’s invite-only tier. Includes a wider page layout.'],
   ['CEO','Founder','Reserved for projects made by the CYBERNET founder.']
  ].map(([suffix,title,detail])=>el('article',{},el('h2',{},'.'+suffix+' · '+title),el('code',{},netAddress('example',suffix)),el('p',{},detail)))
 );
 const content=(actions)=>panel('09X FOUNDATION','CYBERNET address tiers','09X is CYBERNET’s address prefix. Try 09X.CYBERNEWS.CEO in Search. These are internal addresses, not browser domains.',tiers,actions);
 let access;
 try{access=await request('editions/access')}catch(e){return content(e.status===401?nav('?view=account','Open Account','primary'):el('p',{class:'muted'},e.message))}
 const status=el('p',{class:'muted',role:'status'},access.role==='founder'?'Founder access enabled.':access.role==='foundation'?'Foundation access enabled.':'Your account has Agency access.');
 async function change(button,fn){button.disabled=true;try{await fn();await refresh()}catch(e){status.textContent=e.message}finally{button.disabled=false}}
 if(access.canClaim){
  const claim=button(el,'Activate Founder access',{class:'primary'});
  claim.onclick=()=>change(claim,async()=>{await request('editions/founder',{method:'POST'});toast('Founder access linked to this account.')});
  return content(el('div',{class:'cy-form cy-tier-tools'},el('h2',{},'Founder setup'),el('p',{class:'muted'},'Link Founder access to this CYBERNET account. Only this account can publish .CEO projects or manage Foundation access.'),claim,status));
 }
 if(access.role!=='founder')return content(status);
 return content(el('div',{class:'cy-tier-tools'},status,nav('?view=moderation','Founder Console','primary'),
  actionForm(el,'Grant Foundation access',[
   field(el,'CYBERNET username','username',{...fields.username,maxlength:'25',placeholder:'@username'}),
   el('p',{class:'muted'},'Grant access to an existing account. This does not change who can open the CYBERNET site.')
  ],async data=>{await request('editions/member',{method:'PUT',data:{username:data.username,grant:true}});await refresh();toast('Foundation access granted.')},'Grant .FD access'),
  el('div',{class:'cy-form'},el('h2',{},'Foundation members'),
   access.members.length?el('ul',{class:'cy-member-list'},access.members.map(name=>{
    const revoke=button(el,'Review removal');
    revoke.onclick=()=>{
     const confirm=button(el,'Remove access',{class:'primary'});
     const dialog=showDialog(el,el('div',{class:'cy-form'},el('h2',{},'Remove @'+name+'?'),el('p',{},'Their .FD projects will switch to .AG. Their content stays intact.'),confirm,button(el,'Cancel',{click:()=>dialog.close()})));
     const note=el('p',{class:'muted',role:'status'});confirm.parentNode.append(note);
     confirm.onclick=async()=>{confirm.disabled=true;try{await request('editions/member',{method:'PUT',data:{username:name,grant:false}});dialog.close();await refresh();toast('Foundation access removed.')}catch(e){note.textContent=e.message;confirm.disabled=false}};
    };
    return el('li',{},nav(profilePath(name),'@'+name),revoke)
   })):el('p',{class:'muted'},'No Foundation members yet.')
  )));
}
