import { pbkdf2, scrypt, timingSafeEqual } from 'node:crypto';
import { Buffer } from 'node:buffer';
const ISSUE=14*24*60*60, COOKIE='__Host-cybernet_session';
const USER=/^[a-z0-9][a-z0-9_-]{1,23}$/;
const CODE=/^[a-zA-Z0-9_-]{32}$/;
const SESSION=/^[a-zA-Z0-9_-]{43}$/;
const RESERVED=new Set(['admin','root','support','staff','moderator','cybernet','09xnet']);
const enc=new TextEncoder();
const now=()=>Math.trunc(Date.now()/1000);
const random=n=>Buffer.from(crypto.getRandomValues(new Uint8Array(n))).toString('base64url');
const hash=async text=>Buffer.from(await crypto.subtle.digest('SHA-256',enc.encode(text))).toString('hex');
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const input=(v,max)=>typeof v==='string'&&v.length<=max?v.trim():'';
const username=v=>input(v,24).toLowerCase();
const email=v=>input(v,254).toLowerCase();
const response=(value,headers={})=>Response.json(value,{headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}});
const cookie=(token,age)=>COOKIE+'='+token+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+age;
const SCRYPT_VERSION='scrypt-32768-8-3';
const LEGACY_VERSION='pbkdf2-sha256-600000';
const SCRYPT_CONFIG={N:32768,r:8,p:3,maxmem:40*1024*1024};
const derive=(value,salt)=>new Promise((resolve,reject)=>scrypt(value,Buffer.from(salt,'base64url'),32,SCRYPT_CONFIG,(error,key)=>error?reject(error):resolve(key)));
const deriveLegacy=(value,salt)=>new Promise((resolve,reject)=>pbkdf2(value,Buffer.from(salt,'base64url'),600000,32,'sha256',(error,key)=>error?reject(error):resolve(key)));
const verifier=async pw=>{const salt=random(16);return SCRYPT_VERSION+':'+salt+':'+(await derive(pw,salt)).toString('base64url')};
const blank=SCRYPT_VERSION+':AAAAAAAAAAAAAAAAAAAAAA:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
async function verify(pw,record){
 const [version,salt,key]=(record||blank).split(':');
 if(!/^[A-Za-z0-9_-]{22}$/.test(salt||'')||!SESSION.test(key||'')||![SCRYPT_VERSION,LEGACY_VERSION].includes(version))return false;
 let bytes;
 if(version===LEGACY_VERSION){
  // Old local/self-hosted accounts can still sign in where 600k PBKDF2 is
  // supported. Sites never created this verifier because its Worker caps it.
  try{bytes=await deriveLegacy(pw,salt)}
  catch(e){if(/iteration counts above/.test(e.message))throw fail('Use your recovery code to choose a new password for this account.',409);throw e}
 }else bytes=await derive(pw,salt);
 return timingSafeEqual(bytes,Buffer.from(key,'base64url'))&&!!record;
}
const goodPassword=pw=>typeof pw==='string'&&pw.length>=15&&pw.length<=128&&pw.trim().length>=12;
export const platformOwner=req=>req.headers.get('oai-authenticated-user-email')?req.headers.get('oai-authenticated-user-id'):null;
export async function readSession(req,q){
 const raw=(req.headers.get('cookie')||'').split(/;\s*/).find(s=>s.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);
 if(!raw||!SESSION.test(raw))return null;
 const token=await hash(raw);
 const record=await q('select a.owner,a.username,a.display,a.email,s.generation from account_sessions s join accounts a on a.owner=s.owner and a.generation=s.generation where s.token=? and s.expires>=?',token,now()).first();
 return record?{...record,token}:null;
}
async function issue(q,owner,generation,value){
 const token=random(32);
 await q('insert into account_sessions(token,owner,generation,expires) values(?,?,?,?)',await hash(token),owner,generation,now()+ISSUE).run();
 return response(value,{'Set-Cookie':cookie(token,ISSUE)});
}
async function throttle(req,q,action,id){
 const t=now(),ip=req.headers.get('cf-connecting-ip')||'shared';
 const raw=[[action+':ip:'+ip,action==='register'?10:30],[action+':global',240]];
 if(id)raw.push([action+':name:'+id,action==='login'?8:6]);
 for(const [key,cap] of raw){
  const row=await q('insert into account_limits(key,until,count) values(?,?,1) on conflict(key) do update set count=case when account_limits.until<=? then 1 else min(account_limits.count+1,100000) end, until=case when account_limits.until<=? then excluded.until else account_limits.until end returning count',await hash(key),t+900,t,t).first();
  if(row.count>cap)throw fail('Too many attempts. Try again in 15 minutes.',429);
 }
 if(crypto.getRandomValues(new Uint8Array(1))[0]<16){
  await q('delete from account_limits where key in (select key from account_limits where until<? limit 250)',t-3600).run();
  await q('delete from account_sessions where token in (select token from account_sessions where expires<? limit 250)',t).run();
 }
}
const pub=a=>({username:a.username,display:a.display,bio:a.bio,avatar:a.avatar});
const siteCard=r=>{const s=JSON.parse(r.published);const gallery=s.pages[0]?.blocks.find(b=>b.type==='gallery'||b.type==='file'&&b.file?.type?.startsWith('image/'));return {slug:r.slug,edition:r.edition,name:s.name,description:s.description,theme:s.theme,thumbnail:gallery?.file?.id||gallery?.files?.[0]?.id||null,followers:r.followers,following:!!r.following,author:r.username||null}};
const countSQL='(select count(*) from project_follows f where f.slug=w.slug) as followers, exists(select 1 from project_follows f where f.slug=w.slug and f.owner=?) as following';
const all=async st=>(await st.all()).results||[];
export async function accountRoute({req,path,method,q,db,json,session}){
 const legacy=platformOwner(req),owner=session?.owner, t=now();
 if(method==='GET'&&path==='auth/status'){
  const previous=legacy&&!owner?await q('select c.handle from creators c left join accounts a on a.owner=c.owner where c.owner=? and a.owner is null',legacy).first():null;
  return response({account:session?{username:session.username,display:session.display,emailLogin:!!session.email}:null,previous:previous?.handle||null});
 }
 if(method==='POST'&&path==='auth/register'){
  if(session)throw fail('Sign out before creating another account.',409);
  const b=await json(req,2048),name=username(b?.username), e=email(b?.email);
  if(!USER.test(name)||RESERVED.has(name))throw fail('Use 2–24 letters, numbers, hyphens, or underscores for your username.');
  if(b.email&&(!e||!/^\S+@[^\s@]+\.[^\s@]+$/.test(e)))throw fail('Enter a valid email or leave it blank.');
  if(!goodPassword(b?.password))throw fail('Use a passphrase of 15–128 characters.');
  await throttle(req,q,'register',null);
  const link=b?.keep===true;
  if(link&&(!legacy||!await q('select 1 from creators c left join accounts a on a.owner=c.owner where c.owner=? and a.owner is null',legacy).first()))throw fail('There is no previous Studio workspace to keep here.',409);
  const workspaceOwner=link?legacy:'cyber:'+crypto.randomUUID();
  // Accept an email alias only when independently verified by the Sites preview gate.
  // Unverified addresses are neither saved nor used as a recovery credential.
  const verified=e&&e===email(req.headers.get('oai-authenticated-user-email'))&&legacy?e:null;
  const rescue=random(24), sessionToken=random(32);
  const verifiedPassword=await verifier(b.password);
  try{
   await db.batch([
    ...(!link?[q('insert into creators(owner,handle) values(?,?)',workspaceOwner,name)]:[]),
    q('insert into accounts(owner,username,email,verifier,recovery,display) values(?,?,?,?,?,?)',workspaceOwner,name,verified,verifiedPassword,await hash(rescue),name),
    q('insert into account_sessions(token,owner,generation,expires) values(?,?,0,?)',await hash(sessionToken),workspaceOwner,t+ISSUE)
   ]);
  }catch(error){if(/unique constraint/i.test(error.message))throw fail('That username or verified email is already in use.',409);throw error}
  return response({username:name,recoveryCode:rescue,emailLogin:!!verified},{'Set-Cookie':cookie(sessionToken,ISSUE)});
 }
 if(method==='POST'&&path==='auth/login'){
  if(session)throw fail('You’re already signed in.',409);
  const b=await json(req,2048),identity=input(b?.identity,254).toLowerCase(),pw=b?.password;
  if(!identity||typeof pw!=='string'||pw.length>128)throw fail('Enter your username and password.');
  const a=await q('select owner,username,verifier,generation from accounts where username=? or email=? limit 1',identity,identity).first();
  await throttle(req,q,'login',a?.username||identity);
  if(!await verify(pw,a?.verifier))throw fail('Username, email, or password is incorrect.',401);
  return issue(q,a.owner,a.generation,{username:a.username});
 }
 if(method==='POST'&&path==='auth/logout'){
  if(session)await q('delete from account_sessions where token=?',session.token).run();
  return response({signedIn:false},{'Set-Cookie':cookie('',0)});
 }
 if(method==='POST'&&path==='auth/recover'){
  const b=await json(req,2048), name=username(b?.username),code=input(b?.code,32);
  if(!USER.test(name)||!CODE.test(code))throw fail('Enter your username and full recovery code.');
  if(!goodPassword(b?.password))throw fail('Use a passphrase of 15–128 characters.');
  await throttle(req,q,'recover',name);
  const oldHash=await hash(code),a=await q('select owner,recovery from accounts where username=?',name).first();
  if(!a||!timingSafeEqual(Buffer.from(a.recovery,'hex'),Buffer.from(oldHash,'hex')))throw fail('Username or recovery code is incorrect.',401);
  const newCode=random(24),newHash=await hash(newCode),token=random(32);
  const [change]=await db.batch([
   q('update accounts set verifier=?,recovery=?,generation=generation+1 where owner=? and recovery=?',await verifier(b.password),newHash,a.owner,oldHash),
   q('insert into account_sessions(token,owner,generation,expires) select ?,owner,generation,? from accounts where owner=? and recovery=?',await hash(token),t+ISSUE,a.owner,newHash)
  ]);
  if(!change.meta?.changes)throw fail('That recovery code has already been used.',409);
  return response({username:name,recoveryCode:newCode},{'Set-Cookie':cookie(token,ISSUE)});
 }
 if(method==='GET'&&path.startsWith('social/profile/')){
  const name=path.slice('social/profile/'.length);
  if(!USER.test(name))throw fail('Profile not found.',404);
  const a=await q('select owner,username,display,bio,avatar,pins from accounts where username=?',name).first();
  if(!a)throw fail('Profile not found.',404);
  const projects=(await all(q('select w.slug,w.published,w.edition,'+countSQL+' from webnames w where w.owner=? and w.published is not null and not exists(select 1 from moderation_hidden h where h.slug=w.slug) order by w.slug',owner||'',a.owner))).map(siteCard);
  const tally=await q('select count(distinct f.owner) as n from project_follows f join webnames w on w.slug=f.slug where w.owner=? and w.published is not null and not exists(select 1 from moderation_hidden h where h.slug=w.slug)',a.owner).first();
  return response({profile:pub(a),projects,pins:JSON.parse(a.pins).filter(slug=>projects.some(p=>p.slug===slug)),uniqueFollowers:tally.n,self:owner===a.owner,signedIn:!!owner});
 }
 if(method==='GET'&&path.startsWith('social/project/')){
  const slug=path.slice('social/project/'.length);
  const r=await q('select w.slug,w.owner,w.published,w.edition,a.username,'+countSQL+' from webnames w left join accounts a on a.owner=w.owner where w.slug=? and w.published is not null and not exists(select 1 from moderation_hidden h where h.slug=w.slug)',owner||'',slug).first();
  return response(r?{...siteCard(r),self:r.owner===owner,signedIn:!!owner}:{author:null,followers:0,following:false,signedIn:!!owner,self:false});
 }
 if(!path.startsWith('social/')&&!path.startsWith('auth/'))return null;
 if(!owner)throw fail('Sign in to your CYBERNET account first.',401);
 if(method==='PUT'&&path==='social/profile'){
  const b=await json(req,2048),display=input(b?.display,40),bio=input(b?.bio,180),avatar=b?.avatar;
  if(!display||typeof b.bio!=='string'||b.bio.length>180||!['violet','amber','ice','rose'].includes(avatar))throw fail('Check your display name, bio and avatar.');
  const pins=b.pins;
  if(!Array.isArray(pins)||pins.length>3||new Set(pins).size!==pins.length||pins.some(x=>typeof x!=='string'||x.length>32))throw fail('Choose up to three different published projects.');
  for(const slug of pins)if(!await q('select 1 from webnames where slug=? and owner=? and published is not null',slug,owner).first())throw fail('You can only pin your published projects.');
  await q('update accounts set display=?,bio=?,avatar=?,pins=? where owner=?',display,bio,avatar,JSON.stringify(pins),owner).run();
  return response({ok:true});
 }
 if(method==='GET'&&path==='social/following'){
  const rows=await all(q('select w.slug,w.published,w.edition,a.username,'+countSQL+' from project_follows own join webnames w on w.slug=own.slug left join accounts a on a.owner=w.owner where own.owner=? and w.published is not null and not exists(select 1 from moderation_hidden h where h.slug=w.slug) order by own.created desc limit 200',owner,owner));
  return response({projects:rows.map(siteCard)});
 }
 if(method==='PUT'&&path==='social/follow'){
  const b=await json(req,512),slug=input(b?.slug,32);
  if(!slug||typeof b.follow!=='boolean')throw fail('Choose a project to follow.');
  const target=await q('select owner from webnames w where slug=? and published is not null and not exists(select 1 from moderation_hidden h where h.slug=w.slug)',slug).first();
  if(!target)throw fail('That project is not published.',404);
  if(target.owner===owner)throw fail('You can’t follow your own project.');
  if(b.follow){
   const out=await q('insert into project_follows(owner,slug,created) select ?,?,? where (select count(*) from project_follows where owner=?)<200 on conflict(owner,slug) do nothing',owner,slug,t,owner).run();
   if(!out.meta?.changes&&!await q('select 1 from project_follows where owner=? and slug=?',owner,slug).first())throw fail('You can follow up to 200 projects.',409);
  }else await q('delete from project_follows where owner=? and slug=?',owner,slug).run();
  const total=await q('select count(*) as n from project_follows where slug=?',slug).first();
  return response({following:b.follow,followers:total.n});
 }
 throw fail('Not found.',404);
}
