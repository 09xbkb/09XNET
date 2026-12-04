import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readdir, readFile } from 'node:fs/promises';
import { NEWS_REWARD, newsRoute } from '../worker/news.mjs';

const sql=new DatabaseSync(':memory:');
sql.exec('PRAGMA foreign_keys=ON');
for(const file of (await readdir('drizzle')).filter(x=>x.endsWith('.sql')).sort())sql.exec(await readFile('drizzle/'+file,'utf8'));
for(const user of ['reader','founder']) {
 sql.prepare('insert into creators(owner,handle) values(?,?)').run(user,user);
 sql.prepare('insert into accounts(owner,username,verifier,recovery,display) values(?,?,?,?,?)').run(user,user,'not-used','not-used',user);
}
sql.prepare('insert into network_founder(singleton,owner) values(1,?)').run('founder');
const q=(query,...v)=>({first:async()=>sql.prepare(query).get(...v)||null,all:async()=>({results:sql.prepare(query).all(...v)}),run:async()=>({meta:sql.prepare(query).run(...v)})});
let race,failCredit;
const db={batch:async statements=>{
 if(race){race();race=null}
 sql.exec('BEGIN');
 try{
  const results=[];
  for(let i=0;i<statements.length;i++){
   if(i===1&&failCredit)throw new Error('Bank temporarily unavailable');
   results.push(await statements[i].run());
  }
  sql.exec('COMMIT');return results;
 }catch(error){sql.exec('ROLLBACK');throw error}
}};
const env={CYBERNET_NEWS_EDITOR:'e'.repeat(64),CYBERNET_NEWS_PUBLISHER:'a'.repeat(64)};
const data={title:'First bulletin',summary:'A private test bulletin.',body:'A project update.\n\nMore detail.',category:'Updates'};
async function api(path,{method='GET',owner,body,key},expect){
 const req=new Request('https://cybernet.test/api/network/'+path,{method,headers:key?{'X-CYBERNET-News-Key':key}:{}});
 const session=owner?{owner,username:owner}:null;
 let status,output;
 try{
  const response=await newsRoute({path,method,q,db,json:async()=>body,req,session,env});
  status=response.status;output=await response.json();
 }catch(error){status=error.status||500;output={error:error.message}}
 assert.equal(status,expect,JSON.stringify(output));return output;
}
const amount=()=>sql.prepare("select credits from creators where owner='founder'").get().credits;
assert.deepEqual((await api('news/feed',{},200)).articles,[]);
assert.deepEqual(await api('news/access',{},200),{canEdit:false});
assert.deepEqual(await api('news/access',{owner:'founder'},200),{canEdit:true});
await api('news/draft',{method:'POST',body:data},401);
await api('news/draft',{method:'POST',owner:'reader',body:data},403);
await api('news/editor',{owner:'reader'},403);
await api('news/draft',{method:'POST',owner:'founder',body:{...data,category:'spam'}},400);
await api('news/dot-draft',{method:'POST',body:data,key:env.CYBERNET_NEWS_PUBLISHER},404);
const original=await api('news/draft',{method:'POST',owner:'founder',body:data},201);
await api('news/article/'+original.id,{},404);
assert.deepEqual((await api('news/feed',{},200)).articles,[]);
assert.equal((await api('news/editor',{owner:'founder'},200)).drafts[0].body,data.body);
await api('news/publish/'+original.id,{method:'POST',owner:'reader',body:{revision:0}},403);
await api('news/dot-publish/'+original.id,{method:'POST',key:env.CYBERNET_NEWS_PUBLISHER,body:{revision:0}},404);
await api('news/draft/'+original.id,{method:'PUT',owner:'founder',body:{...data,title:'Revised bulletin',revision:0}},200);
const post=(id,revision,extra={})=>api('news/publish/'+id,{method:'POST',owner:'founder',body:{revision}},extra.status??200);
await post(original.id,0,{status:409});
assert.equal(amount(),100);
race=()=>sql.prepare('update news_articles set revision=revision+1 where id=?').run(original.id);
await post(original.id,1,{status:409});
assert.equal(amount(),100);
assert.deepEqual((await api('news/feed',{},200)).articles,[]);
failCredit=true;
await post(original.id,2,{status:500});
failCredit=false;
await api('news/article/'+original.id,{},404);
assert.equal(amount(),100);
assert.equal((await post(original.id,2)).reward,NEWS_REWARD);
assert.equal((await post(original.id,2)).reward,0);
const publicArticle=await api('news/article/'+original.id,{},200);
assert.equal(publicArticle.title,'Revised bulletin');
assert.equal(publicArticle.body,data.body);
assert.equal(publicArticle.author,'founder');
assert.equal(publicArticle.owner,undefined);
assert.equal((await api('news/feed',{},200)).articles[0].body,undefined);
assert.equal(amount(),100+NEWS_REWARD);
const dot=await api('news/dot-draft',{method:'POST',key:env.CYBERNET_NEWS_EDITOR,body:data},201);
await api('news/dot-publish/'+dot.id,{method:'POST',key:env.CYBERNET_NEWS_EDITOR,body:{revision:0}},404);
await api('news/dot-publish/'+dot.id,{method:'POST',key:env.CYBERNET_NEWS_PUBLISHER,body:{revision:0}},200);
assert.equal((await api('news/article/'+dot.id,{},200)).author,'XEN');
assert.equal(amount(),100+2*NEWS_REWARD);
assert.deepEqual((await api('news/editor',{owner:'founder'},200)).drafts,[]);
console.log('News: Founder-only editor, private drafts, Dot capabilities, public feed, atomic exactly-once rewards, optimistic edits, and rollback passed.');
