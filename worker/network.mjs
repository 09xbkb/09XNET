import {messagesRoute} from './messages.mjs';
import {handleHyper} from './hyper.mjs';
import {dockRoute} from './dock.mjs';
import {signalsRoute} from './signals.mjs';
import {moderationRoute} from './moderation.mjs';
import {betaRoute} from './beta.mjs';
import {cleanStudioCode,withStudioHistory} from './studio-v10.mjs';
import {archiveRoute} from './archive.mjs';
import {newsRoute} from './news.mjs';
import {bankRoute,cosmeticStatement} from './bank.mjs';
import {editionRoute,roleOf} from './editions.mjs';
import {accountRoute,readSession} from './accounts.mjs';
import {limits,reserved,seed,validName,themes,address,paymentLink} from '../public/model.mjs';
const fileTypes=new Set(['image/png','image/jpeg','image/webp','image/gif','application/pdf']);
const products={amber:[1,25],badge:[2,50]};
const bad=(message,status=400)=>Object.assign(new Error(message),{status});
const send=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const string=(v,max,min=0)=>{if(typeof v!=='string'||v.length>max||v.trim().length<min)throw bad('One of the fields is missing or too long.');return v.trim()};
async function read(req,max){
 const len=Number(req.headers.get('content-length'));if(len>max)throw bad('This request exceeds the size limit.',413);
 if(!req.body)throw bad('No request body.');
 const stream=req.body.getReader(),parts=[];let size=0;
 for(;;){const {value,done}=await stream.read();if(done)break;size+=value.length;if(size>max){await stream.cancel();throw bad('This request exceeds the size limit.',413)}parts.push(value)}
 const out=new Uint8Array(size);let ix=0;for(const p of parts){out.set(p,ix);ix+=p.length}return out;
}
async function json(req,max=1_500_000){
 if(!req.headers.get('content-type')?.startsWith('application/json'))throw bad('Expected JSON.',415);
 const bytes=await read(req,max);try{return JSON.parse(new TextDecoder().decode(bytes))}catch{throw bad('Invalid JSON.')}
}
function data(row,files,editions,role){return {editions:Object.fromEntries(editions.map(e=>[e.slug,e.edition])),role,profile:{handle:row.handle},revision:row.revision,credits:row.credits,unlocked:Object.keys(products).filter(k=>row.cosmetics&products[k][0]),sites:JSON.parse(row.workspace),files:Object.fromEntries(files.map(f=>[f.id,{id:f.id,name:f.name,type:f.mime,size:f.bytes}]))}}
function isFile(bytes,type){
 const s=new TextDecoder().decode(bytes.slice(0,12));
 switch(type){case 'image/png':return bytes[0]===137&&s.slice(1,4)==='PNG'&&bytes[4]===13&&bytes[5]===10&&bytes[6]===26&&bytes[7]===10;
 case 'image/jpeg':return bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
 case 'image/webp':return s.startsWith('RIFF')&&s.slice(8,12)==='WEBP';
 case 'image/gif':return /^GIF8[79]a/.test(s);
 case 'application/pdf':return s.startsWith('%PDF-');default:return false;}
}
function validateSite(input,fileMap,cosmetics){
 if(!input||typeof input!=='object')throw bad('Invalid site.');
 const id=string(input.id,32,1);if(!validName(id)||reserved.has(id))throw bad('Choose an unreserved .09x address.');
 const theme=Object.hasOwn(themes,input.theme)?input.theme:'violet';if(theme==='amber'&&!(cosmetics&1))throw bad('Unlock the Amber theme before using it.');
 const pages=input.pages;if(!Array.isArray(pages)||pages.length<1||pages.length>limits.pages)throw bad('Each site needs 1 to 20 pages.');
 const seen=new Set(),clean=pages.map(p=>{
   if(!p||typeof p.id!=='string'||!validName(p.id)||seen.has(p.id)||!Array.isArray(p.blocks)||p.blocks.length>40)throw bad('Page names must be unique, with no more than 40 blocks per page.');
   seen.add(p.id);return {id:p.id,title:string(p.title,60),...cleanStudioCode(p.code),blocks:p.blocks.map(b=>{
     if(!b)throw bad('Invalid block.');
     if(b.type==='text')return {type:'text',text:string(b.text,2000)};
     if(b.type==='link'){const url=string(b.url,160);return {type:'link',text:string(b.text,120),url,button:b.button===true}}
     if(b.type==='file'){const file=fileMap.get(b.file?.id);if(!file)throw bad('An upload is missing from this account.');return {type:'file',text:string(b.text??'',160),file}}
     if(b.type==='gallery'&&Array.isArray(b.files)&&b.files.length>=2&&b.files.length<=8){const files=b.files.map(f=>fileMap.get(f?.id));if(files.some(f=>!f||!f.type.startsWith('image/')))throw bad('A gallery can only use images uploaded by you.');return {type:'gallery',files}}
     throw bad('Invalid block type.');
   })};
 });
 if(!seen.has('home'))throw bad('A home page is required.');
 return {id,name:string(input.name,60),description:string(input.description,180),theme,wide:input.wide===true,tag:'Creator',badge:!!input.badge&&!!(cosmetics&2),pages:clean};
}
function checkPublished(site){for(const p of site.pages){if(!p.title.trim())throw bad('Give every published page a title.');for(const b of p.blocks)if(b.type==='link'&&!address(b.url)&&!paymentLink(b.url))throw bad('Each published link needs a CYBERNET address or payment code.');for(const b of p.blocks)if(b.type==='link'&&!address(b.url)&&!paymentLink(b.url))throw bad('Use a valid CYBERNET destination in each link.')}if(!site.name.trim())throw bad('Give the site a name before publishing.')}
const results=async (s)=>(await s.all()).results||[];
export async function network(req,env) {
 const u=new URL(req.url),p=u.pathname.slice('/api/network/'.length),method=req.method;
 const DB=env.DB, bucket=env.BUCKET;
 if(!DB||!bucket)return send({error:'Shared storage is temporarily unavailable.'},503);
 const q=(sql,...v)=>DB.prepare(sql).bind(...v);
 try {
  if(method==='GET'&&p==='health'){await q('select 1 from creators limit 1').first();return send({ready:true})}
  if(method!=='GET'&&req.headers.get('origin')!==u.origin)throw bad('Open CYBERNET directly to make this change.',403);
  if(method==='GET'&&p==='catalog'){const rows=await results(q('select w.published,w.edition from webnames w where w.published is not null and not exists(select 1 from moderation_hidden h where h.slug=w.slug) order by w.slug limit 500'));return send({sites:rows.map(r=>({...JSON.parse(r.published),edition:r.edition}))})}
  if(method==='GET'&&p.startsWith('catalog/site/')){
   const slug=p.slice('catalog/site/'.length);if(!validName(slug))throw bad('Site not found.',404);
   const row=await q('select w.edition,w.published from webnames w where w.slug=? and w.published is not null and not exists(select 1 from moderation_hidden h where h.slug=w.slug)',slug).first();
   if(!row)throw bad('Site not found.',404);
   return send({site:{...JSON.parse(row.published),edition:row.edition}});
  }
  if(method==='GET'&&p==='map/catalog'){
   const after=u.searchParams.get('after')||'';
   if(after&&!validName(after))throw bad('Invalid orbit page.');
   const rows=await results(q('select w.slug,w.edition,w.published from webnames w where w.slug>? and w.published is not null and not exists(select 1 from moderation_hidden h where h.slug=w.slug) order by w.slug limit 101',after));
   const sites=rows.slice(0,100).map(r=>{
    const site=JSON.parse(r.published),links=new Map();
    for(const page of site.pages)for(const block of page.blocks){
     if(block.type!=='link')continue;
     const linked=address(block.url);if(linked&&linked.site!==r.slug)links.set(linked.site+':'+(linked.edition||''),linked);
    }
    return {id:r.slug,name:site.name,edition:r.edition,links:[...links.values()]};
   });
   return send({sites,next:rows.length>100?sites.at(-1).id:null});
  }
  const session=await readSession(req,q),owner=session?.owner||null;
  if(p==='messages'||p.startsWith('messages/')||p.startsWith('collabs/'))return await messagesRoute({req,path:p,method,q,db:DB,json,session,env});
  if(p==='hyper'||p.startsWith('hyper/'))return await handleHyper({request:req,env,account:session,path:p.slice('hyper'.length)||'/'});
  if(p==='dock'||p.startsWith('dock/'))return await dockRoute({req,path:p,method,q,json,session});
  if(p.startsWith('signals/'))return await signalsRoute({req,path:p,method,q,json,session});
  if(p==='report'||p.startsWith('moderation/'))return await moderationRoute({req,path:p,method,q,db:DB,json,session});
  if(p.startsWith('beta/'))return await betaRoute({req,path:p,method,q,json,session});
  if(p.startsWith('bank/'))return await bankRoute({req,path:p,method,q,db:DB,json,session,env});
  if(p.startsWith('news/'))return await newsRoute({req,path:p,method,q,db:DB,json,session,env});
  if(p.startsWith('archive/'))return await archiveRoute({req,path:p,method,q,db:DB,json,session,env});
  if(p.startsWith('editions/'))return await editionRoute({req,path:p,method,q,db:DB,json,session,env});
  if(p.startsWith('auth/')||p.startsWith('social/'))return await accountRoute({req,path:p,method,q,db:DB,json,session});
  if(method==='GET'&&p.startsWith('media/')){
   const id=p.slice(6);if(!/^[0-9a-f-]{36}$/.test(id))throw bad('Not found.',404);
   const row=await q('select * from assets where id=?',id).first();if(!row)throw bad('Not found.',404);
   if(row.owner!==owner){
    const published=await q("select 1 as ok from webnames w, json_tree(w.published) j where w.owner=? and j.key='id' and j.value=? and not exists(select 1 from moderation_hidden h where h.slug=w.slug) limit 1",row.owner,id).first();if(!published)throw bad('Not found.',404)
   }
   const file=await bucket.get(id);if(!file)throw bad('Not found.',404);
   const hdr={'Content-Type':row.mime,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",'Cross-Origin-Resource-Policy':'same-origin'};
   if(row.mime==='application/pdf')hdr['Content-Disposition']="attachment; filename*=UTF-8''"+encodeURIComponent(row.name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16));
   return new Response(file.body,{headers:hdr});
  }
  if(method==='GET'&&p==='me')return send({signedIn:!!owner,profile:session?{handle:session.username}:null});
  if(!owner)throw bad('Sign in to your CYBERNET account to use Studio.',401);
  const row=await q('select * from creators where owner=?',owner).first();
  if(!row)throw bad('Create a 09XNET profile first.',403);
  const files=()=>results(q('select * from assets where owner=? order by created',owner));
  if(method==='GET'&&p==='studio')return send(data(row,await files(),await results(q('select slug,edition from webnames where owner=?',owner)),await roleOf(q,owner)));
  if(method==='PUT'&&p==='studio'){
   const body=await json(req,750_000),state=body?.sites;
   if(!Array.isArray(state)||state.length>limits.sites||!Number.isSafeInteger(body.revision))throw bad('Invalid workspace.');
   if(body.revision!==row.revision)throw bad('Studio changed on another device. Reopen Studio before saving.',409);
   const fm=new Map((await files()).map(f=>[f.id,{id:f.id,name:f.name,type:f.mime,size:f.bytes}]));
   const old=JSON.parse(row.workspace);
   if(Object.hasOwn(body,'publish')&&body.publish!==null&&(!validName(body.publish)||!state.some(x=>x?.draft?.id===body.publish)))throw bad('Choose a site to publish.');
   const occupied=new Set();
   const clean=state.map(s=>{
    const d=validateSite(s?.draft,fm,row.cosmetics);
    if(occupied.has(d.id))throw bad('That address appears twice.');occupied.add(d.id);
    const previous=old.find(entry=>entry.draft.id===d.id);
    const x=Object.hasOwn(body,'publish')?(body.publish===d.id?d:(previous?.published??null)):(s.published==null?null:validateSite(s.published,fm,row.cosmetics));
    if(x){if(x.id!==d.id)throw bad('Published address must match the draft.');checkPublished(x)}
    return withStudioHistory(previous,d,x);
   });
   if(old.some(s=>!occupied.has(s.draft.id)))throw bad('Existing addresses cannot be removed through this action.');
   const payload=JSON.stringify(clean);if(new TextEncoder().encode(payload).byteLength>1_400_000)throw bad('Studio storage is full. Shorten your page code before saving.',413);
   let w;try{w=await q('update creators set workspace=?,revision=revision+1 where owner=? and revision=?',payload,owner,row.revision).run()}catch(err){if(/unique constraint|webnames.slug/i.test(err.message))throw bad('A creator already claimed that .09x address.',409);throw err}
   if(!w.meta?.changes)throw bad('Studio changed on another device. Reopen Studio before saving.',409);
   return send({revision:row.revision+1,history:Object.fromEntries(clean.map(entry=>[entry.draft.id,entry.history||[]]))});
  }
  if(method==='POST'&&p==='buy'){
   const body=await json(req,512),choice=Object.hasOwn(products,body?.item)?products[body.item]:null;
   if(!choice)throw bad('That cosmetic does not exist.');const [flag,cost]=choice;
   const w=await cosmeticStatement(q,owner,body.item,cost,flag).run();
   if(!w.meta?.changes)throw bad('Already owned, or not enough Orbit Credits.',409);
   const current=await q('select * from creators where owner=?',owner).first();return send({credits:current.credits,unlocked:Object.keys(products).filter(k=>current.cosmetics&products[k][0])});
  }
  if(method==='POST'&&p==='upload'){
   const type=req.headers.get('content-type'),name=string(req.headers.get('x-upload-name')||'upload',300,1);
   let decoded;try{decoded=string(decodeURIComponent(name),110,1)}catch{throw bad('Choose a shorter file name.')}
   if(!fileTypes.has(type))throw bad('Upload a JPEG, PNG, GIF, WebP, or PDF.',415);
   const bytes=await read(req,limits.file);if(!isFile(bytes,type))throw bad('The file does not match its declared type.',415);
   const id=crypto.randomUUID(),w=await q('insert into assets(id,owner,name,mime,bytes,created) select ?,?,?,?,?,? where (select coalesce(sum(bytes),0) from assets where owner=?)+?<=? and (select count(*) from assets where owner=?)<250',id,owner,decoded,type,bytes.length,Date.now(),owner,bytes.length,limits.storage,owner).run();
   if(!w.meta?.changes)throw bad('Storage limit reached (100 MB or 250 files).',413);
   try{await bucket.put(id,bytes)}catch(e){await q('delete from assets where id=? and owner=?',id,owner).run();throw e}
   return send({id,name:decoded,type,size:bytes.length},201);
  }
  if(method==='DELETE'&&p.startsWith('upload/')){
   const id=p.slice(7);
   const w=await q("delete from assets where id=? and owner=? and not exists (select 1 from creators c, json_tree(c.workspace) j where c.owner=? and j.key='id' and j.value=?)",id,owner,owner,id).run();
   if(w.meta?.changes)await bucket.delete(id);
   return send({deleted:!!w.meta?.changes});
  }
  if(method==='GET'&&p==='reports')return send({reports:await results(q('select r.slug,r.page,r.reason,r.details,r.created from reports r join webnames w on w.slug=r.slug where w.owner=? order by r.created desc limit 100',owner))});
  throw bad('Not found.',404);
 }catch(e){if(!e.status)console.error('09XNET API error',p,e.message);return send({error:e.status?e.message:'The server could not save this request. Try again.'},e.status||500)}
}
