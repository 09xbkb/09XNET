import {roleOf} from './editions.mjs';

const MAX_FILE=20_000_000, MAX_TOTAL=100_000_000, MAX_ITEMS=80;
const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CATEGORIES=new Set(['photos','videos','pdfs','documents','books','files']);
const allowed={
 png:['image/png','photos',true, b=>starts(b,[137,80,78,71,13,10,26,10])],
 jpg:['image/jpeg','photos',true,b=>starts(b,[255,216,255])],
 webp:['image/webp','photos',true,b=>has(b,0,'RIFF')&&has(b,8,'WEBP')],
 gif:['image/gif','photos',true,b=>has(b,0,'GIF87a')||has(b,0,'GIF89a')],
 mp4:['video/mp4','videos',true,b=>has(b,4,'ftyp')],
 webm:['video/webm','videos',true,b=>starts(b,[26,69,223,163])&&new TextDecoder().decode(b.slice(0,48)).includes('webm')],
 pdf:['application/pdf','pdfs',false,b=>has(b,0,'%PDF-')],
 txt:['text/plain','documents',false,textual],
 md:['text/markdown','documents',false,textual],
 csv:['text/csv','documents',false,textual],
 docx:['application/vnd.openxmlformats-officedocument.wordprocessingml.document','documents',false,zip],
 epub:['application/epub+zip','books',false,b=>zip(b)&&has(b,30,'mimetypeapplication/epub+zip')],
 zip:['application/zip','files',false,zip]
};
allowed.jpeg=allowed.jpg;
function starts(b,magic){return b.length>=magic.length&&magic.every((x,i)=>b[i]===x)}
function has(b,at,magic){return b.length>=at+magic.length&&[...magic].every((ch,i)=>b[at+i]===ch.charCodeAt(0))}
function zip(b){return starts(b,[80,75,3,4])||starts(b,[80,75,5,6])}
function textual(b){try{const value=new TextDecoder('utf-8',{fatal:true}).decode(b);return !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)}catch{return false}}
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const response=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const normalize=(value,max)=>typeof value==='string'?value.trim().slice(0,max):'';
const key=id=>'archive/content/'+id;

function meta(req,header,max){
 try{return normalize(decodeURIComponent(req.headers.get(header)||''),max)}
 catch{throw fail('Invalid upload metadata.')}
}
async function bytes(req){
 const contentLength=req.headers.get('content-length');
 if(contentLength!==null&&Number(contentLength)>MAX_FILE)throw fail('The file is over the 20 MB limit.',413);
 const r=req.body?.getReader();if(!r)throw fail('Choose a file.');
 const chunks=[];let total=0;
 try{
  while(true){const {done,value}=await r.read();if(done)break;total+=value.byteLength;if(total>MAX_FILE){await r.cancel();throw fail('The file is over the 20 MB limit.',413)}chunks.push(value)}
 }finally{r.releaseLock()}
 if(total===0)throw fail('The file is empty.');
 if(chunks.length===1)return chunks[0];
 const content=new Uint8Array(total);let offset=0;
 for(const chunk of chunks){content.set(chunk,offset);offset+=chunk.length}
 return content;
}
const data=r=>({id:r.id,title:r.title,description:r.description,category:r.category,name:r.name,mime:r.mime,size:r.size,created:r.created,author:r.username});
const query=(v)=>'%'+v.replace(/[\\%_]/g,'\\$&')+'%';
async function rights(q,session){
 if(!session?.owner)return {role:'guest',upload:false};
 const role=await roleOf(q,session.owner);
 return {role,upload:role==='founder'||!!await q('select owner from archive_contributors where owner=?',session.owner).first()};
}
function disposition(name,inline){return (inline?'inline':'attachment')+"; filename*=UTF-8''"+encodeURIComponent(name).replace(/['()!*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase())}
function rangeValue(raw,size){
 if(!raw)return null;
 const m=/^bytes=(\d*)-(\d*)$/.exec(raw);if(!m||!m[1]&&!m[2])return false;
 const start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2]));
 const end=m[1]&&m[2]?Math.min(size-1,Number(m[2])):size-1;
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=size||end<start)return false;
 return {offset:start,length:end-start+1,end};
}
export async function archiveRoute({req,path,method,q,db,json,session,env}){
 const params=new URL(req.url).searchParams;
 if(method!=='GET'&&req.headers.get('origin')!==new URL(req.url).origin)throw fail('Open CYBERNET directly to make this change.',403);
 if(method==='GET'&&path==='archive/list'){
  const term=normalize(params.get('q'),80),category=params.get('category')||'',rawOffset=params.get('offset')||'0';
  if(category&&!CATEGORIES.has(category))throw fail('Choose a valid collection.');
  if(!/^\d{1,6}$/.test(rawOffset))throw fail('Invalid archive page.');
  const offset=Number(rawOffset);
  const rows=(await q("select e.*,a.username from archive_entries e join accounts a on a.owner=e.owner where e.ready=1 and (?='' or e.category=?) and (?='' or e.title like ? escape '\\' or e.description like ? escape '\\' or e.name like ? escape '\\') order by e.created desc,e.id asc limit 25 offset ?",category,category,term,query(term),query(term),query(term),offset).all()).results;
  return response({entries:rows.slice(0,24).map(data),next:rows.length>24?offset+24:null});
 }
 if(method==='GET'&&path.startsWith('archive/file/')){
  const id=path.slice('archive/file/'.length);
  if(!ID.test(id))throw fail('File not found.',404);
  const row=await q('select name,mime,category,size from archive_entries where id=? and ready=1',id).first();
  if(!row)throw fail('File not found.',404);
  const inline=['photos','videos'].includes(row.category)&&params.get('download')!=='1';
  const range=rangeValue(req.headers.get('range'),row.size);
  if(range===false)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+row.size,'Cache-Control':'no-store'}});
  const obj=await env.BUCKET.get(key(id),range?{range:{offset:range.offset,length:range.length}}:undefined);
  if(!obj?.body)throw fail('File not found.',404);
  const headers={'Content-Type':inline?row.mime:'application/octet-stream','Content-Disposition':disposition(row.name,inline),'Content-Length':String(range?range.length:row.size),'Accept-Ranges':'bytes','Content-Security-Policy':"default-src 'none'; sandbox",'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin','Cache-Control':'private, no-store'};
  if(range)headers['Content-Range']='bytes '+range.offset+'-'+range.end+'/'+row.size;
  return new Response(obj.body,{status:range?206:200,headers});
 }
 const access=await rights(q,session);
 if(method==='GET'&&path==='archive/access'){
  const list=access.role==='founder'?(await q('select a.username from archive_contributors c join accounts a on a.owner=c.owner order by a.username').all()).results:[];
  const quota=access.upload?(await q('select count(*) as count,coalesce(sum(size),0) as total from archive_entries where owner=?',session.owner).first()):null;
  return response({canUpload:access.upload,canManage:access.role==='founder',contributors:list.map(x=>x.username),used:quota?.total||0,entries:quota?.count||0,limits:{file:MAX_FILE,total:MAX_TOTAL,entries:MAX_ITEMS}});
 }
 if(method==='PUT'&&path==='archive/contributor'){
  if(access.role!=='founder')throw fail('Only the Founder manages archive contributors.',403);
  const b=await json(req,1024);const username=normalize(b?.username,64).replace(/^@/,'').toLowerCase();
  if(!/^[a-z0-9][a-z0-9_-]{1,23}$/.test(username)||typeof b?.grant!=='boolean')throw fail('Enter an existing CYBERNET username.');
  const target=await q('select owner from accounts where username=?',username).first();
  if(!target)throw fail('That account was not found.',404);
  if(target.owner===session.owner)throw fail('The Founder already has archive access.');
  if(b.grant)await q('insert into archive_contributors(owner,granted) values(?,?) on conflict(owner) do nothing',target.owner,Date.now()).run();
  else await q('delete from archive_contributors where owner=?',target.owner).run();
  return response({granted:b.grant});
 }
 if(method==='POST'&&path==='archive/upload'){
  if(!session?.owner)throw fail('Sign in to CYBERNET first.',401);
  if(!access.upload)throw fail('Uploads are invite-only.',403);
  let name=meta(req,'x-archive-name',120);
  const title=meta(req,'x-archive-title',90),description=meta(req,'x-archive-description',400);
  const chosen=meta(req,'x-archive-category',20);
  if(!title)throw fail('Give the entry a title.');
  if(!name||/[\/\\\u0000-\u001f\u007f]/.test(name)||!/\.[a-z0-9]{2,5}$/i.test(name))throw fail('Choose a file with a supported extension.');
  const type=name.split('.').at(-1).toLowerCase();
  if(!Object.hasOwn(allowed,type))throw fail('That file type is not allowed. HTML, SVG, and executables are blocked.',415);
  const [mime,defaultCategory,,valid]=allowed[type];
  const category=chosen||defaultCategory;
  if(category!==defaultCategory&&!(type==='pdf'&&['books','documents'].includes(category))&&!(type==='txt'&&category==='files'))throw fail('That format does not match the selected collection.');
  const known=Number(req.headers.get('content-length'));
  if(known>MAX_FILE)throw fail('The file is over the 20 MB limit.',413);
  if(known>0){
   const quota=await q('select count(*) as n,coalesce(sum(size),0) as bytes from archive_entries where owner=?',session.owner).first();
   if(quota.n>=MAX_ITEMS||quota.bytes+known>MAX_TOTAL)throw fail('Your Archive storage limit is reached.',413);
  }
  const content=await bytes(req);if(!valid(content))throw fail('The file contents do not match its extension.',415);
  const id=crypto.randomUUID(),created=Date.now(),owner=session.owner;
  const result=await q("insert into archive_entries(id,owner,title,description,category,name,mime,size,created,ready) select ?,?,?,?,?,?,?,?,?,0 where (select count(*) from archive_entries where owner=?)<? and (select coalesce(sum(size),0) from archive_entries where owner=?)+?<=? and (exists(select 1 from network_founder where singleton=1 and owner=?) or exists(select 1 from archive_contributors where owner=?))",id,owner,title,description,category,name,mime,content.byteLength,created,owner,MAX_ITEMS,owner,content.byteLength,MAX_TOTAL,owner,owner).run();
  if(!result.meta?.changes){if(!(await rights(q,session)).upload)throw fail('Uploads are invite-only.',403);throw fail('Your Archive storage limit is reached.',413)}
  try{
   await env.BUCKET.put(key(id),content,{httpMetadata:{contentType:mime}});
   const marked=await q('update archive_entries set ready=1 where id=? and (exists(select 1 from network_founder where singleton=1 and owner=?) or exists(select 1 from archive_contributors where owner=?))',id,owner,owner).run();
   if(!marked.meta?.changes)throw fail('Upload access changed. This file was not published.',403);
  }catch(e){
   await Promise.allSettled([env.BUCKET.delete(key(id)),q('delete from archive_entries where id=? and ready=0',id).run()]);
   if(e.status)throw e;
   throw fail('Archive storage could not save this file. Please try again.',503);
  }
  return response({id,category},201);
 }
 throw fail('Not found.',404);
}
