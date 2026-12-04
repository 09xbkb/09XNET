import {request} from './api.mjs';
import {BUILD,feedbackScope} from './release.mjs';
import {sitePath} from './model.mjs';
const labels={hyper:'HYPERTELIGENCE',search:'Search',results:'Search results',directory:'Directory',map:'Map',studio:'Studio',account:'Account',profile:'Profile',foundation:'Foundation access',following:'Following',site:'Site',beta:'Beta desk',moderation:'Founder Console'};
const steps=[
 ['Create a CYBERNET account','?view=account'],['Pin a site to the Dock','?view=home'],
 ['Follow a site to receive Signals','?view=directory'],['Build and publish a site','?view=studio'],
 ['Find your site on the map','?view=map'],['Try a small Cyber Units gift',sitePath('bank','home','CEO')],
];
export function openFeedback({el,nav,toast}, page='beta'){
 const shown=feedbackScope(page), dialog=el('dialog',{class:'beta-dialog','aria-labelledby':'beta-feedback-title'});
 const note=el('textarea',{required:'',maxlength:750,rows:5,placeholder:'What worked? What got in your way?'});
 const status=el('p',{role:'status',class:'muted'}), send=el('button',{type:'submit',class:'primary'},'Send feedback');
 const form=el('form',{class:'stack',onsubmit:async e=>{
  e.preventDefault();if(send.disabled)return;send.disabled=true;status.textContent='Sending…';
  try{await request('beta/feedback',{method:'POST',data:{page:shown,feedback:note.value}});dialog.close();toast('Feedback sent to the Founder.')}
  catch(err){status.textContent=err.message;if(err.status===401){const login=nav('?view=account','Sign in');login.addEventListener('click',()=>dialog.close());status.append(' ',login);}send.disabled=false;}
 }},el('p',{class:'eyebrow'},'CYBERNET BETA'),el('h2',{id:'beta-feedback-title'},'Send beta feedback'),
 el('label',{class:'stack'},'Feedback',note),el('p',{class:'muted'},'Don’t include passwords, recovery codes, or Bank details. Only this page label and build number are attached.'),
 el('dl',{class:'beta-context'},el('dt',{},'Page'),el('dd',{},labels[shown]),el('dt',{},'Build'),el('dd',{},BUILD)),
 status,el('div',{class:'inline'},send,el('button',{type:'button',class:'subtle',click:()=>dialog.close()},'Cancel')));
 dialog.append(form);document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
}
export function openBeta(ctx){
 const {el,nav,panel}=ctx;
 return panel('CYBERNET BETA · '+BUILD,'Beta desk','Try the core CYBERNET loop and report anything that breaks in BT-v1.',
   el('ol',{class:'beta-steps'},steps.map(([label,href])=>el('li',{},nav(href,label)))),
   el('div',{class:'inline'},el('button',{class:'primary',type:'button',click:()=>openFeedback(ctx,'beta')},'Send beta feedback'),nav(sitePath('cybernews','home','CEO'),"What’s New · CYBERNEWS",'subtle beta-news')));
}
export async function openBetaInbox({el,nav,panel}){
 try{
  const {entries}=await request('beta/inbox');
  return panel('FOUNDER CONSOLE','Beta feedback','Newest private feedback from CYBERNET testers.',nav('?view=moderation','Back to moderation','subtle'),
   entries.length?el('ul',{class:'beta-inbox'},entries.map(n=>el('li',{},el('small',{class:'muted'},'@'+n.username+' · '+(labels[n.page]||n.page)+' · '+n.build+' · '+new Date(n.created).toLocaleDateString()),el('p',{},n.feedback)))):el('p',{class:'muted'},'No feedback yet.'));
 }catch(e){return panel('FOUNDER CONSOLE','Beta feedback',e.message,nav('?view=account','Open Account','subtle'));}
}
