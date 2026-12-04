import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {readdirSync,readFileSync} from 'node:fs';
import {network} from '../worker/network.mjs';
import {handleHyper} from '../worker/hyper.mjs';
const sqlite=new DatabaseSync(':memory:');for(const f of readdirSync('drizzle').sort())if(f.endsWith('.sql'))sqlite.exec(readFileSync('drizzle/'+f,'utf8'));
const photos=new Map();
const env={CYBERNET_HYPER_MASTER_KEY:Buffer.alloc(32,42).toString('base64'),DB:{prepare(sql){const s=sqlite.prepare(sql);return {bind(...args){return {first:async()=>s.get(...args)||null,all:async()=>({results:s.all(...args)}),run:async()=>({meta:s.run(...args)})}}}},async batch(ss){sqlite.exec('BEGIN');try{const output=await Promise.all(ss.map(s=>s.run()));sqlite.exec('COMMIT');return output}catch(err){sqlite.exec('ROLLBACK');throw err}}},BUCKET:{put:async(k,v)=>photos.set(k,v),get:async k=>photos.has(k)?{body:photos.get(k)}:null,delete:async k=>photos.delete(k)}};
const base=Date.now(),realNow=Date.now;let now=base;Date.now=()=>now;
const keys={},a='starpilot',b='moonrunner',x='stranger';
for(const [i,user] of [a,b,x].entries()){
 sqlite.prepare('INSERT INTO creators(owner,handle) VALUES (?,?)').run(user,user);
 sqlite.prepare('INSERT INTO accounts(owner,username,display,verifier,recovery) VALUES (?,?,?,?,?)').run(user,user,user,'fixture','fixture');
 const raw=Buffer.alloc(32,1+i).toString('base64url');keys[user]=raw;
 sqlite.prepare('INSERT INTO account_sessions(token,owner,generation,expires) VALUES (?,?,0,?)').run(createHash('sha256').update(raw).digest('hex'),user,Math.floor(now/1000)+86400);
}
const site=(slug,owner,label)=>sqlite.prepare('INSERT INTO webnames(slug,owner,published,edition) VALUES (?,?,?,?)').run(slug,owner,label?JSON.stringify({name:label}):null,'AG');
site('moon-race',a,'Moon Race');site('dark-city',b,'Dark City');site('secret',b,null);site('third-world',x,'Third World');
const host='https://test.cybernet.invalid';
async function call(path,owner,body,expected=200,{photoType,origin=host,raw=false}={}){
 const headers={};if(owner)headers.cookie='__Host-cybernet_session='+keys[owner];
 const method=body===undefined?'GET':'POST';if(method==='POST')Object.assign(headers,{origin,'content-type':photoType||'application/json'});
 const res=await network(new Request(host+'/api/network/'+path,{method,headers,body:body===undefined?undefined:photoType?body:JSON.stringify(body)}),env);
 const r=raw?res:await res.json();assert.equal(res.status,expected,path+': '+(raw?res.status:JSON.stringify(r)));return r;
}
try{
 await call('messages',undefined,undefined,401);await call('hyper',undefined,undefined,401);
 await call('messages/send',a,{to:b,text:'invalid origin'},403,{origin:'https://outsider.invalid'});
 await call('messages/send',a,{to:b,text:'Hey, how about a collab?'},201);
 assert.deepEqual((await call('messages',b)).threads.map(t=>t.username),[a]);assert.deepEqual((await call('messages',x)).threads,[]);
 assert.deepEqual((await call('messages/thread?to='+b,x)).messages,[]);
 assert.equal((await call('messages/thread?to='+a,b)).messages[0].text,'Hey, how about a collab?');
 const sites=await call('collabs/sites?to='+b,a);assert.deepEqual(sites.mine.map(s=>s.slug),['moon-race']);assert.deepEqual(sites.theirs.map(s=>s.slug),['dark-city']);
 const pic=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV1sAAAAASUVORK5CYII=','base64');
 await call('messages/photo?to='+b,a,'bad photo',415,{photoType:'image/png'});await call('messages/photo?to='+b,a,pic,201,{photoType:'image/png'});
 const photo=(await call('messages/thread?to='+a,b)).messages.at(-1).photo;
 await call('messages/photo/'+photo,x,undefined,404);const img=await call('messages/photo/'+photo,b,undefined,200,{raw:true});assert.match(img.headers.get('Cache-Control'),/no-store/);assert.deepEqual(Buffer.from(await img.arrayBuffer()),pic);
 const event={title:'Lunar Courier',to:b,starts:base+60000,ends:base+3600000,left:'moon-race',right:'dark-city'};
 await call('collabs/request',a,{...event,left:'third-world'},409);await call('collabs/request',a,{...event,right:'secret'},409);await call('collabs/request',a,{...event,left:null},400);
 const {collab:{id}}=await call('collabs/request',a,event,201);await call('collabs/request',a,event,409);
 await call('collabs/action',a,{id,action:'accept'},403);await call('collabs/action',x,{id,action:'accept'},404);await call('collabs/action',b,{id,action:'accept'});
 const live='collabs/live?slug=moon-race&tier=AG';
 await call('collabs/action',a,{id,action:'configure',badge:'Lunar Ring',ready:true});
 now=base+61000;assert.deepEqual((await call(live)).collabs,[]);
 await call('collabs/action',b,{id,action:'configure',badge:'',ready:true});const visible=(await call(live)).collabs[0];
 assert.equal(visible.title,'Lunar Courier');assert.equal(visible.phase,'live');assert.equal(visible.left.badge,'Lunar Ring');assert.equal(visible.right.badge,'');assert.equal(visible.leftUser,undefined);
 assert.deepEqual((await call('collabs/live?slug=moon-race&tier=CEO')).collabs,[]);
 await call('collabs/claim',x,{id,slug:'dark-city'},404);assert.equal((await call('collabs/claim',x,{id,slug:'moon-race'})).new,true);assert.equal((await call('collabs/claim',x,{id,slug:'moon-race'})).new,false);
 await call('collabs/action',a,{id,action:'configure',badge:'New title',ready:true},409);
 sqlite.prepare('INSERT INTO moderation_hidden(slug,hidden_at) VALUES(?,?)').run('dark-city',now);assert.deepEqual((await call(live)).collabs,[]);
 now=base+3600001;assert.deepEqual((await call(live)).collabs,[]);assert.equal((await call('collabs/badges',x)).badges[0].label,'Lunar Ring');assert.deepEqual((await call('collabs/badges',a)).badges,[]);
 await call('messages/block',b,{to:a,blocked:true});await call('messages/send',a,{to:b,text:'blocked'},403);await call('messages/block',b,{to:a,blocked:false});
 await call('messages/send',a,{to:b,text:'allowed again'},201);
 const key='only-a-mocked-test-key';
 await call('hyper/connect',a,{provider:'custom',key},400);
 const fixtures=[['gpt','api.openai.com',{choices:[{message:{content:'Fixture response'}}]}],['gemini','generativelanguage.googleapis.com',{candidates:[{content:{parts:[{text:'Fixture response'}]}}]}],['claude','api.anthropic.com',{content:[{type:'text',text:'Fixture response'}]}]];
 for(const [provider,hostname,fixture] of fixtures){
  now+=20000;await call('hyper/connect',a,{provider,key});assert.equal((await call('hyper',b)).agent,null);
  const ciphertext=sqlite.prepare('SELECT secret FROM hyper_agents WHERE owner=?').get(a).secret;assert.ok(!ciphertext.includes(key));
  await call('hyper/profile',a,{name:'NOVA',human:'Pilot',brief:'Test builds',memory:'ship steady',drafts:true});
  const req=new Request(host+'/api/network/hyper/chat',{method:'POST',headers:{origin:host,'content-type':'application/json'},body:JSON.stringify({text:'Ready?'})});
  const response=await handleHyper({request:req,env,account:{owner:a},path:'/chat',fetcher:async(url,opts)=>{assert.equal(new URL(url).hostname,hostname);assert.equal(opts.redirect,'manual');assert.ok(!opts.body.includes(key));assert.equal(JSON.parse(opts.body).tools,undefined);return Response.json(fixture)}});
  const data=await response.text();assert.equal(response.status,200,data);assert.ok(!data.includes(key));assert.equal(JSON.parse(data).agent.messages.at(-1).content,'Fixture response');
  await call('hyper/chat',a,{text:key},400);
 }
 now+=20000;await call('hyper/connect',a,{provider:'gemini',key});
 const makeHyper=(fetcher)=>handleHyper({request:new Request(host+'/api/network/hyper/chat',{method:'POST',headers:{origin:host,'content-type':'application/json'},body:JSON.stringify({text:'Hey, Void'})}),env,account:{owner:a},path:'/chat',fetcher});
 const rejected=await makeHyper(async(url,opts)=>{
  assert.match(url,/gemini-3\.5-flash-lite:generateContent$/);
  assert.equal(JSON.parse(opts.body).generationConfig.thinkingConfig.thinkingLevel,'minimal');
  assert.equal(JSON.parse(opts.body).generationConfig.thinkingConfig.thinkingBudget,undefined);
  return Response.json({error:{details:[{reason:'API_KEY_INVALID'}],message:key}},{status:400});
 });
 assert.equal(rejected.status,409);const rejectText=await rejected.text();assert.match(rejectText,/Gemini rejected this API key/);assert.ok(!rejectText.includes(key));
 assert.equal(sqlite.prepare('SELECT touched FROM hyper_agents WHERE owner=?').get(a).touched,0);
 const providerQuota=await makeHyper(async()=>Response.json({error:{message:'Raw private vendor error'}},{status:429}));
 assert.equal(providerQuota.status,429);assert.match((await providerQuota.json()).error,/Gemini reported a quota or billing limit/);
 let finish,started;const startSignal=new Promise(resolve=>started=resolve);
 const first=makeHyper(async()=>{started();return new Promise(resolve=>finish=resolve)});
 await startSignal;
 const second=await makeHyper(async()=>{throw new Error('must not call provider twice')});assert.equal(second.status,409);assert.match((await second.json()).error,/still running/);
 finish(Response.json({candidates:[{content:{parts:[{text:'Hey, Pilot'}]}}]}));assert.equal((await first).status,200);
 const retry=await makeHyper(async()=>Response.json({candidates:[{content:{parts:[{text:'Ready again'}]}}]}));assert.equal(retry.status,200);
 sqlite.prepare('UPDATE hyper_agents SET calls=40 WHERE owner=?').run(a);
 const appQuota=await makeHyper(async()=>{throw new Error('must not call provider after cap')});assert.equal(appQuota.status,429);assert.match((await appQuota.json()).error,/midnight UTC/);
 assert.equal((await call('hyper',a)).agent.name,'NOVA');
}finally{Date.now=realNow}
console.log('Passed: private Messages and photos, origin checks, site ownership, live-window readiness, visit badges, blocks, and three mocked AI providers.');
