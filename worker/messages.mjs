import {validName as modelValidName} from '../public/model.mjs';
const validName=v=>typeof v==='string'&&modelValidName(v);
const err=(message,status=400)=>Object.assign(new Error(message),{status});
const out=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const all=async s=>(await s.all()).results||[];
const name=v=>typeof v==='string'?v.trim().toLowerCase().replace(/^@/,''):'';
const str=(v,max,required=true)=>{if(typeof v!=='string'||v.length>max||(required&&!v.trim()))throw err('A field is missing or too long.');return v.trim()};
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const hidden=a=>`NOT EXISTS(SELECT 1 FROM moderation_hidden h WHERE h.slug=${a}.slug)`;
const join=`JOIN webnames l ON l.slug=c.left_slug AND l.owner=c.sender JOIN webnames r ON r.slug=c.right_slug AND r.owner=c.recipient JOIN accounts s ON s.owner=c.sender JOIN accounts t ON t.owner=c.recipient`;
const cols=`c.*,l.edition AS left_edition,r.edition AS right_edition,COALESCE(json_extract(l.published,'$.name'),l.slug) AS left_name,COALESCE(json_extract(r.published,'$.name'),r.slug) AS right_name,s.username AS left_user,t.username AS right_user`;
const live=`c.status='accepted' AND c.left_ready=1 AND c.right_ready=1 AND c.starts<=? AND c.ends>? AND l.published IS NOT NULL AND r.published IS NOT NULL AND ${hidden('l')} AND ${hidden('r')}`;
const site=(slug,edition,label,badge)=>({slug,edition,label,badge});
function view(c,owner,now){
 if(!c)return null;const mine=c.sender===owner?'left':c.recipient===owner?'right':null;
 return {id:c.id,title:c.title,starts:c.starts,ends:c.ends,status:c.status,
 phase:c.status!=='accepted'?(c.ends<=now&&c.status==='pending'?'expired':c.status):c.ends<=now?'ended':c.left_ready&&c.right_ready?(c.starts<=now?'live':'scheduled'):'setup',
 left:site(c.left_slug,c.left_edition,c.left_name,c.left_badge),right:site(c.right_slug,c.right_edition,c.right_name,c.right_badge),
 ...(mine?{mine,leftReady:!!c.left_ready,rightReady:!!c.right_ready,leftUser:c.left_user,rightUser:c.right_user}:{})};
}
async function photoBytes(req,type){
 const max=3*1024*1024;if(!['image/jpeg','image/png','image/webp'].includes(type))throw err('Choose a JPEG, PNG or WebP photo.',415);
 if(!req.body||Number(req.headers.get('content-length'))>max)throw err('Photos must be 3 MB or smaller.',413);
 const reader=req.body.getReader(),parts=[];let len=0;
 for(;;){const {done,value}=await reader.read();if(done)break;len+=value.length;if(len>max){await reader.cancel();throw err('Photos must be 3 MB or smaller.',413)}parts.push(value)}
 const bytes=new Uint8Array(len);let offset=0;for(const p of parts){bytes.set(p,offset);offset+=p.length}
 const ascii=new TextDecoder().decode(bytes.slice(0,12));
 const ok=len>12&&(type==='image/jpeg'?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:type==='image/png'?[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v):ascii.startsWith('RIFF')&&ascii.slice(8,12)==='WEBP');
 if(!ok)throw err('Photo does not match its file type.',415);return bytes;
}
export async function messagesRoute({req,path,method,q,db,json,session,env}){
 const u=new URL(req.url),now=Date.now(),owner=session?.owner;
 if(path==='collabs/live'&&method==='GET'){
  const slug=u.searchParams.get('slug'),tier=u.searchParams.get('tier');if(!validName(slug)||!['AG','FD','CEO'].includes(tier))return out({collabs:[]});
  const rows=await all(q(`SELECT ${cols} FROM dm_collabs c ${join} WHERE ${live} AND ((l.slug=? AND l.edition=?) OR (r.slug=? AND r.edition=?)) ORDER BY c.ends LIMIT 20`,now,now,slug,tier,slug,tier));
  return out({collabs:rows.map(c=>view(c,null,now)),signedIn:!!owner});
 }
 if(!owner)throw err('Sign in to use CYBERNET Messages.',401);
 const account=async input=>{const handle=name(input);if(!/^[a-z0-9_][a-z0-9_-]{1,23}$/.test(handle))throw err('Enter a CYBERNET username.');const a=await q('SELECT owner,username,display FROM accounts WHERE username=?',handle).first();if(!a||a.owner===owner)throw err('That recipient is unavailable.',404);return a};
 const block=async peer=>!!(await q('SELECT 1 AS blocked FROM dm_blocks WHERE (owner=? AND target=?) OR (owner=? AND target=?)',owner,peer,peer,owner).first());
 const canSend=async peer=>{if(await block(peer))throw err('That conversation cannot accept new messages.',403);const slot=(Math.floor(now/60000)+1)*60;const rate=await q(`INSERT INTO account_limits(key,until,count) VALUES (?,?,1) ON CONFLICT(key) DO UPDATE SET until=excluded.until,count=CASE WHEN account_limits.until=excluded.until THEN account_limits.count+1 ELSE 1 END RETURNING count`,'dm:'+owner,slot).first();if(rate?.count>45)throw err('Too many messages. Try again in a minute.',429)};
 const collab=async id=>uuid.test(id||'')?await q(`SELECT ${cols} FROM dm_collabs c ${join} WHERE c.id=? AND (c.sender=? OR c.recipient=?)`,id,owner,owner).first():null;
 if(path==='messages'&&method==='GET'){
  const rows=await all(q(`SELECT a.username,a.display,max(m.id) AS last FROM dm_messages m JOIN accounts a ON a.owner=CASE WHEN m.sender=? THEN m.recipient ELSE m.sender END WHERE m.sender=? OR m.recipient=? GROUP BY a.owner ORDER BY last DESC LIMIT 60`,owner,owner,owner));
  return out({threads:rows});
 }
 if(path==='messages/thread'&&method==='GET'){
  const p=await account(u.searchParams.get('to'));
  const before=Number(u.searchParams.get('before')||Number.MAX_SAFE_INTEGER);if(!Number.isSafeInteger(before)||before<1)throw err('Invalid conversation page.');
  const messages=await all(q(`SELECT id,sender,body,photo,collab,created FROM dm_messages WHERE id<? AND ((sender=? AND recipient=?) OR (sender=? AND recipient=?)) ORDER BY id DESC LIMIT 41`,before,owner,p.owner,p.owner,owner));const more=messages.length>40;if(more)messages.pop();
  const entries=await Promise.all(messages.reverse().map(async m=>({id:m.id,mine:m.sender===owner,text:m.body,photo:m.photo,created:m.created,collab:m.collab?view(await collab(m.collab),owner,now):null})));
  const mineBlocked=!!(await q('SELECT 1 AS blocked FROM dm_blocks WHERE owner=? AND target=?',owner,p.owner).first());
  return out({messages:entries,peer:{username:p.username,display:p.display},blocked:await block(p.owner),mineBlocked,before:more?entries[0].id:null});
 }
 if(path==='messages/send'&&method==='POST'){
  const b=await json(req,8192),p=await account(b?.to),body=str(b?.text,2000);await canSend(p.owner);
  const w=await q(`INSERT INTO dm_messages(sender,recipient,body,created) SELECT ?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM dm_blocks WHERE (owner=? AND target=?) OR (owner=? AND target=?))`,owner,p.owner,body,now,owner,p.owner,p.owner,owner).run();if(!w.meta?.changes)throw err('That conversation cannot accept new messages.',403);return out({sent:true},201);
 }
 if(path==='messages/block'&&method==='POST'){
  const b=await json(req,1024),p=await account(b?.to);if(typeof b.blocked!=='boolean')throw err('Choose block or unblock.');
  if(b.blocked)await db.batch([q('INSERT OR IGNORE INTO dm_blocks(owner,target) VALUES(?,?)',owner,p.owner),q(`UPDATE dm_collabs SET status='cancelled' WHERE status IN ('pending','accepted') AND ends>? AND ((sender=? AND recipient=?) OR (sender=? AND recipient=?))`,now,owner,p.owner,p.owner,owner)]);
  else await q('DELETE FROM dm_blocks WHERE owner=? AND target=?',owner,p.owner).run();return out({blocked:b.blocked});
 }
 if(path==='messages/photo'&&method==='POST'){
  const p=await account(u.searchParams.get('to'));await canSend(p.owner);const mime=req.headers.get('content-type'),bytes=await photoBytes(req,mime);
  const photo=crypto.randomUUID(),key='dm/'+photo;const bucket=env.BUCKET;
  await bucket.put(key,bytes);
  try{const w=await q(`INSERT INTO dm_messages(sender,recipient,photo,mime,created) SELECT ?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM dm_blocks WHERE (owner=? AND target=?) OR (owner=? AND target=?)) AND (SELECT count(*) FROM dm_messages WHERE sender=? AND photo IS NOT NULL)<100`,owner,p.owner,photo,mime,now,owner,p.owner,p.owner,owner,owner).run();if(!w.meta?.changes)throw err('The conversation is blocked or your 100-photo allowance is full.',409)}catch(e){await bucket.delete(key);throw e}
  return out({sent:true},201);
 }
 if(path.startsWith('messages/photo/')&&method==='GET'){
  const id=path.slice('messages/photo/'.length);if(!uuid.test(id))throw err('Photo not found.',404);
  const row=await q('SELECT mime FROM dm_messages WHERE photo=? AND (sender=? OR recipient=?)',id,owner,owner).first();if(!row)throw err('Photo not found.',404);
  const file=await env.BUCKET.get('dm/'+id);if(!file)throw err('Photo not found.',404);
  return new Response(file.body,{headers:{'Content-Type':row.mime,'Cache-Control':'private, no-store','Content-Security-Policy':"default-src 'none'; sandbox",'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'}});
 }
 if(path==='collabs/sites'&&method==='GET'){
  const p=await account(u.searchParams.get('to'));if(await block(p.owner))throw err('This user cannot accept collab requests.',403);
  const rows=await all(q(`SELECT w.slug,w.edition,COALESCE(json_extract(w.published,'$.name'),w.slug) AS label,w.owner FROM webnames w WHERE ${hidden('w')} AND (w.owner=? OR (w.owner=? AND w.published IS NOT NULL)) ORDER BY w.slug LIMIT 100`,owner,p.owner));
  const wrap=r=>site(r.slug,r.edition,r.label,'');return out({mine:rows.filter(r=>r.owner===owner).map(wrap),theirs:rows.filter(r=>r.owner===p.owner).map(wrap)});
 }
 if(path==='collabs/request'&&method==='POST'){
  const b=await json(req,4096),p=await account(b?.to),title=str(b?.title,64),left=b?.left,right=b?.right,starts=b?.starts,ends=b?.ends;
  if(!validName(left)||!validName(right)||left===right)throw err('Choose one site from each creator.');
  if(!Number.isSafeInteger(starts)||!Number.isSafeInteger(ends)||starts<now-300000||ends<=now||starts>=ends||ends>now+90*86400000)throw err('Choose a start and end time within the next 90 days.');
  await canSend(p.owner);const id=crypto.randomUUID();
  const actions=await db.batch([
   q(`INSERT INTO dm_collabs(id,sender,recipient,left_slug,right_slug,title,starts,ends,created) SELECT ?,?,?,?,?,?,?,?,? FROM webnames l,webnames r WHERE l.slug=? AND l.owner=? AND r.slug=? AND r.owner=? AND r.published IS NOT NULL AND ${hidden('l')} AND ${hidden('r')} AND NOT EXISTS(SELECT 1 FROM dm_blocks WHERE (owner=? AND target=?) OR (owner=? AND target=?)) AND NOT EXISTS(SELECT 1 FROM dm_collabs WHERE ends>? AND status IN ('pending','accepted') AND ((left_slug=? AND right_slug=?) OR (left_slug=? AND right_slug=?)))`,id,owner,p.owner,left,right,title,starts,ends,now,left,owner,right,p.owner,owner,p.owner,p.owner,owner,now,left,right,right,left),
   q('INSERT INTO dm_messages(sender,recipient,collab,created) SELECT sender,recipient,id,? FROM dm_collabs WHERE id=?',now,id)]);
  if(!actions[0].meta?.changes)throw err('Choose valid sites with no pending or active collab.',409);return out({collab:view(await collab(id),owner,now)},201);
 }
 if(path==='collabs/studio'&&method==='GET'){
  const rows=await all(q(`SELECT ${cols} FROM dm_collabs c ${join} WHERE c.sender=? OR c.recipient=? ORDER BY c.created DESC LIMIT 100`,owner,owner));
  return out({collabs:rows.map(c=>view(c,owner,now))});
 }
 if(path==='collabs/action'&&method==='POST'){
  const b=await json(req,4096),c=await collab(b?.id);if(!c)throw err('Collab not found.',404);
  const mySide=c.sender===owner?'left':'right',other=c.sender===owner?c.recipient:c.sender;
  let w;
  if(b.action==='accept'||b.action==='decline'){
   if(mySide!=='right')throw err('Only the invited creator can respond.',403);
   if(b.action==='accept'&&await block(other))throw err('This request can no longer be accepted.',403);
   w=await q(`UPDATE dm_collabs SET status=? WHERE id=? AND recipient=? AND status='pending' AND ends>?`,b.action==='accept'?'accepted':'declined',c.id,owner,now).run();
  }else if(b.action==='cancel'){
   w=await q(`UPDATE dm_collabs SET status='cancelled' WHERE id=? AND (sender=? OR recipient=?) AND status IN ('pending','accepted') AND ends>?`,c.id,owner,owner,now).run();
  }else if(b.action==='configure'){
   const badge=str(b.badge??'',48,false),ready=b.ready;if(typeof ready!=='boolean')throw err('Choose a readiness state.');
   const slug=mySide==='left'?c.left_slug:c.right_slug;
   if(ready&&!(await q(`SELECT 1 AS ok FROM webnames w WHERE w.slug=? AND w.owner=? AND w.published IS NOT NULL AND ${hidden('w')}`,slug,owner).first()))throw err('Publish your site before marking it ready.',409);
   w=await q(`UPDATE dm_collabs SET ${mySide}_badge=?,${mySide}_ready=? WHERE id=? AND status='accepted' AND ends>? AND NOT (left_ready=1 AND right_ready=1 AND starts<=?)`,badge,+ready,c.id,now,now).run();
  }else throw err('Unknown collab action.');
  if(!w?.meta?.changes)throw err('This collab changed or is no longer editable.',409);return out({collab:view(await collab(c.id),owner,now)});
 }
 if(path==='collabs/claim'&&method==='POST'){
  const b=await json(req,2048);if(!uuid.test(b?.id||'')||!validName(b?.slug))throw err('Invalid badge.');
  const w=await q(`INSERT OR IGNORE INTO dm_badges(owner,collab,slug,label,issued) SELECT ?,c.id,?,CASE WHEN l.slug=? THEN c.left_badge ELSE c.right_badge END,? FROM dm_collabs c ${join} WHERE ${live} AND c.id=? AND ((l.slug=? AND c.left_badge<>'') OR (r.slug=? AND c.right_badge<>''))`,owner,b.slug,b.slug,now,now,now,b.id,b.slug,b.slug).run();
  const badge=await q('SELECT label,slug,issued FROM dm_badges WHERE owner=? AND collab=? AND slug=?',owner,b.id,b.slug).first();if(!badge)throw err('This badge is not available.',404);
  return out({badge,new:!!w.meta?.changes});
 }
 if(path==='collabs/badges'&&method==='GET')return out({badges:await all(q('SELECT b.slug,b.label,b.issued,c.title FROM dm_badges b JOIN dm_collabs c ON c.id=b.collab WHERE b.owner=? ORDER BY b.issued DESC LIMIT 100',owner))});
 throw err('Message action not found.',404);
}
