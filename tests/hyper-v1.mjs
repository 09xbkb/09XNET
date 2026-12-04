import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readdirSync,readFileSync} from 'node:fs';
import {handleHyper} from '../worker/hyper.mjs';
import {safeDraftCode} from '../worker/hyper-studio-v1.mjs';
const db=new DatabaseSync(':memory:');
for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('drizzle/'+f,'utf8'));
for(const id of ['one','two']){db.prepare('insert into creators(owner,handle) values(?,?)').run(id,id);db.prepare('insert into accounts(owner,username,display,verifier,recovery) values(?,?,?,?,?)').run(id,id,id,'v','r')}
const env={CYBERNET_HYPER_MASTER_KEY:Buffer.alloc(32,42).toString('base64'),DB:{prepare(sql){const stmt=db.prepare(sql);return {bind(...args){return {first:async()=>stmt.get(...args),all:async()=>({results:stmt.all(...args)}),run:async()=>({meta:stmt.run(...args)})}}}}}};
const KEY='TEST-HYPER-PRIVATE-MODEL-KEY',site={pages:[{id:'home',title:'Home',html:'<h1>Ice Station</h1>',css:'h1{color:cyan}'},{id:'about',title:'About',html:'<p>Researching ice.</p>',css:''}]};let result='Hello.';
const mock=async (url,opt)=>{assert.equal(url,'https://api.openai.com/v1/chat/completions');assert.equal(opt.redirect,'manual');assert.equal(opt.headers.Authorization,'Bearer '+KEY);assert.ok(!opt.body.includes(KEY));return Response.json({choices:[{message:{content:result}}]})};
async function call(path,method='GET',body,owner='one',expected=200){
 const request=new Request('https://cybernet.test/api/network/hyper'+path,{method,headers:{origin:'https://cybernet.test','content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
 const r=await handleHyper({request,env,account:owner?{owner}:null,path:path.split('?')[0],fetcher:mock});const text=await r.text();assert.ok(!text.includes(KEY));assert.equal(r.status,expected,text);return JSON.parse(text)
}
await call('/connect','POST',{provider:'gpt',key:KEY});await call('/profile','POST',{name:'Void',human:'09X',brief:'Create',memory:'Persist',drafts:true});
db.prepare('update hyper_agents set messages=? where owner=?').run(JSON.stringify([{role:'user',content:'Legacy memo'},{role:'assistant',content:'Saved'}]),'one');
const old=await call('/');assert.match(old.agent.messages[0].content,/Legacy/);assert.equal(old.activeConversationId,'legacy');assert.equal((await call('/','GET',undefined,'two')).agent,null);
const created=await call('/conversations','POST',{title:'Fresh chat'}),id=created.activeConversationId;
assert.equal(created.agent.messages.length,0);const turn=await call('/chat','POST',{text:'New message',conversationId:id});assert.equal(turn.agent.messages[1].content,'Hello.');
assert.equal((await call('/conversations/legacy')).agent.messages[0].content,'Legacy memo');
await call('/conversations/'+id,'GET',undefined,'two',409);
await call('/conversations/'+id,'POST',{title:'Renamed'});assert.ok((await call('/')).conversations.some(c=>c.title==='Renamed'));
await call('/conversations/'+id,'DELETE');assert.equal((await call('/')).conversations.length,1);
assert.throws(()=>safeDraftCode({html:'<script>alert(1)</script>',css:''},(m)=>{throw Error(m)}));
assert.throws(()=>safeDraftCode({html:'<div>fine</div>',css:'@import "x";'},(m)=>{throw Error(m)}));
result=JSON.stringify(site);const {proposal}=await call('/studio/propose','POST',{mode:'new',newSite:{slug:'ice-station',name:'Ice Station'},prompt:'Build an ice station homepage and about page'});
assert.equal(proposal.pages.length,2);assert.equal(db.prepare('select count(*) as n from webnames').get().n,0);
await call('/studio/apply','POST',{id:proposal.id},'two',404);await call('/studio/apply','POST',{id:proposal.id});
const w=()=>JSON.parse(db.prepare("select workspace from creators where owner='one'").get().workspace);
assert.equal(w()[0].published,null);assert.equal(w()[0].draft.pages[1].title,'About');assert.equal(w()[0].draft.pages[0].blocks[0].url,'09X.ice-station.AG/about');
result=JSON.stringify({html:'<h1>Better Ice Station</h1>',css:'h1{color:red}'});
const {proposal:edit}=await call('/studio/propose','POST',{mode:'edit',slug:'ice-station',page:'home',target:'html',prompt:'Improve the title'});
assert.equal(edit.before.html,'<h1>Ice Station</h1>');assert.equal(edit.css,'h1{color:cyan}');assert.equal(w()[0].draft.pages[0].code.html,'<h1>Ice Station</h1>');
db.exec("update creators set revision=revision+1 where owner='one'");await call('/studio/apply','POST',{id:edit.id},'one',409);assert.equal(w()[0].draft.pages[0].code.html,'<h1>Ice Station</h1>');
await call('/studio/proposals/'+edit.id,'DELETE');await call('/studio/apply','POST',{id:edit.id},'one',404);
console.log('HYPERTELIGENCE: legacy conversations, private isolated threads, multi-page draft, and stale proposal protection passed');
