import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {Miniflare,Response as PortableResponse} from 'miniflare';
import {build} from 'esbuild';
const provider='https://generativelanguage.googleapis.com',api='/v1beta/models/gemini-3.5-flash-lite:generateContent';
const fakeKey='fake-qa-key-not-a-live-key';let requests=[];
const outboundService=async req=>{
 requests.push({url:req.url,method:req.method,usesFixtureKey:req.headers.get('x-goog-api-key')===fakeKey});
 if(req.url!==provider+api)return new PortableResponse('Unexpected test host',{status:500});
 if(requests.length===1)return new PortableResponse('',{status:302,headers:{location:'https://other.invalid/capture'}});
 return PortableResponse.json({candidates:[{content:{parts:[{text:'Worker replies correctly'}]}}]});
};
const code=(await build({stdin:{contents:`import {handleHyper} from './worker/hyper.mjs'; export default {fetch(request,env){return handleHyper({request,env,account:{owner:'worker-fixture'},path:new URL(request.url).pathname})}};`,resolveDir:process.cwd(),sourcefile:'hyper-fixture.mjs'},bundle:true,write:false,format:'esm',platform:'browser'})).outputFiles[0].text;
const mf=new Miniflare({modules:true,script:code,compatibilityDate:'2026-05-15',d1Databases:['DB'],bindings:{CYBERNET_HYPER_MASTER_KEY:Buffer.alloc(32,42).toString('base64')},outboundService});
try{
 const db=await mf.getD1Database('DB');
 for(const file of readdirSync('drizzle').sort().filter(x=>x.endsWith('.sql'))){
  for(const part of readFileSync('drizzle/'+file,'utf8').split('--> statement-breakpoint').map(x=>x.trim()).filter(Boolean))await db.prepare(part).run();
 }
 await db.prepare('INSERT INTO creators(owner,handle) VALUES (?,?)').bind('worker-fixture','qa').run();
 await db.prepare('INSERT INTO accounts(owner,username,display,verifier,recovery) VALUES (?,?,?,?,?)').bind('worker-fixture','qa','QA','fixture','fixture').run();
 async function post(path,data,expected){const r=await mf.dispatchFetch('http://localhost'+path,{method:'POST',headers:{origin:'http://localhost','content-type':'application/json'},body:JSON.stringify(data)});const j=await r.json();assert.equal(r.status,expected,JSON.stringify(j));return j}
 await post('/connect',{provider:'gemini',key:fakeKey},200);
 await post('/profile',{name:'Void',human:'QA',brief:'',memory:'',drafts:false},200);
 assert.match((await post('/chat',{text:'hello'},502)).error,/unexpected redirect/);
 const chat=await post('/chat',{text:'hello'},200);assert.equal(chat.agent.messages.at(-1).content,'Worker replies correctly');assert.deepEqual(requests,Array.from({length:2},()=>({url:provider+api,method:'POST',usesFixtureKey:true})));
 console.log('Worker runtime: provider HTTP reached, redirects blocked, then retry succeeds through D1.');
}finally{await mf.dispose()}
