import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {archiveRoute} from '../worker/archive.mjs';
const sqlite=new DatabaseSync(':memory:');
sqlite.exec(`
create table accounts(owner text primary key, username text not null);
create table network_founder(singleton integer primary key,owner text);
create table foundation_members(owner text primary key);
create table archive_contributors(owner text primary key references accounts(owner),granted integer not null);
create table archive_entries(id text primary key, owner text not null references accounts(owner),title text not null,description text not null default '',category text not null,name text not null,mime text not null,size integer not null,created integer not null,ready integer not null default 0);
insert into accounts values('founder','09x'),('member','curator'),('guest','reader');
insert into network_founder values(1,'founder');
`);
const q=(sql,...args)=>{const st=sqlite.prepare(sql);return {first:async()=>st.get(...args)||null,all:async()=>({results:st.all(...args)}),run:async()=>({meta:st.run(...args)})}};
const assets=new Map();
const env={BUCKET:{
 put:async(k,v)=>{assets.set(k,v)},
 get:async(k,o)=>{const v=assets.get(k);return v?{body:o?.range?v.slice(o.range.offset,o.range.offset+o.range.length):v}:null},
 delete:async k=>assets.delete(k)
}};
const base='https://preview.test';
const request=async (path,{owner,method='GET',headers={},data,body,origin=base}={})=>{
 const out=new Headers(headers);if(method!=='GET')out.set('Origin',origin);if(data!==undefined){out.set('Content-Type','application/json');body=JSON.stringify(data)}
 const req=new Request(base+'/api/network/'+path,{method,headers:out,body});
 try{return await archiveRoute({req,path:path.split('?')[0],method,q,json:async(req)=>req.json(),session:owner?{owner}:null,env})}
 catch(e){if(e.status)return Response.json({error:e.message},{status:e.status});throw e}
};
const read=async (...args)=>(await request(...args)).json();
const upload=(owner,name,body,title='Test file',category='')=>({owner,method:'POST',headers:{'X-Archive-Name':encodeURIComponent(name),'X-Archive-Title':encodeURIComponent(title),'X-Archive-Category':category},body});
assert.deepEqual(await read('archive/list'),{entries:[],next:null});
assert.equal((await read('archive/access',{owner:'founder'})).canManage,true);
assert.equal((await read('archive/access',{owner:'guest'})).canUpload,false);
assert.equal((await request('archive/upload',upload('guest','x.txt','abc'))).status,403);
assert.equal((await request('archive/upload',upload(null,'x.txt','abc'))).status,401);
const grant={username:'@Curator',grant:true};
assert.equal((await request('archive/contributor',{owner:'founder',method:'PUT',data:grant,origin:'https://wrong.test'})).status,403);
assert.equal((await request('archive/contributor',{owner:'guest',method:'PUT',data:grant})).status,403);
assert.equal((await request('archive/contributor',{owner:'founder',method:'PUT',data:grant})).status,200);
assert.deepEqual((await read('archive/access',{owner:'founder'})).contributors,['curator']);
assert.equal((await request('archive/upload',upload('member','x.html','<html>'))).status,415);
assert.equal((await request('archive/upload',upload('member','x.png','not PNG'))).status,415);
assert.equal((await request('archive/upload',upload('member','x.txt',new Uint8Array(20_000_001)))).status,413);
const pdf=await read('archive/upload',upload('member','report.pdf','%PDF- test','100% Report','books'));
const png=await read('archive/upload',upload('member','scene.png',new Uint8Array([137,80,78,71,13,10,26,10,0,0]),'Landscape'));
assert.equal(assets.size,2);
assert.equal((await read('archive/list?category=photos')).entries[0].id,png.id);
assert.equal((await read('archive/list?category=books')).entries[0].category,'books');
assert.equal((await read('archive/list?q=%25')).entries[0].id,pdf.id);
assert.equal((await read('archive/list?q=nonexistent')).entries.length,0);
const inline=await request('archive/file/'+png.id,{headers:{Range:'bytes=0-3'}});
assert.equal(inline.status,206);
assert.equal(inline.headers.get('Content-Range'),'bytes 0-3/10');
assert.equal(inline.headers.get('Content-Type'),'image/png');
assert.equal((await inline.arrayBuffer()).byteLength,4);
const ignored=await request('archive/file/'+png.id,{headers:{Range:'bytes=50-'}});
assert.equal(ignored.status,416);
const doc=await request('archive/file/'+pdf.id);
assert.match(doc.headers.get('Content-Disposition'),/^attachment/);
assert.equal(doc.headers.get('Content-Type'),'application/octet-stream');
await request('archive/contributor',{owner:'founder',method:'PUT',data:{...grant,grant:false}});
assert.equal((await request('archive/upload',upload('member','x.txt','text'))).status,403);
assert.equal((await read('archive/list')).entries.length,2);
sqlite.prepare("insert into archive_entries values('hidden','founder','x','','photos','x','image/png',100000000,0,0)").run();
assert.equal((await read('archive/list')).entries.length,2);
assert.equal((await request('archive/upload',upload('founder','x.txt','text'))).status,413);
console.log('Verified Archive permissions, upload limits, safe files, search, range, and contributor revocation.');
