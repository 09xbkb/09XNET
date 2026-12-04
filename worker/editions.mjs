import {validName} from '../public/model.mjs';
const EDITIONS=new Set(['AG','FD','CEO']);
const send=value=>Response.json(value,{headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const lower=v=>typeof v==='string'?v.trim().toLowerCase():'';
export async function roleOf(q,owner){
 if(!owner)return 'agency';
 const role=await q("select case when exists(select 1 from network_founder where singleton=1 and owner=?) then 'founder' when exists(select 1 from foundation_members where owner=?) then 'foundation' else 'agency' end as role",owner,owner).first();
 return role.role;
}
export async function editionRoute({req,path,method,q,db,json,session,env}){
 if(!session)throw fail('Sign in to CYBERNET first.',401);
 const owner=session.owner,role=await roleOf(q,owner);
 const verified=req.headers.get('oai-authenticated-user-id')&&lower(req.headers.get('oai-authenticated-user-email'));
 const isGateOwner=!!verified&&verified===lower(env.CYBERNET_FOUNDER_EMAIL);
 if(method==='GET'&&path==='editions/access'){
  const founder=await q('select owner from network_founder where singleton=1').first();
  const members=role==='founder'?(await q('select a.username from foundation_members f join accounts a on a.owner=f.owner order by a.username').all()).results.map(x=>x.username):[];
  return send({role,canClaim:isGateOwner&&!founder,members});
 }
 if(method==='POST'&&path==='editions/founder'){
  if(!isGateOwner)throw fail('Only the verified preview owner can claim Founder access.',403);
  const r=await q('insert into network_founder(singleton,owner) values(1,?) on conflict(singleton) do nothing',owner).run();
  if(!r.meta?.changes&&role!=='founder')throw fail('Founder access is already linked to another CYBERNET account.',409);
  return send({role:'founder'});
 }
 if(method==='PUT'&&path==='editions/member'){
  if(role!=='founder')throw fail('Only the Founder can manage Foundation access.',403);
  const b=await json(req,512),name=lower(b?.username).replace(/^@/,'');
  if(!/^[a-z0-9][a-z0-9_-]{1,23}$/.test(name)||typeof b.grant!=='boolean')throw fail('Enter an existing CYBERNET username.');
  const target=await q('select owner from accounts where username=?',name).first();
  if(!target)throw fail('That CYBERNET account was not found.',404);
  if(target.owner===owner)throw fail('Your Founder account already has Foundation access.');
  if(b.grant)await q('insert into foundation_members(owner,granted) values(?,?) on conflict(owner) do nothing',target.owner,Date.now()).run();
  else await db.batch([
   q('delete from foundation_members where owner=?',target.owner),
   q("update webnames set edition='AG' where owner=? and edition='FD'",target.owner)
  ]);
  return send({granted:b.grant});
 }
 if(method==='PUT'&&path==='editions/project'){
  const b=await json(req,512),slug=lower(b?.slug),edition=typeof b?.edition==='string'?b.edition.toUpperCase():'';
  if(!validName(slug)||!EDITIONS.has(edition))throw fail('Choose a valid address tier.');
  const row=await q('select owner from webnames where slug=?',slug).first();
  if(row?.owner!==owner)throw fail('That project is not in your Studio.',404);
  const result=await q("update webnames set edition=? where slug=? and owner=? and (?='AG' or exists(select 1 from network_founder where singleton=1 and owner=?) or (?='FD' and exists(select 1 from foundation_members where owner=?)))",edition,slug,owner,edition,owner,edition,owner).run();
  if(!result.meta?.changes)throw fail(edition==='CEO'?'Only the Founder can use .CEO.':'Foundation access is invite-only.',403);
  return send({edition});
 }
 throw fail('Not found.',404);
}
