import {sitePath} from '../public/model.mjs';

const send=body=>Response.json(body,{headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const official=new Set(['cybernews','archive']);
const positive=id=>Number.isSafeInteger(id)&&id>0;

// Follow watermarks use the event sequence, not timestamps: a publish and
// follow can land in the same millisecond and should still be ordered exactly.
// A fallback of zero covers project follows created before Signals existed.
const eligibility=`with subscriptions as (
 select f.slug,coalesce(s.after_id,0) as after_id from project_follows f
 left join signal_follow_start s on s.owner=f.owner and s.slug=f.slug where f.owner=?1
 union all
 select slug,after_id from signal_follow_start where owner=?1 and slug in ('cybernews','archive')
), eligible as (
 select e.id,e.slug,e.kind,e.item,e.created,
    e.id>coalesce(s.read_through,0) and r.event is null as unread
 from subscriptions f join signal_events e on e.slug=f.slug and e.id>f.after_id
 left join signal_state s on s.owner=?1
 left join signal_reads r on r.owner=?1 and r.event=e.id
 left join webnames w on w.slug=e.slug
 left join news_articles n on e.slug='cybernews' and n.id=e.item
 left join archive_entries a on e.slug='archive' and a.id=e.item
 where (e.slug='cybernews' and n.published_at is not null)
    or (e.slug='archive' and a.ready=1)
    or (e.slug not in ('cybernews','archive') and w.published is not null
        and not exists(select 1 from moderation_hidden mh where mh.slug=w.slug))
)`;

const typeLabels={
 'site-published':'Site published','site-updated':'Site updated','page-published':'New page',
 'news-published':'New article','news-updated':'Article updated','archive-published':'New Archive item'
};
function item(row){
 const portal=official.has(row.slug),kind=row.kind==='page-published'&&!row.title?'site-updated':row.kind;
 let href=sitePath(row.slug,kind==='page-published'?row.item:'home',portal?'CEO':row.edition);
 if(row.slug==='cybernews')href+='&article='+encodeURIComponent(row.item);
 return {id:row.id,slug:row.slug,name:row.name,title:row.title,kind:typeLabels[kind],href,created:row.created,unread:!!row.unread};
}
export async function signalsRoute({req,path,method,q,json,session}){
 if(!session)throw fail('Sign in to use Signals.',401);
 const {owner}=session,u=new URL(req.url);
 if(path==='signals/badge'&&method==='GET'){
  const row=await q(eligibility+' select count(*) as unread from (select id from eligible where unread limit 100)',owner).first();
  return send({unread:row.unread});
 }
 if(path==='signals/inbox'&&method==='GET'){
  const filter=u.searchParams.get('filter')||'all',before=u.searchParams.get('before'),cursor=before===null?Number.MAX_SAFE_INTEGER:Number(before);
  if(!['all','unread'].includes(filter)||!positive(cursor))throw fail('Invalid Signals filter.');
  const rowset=await q(eligibility+`, visible_page as (
      select * from eligible where id<?2 and (?3=0 or unread) order by id desc limit 26
    )
    select p.*,w.edition,(select max(id) from eligible) as through,
       case p.slug when 'cybernews' then 'CYBERNEWS' when 'archive' then 'THE ARCHIVE'
            else json_extract(w.published,'$.name') end as name,
       case p.slug when 'cybernews' then n.title when 'archive' then a.title
            else (select json_extract(j.value,'$.title') from json_each(w.published,'$.pages') j
                  where json_extract(j.value,'$.id')=p.item limit 1) end as title
    from visible_page p
    left join webnames w on w.slug=p.slug
    left join news_articles n on p.slug='cybernews' and n.id=p.item
    left join archive_entries a on p.slug='archive' and a.id=p.item
    order by p.id desc`,owner,cursor,filter==='unread'?1:0).all();
  const rows=rowset.results||[],page=rows.slice(0,25);
  return send({items:page.map(item),through:page[0]?.through??0,next:rows.length>25?page.at(-1).id:null});
 }
 if(path==='signals/read'&&method==='PUT'){
  const body=await json(req,512);
  if(positive(body?.id)&&body.through===undefined){
   await q(eligibility+' insert into signal_reads(owner,event) select ?1,id from eligible where id=?2 and unread on conflict(owner,event) do nothing',
     owner,body.id).run();
  }else if(positive(body?.through)&&body.id===undefined){
   await q(eligibility+` insert into signal_state(owner,read_through) select ?1,?2
       where exists(select 1 from eligible where id=?2)
       on conflict(owner) do update set read_through=max(read_through,excluded.read_through)`,owner,body.through).run();
   await q('delete from signal_reads where owner=? and event<=(select read_through from signal_state where owner=?)',owner,owner).run();
  }else throw fail('Choose a Signal to mark as read.');
  return send({saved:true});
 }
 if(path==='signals/official-follow'){
  const slug=u.searchParams.get('site');
  if(!official.has(slug))throw fail('Choose an official site to follow.',404);
  if(method==='GET'){
   const row=await q('select 1 from signal_follow_start where owner=? and slug=?',owner,slug).first();
   return send({following:!!row});
  }
  if(method==='PUT'){
   const body=await json(req,256);
   if(typeof body?.follow!=='boolean')throw fail('Choose to follow or unfollow this site.');
   if(body.follow)await q(`insert into signal_follow_start(owner,slug,after_id)
      values(?,?,coalesce((select max(id) from signal_events where slug=?),0))
      on conflict(owner,slug) do nothing`,owner,slug,slug).run();
   else await q('delete from signal_follow_start where owner=? and slug=?',owner,slug).run();
   return send({following:body.follow});
  }
 }
 throw fail('Signals action not found.',404);
}
