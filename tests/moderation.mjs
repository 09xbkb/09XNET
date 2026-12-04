import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readdir,readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {network} from '../worker/network.mjs';

const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
for(const filename of (await readdir('drizzle')).sort().filter(s=>s.endsWith('.sql')))db.exec(await readFile('drizzle/'+filename,'utf8'));
const media='77777777-7777-4777-a777-777777777777';
const env={DB:{prepare(sql){const st=db.prepare(sql);return{bind(...v){return{
 first:async()=>st.get(...v)||null, all:async()=>({results:st.all(...v)}),run:async()=>({meta:st.run(...v)}),
}}}}},BUCKET:{get:async id=>id===media?{body:new Uint8Array([137,80,78,71,13,10,26,10])}:null}};
const host='https://cybernet-moderation.test',jar=new Map();
for(const [i,owner] of ['founder','creator','visitor'].entries()){
 db.prepare('INSERT INTO creators(owner,handle) VALUES(?,?)').run(owner,owner);
 db.prepare('INSERT INTO accounts(owner,username,display,verifier,recovery) VALUES(?,?,?,?,?)').run(owner,owner,owner,'fixture','fixture');
 const token=String(i).repeat(43);
 db.prepare('INSERT INTO account_sessions(token,owner,generation,expires) VALUES(?,?,0,?)').run(createHash('sha256').update(token).digest('hex'),owner,Math.floor(Date.now()/1000)+3600);
 jar.set(owner,token);
}
db.exec("INSERT INTO network_founder(singleton,owner) VALUES(1,'founder')");
db.prepare('INSERT INTO assets(id,owner,name,mime,bytes,created) VALUES(?,?,?,?,?,?)').run(media,'creator','image.png','image/png',8,Date.now());
const slug='alpine-station';
const published={id:slug,name:'Alpine Station',theme:'violet',description:'Beta demo',pages:[
 {id:'home',title:'Station Home',blocks:[{type:'file',file:{id:media,name:'image.png',type:'image/png',size:8}}]},
 {id:'extra',title:'Extra',blocks:[]},
]};
db.prepare('UPDATE creators SET workspace=? WHERE owner=?').run(JSON.stringify([{draft:published,published}]),'creator');

async function api(path,{owner,method='GET',data,origin=host,status=200,raw=false}={}){
 const headers=new Headers();
 if(owner)headers.set('cookie','__Host-cybernet_session='+jar.get(owner));
 if(method!=='GET')headers.set('origin',origin);
 if(data)headers.set('content-type','application/json');
 const response=await network(new Request(host+'/api/network/'+path,{method,headers,body:data?JSON.stringify(data):null}),env);
 const result=raw?await response.arrayBuffer():await response.json();
 assert.equal(response.status,status,raw?path:JSON.stringify(result));
 return result;
}
const report=(page,extra={})=>api('report',{owner:'visitor',method:'POST',data:{slug,page,reason:'spam',details:'Sample note for search'},status:201,...extra});
const queue=(suffix='',opts={})=>api('moderation/queue'+suffix,{owner:'founder',...opts});
const action=(action,opts={},expected={})=>api('moderation/action',{owner:'founder',method:'POST',data:{...opts,action},...expected});
await queue('',{owner:null,status:401});
await queue('',{owner:'visitor',status:403});
await action('restore',{slug},{owner:'visitor',status:403});
await api('social/follow',{owner:'visitor',method:'PUT',data:{slug,follow:true}});
assert.equal((await api('social/profile/creator')).projects[0].slug,slug);
await api('media/'+media,{raw:true});
await report('missing',{status:404});
await report('home',{origin:'https://different.test',status:403});
await report('home',{data:{slug:'cybernews',page:'home',reason:'spam'},status:404});
await report('home');
await report('home',{status:409});
await report('extra',{data:{slug,page:'extra',reason:'abuse'}});
assert.equal((await api('reports',{owner:'creator'})).reports.length,2);
const before=await queue('?q=sample%20note');
assert.equal(before.reports.length,1);
const primary=before.reports[0];
assert.equal(primary.slug,slug);
assert.equal(primary.reporter,undefined);
assert.equal(primary.decision,null);
assert.equal((await queue('?q=09X.ALPINE-STATION.AG')).reports.length,2);
await action('hide',{id:primary.id,created:primary.created},{owner:'creator',status:403});
await action('hide',{id:primary.id,created:primary.created},{origin:'https://different.test',status:403});
assert.deepEqual(await action('hide',{id:primary.id,created:primary.created}),{reviewed:true,hidden:true});
await action('hide',{id:primary.id,created:primary.created},{status:409});
assert.equal((await api('catalog')).sites.length,0);
await api('catalog/site/'+slug,{status:404});
assert.equal((await api('map/catalog')).sites.length,0);
assert.equal((await api('social/project/'+slug)).author,null);
assert.equal((await api('social/profile/creator')).projects.length,0);
assert.equal((await api('social/following',{owner:'visitor'})).projects.length,0);
await api('media/'+media,{status:404});
await api('media/'+media,{raw:true,owner:'creator'});
assert.equal((await api('studio',{owner:'creator'})).sites[0].published.name,published.name);
await report('home',{status:404});
const changed={...published,name:'Alpine Station v2'};
db.prepare('UPDATE creators SET workspace=? WHERE owner=?').run(JSON.stringify([{draft:changed,published:changed}]),'creator');
await api('catalog/site/'+slug,{status:404}); // Republishing cannot bypass a hide.
const open=await queue();
assert.equal(open.hidden.length,1);
assert.equal(open.reports.length,1);
const extra=open.reports[0];
await action('dismiss',{id:extra.id,created:extra.created});
assert.equal((await queue('?status=reviewed')).reports.length,2);
await action('restore',{slug});
await action('restore',{slug},{status:409});
assert.equal((await api('catalog/site/'+slug)).site.name,changed.name);
assert.equal((await api('social/following',{owner:'visitor'})).projects.length,1);
const final=await queue();
assert.equal(final.hidden.length,0);
assert.equal(final.reports.length,0);
assert.deepEqual(final.history.map(x=>x.action),['restore','dismiss','hide']);
assert.equal(db.prepare('SELECT count(*) AS n FROM reports').get().n,2);
console.log('CYBERNET moderation: founder authorization, same-origin reporting, audit, hidden routes and restoration passed.');
