import {address,legacyPortal,seed,validName} from '../public/model.mjs';

const maximumPins=12;
const official=new Map(seed.map(s=>[s.id,{id:s.id,name:s.name,edition:s.edition,theme:s.theme}]));
const fromRow=r=>{const {name,theme}=JSON.parse(r.published);return {id:r.slug,name,edition:r.edition,theme};};
const rows=async stmt=>(await stmt.all()).results||[];
const visible='w.published is not null and not exists(select 1 from moderation_hidden mh where mh.slug=w.slug)';
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const send=value=>Response.json(value,{headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});

async function resolvePins(q,ids){
 const lookup=new Map(official);
 const custom=ids.filter(id=>!official.has(id));
 if(custom.length)for(const row of await rows(q(
  'select slug,published,edition from webnames w where '+visible+' and slug in ('+custom.map(()=>'?').join(',')+')',...custom
 )))lookup.set(row.slug,fromRow(row));
 return ids.flatMap(id=>lookup.has(id)?[lookup.get(id)]:[]);
}

export async function dockRoute({req,path='dock',method,q,json,session}){
 if(path!=='dock')throw fail('Not found.',404);
 if(!session)throw fail('Sign in to use your private Dock.',401);
 const owner=session.owner;
 if(method==='GET'){
  const query=new URL(req.url).searchParams.get('q');
  if(query!==null){
   if(query.length>100)throw fail('Try a shorter search.');
   const value=query.trim().toLowerCase(),addr=address(value),exact=addr?(legacyPortal(addr.site,addr.edition)||addr.site):null;
   const builtin=[...official.values()].filter(s=>exact?s.id===exact&&(!addr.edition||addr.edition===s.edition||legacyPortal(addr.site,addr.edition)):s.id.includes(value)||s.name.toLowerCase().includes(value));
   const list=exact
    ? await rows(q('select slug,published,edition from webnames w where '+visible+' and slug=? and (? is null or edition=?)',exact,addr.edition||null,addr.edition||null))
    : await rows(q("select slug,published,edition from webnames w where "+visible+" and (instr(slug,?)>0 or instr(lower(json_extract(published,'$.name')),?)>0) order by case when slug=? then 0 else 1 end, slug limit 18",value,value,value));
   return send({sites:[...builtin,...list.map(fromRow)]});
  }
  const record=await q('select pins,revision from account_dock where owner=?',owner).first();
  return send({sites:record?await resolvePins(q,JSON.parse(record.pins)):[],revision:record?.revision||0});
 }
 if(method==='PUT'){
  const body=await json(req,2048),ids=body?.pins,revision=body?.revision;
  if(!Array.isArray(ids)||ids.length>maximumPins||ids.some(id=>typeof id!=='string'||!validName(id))||new Set(ids).size!==ids.length||!Number.isSafeInteger(revision)||revision<0)throw fail('Enter up to 12 unique CYBERNET sites.');
  const current=await q('select pins,revision from account_dock where owner=?',owner).first();
  if((current?.revision||0)!==revision)throw fail('Your Dock changed on another device. Reopen Edit Dock to load your latest pins.',409);
  const sites=await resolvePins(q,ids);
  if(sites.length!==ids.length)throw fail('One of those sites is no longer available. Reopen Edit Dock and try again.',409);
  const result=current
   ? await q('update account_dock set pins=?,revision=revision+1 where owner=? and revision=?',JSON.stringify(ids),owner,revision).run()
   : await q('insert into account_dock(owner,pins,revision) values(?,?,1) on conflict(owner) do nothing',owner,JSON.stringify(ids)).run();
  if(!result.meta?.changes)throw fail('Your Dock changed on another device. Reopen Edit Dock to load your latest pins.',409);
  return send({sites,revision:revision+1});
 }
 throw fail('Not found.',404);
}
