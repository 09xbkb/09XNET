import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {cleanStudioCode,withStudioHistory} from '../worker/studio-v10.mjs';
import {framePolicy,presentationalHTML,studioCodeDocument,studioCodeFrame} from '../public/studio-code.mjs';
import {network} from '../worker/network.mjs';

assert.deepEqual(cleanStudioCode(),{});
assert.deepEqual(cleanStudioCode({html:' ',css:''}),{});
assert.deepEqual(cleanStudioCode({html:'<h1>Hello</h1>'}),{code:{html:'<h1>Hello</h1>',css:''}});
assert.throws(()=>cleanStudioCode({html:'é'.repeat(8001)}),{status:400});
assert.throws(()=>cleanStudioCode({css:'é'.repeat(6001)}),{status:400});

const html=presentationalHTML(`<main class="layout" onclick="ignored"><h1>Hello &amp; welcome</h1><script>discarded</script><p id='sample' title='<b>' aria-label="A label">Some 3 < 4 text</p><a href='https://example.test'>Plain text</a><form><input><button>Fake button</button></form><svg><foreignObject><img src='https://example.test'></foreignObject></svg><meta http-equiv="refresh" content="0; url=https://example.test"></main>`);
assert.match(html,/<main class="layout"><h1>Hello &amp; welcome<\/h1>/);
assert.match(html,/<p id="sample" title="&lt;b&gt;" aria-label="A label">Some 3 &lt; 4 text<\/p>/);
assert.doesNotMatch(html,/<(?:script|input|button|form|meta|svg|img|a)\b|onclick=|https:\/\/|discarded/);
const doc=studioCodeDocument({html:'<section>Hi</section>',css:`html { color: purple } /* </style><meta http-equiv=refresh> */`});
assert.equal(doc.split('</style>').length,2,'only the intended style closing tag survives');
assert.ok(doc.includes(framePolicy));
assert.ok(doc.includes("default-src 'none'"));
assert.ok(doc.includes("form-action 'none'"));
assert.ok(doc.includes('<section>Hi</section>'));
const fakeEl=(tag,attrs,...children)=>({tag,attrs,children});
const frame=studioCodeFrame(fakeEl,{title:'Studio demo',code:{html:'<p>Demo</p>'}}).children[1];
assert.deepEqual([frame.tag,frame.attrs.sandbox,frame.attrs.referrerpolicy],['iframe','','no-referrer']);
assert.ok(!('allow' in frame.attrs)&&!('src' in frame.attrs));
assert.equal(studioCodeFrame(fakeEl,{}),null);

let item={draft:{},published:{title:'initial'}};
for(let i=0;i<10;i++)item=withStudioHistory(item,{title:'draft'}, {title:'revision '+i},i);
assert.equal(item.history.length,5);
assert.equal(item.history[0].site.title,'revision 8');
assert.equal(item.history[0].archived,9);
const preserved=withStudioHistory(item,{title:'private draft'},item.published);
assert.deepEqual(preserved.history,item.history);
const large=withStudioHistory({published:{body:'⚡'.repeat(100_000)},history:item.history},{},{});
assert.deepEqual(large.history,item.history,'a large snapshot will not expand the archive');
if(process.argv.includes('--unit')){console.log('Studio canvas and history unit tests passed');process.exit(0)}

const db=new DatabaseSync(':memory:');
for(const name of (await readdir('drizzle')).sort())if(name.endsWith('.sql'))db.exec(await readFile('drizzle/'+name,'utf8'));
const bucket=new Map();
const env={DB:{prepare(sql){const s=db.prepare(sql);return{bind(...v){return{first:async()=>s.get(...v)||null,all:async()=>({results:s.all(...v)}),run:async()=>({meta:s.run(...v)})}}}},async batch(statements){db.exec('begin');try{const r=await Promise.all(statements.map(s=>s.run()));db.exec('commit');return r}catch(e){db.exec('rollback');throw e}}},BUCKET:{put:async(id,b)=>bucket.set(id,b),get:async id=>bucket.has(id)?{body:bucket.get(id)}:null,delete:async id=>bucket.delete(id)}};
const base='https://cybernet.test';
let cookie;
async function call(path,{method='GET',json,c=undefined,status=200,body,headers={}}={}){
 if(method!=='GET')headers.origin=base;
 if((c??cookie)&&c!==false)headers.cookie=c??cookie;
 if(json!==undefined){headers['content-type']='application/json';body=JSON.stringify(json)}
 const res=await network(new Request(base+'/api/network/'+path,{method,headers,body}),env);
 assert.equal(res.status,status,path+' '+await res.clone().text());
 return res;
}
const post=(json,status=200)=>({method:'POST',json,status});
const put=(revision,draft,published,publish)=>({method:'PUT',json:{revision,sites:[{draft,published}],publish}});
const response=await call('auth/register',post({username:'studioartist',password:'Only a test password for Studio 2026'}));
cookie=response.headers.get('set-cookie').split(';')[0];
const upload=await (await call('upload',{method:'POST',headers:{'content-type':'image/gif','X-Upload-Name':'demo.gif'},body:new TextEncoder().encode('GIF89a_test'),status:201})).json();
const site=(name,html,blocks=[])=>({id:'studio-demo',name,description:'A safe canvas demo',theme:'violet',pages:[{id:'home',title:name,blocks,code:{html,css:'.moon { color: violet }'}}]});
let draft=site('Prototype','<p>Private draft</p>',[{type:'file',file:upload}]);
let save=await (await call('studio',put(0,draft,draft,null))).json();
assert.deepEqual(await (await call('catalog')).json(),{sites:[]},'autosave must never publish');
let workspace=await (await call('studio')).json();
assert.equal(workspace.sites[0].draft.pages[0].code.html,'<p>Private draft</p>');
assert.equal(workspace.sites[0].published,null);
save=await (await call('studio',put(save.revision,draft,draft,'studio-demo'))).json();
const first=await (await call('catalog/site/studio-demo')).json();
assert.equal(first.site.pages[0].code.html,'<p>Private draft</p>');
let changed=site('Second edition','<h2 class="moon">Published</h2>');
save=await (await call('studio',put(save.revision,changed,changed,null))).json();
assert.deepEqual(await (await call('catalog/site/studio-demo')).json(),first,'draft autosave leaves the public snapshot untouched');
save=await (await call('studio',put(save.revision,changed,changed,'studio-demo'))).json();
assert.equal(save.history['studio-demo'][0].site.name,'Prototype');
assert.deepEqual(await (await call('upload/'+upload.id,{method:'DELETE'})).json(),{deleted:false},'historical assets survive delete attempts');
workspace=await (await call('studio')).json();
const restored=workspace.sites[0].history[0].site;
await call('studio',put(save.revision,restored,workspace.sites[0].published,null));
workspace=await (await call('studio')).json();
assert.equal(workspace.sites[0].draft.name,'Prototype');
assert.equal(workspace.sites[0].published.name,'Second edition');
await call('studio',{c:false,status:401});
console.log('Studio canvas isolation, draft-only autosave, publication, retained assets, and restore passed');
