const threadRoute=/^\/conversations\/(legacy|[0-9a-f-]{36})$/i;
export function hyperThreads({q,owner,tools}){
 const {row,reply,fail,field,payload,profile}=tools;
 const get=id=>q('SELECT * FROM hyper_threads WHERE owner=? AND id=?',owner,id).first();
 async function promote(){
  await q("INSERT OR IGNORE INTO hyper_threads (owner,id,title,messages,updated) SELECT owner,'legacy','First chat',messages,? FROM hyper_agents WHERE owner=? AND messages<>'[]'",Date.now(),owner).run();
  await q("UPDATE hyper_agents SET messages='[]' WHERE owner=? AND messages<>'[]' AND EXISTS (SELECT 1 FROM hyper_threads WHERE owner=? AND id='legacy')",owner,owner).run();
 }
 async function list(){return (await q('SELECT id,title,updated FROM hyper_threads WHERE owner=? ORDER BY updated DESC,id ASC LIMIT 20',owner).all()).results||[]}
 async function state(active=null){
  const r=await row();if(!r)return reply({agent:null,conversations:[],activeConversationId:null});
  if(r.messages!=='[]')await promote();const conversations=await list(),activeConversationId=active||conversations[0]?.id||null,thread=activeConversationId?await get(activeConversationId):null;
  if(active&&!thread)fail('Chat not found.',404);
  return reply({agent:profile({...r,messages:thread?.messages||'[]'}),conversations,activeConversationId});
 }
 async function choose(id){
  await promote();
  if(id!=null){if(typeof id!=='string'||!threadRoute.test('/conversations/'+id))fail('Chat not found.',404);const t=await get(id);if(!t)fail('Chat not found.',404);return t}
  const current=(await list())[0];if(current)return await get(current.id);
  await q("INSERT OR IGNORE INTO hyper_threads(owner,id,title,updated) VALUES(?,'legacy','New chat',?)",owner,Date.now()).run();return await get('legacy');
 }
 async function route(path,method,req){
  if(!await row())fail('Connect a model first.',409);
  if(path==='/conversations'&&method==='POST'){const v=await payload(req),id=crypto.randomUUID();await promote();const added=await q('INSERT INTO hyper_threads(owner,id,title,updated) SELECT ?,?,?,? WHERE (SELECT count(*) FROM hyper_threads WHERE owner=?)<20',owner,id,field(v.title??'New chat',72,1),Date.now(),owner).run();if(!added.meta?.changes)fail('Delete an old chat before creating another. Limit: 20 chats.',409);return await state(id)}
  const id=threadRoute.exec(path)?.[1];if(!id)return reply({error:'Chat not found.'},404);
  await choose(id);
  if(method==='GET')return await state(id);
  if(method==='POST'){const {title}=await payload(req);await q('UPDATE hyper_threads SET title=?,updated=?,revision=revision+1 WHERE owner=? AND id=?',field(title,72,1),Date.now(),owner,id).run();return await state(id)}
  if(method==='DELETE'){await q('DELETE FROM hyper_threads WHERE owner=? AND id=?',owner,id).run();return await state()}
  return reply({error:'Not found.'},404);
 }
 async function clear(id){await promote();const selected=id?await choose(id):(await list())[0];if(!selected)return await state();await q("UPDATE hyper_threads SET messages='[]',revision=revision+1 WHERE owner=? AND id=?",owner,selected.id).run();return await state(selected.id)}
 async function save(thread,turns,answer,agentRevision){
  const title=thread.title==='New chat'?turns[0].content.slice(0,55).replace(/\s+/g,' ').trim()||thread.title:thread.title;
  const result=await q('UPDATE hyper_threads SET title=?,messages=?,updated=?,revision=revision+1 WHERE owner=? AND id=? AND revision=? AND EXISTS (SELECT 1 FROM hyper_agents WHERE owner=? AND revision=?)',title,JSON.stringify([...turns,{role:'assistant',content:answer}]),Date.now(),owner,thread.id,thread.revision,owner,agentRevision).run();
  if(!result.meta?.changes)fail('Your chat or settings changed while the model was replying. Send the message again if needed.',409);
 }
 return {state,choose,route,clear,save};
}
