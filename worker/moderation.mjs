import {address,reserved,validName} from '../public/model.mjs';
import {roleOf} from './editions.mjs';

const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const send=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const rows=async stmt=>(await stmt.all()).results||[];
const reasons=new Set(['spam','abuse','unsafe','other']);
const pageSize=30;
const field=(value,max)=>{if(typeof value!=='string'||value.length>max)throw fail('A report field is invalid or too long.');return value.trim()};
const reviewJoin="LEFT JOIN moderation_reviews v ON v.reporter=r.reporter AND v.slug=r.slug AND v.page=r.page";

export async function moderationRoute({req,path,method,q,json,session}){
 const isReport=method==='POST'&&path==='report';
 if(!session)throw fail('Sign in to CYBERNET first.',401);
 const owner=session.owner;

 if(isReport){
  const b=await json(req,3000),slug=field(b?.slug,32),page=field(b?.page,32),reason=field(b?.reason,30),details=field(b?.details??'',500);
  if(!reasons.has(reason))throw fail('Choose a report reason.');
  if(!validName(slug)||reserved.has(slug)||!validName(page))throw fail('That page is not published.',404);
  const target=`FROM webnames w JOIN json_each(w.published,'$.pages') j
    WHERE w.slug=? AND json_extract(j.value,'$.id')=? AND NOT EXISTS(SELECT 1 FROM moderation_hidden h WHERE h.slug=w.slug)`;
  const now=Date.now();
  const w=await q(`INSERT OR IGNORE INTO reports(reporter,slug,page,reason,details,created)
    SELECT ?,?,?,?,?,? WHERE EXISTS (SELECT 1 ${target})
    AND (SELECT count(*) FROM reports WHERE reporter=? AND created>?)<10`,
    owner,slug,page,reason,details,now,slug,page,owner,now-86_400_000).run();
  if(w.meta?.changes)return send({received:true},201);
  if(!await q(`SELECT 1 ${target} LIMIT 1`,slug,page).first())throw fail('That page is not published.',404);
  throw fail('You already reported this page or reached today’s report limit.',409);
 }

 if(await roleOf(q,owner)!=='founder')throw fail('Only the Founder can open moderation.',403);

 if(method==='GET'&&path==='moderation/queue'){
  const params=new URL(req.url).searchParams;
  const status=params.get('status')||'new';
  const query=field(params.get('q')||'',128).toLowerCase();
  const match=address(query)?.site||query;
  const page=Math.min(10000,Math.max(0,Math.floor(Number(params.get('page')))||0));
  if(!['new','reviewed'].includes(status))throw fail('Choose New or Reviewed.');
  const reports=await rows(q(`SELECT r.rowid AS id,r.slug,r.page,r.reason,r.details,r.created,
      COALESCE(w.edition,'AG') AS edition,w.published IS NOT NULL AS live,h.hidden_at AS hiddenAt,
      json_extract(w.published,'$.name') AS name,v.decision,v.reviewed_at AS reviewedAt
    FROM reports r LEFT JOIN webnames w ON w.slug=r.slug
    LEFT JOIN moderation_hidden h ON h.slug=r.slug ${reviewJoin}
    WHERE v.reporter IS ${status==='new'?'NULL':'NOT NULL'}
      AND w.slug IS NOT NULL
      AND (?='' OR instr(lower(r.slug||' '||r.page||' '||r.reason||' '||r.details||' '||COALESCE(json_extract(w.published,'$.name'),'')),?)>0)
    ORDER BY ${status==='new'?'r.created':'v.reviewed_at'} DESC,r.rowid DESC LIMIT ? OFFSET ?`,
    match,match,pageSize+1,page*pageSize));
  const hidden=await rows(q(`SELECT h.slug,h.hidden_at AS hiddenAt,w.edition,w.published IS NOT NULL AS live
    FROM moderation_hidden h JOIN webnames w ON w.slug=h.slug
    WHERE ?='' OR instr(lower(h.slug||' '||COALESCE(json_extract(w.published,'$.name'),'')),?)>0
    ORDER BY h.hidden_at DESC,h.slug LIMIT 50`,match,match));
  const history=await rows(q(`SELECT h.slug,h.page,h.action,h.created,w.edition
    FROM moderation_history h JOIN webnames w ON w.slug=h.slug
    WHERE ?='' OR instr(lower(h.slug||' '||COALESCE(h.page,'')),?)>0
    ORDER BY h.created DESC,h.rowid DESC LIMIT 50`,match,match));
  return send({reports:reports.slice(0,pageSize),hidden,history,page,more:reports.length>pageSize});
 }

 if(method==='POST'&&path==='moderation/action'){
  const b=await json(req,1024),action=b?.action,now=Date.now(),operationId=crypto.randomUUID();
  if(action==='restore'){
   const slug=field(b?.slug,32);
   if(!validName(slug)||reserved.has(slug))throw fail('This site is not available for moderation.',404);
   const change=await q(`INSERT INTO moderation_history(id,slug,action,actor,created)
     SELECT ?,h.slug,'restore',?,? FROM moderation_hidden h WHERE h.slug=?`,operationId,owner,now,slug).run();
   if(!change.meta?.changes)throw fail('That site is no longer hidden.',409);
   return send({restored:true});
  }
  if(!['hide','dismiss'].includes(action))throw fail('Choose a moderation action.');
  if(!Number.isSafeInteger(b.id)||b.id<1||!Number.isSafeInteger(b.created))throw fail('Choose an existing report.');
  const report=await q('SELECT slug FROM reports WHERE rowid=? AND created=?',b.id,b.created).first();
  if(!report||reserved.has(report.slug))throw fail('This report is not available for moderation.',404);
  const change=await q(`INSERT INTO moderation_history(id,slug,page,reporter,action,actor,created)
    SELECT ?,r.slug,r.page,r.reporter,?,?,? FROM reports r JOIN webnames w ON w.slug=r.slug
    LEFT JOIN moderation_hidden h ON h.slug=w.slug ${reviewJoin}
    WHERE r.rowid=? AND r.created=? AND r.slug=? AND v.reporter IS NULL
      AND (?='dismiss' OR (w.published IS NOT NULL AND h.slug IS NULL))`,
    operationId,action,owner,now,b.id,b.created,report.slug,action).run();
  if(!change.meta?.changes)throw fail('This report or site has already changed. Refresh the queue.',409);
  return send({reviewed:true,hidden:action==='hide'});
 }
 throw fail('Not found.',404);
}
