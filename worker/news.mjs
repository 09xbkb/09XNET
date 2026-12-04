import { timingSafeEqual } from 'node:crypto';
import { roleOf } from './editions.mjs';
import { rewardStatement } from './bank.mjs';
export const NEWS_REWARD=10;
const CATEGORIES=new Set(['Updates','Announcements','Community','Guides']);
const ID=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const send=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const enc=new TextEncoder();
function secretOK(req,key){
 const raw=req.headers.get('x-cybernet-news-key')||'';
 return /^[a-f0-9]{64}$/.test(raw)&&/^[a-f0-9]{64}$/.test(key||'')&&timingSafeEqual(enc.encode(raw),enc.encode(key));
}
function validate(value,limit,label,required=true){
 if(typeof value!=='string'||value.length>limit||required&&!value.trim())throw fail('Enter '+label+' (up to '+limit+' characters).');
 return value.trim();
}
function story(value){
 const title=validate(value?.title,96,'a headline');
 const summary=validate(value?.summary,240,'a summary');
 const body=validate(value?.body,12000,'the article');
 if(!CATEGORIES.has(value?.category))throw fail('Choose an article category.');
 return [title,summary,body,value.category];
}
function publicStory(row){
 return {id:row.id,title:row.title,summary:row.summary,category:row.category,author:row.byline,publishedAt:row.published_at};
}
function draft(row){
 return {id:row.id,title:row.title,summary:row.summary,body:row.body,category:row.category,author:row.byline,revision:row.revision,updatedAt:row.updated_at};
}
const all=async query=>(await query.all()).results||[];
export async function newsRoute({req,path,method,q,db,json,session,env={}}){
 const [,kind,id,extra]=path.split('/');
 if(extra||id&&!ID.test(id))throw fail('That story was not found.',404);
 if(method==='GET'&&kind==='access'&&!id){
  return send({canEdit:!!session&&await roleOf(q,session.owner)==='founder'});
 }
 if(method==='GET'&&kind==='feed'&&!id){
  // Omit story bodies from the feed and expose published rows only.
  const articles=await all(q('select id,title,summary,category,byline,published_at from news_articles where published_at is not null order by published_at desc,id desc limit 120'));
  return send({articles:articles.map(publicStory),categories:[...CATEGORIES]});
 }
 if(method==='GET'&&kind==='article'&&id){
  const row=await q('select id,title,summary,body,category,byline,published_at from news_articles where id=? and published_at is not null',id).first();
  if(!row)throw fail('That story was not found.',404);
  return send({...publicStory(row),body:row.body});
 }
 const dot=kind==='dot-draft'||kind==='dot-publish';
 let owner=session?.owner,byline=session?.username||'Founder';
 if(dot){
  if(!secretOK(req,kind==='dot-draft'?env.CYBERNET_NEWS_EDITOR:env.CYBERNET_NEWS_PUBLISHER))throw fail('Not found.',404);
  const founder=await q('select owner from network_founder where singleton=1').first();
  if(!founder)throw fail('Founder access must be linked before drafting.',409);
  owner=founder.owner;byline='XEN';
 }else{
  if(!owner)throw fail('Sign in to CYBERNET first.',401);
  if(await roleOf(q,owner)!=='founder')throw fail('CYBERNEWS is published by the Founder during this preview.',403);
 }
 if(method==='GET'&&kind==='editor'&&!id){
  const rows=await all(q('select id,title,summary,body,category,byline,revision,updated_at from news_articles where owner=? and published_at is null order by updated_at desc,id desc limit 50',owner));
  return send({drafts:rows.map(draft),reward:NEWS_REWARD});
 }
 if(method==='POST'&&['draft','dot-draft'].includes(kind)&&!id){
  const [title,summary,body,category]=story(await json(req,55000));
  const storyId=crypto.randomUUID(),now=Date.now();
  const r=await q("insert into news_articles(id,owner,source,byline,title,summary,body,category,created_at,updated_at) select ?,?,?,?,?,?,?,?,?,? where (select count(*) from news_articles where owner=? and published_at is null)<50",
   storyId,owner,dot?'dot':'founder',byline,title,summary,body,category,now,now,owner).run();
  if(!r.meta?.changes)throw fail('CYBERNEWS allows up to 50 drafts at a time.',409);
  return send({id:storyId,revision:0},201);
 }
 if(method==='PUT'&&kind==='draft'&&id){
  const data=await json(req,55000),[title,summary,body,category]=story(data);
  if(!Number.isSafeInteger(data.revision)||data.revision<0)throw fail('Reopen the draft before saving.');
  const r=await q('update news_articles set title=?,summary=?,body=?,category=?,revision=revision+1,updated_at=? where id=? and owner=? and published_at is null and revision=?',
   title,summary,body,category,Date.now(),id,owner,data.revision).run();
  if(!r.meta?.changes)throw fail('That draft changed. Reopen it and try again.',409);
  return send({id,revision:data.revision+1});
 }
 if(method==='POST'&&['publish','dot-publish'].includes(kind)&&id){
  const data=await json(req,1024);
  if(!Number.isSafeInteger(data?.revision)||data.revision<0)throw fail('Reopen the draft before publishing.');
  const row=await q('select published_at,revision,source from news_articles where id=? and owner=?',id,owner).first();
  if(!row||(dot&&row.source!=='dot'))throw fail('That story was not found.',404);
  if(row.published_at!==null)return send({id,published:true,reward:0});
  if(row.revision!==data.revision)throw fail('That draft changed. Reopen it and try again.',409);
  const now=Date.now(),[published]=await db.batch([
   q('update news_articles set published_at=?,updated_at=? where id=? and owner=? and published_at is null and revision=? and (?=0 or source=?)',
    now,now,id,owner,data.revision,dot?1:0,'dot'),
   rewardStatement(q,owner,'news:'+id,NEWS_REWARD,{newsId:id}),
  ]);
  if(!published.meta?.changes){
   const latest=await q('select published_at from news_articles where id=? and owner=?',id,owner).first();
   if(latest&&latest.published_at!==null)return send({id,published:true,reward:0});
   throw fail('That draft changed. Reopen it and try again.',409);
  }
  return send({id,published:true,reward:NEWS_REWARD});
 }
 throw fail('Not found.',404);
}
