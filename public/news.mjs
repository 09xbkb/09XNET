import {request} from './api.mjs';

const site='?site=cybernews&tier=CEO';
const storyPath=id=>site+'&article='+encodeURIComponent(id);
const date=ms=>new Intl.DateTimeFormat(undefined,{dateStyle:'medium'}).format(new Date(ms));
const box=(el,...content)=>el('section',{class:'news-card'},...content);
const button=(el,label,fn,cls='subtle',attrs={})=>el('button',{type:'button',class:cls,click:fn,...attrs},label);
function masthead(ctx,tools=[]){
 const {el,nav}=ctx;
 return el('header',{class:'news-mast'},el('div',{class:'news-id'},el('span',{class:'eyebrow'},'09X FOUNDATION / NEWS DESK'),el('h1',{},nav(site,'CYBERNEWS','news-wordmark')),el('span',{class:'news-address'},'09X.CYBERNEWS.CEO')),
  el('div',{class:'news-mast-actions'},...tools,nav('?view=directory','Directory','subtle')));
}
function metadata(el,a){return el('div',{class:'news-meta'},el('span',{class:'news-category'},a.category),el('span',{},a.author==='XEN'?'XEN':'@'+a.author),el('time',{datetime:new Date(a.publishedAt).toISOString()},date(a.publishedAt)))}
function feedView(ctx,feed,canEdit){
 const {el,nav}=ctx;
 const list=el('div',{class:'news-feed','aria-live':'polite'}), filters=el('div',{class:'news-filters',role:'group','aria-label':'Filter stories by category'});
 const options=['All',...feed.categories];
 function draw(selected){
  const articles=selected==='All'?feed.articles:feed.articles.filter(x=>x.category===selected);
  for(const b of filters.children)b.setAttribute('aria-pressed',String(b.textContent===selected));
  if(!articles.length){list.replaceChildren(box(el,el('h2',{},selected==='All'?'No stories published yet':'No stories in this category'),el('p',{class:'muted'},selected==='All'?'Official updates will show up here once they’re published.':'Choose another category to keep reading.')));return}
  list.replaceChildren(...articles.map((a,i)=>el('article',{class:'news-card'+(i===0?' news-lead':'')},metadata(el,a),el('h2',{},nav(storyPath(a.id),a.title)),el('p',{},a.summary),nav(storyPath(a.id),'Read story','news-more'))));
 }
 options.forEach(x=>filters.append(button(el,x,()=>draw(x),'subtle',{'aria-pressed':String(x==='All')})));draw('All');
 return el('section',{class:'news-shell'},masthead(ctx,canEdit?[nav(site+'&desk=1','Publisher desk','primary')]:[]),
   el('div',{class:'news-intro'},el('p',{},'What’s new across CYBERNET. Product changes, announcements, creator updates, and guides.'),
     el('span',{class:'news-stamp'},'OFFICIAL NETWORK BULLETIN')),
   filters,list);
}
function reader(ctx,story){
 const {el,nav}=ctx;
 return el('section',{class:'news-shell'},masthead(ctx),
  el('article',{class:'news-card news-reader'},nav(site,'All stories','subtle'),metadata(el,story),
   el('h2',{},story.title),el('p',{class:'news-deck'},story.summary),el('div',{class:'news-article-body'},...story.body.split(/\n\s*\n/).map(x=>el('p',{},x)))));
}
function editDesk(ctx,data,categories){
 const {el,nav,toast,go}=ctx;
 const editors=el('div',{class:'news-editor-columns'}), formArea=el('div',{class:'news-card news-editor'}), list=el('aside',{class:'news-card news-drafts'});
 function selectDraft(draft){
  const title=el('input',{name:'title',required:'',maxlength:'96'});
  const summary=el('textarea',{name:'summary',required:'',maxlength:'240',rows:'2'});
  const body=el('textarea',{name:'body',required:'',maxlength:'12000',rows:'11'});
  const category=el('select',{name:'category'},...categories.map(x=>el('option',{value:x},x)));
  title.value=draft?.title||'';summary.value=draft?.summary||'';body.value=draft?.body||'';category.value=draft?.category||categories[0];
  const status=el('p',{class:'news-status',role:'status'});
  const field=(name,control)=>el('label',{class:'news-field'},el('span',{},name),control);
  const submit=el('button',{class:'primary',type:'submit'},'Save draft');
  async function save(){
   if(!form.reportValidity())throw new Error('Fill in the required story fields.');
   const values={title:title.value,summary:summary.value,body:body.value,category:category.value};
   const out=await request(draft?'news/draft/'+draft.id:'news/draft',{method:draft?'PUT':'POST',data:{...values,revision:draft?.revision}});
   const next={...draft,...values,id:out.id,revision:out.revision,updatedAt:Date.now()};
   const idx=data.drafts.findIndex(o=>o.id===out.id);
   if(idx<0)data.drafts.unshift(next);else data.drafts[idx]=next;
   draft=next;drawList();return next;
  }
  const publish=button(el,'Review and publish',async()=>{
   publish.disabled=true;submit.disabled=true;
   try{
    const saved=await save();status.textContent='Draft saved.';
    const dialog=el('dialog',{class:'news-publish-dialog'});
    const result=el('p',{role:'status'});
    const cancel=button(el,'Keep as draft',()=>dialog.close());
    const confirm=button(el,'Publish story',async()=>{
     confirm.disabled=true;cancel.disabled=true;
     try{
      const reply=await request('news/publish/'+saved.id,{method:'POST',data:{revision:saved.revision}});
      dialog.close();toast(reply.reward?('Published · +'+reply.reward+' Cyber Units'):'Story is already published.');
      await go(storyPath(saved.id));
     }catch(error){result.textContent=error.message;confirm.disabled=false;cancel.disabled=false}
    },'primary');
    dialog.append(el('div',{class:'news-dialog-body'},el('p',{class:'eyebrow'},'PUBLISH CONFIRMATION'),
      el('h2',{},'Send this story live?'),el('p',{},saved.title),el('p',{class:'muted'},'Anyone who can access this CYBERNET preview will be able to read it. A first publication earns '+data.reward+' Cyber Units.'),result,el('div',{class:'news-actions'},cancel,confirm)));
    document.body.append(dialog);
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    dialog.showModal();
   }catch(error){status.textContent=error.message}
   finally{submit.disabled=false;publish.disabled=false}
  },'subtle');
  const form=el('form',{class:'news-story-form',onsubmit:async event=>{
   event.preventDefault();submit.disabled=true;publish.disabled=true;
   try{await save();status.textContent='Draft saved. Nothing has been published.'}
   catch(error){status.textContent=error.message}
   finally{submit.disabled=false;publish.disabled=false}
  }},field('Headline',title),field('Summary',summary),field('Category',category),field('Article',body),status,el('div',{class:'news-actions'},submit,publish));
  formArea.replaceChildren(el('h2',{},draft?'Edit draft':'Write a story'),el('p',{class:'muted'},'Drafts are private to the publisher desk. Use a blank line between paragraphs.'),form);
 }
 function drawList(){list.replaceChildren(el('h2',{},'Drafts'),button(el,'New story',()=>selectDraft(null)),data.drafts.length?el('ul',{class:'news-drafts-list'},data.drafts.map(d=>el('li',{},button(el,d.title,()=>selectDraft(d),'subtle'),el('small',{},d.author==='XEN'?'XEN draft':'Founder draft')))):el('p',{class:'muted'},'No saved drafts.'))}
 drawList();selectDraft(null);editors.append(formArea,list);
 return el('section',{class:'news-shell'},masthead(ctx,[nav(site,'Published stories','subtle')]),el('div',{class:'news-intro'},el('p',{},'Publisher desk'),el('span',{class:'news-stamp'},data.reward+' CYBER UNITS / FIRST PUBLICATION')),editors);
}
export async function openNews(ctx){
 const {el,nav}=ctx;
 const params=ctx.params??new URLSearchParams(location.search);
 const article=params.get('article')||(params.get('page')==='home'?null:params.get('page'));
 try{
  if(article)return reader(ctx,await request('news/article/'+encodeURIComponent(article)));
  const [feed,access]=await Promise.all([request('news/feed'),request('news/access').catch(()=>({canEdit:false}))]);
  if(params.get('desk')==='1'){
   if(!access.canEdit)return el('section',{class:'news-shell'},masthead(ctx),box(el,el('h2',{},'Publisher access only'),el('p',{class:'muted'},'Only the Founder can open the publisher desk in this preview.'),nav(site,'Read the news','subtle')));
   return editDesk(ctx,await request('news/editor'),feed.categories);
  }
  return feedView(ctx,feed,access.canEdit);
 }catch(error){
  return el('section',{class:'news-shell'},masthead(ctx),box(el,el('h2',{},error.status===404?'Story unavailable':'News feed unavailable'),el('p',{class:'muted'},error.message),nav(site,'Return to CYBERNEWS','subtle')));
 }
}
