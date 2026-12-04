import {roleOf} from './editions.mjs';
import {BUILD,FEEDBACK_VIEWS} from '../public/release.mjs';
const send=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
export async function betaRoute({req,path,method,q,json,session}){
 if(!session)throw fail('Sign in to CYBERNET first.',401);
 if(path==='beta/feedback'&&method==='POST'){
  const b=await json(req,5000), note=typeof b?.feedback==='string'?b.feedback.trim():'';
  if(!note||note.length>750||!FEEDBACK_VIEWS.has(b?.page))throw fail('Enter feedback up to 750 characters.');
  const time=Date.now(),id=crypto.randomUUID();
  const out=await q('INSERT INTO beta_feedback(id,owner,page,build,feedback,created) SELECT ?,?,?,?,?,? WHERE (SELECT count(*) FROM beta_feedback WHERE owner=? AND created>?)<5',id,session.owner,b.page,BUILD,note,time,session.owner,time-86_400_000).run();
  if(!out.meta?.changes)throw fail('You’ve sent five feedback notes today. Try again tomorrow.',429);
  return send({received:true,id},201);
 }
 if(path==='beta/inbox'&&method==='GET'){
  if(await roleOf(q,session.owner)!=='founder')throw fail('Only the Founder can read beta feedback.',403);
  const result=await q('SELECT f.id,f.page,f.build,f.feedback,f.created,a.username FROM beta_feedback f JOIN accounts a ON a.owner=f.owner ORDER BY f.created DESC LIMIT 100').all();
  return send({entries:result.results});
 }
 throw fail('Not found.',404);
}
