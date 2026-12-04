import { scrypt, timingSafeEqual } from 'node:crypto';
import { Buffer } from 'node:buffer';

const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const send=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const now=()=>Math.floor(Date.now()/1000);
const sha=async s=>Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))).toString('hex');
const random=n=>Buffer.from(crypto.getRandomValues(new Uint8Array(n))).toString('base64url');
const params={N:32768,r:8,p:3,maxmem:40*1024*1024};
const derive=(pw,salt)=>new Promise((resolve,reject)=>scrypt(pw,Buffer.from(salt,'base64url'),32,params,(e,v)=>e?reject(e):resolve(v)));
const seal=async pw=>{const salt=random(16);return salt+':'+(await derive(pw,salt)).toString('base64url')};
const reasonable=x=>typeof x==='string'&&x.length>=15&&x.length<=128&&x.trim().length>=12;
const verify=async (pw,w)=>{
 if(!reasonable(pw))return false;
 const [salt,expected]=w.verifier.split(':');
 return timingSafeEqual(await derive(pw,salt),Buffer.from(expected,'base64url'));
};
const newNumber=(n)=>{
 const max=10**n, lim=Math.floor(2**32/max)*max, rand=new Uint32Array(1);
 do{crypto.getRandomValues(rand)}while(rand[0]>=lim);
 return String(rand[0]%max).padStart(n,'0');
};
const routingCode=v=>{
 if(typeof v!=='string'||!/^(?:\d{12}|\d{7}[ -]\d{3}[ -]\d{2})$/.test(v.trim()))return null;
 return v.trim().replace(/[ -]/g,'');
};
const format=s=>s.slice(0,7)+'-'+s.slice(7,10)+'-'+s.slice(10);
const readBalance=(q,owner)=>q('select credits as balance from creators where owner=?',owner).first();

export function rewardStatement(q,owner,ref,amount,{newsId}={}){
 if(!Number.isSafeInteger(amount)||amount<1||amount>1000000||typeof ref!=='string'||ref.length>140)throw new Error('Invalid Cyber Units reward.');
 const prefix="insert into bank_ledger(ref,kind,sender,recipient,units,note,created) ";
 if(newsId)return q(prefix+"select ?, 'reward', null, ?, ?, null, ? where exists(select 1 from news_articles where id=? and owner=? and published_at is not null) on conflict(ref) do nothing",ref,owner,amount,now(),newsId,owner);
 return q(prefix+"values(?, 'reward', null, ?, ?, null, ?) on conflict(ref) do nothing",ref,owner,amount,now());
}
export function cosmeticStatement(q,owner,item,cost,flag){
 if(!((item==='amber'&&cost===25&&flag===1)||(item==='badge'&&cost===50&&flag===2)))throw new Error('Invalid Cyber Units cosmetic.');
 return q("insert into bank_ledger(ref,kind,sender,recipient,units,note,created) select ?, 'cosmetic', owner, null, ?, ?, ? from creators where owner=? and credits>=? and (cosmetics & ?)=0 on conflict(ref) do nothing", 'cosmetic:'+owner+':'+item,cost,item,now(),owner,cost,flag);
}
async function rate(q,scope,owner,max){
 const t=now(),key=await sha('bank:'+scope+':'+owner);
 const r=await q('insert into account_limits(key,until,count) values(?,?,1) on conflict(key) do update set count=case when account_limits.until<=? then 1 else min(account_limits.count+1,100000) end,until=case when account_limits.until<=? then excluded.until else account_limits.until end returning count',key,t+900,t,t).first();
 if(r.count>max)throw fail('Too many bank attempts. Wait 15 minutes and try again.',429);
}
async function costlyRate(q,req,owner){
 await rate(q,'passphrase',owner,10);
 await rate(q,'passphrase-ip',req.headers.get('cf-connecting-ip')||'shared',45);
 await rate(q,'passphrase-global','all',200);
}
async function unlocked(q,session){
 return !!await q('select 1 from bank_unlocks where token=? and owner=? and expires>=?',session.token,session.owner,now()).first();
}
async function openSession(q,session){
 await q('insert into bank_unlocks(token,owner,expires) values(?,?,?) on conflict(token) do update set expires=excluded.expires',session.token,session.owner,now()+600).run();
 if(crypto.getRandomValues(new Uint8Array(1))[0]<24){
  await q('delete from bank_unlocks where token in (select token from bank_unlocks where expires<? limit 150)',now()-600).run();
  await q('delete from bank_intents where id in (select id from bank_intents where expires<? limit 150)',now()-3600).run();
 }
}
const locked=()=>fail('Unlock CYBERNET Bank to continue.',423);

export async function bankRoute({req,path,method,q,json,session}){
 const owner=session?.owner,t=now();
 if(!owner||!session.token)throw fail('Sign into CYBERNET to open the bank.',401);
 if(method!=='GET'&&req.headers.get('origin')!==new URL(req.url).origin)throw fail('Open CYBERNET Bank directly to continue.',403);
 if(method==='GET'&&path==='bank/balance')return send(await readBalance(q,owner));
 const wallet=await q('select routing,verifier from bank_wallets where owner=?',owner).first();
 if(method==='GET'&&path==='bank/status'){
  const access=!!wallet&&await unlocked(q,session);
  return send({enrolled:!!wallet,unlocked:access,...(access?{identity:format(wallet.routing),...await readBalance(q,owner)}:{})});
 }
 if(method==='POST'&&path==='bank/setup'){
  if(wallet)throw fail('Your bank identity already exists.',409);
  const b=await json(req,2048),pw=b?.passphrase;
  if(!reasonable(pw))throw fail('Choose a dedicated bank passphrase with 15–128 characters.');
  await costlyRate(q,req,owner);
  const verifier=await seal(pw);
  for(let i=0;i<6;i++){
   const prefix=newNumber(7),code=prefix+newNumber(3)+newNumber(2);
   try{await q('insert into bank_wallets(owner,public_id,routing,verifier,created) values(?,?,?,?,?)',owner,prefix,code,verifier,t).run()}
   catch(e){
    if(!/unique constraint/i.test(e.message))throw e;
    if(await q('select 1 from bank_wallets where owner=?',owner).first())throw fail('Your bank identity already exists.',409);
    continue;
   }
   await openSession(q,session);
   return send({enrolled:true,unlocked:true,identity:format(code)},201);
  }
  throw fail('Could not assign an identity. Try again.',503);
 }
 if(!wallet)throw fail('Create a Cybernetic Identity first.',409);
 if(method==='POST'&&path==='bank/unlock'){
  const b=await json(req,2048);
  await costlyRate(q,req,owner);
  if(!await verify(b?.passphrase,wallet))throw fail('That bank passphrase was not accepted.',401);
  await openSession(q,session);
  return send({unlocked:true});
 }
 if(method==='POST'&&path==='bank/lock'){
  await q('delete from bank_unlocks where token=? and owner=?',session.token,owner).run();
  return send({unlocked:false});
 }
 if(!await unlocked(q,session))throw locked();
 if(method==='GET'&&path==='bank/history'){
  const r=await q(`select l.kind,l.units,l.note,l.created,l.sender=? as outgoing,a.username as from_user,b.username as to_user from bank_ledger l
   left join accounts a on a.owner=l.sender left join accounts b on b.owner=l.recipient
   where l.sender=? or l.recipient=? order by l.created desc,l.ref desc limit 50`,owner,owner,owner).all();
  return send({entries:(r.results||[]).map(x=>({kind:x.kind,units:x.units,note:x.note,created:x.created,outgoing:!!x.outgoing,peer:x.kind==='transfer'?(x.outgoing?x.to_user:x.from_user):null}))});
 }
 if(method==='POST'&&path==='bank/prepare'){
  const b=await json(req,1024),code=routingCode(b?.identity),units=b?.units;
  if(!code||!Number.isSafeInteger(units)||units<1||units>1000000)throw fail('Enter a complete 7–3–2 identity and 1–1,000,000 whole Cyber Units.');
  await rate(q,'prepare',owner,25);
  const target=await q('select w.owner,a.username from bank_wallets w join accounts a on a.owner=w.owner where w.routing=?',code).first();
  if(!target)throw fail('No payee matches that Cybernetic Identity.',404);
  if(target.owner===owner)throw fail('This is your own payment identity.');
  const {balance}=await readBalance(q,owner);
  if(balance<units)throw fail('Not enough Cyber Units.',409);
  const id=crypto.randomUUID(),expires=t+300;
  await q('insert into bank_intents(id,owner,token,recipient,units,expires) values(?,?,?,?,?,?)',id,owner,session.token,target.owner,units,expires).run();
  return send({id,recipient:target.username,identity:format(code),units,expires});
 }
 if(method==='POST'&&path==='bank/confirm'){
  const b=await json(req,2048),id=b?.id;
  if(typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id))throw fail('Invalid payment request.');
  const intent=await q('select recipient,units,expires from bank_intents where id=? and owner=? and token=?',id,owner,session.token).first();
  if(!intent)throw fail('Payment request was not found.',404);
  const ref='transfer:'+id;
  if(await q('select 1 from bank_ledger where ref=? and sender=?',ref,owner).first())return send({paid:true,units:intent.units,...await readBalance(q,owner)});
  if(intent.expires<t)throw fail('The review expired. Start the payment again.',410);
  await costlyRate(q,req,owner);
  if(!await verify(b.passphrase,wallet))throw fail('That bank passphrase was not accepted.',401);
  try{
   const result=await q(`insert into bank_ledger(ref,kind,sender,recipient,units,note,created)
    select ?, 'transfer', i.owner, i.recipient, i.units, null, ? from bank_intents i join bank_unlocks u on u.token=i.token and u.owner=i.owner
    join account_sessions s on s.token=i.token and s.owner=i.owner join accounts a on a.owner=s.owner and a.generation=s.generation
    where i.id=? and i.owner=? and i.token=? and i.expires>=? and u.expires>=? and s.expires>=?
    on conflict(ref) do nothing`,ref,now(),id,owner,session.token,now(),now(),now()).run();
   if(!result.meta?.changes&&!await q('select 1 from bank_ledger where ref=? and sender=?',ref,owner).first())throw fail('The review expired. Start the payment again.',410);
  }catch(e){
   if(/Insufficient Cyber Units/.test(e.message))throw fail('Not enough Cyber Units. Nothing was transferred.',409);
   if(/Recipient Cyber Units limit/.test(e.message))throw fail('This payee cannot receive more Cyber Units right now.',409);
   throw e;
  }
  return send({paid:true,units:intent.units,...await readBalance(q,owner)});
 }
 throw fail('Not found.',404);
}
