import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readdir,readFile} from 'node:fs/promises';
import {signalsRoute} from '../worker/signals.mjs';

const sqlite=new DatabaseSync(':memory:');
const sql=(cmd,...args)=>sqlite.prepare(cmd).run(...args);
const q=(cmd,...args)=>{
 const s=sqlite.prepare(cmd);
 return {first:async()=>s.get(...args)||null,all:async()=>({results:s.all(...args)}),run:async()=>({meta:s.run(...args)})};
};
const snap=(id,{pages=[],text='Intro',name=id}={})=>({id,name,theme:'violet',description:'Example',pages:[{id:'home',title:'Welcome',blocks:[{type:'text',text}]},...pages.map(([id,title])=>({id,title,blocks:[]}))]});
const workspace=(draft,published=draft)=>JSON.stringify([{draft,published}]);
function update(draft,published=draft){
 sql('update creators set workspace=? where owner=?',workspace(draft,published),'creator');
}
const authname=['creator','visitor','later'];
const files=(await readdir('drizzle')).filter(n=>n.endsWith('.sql')).sort();
for(const name of files.filter(n=>n<'0004'))sqlite.exec(await readFile('drizzle/'+name,'utf8'));
for(const owner of authname){
 sql('insert into creators(owner,handle) values(?,?)',owner,owner);
 sql("insert into accounts(owner,username,display,verifier,recovery) values(?,?,?,'fixture','fixture')",owner,owner,owner);
}
const original=snap('moonbase');update(original);
sql("insert into project_follows(owner,slug,created) values('visitor','moonbase',1)");
for(const name of files.filter(n=>n>='0004'))sqlite.exec(await readFile('drizzle/'+name,'utf8'));
assert.equal(sqlite.prepare('select count(*) n from signal_events').get().n,0,'no migration backfill');
const domain='https://signals.test';
async function call(path,owner='visitor',data,expected=200){
 const method=data===undefined?'GET':'PUT',req=new Request(domain+'/'+path,{method,...(data===undefined?{}:{body:JSON.stringify(data)})});
 try{
  const r=await signalsRoute({req,path:path.split('?')[0],method,q,json:req=>req.json(),session:owner?{owner}:null});
  assert.equal(r.status,expected);
  assert.equal(r.headers.get('cache-control'),'private, no-store');
  return r.json();
 }catch(e){
  if(expected!==200){assert.equal(e.status,expected,e.message);return null}
  throw e;
 }
}
const inbox=(owner='visitor',qs='')=>call('signals/inbox'+qs,owner);
const badge=(owner='visitor')=>call('signals/badge',owner);
await call('signals/badge',null,undefined,401);
await call('signals/inbox?filter=wrong','visitor',undefined,400);
await call('signals/inbox?before=0','visitor',undefined,400);
assert.equal((await inbox()).items.length,0);
update(snap('moonbase',{name:'Secret draft title'}),original);
assert.equal((await badge()).unread,0,'autosaved draft creates no event');
const release=snap('moonbase',{pages:[['launch','Launch field notes']]});update(release);
const first=(await inbox()).items[0];assert.equal(first.kind,'New page');
assert.equal(first.href,'?site=moonbase&page=launch&tier=AG');
assert.equal(first.title,'Launch field notes');
update(snap('moonbase',{name:'Secret identical draft'}),release);
assert.equal((await badge()).unread,1,'unchanged publication creates no event');
sql("insert into project_follows(owner,slug,created) values('later','moonbase',1)");
assert.equal((await inbox('later')).items.length,0,'same-second follow excludes earlier publications');
const edit=snap('moonbase',{text:'Edited intro',pages:[['launch','Retitled field notes']]});update(edit);
const both=(await inbox()).items;
assert.equal(both[1].title,'Retitled field notes','never reveals a historical title');
assert.equal(both[0].kind,'Site updated');
const second=both[0].id;assert.equal((await inbox('later')).items.length,1);
await call('signals/read','visitor',{id:first.id});
assert.equal((await badge()).unread,1);
assert.equal((await badge('later')).unread,1);
assert.equal((await inbox('visitor','?filter=unread')).items[0].id,second);
await call('signals/read','creator',{id:second});
assert.equal(sqlite.prepare("select count(*) as n from signal_reads where owner='creator'").get().n,0);
update(snap('moonbase',{text:'Arrived while reading',pages:[['launch','Retitled field notes']]}));
await call('signals/read','visitor',{through:second});
assert.equal((await badge()).unread,1,'marks only visible snapshot, not a newly arrived update');
await call('signals/read','visitor',{id:-1},400);
await call('signals/read','visitor',{id:1,through:2},400);
sql("insert into moderation_hidden(slug,hidden_at) values('moonbase',1)");
assert.equal((await badge()).unread,0,'hidden project excluded');
assert.equal((await inbox('later')).items.length,0);
sql("delete from moderation_hidden where slug='moonbase'");
assert.ok((await inbox('later')).items.length);
sql("delete from project_follows where owner='later' and slug='moonbase'");
assert.equal((await inbox('later')).items.length,0);
sql("insert into project_follows(owner,slug,created) values('later','moonbase',1)");
assert.equal((await inbox('later')).items.length,0,'refollow does not resurrect old notifications');
update(original,null);assert.equal((await inbox()).items.length,0);
update(original);assert.equal((await inbox()).items[0].kind,'Site published');
const addArticle=(id,title)=>sql("insert into news_articles(id,owner,source,byline,title,summary,body,category,created_at,updated_at) values(?,'creator','fixture','Founder',?,'intro','body','Updates',1,1)",id,title);
addArticle('old-story','Old story');
sql("update news_articles set published_at=1 where id='old-story'");
assert.deepEqual(await call('signals/official-follow?site=cybernews'),{following:false});
await call('signals/official-follow?site=cybernews','visitor',{follow:true});
await call('signals/official-follow?site=archive','visitor',{follow:true});
await call('signals/official-follow?site=bank','visitor',{follow:true},404);
addArticle('new-story','Secret story drafts never notify');
sql("update news_articles set title='TRANSMISSION 01' where id='new-story'");
assert.ok(!(await inbox()).items.some(x=>x.slug==='cybernews'));
sql("update news_articles set published_at=2 where id='new-story'");
sql("insert into archive_entries(id,owner,title,category,name,mime,size,created) values('entry','creator','Telescope Prints','photos','scan.jpg','image/jpeg',1,1)");
assert.ok(!(await inbox()).items.some(x=>x.slug==='archive'));
sql("update archive_entries set ready=1 where id='entry'");
const official=(await inbox()).items.filter(x=>x.slug==='archive'||x.slug==='cybernews');
assert.equal(official.length,2);
assert.equal(official[1].href,'?site=cybernews&tier=CEO&article=new-story');
assert.equal(official[1].title,'TRANSMISSION 01');
assert.equal(official[0].title,'Telescope Prints');
assert.equal(official[0].href,'?site=archive&tier=CEO');
assert.ok(!(await inbox('later')).items.some(x=>x.slug==='cybernews'));
sql("delete from archive_entries where id='entry'");
assert.ok(!(await inbox()).items.some(x=>x.slug==='archive'));
await call('signals/official-follow?site=cybernews','visitor',{follow:false});
assert.ok(!(await inbox()).items.some(x=>x.slug==='cybernews'));
for(let i=0;i<250;i++)update(snap('moonbase',{text:'Release '+i}));
const page=await inbox();assert.equal(page.items.length,25);
assert.equal(page.items.at(-1).id,page.next);
assert.equal((await inbox('visitor','?before='+page.next)).items.length,25);
assert.equal((await badge()).unread,100);
assert.equal(sqlite.prepare("select count(*) as n from signal_events where slug='moonbase'").get().n,240);
await call('signals/read','visitor',{through:page.through});
assert.equal((await badge()).unread,0);
assert.equal((await inbox('visitor','?filter=unread')).items.length,0);
console.log('Verified private published-only Signals, follow boundaries, read state, moderation, official releases, pagination, and event retention.');
