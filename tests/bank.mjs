import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readdir,readFile } from 'node:fs/promises';
import { bankRoute, cosmeticStatement, rewardStatement } from '../worker/bank.mjs';

const db=new DatabaseSync(':memory:');
for(const name of (await readdir('drizzle')).filter(x=>x.endsWith('.sql')).sort())db.exec(await readFile('drizzle/'+name,'utf8'));
const q=(s,...v)=>{const stmt=db.prepare(s);return {
 first:async()=>stmt.get(...v)||null,
 all:async()=>({results:stmt.all(...v)}),
 run:async()=>({meta:stmt.run(...v)}),
}};
const seconds=()=>Math.floor(Date.now()/1000);
const A={owner:'bank-owner-a',username:'bank-a',token:'bank-a-token',generation:0};
const B={owner:'bank-owner-b',username:'bank-b',token:'bank-b-token',generation:0};
const C={owner:'bank-owner-c',username:'bank-c',token:'bank-c-token',generation:0};
for(const s of [A,B,C]){
 await q('insert into creators(owner,handle) values(?,?)',s.owner,s.username).run();
 await q('insert into accounts(owner,username,verifier,recovery,display) values(?,?,?,?,?)',s.owner,s.username,'test','test',s.username).run();
 await q('insert into account_sessions(token,owner,generation,expires) values(?,?,0,?)',s.token,s.owner,seconds()+600).run();
}
const base='https://cybernet.test',pw='local bank testing only 627111';
async function api(path,session,method='GET',data,expected=200,origin=base){
 try{
  const req=new Request(base+'/api/network/'+path,{method,headers:{Origin:origin},...(data?{body:JSON.stringify(data)}:{})});
  const r=await bankRoute({req,path,method,q,session,json:req=>req.json()});
  assert.equal(r.status,expected);assert.match(r.headers.get('Cache-Control'),/no-store/);
  return await r.json();
 }catch(e){if(expected<400)throw e;assert.equal(e.status,expected,e.message);return {error:e.message}}
}
await api('bank/balance',null,'GET',undefined,401);
assert.deepEqual(await api('bank/balance',A),{balance:100});
assert.deepEqual(await api('bank/status',A),{enrolled:false,unlocked:false});
await api('bank/setup',A,'POST',{passphrase:'short'},400);
await api('bank/setup',A,'POST',{passphrase:pw},403,'https://foreign.invalid');
const a=await api('bank/setup',A,'POST',{passphrase:pw},201);
const b=await api('bank/setup',B,'POST',{passphrase:pw+' B'},201);
assert.match(a.identity,/^\d{7}-\d{3}-\d{2}$/);assert.notEqual(a.identity.slice(0,7),b.identity.slice(0,7));
await api('bank/setup',A,'POST',{passphrase:pw},409);
assert.equal((await api('bank/status',A)).balance,100);
assert.deepEqual(await api('bank/status',C),{enrolled:false,unlocked:false});
await api('bank/prepare',A,'POST',{identity:a.identity,units:10},400);
await api('bank/prepare',A,'POST',{identity:b.identity,units:101},409);
assert.equal((await api('bank/balance',B)).balance,100);

const preflight=()=>api('bank/prepare',A,'POST',{identity:b.identity.replace(/-/g,''),units:70});
const p=await preflight(),p2=await preflight();
assert.equal(p.recipient,'bank-b');assert.notEqual(p2.id,p.id);
assert.equal((await api('bank/balance',A)).balance,100);
await api('bank/confirm',B,'POST',{id:p.id,passphrase:pw},404);
await api('bank/confirm',A,'POST',{id:p.id,passphrase:'not the bank passphrase'},401);
await api('bank/confirm',A,'POST',{id:p.id,passphrase:pw},403,'https://foreign.invalid');
const receipts=await Promise.all([api('bank/confirm',A,'POST',{id:p.id,passphrase:pw}), api('bank/confirm',A,'POST',{id:p.id,passphrase:pw})]);
assert.ok(receipts.every(x=>x.paid&&x.balance===30));
assert.equal((await api('bank/balance',B)).balance,170);
await api('bank/confirm',A,'POST',{id:p2.id,passphrase:pw},409);
assert.equal((await api('bank/balance',A)).balance,30);
assert.equal((await api('bank/history',A)).entries.filter(x=>x.kind==='transfer').length,1);
assert.equal((await api('bank/history',B)).entries[0].peer,'bank-a');
assert.equal((await api('bank/history',B)).entries[0].outgoing,false);

assert.equal((await cosmeticStatement(q,A.owner,'amber',25,1).run()).meta.changes,1);
assert.equal((await cosmeticStatement(q,A.owner,'amber',25,1).run()).meta.changes,0);
assert.equal((await cosmeticStatement(q,A.owner,'badge',50,2).run()).meta.changes,0);
assert.equal((await api('bank/balance',A)).balance,5);
assert.equal((await q('select cosmetics from creators where owner=?',A.owner).first()).cosmetics,1);

assert.equal((await rewardStatement(q,A.owner,'news:test-reward',12,{newsId:'test-reward'}).run()).meta.changes,0);
await q("insert into news_articles(id,owner,source,byline,title,summary,body,category,revision,created_at,updated_at,published_at) values(? ,?,'founder','Bank Test','title','summary','body','update',0,1,1,1)",'test-reward',A.owner).run();
assert.equal((await rewardStatement(q,B.owner,'news:test-reward',12,{newsId:'test-reward'}).run()).meta.changes,0);
assert.equal((await rewardStatement(q,A.owner,'news:test-reward',12,{newsId:'test-reward'}).run()).meta.changes,1);
assert.equal((await rewardStatement(q,A.owner,'news:test-reward',12,{newsId:'test-reward'}).run()).meta.changes,0);
assert.equal((await api('bank/balance',A)).balance,17);
assert.ok((await api('bank/history',A)).entries.some(x=>x.kind==='reward'&&x.units===12));

await api('bank/lock',A,'POST');
assert.deepEqual(await api('bank/status',A),{enrolled:true,unlocked:false});
await api('bank/history',A,'GET',undefined,423);
await api('bank/unlock',A,'POST',{passphrase:pw});
const clone={...A,token:'another-device'};
assert.deepEqual(await api('bank/status',clone),{enrolled:true,unlocked:false});
const stale=await api('bank/prepare',A,'POST',{identity:b.identity,units:1});
await q('update accounts set generation=generation+1 where owner=?',A.owner).run();
await api('bank/confirm',A,'POST',{id:stale.id,passphrase:pw},410);
assert.equal((await api('bank/balance',B)).balance,170);

console.log('Verified CYBERNET Bank routing identities, dedicated lock/unlock, account-private balances, same-origin payment confirmation, concurrent retry-safe debits, overspend blocking, cosmetics, and unique publisher rewards.');
