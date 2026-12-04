import {request} from './api.mjs';

const compact=value=>typeof value==='string'&&/^(?:\d{12}|\d{7}-\d{3}-\d{2})$/.test(value)?value.replace(/-/g,''):'';
const pretty=value=>value.slice(0,7)+'-'+value.slice(7,10)+'-'+value.slice(10);
const amount=value=>/^\d{1,7}$/.test(value||'')&&+value>=1&&+value<=1000000?+value:null;
const payPath=(identity,units)=>'?view=bank&pay='+encodeURIComponent(compact(identity))+'&amount='+units;
const number=n=>new Intl.NumberFormat().format(n);
const unit=n=>number(n)+' Cyber Units';
export const walletBalance=()=>request('bank/balance');

function field(el,title,attributes={}){
 const input=el('input',attributes);
 return [el('label',{class:'bank-field'},el('span',{},title),input),input];
}
function password(el,mode='current-password'){
 return field(el,'Bank passphrase',{type:'password',required:'',minlength:'15',maxlength:'128',autocomplete:mode});
}
function submit(ctx,form,button,work){
 const status=ctx.el('p',{class:'bank-status',role:'status'});
 form.append(status);
 form.onsubmit=async e=>{
  e.preventDefault();if(button.disabled)return;
  button.disabled=true;status.textContent='';
  try{await work(status)}
  catch(error){status.textContent=error.message||'That request did not complete.'}
  finally{button.disabled=false}
 };
 return status;
}
async function copy(text,out,status){
 try{await navigator.clipboard.writeText(text);status.textContent='Copied.'}
 catch{if(out){out.hidden=false;out.select();status.textContent='Select and copy the text.'}else status.textContent='Copy the displayed identity.'}
}
function shell(ctx,content){
 const {el,nav}=ctx;
 return el('section',{class:'bank-shell'},el('header',{class:'bank-hero'},
  el('div',{class:'bank-address'},'09X.BANK.CEO'),
  el('h1',{},'CYBERNET Bank'),
  el('p',{},'Your Cybernetic Identity and Cyber Units. For use inside CYBERNET only. No cash value.'),
  nav('?view=account','Back to Account','subtle')
 ),content);
}
function gate(ctx,status,link){
 const {el,refresh}=ctx;
 const title=status.enrolled?'Unlock your bank':'Create a Cybernetic Identity';
 const [label,input]=password(el,status.enrolled?'current-password':'new-password');
 const [confirmation,retype]=field(el,'Repeat bank passphrase',{type:'password',required:'',minlength:'15',maxlength:'128',autocomplete:'new-password'});
 const btn=el('button',{type:'submit',class:'primary'},status.enrolled?'Unlock CYBERNET Bank':'Create my Bank identity');
 const form=el('form',{class:'bank-box bank-stack'},el('h2',{},title),
  el('p',{class:'muted'},status.enrolled?'Use the dedicated bank passphrase you created. It isn’t your payment identity.':'Choose a dedicated passphrase of at least 15 characters. Save it in your password manager: account recovery does not reset this passphrase.'),
  label,status.enrolled?null:confirmation,btn);
 submit(ctx,form,btn,async ()=>{
  if(!status.enrolled&&input.value!==retype.value)throw Error('The passphrases don’t match.');
  await request(status.enrolled?'bank/unlock':'bank/setup',{method:'POST',data:{passphrase:input.value}});
  input.value='';retype.value='';await refresh();
 });
 return shell(ctx,el('div',{class:'bank-stack bank-gate'},link?el('p',{class:'bank-notice'},'Payment request for '+unit(link.units)+' is ready to review after you unlock. Nothing has been sent.'):null,form));
}
function paymentForm(ctx,link){
 const {el,refresh,go}=ctx;
 const [label,identity]=field(el,'Payee identity',{type:'text',required:'',maxlength:'14',placeholder:'0000000-000-00',autocomplete:'off',inputmode:'numeric'});
 const [unitsLabel,units]=field(el,'Cyber Units',{type:'number',required:'',min:'1',max:'1000000',step:'1',inputmode:'numeric'});
 if(link){identity.value=pretty(link.identity);units.value=String(link.units)}
 const review=el('button',{type:'submit',class:'primary'},'Review payment');
 const form=el('form',{class:'bank-box bank-stack'},el('h2',{},link?'Review a payment request':'Gift or pay Cyber Units'),
  el('p',{class:'muted'},'Enter the recipient’s routing identity. You’ll review their username and approve separately.'),
  label,unitsLabel,review);
 submit(ctx,form,review,async ()=>{
  const prepared=await request('bank/prepare',{method:'POST',data:{identity:identity.value,units:+units.value}});
  const [pwLabel,passphrase]=password(el);
  const send=el('button',{type:'submit',class:'primary'},'Confirm '+unit(prepared.units));
  const close=el('button',{type:'button',class:'subtle'},'Cancel');
  const confirm=el('form',{class:'bank-stack'},el('h2',{},'Confirm payment'),el('p',{},'Send ',el('strong',{},unit(prepared.units)),' to ',el('strong',{},'@'+prepared.recipient),'?'),el('p',{class:'muted'},prepared.identity),pwLabel,el('div',{class:'bank-actions'},send,close));
  const dialog=el('dialog',{class:'bank-dialog','aria-label':'Confirm Cyber Units payment'},confirm);
  document.body.append(dialog);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true}); close.onclick=()=>dialog.close();
  submit(ctx,confirm,send,async()=>{
   const receipt=await request('bank/confirm',{method:'POST',data:{id:prepared.id,passphrase:passphrase.value}});
   passphrase.value='';dialog.close();
   if(link)await go('?view=bank');
   else await refresh();
   ctx.toast('Sent '+unit(receipt.units)+' to @'+prepared.recipient+'.');
  });
  dialog.showModal();
 });
 return form;
}
function links(ctx,identity){
 const {el}=ctx;
 const [label,units]=field(el,'Requested Cyber Units',{type:'number',required:'',min:'1',max:'1000000',step:'1',inputmode:'numeric'});
 const make=el('button',{type:'submit',class:'subtle'},'Make payment link');
 const out=el('input',{type:'url',readonly:'','aria-label':'Payment link',hidden:''});
 const clipboard=el('button',{type:'button',class:'subtle',hidden:''},'Copy payment link');
 const copyStudio=el('button',{type:'button',class:'subtle',hidden:''},'Copy Studio payment code');
 const studioValue=el('input',{readonly:'','aria-label':'Studio payment code',hidden:''});
 const form=el('form',{class:'bank-box bank-stack'},el('h2',{},'Request Cyber Units'),el('p',{class:'muted'},'Create a link others can open to review a payment. Paste the Studio code as a button destination on your site.'),label,make,out,el('div',{class:'bank-actions'},clipboard,copyStudio),studioValue);
 const status=submit(ctx,form,make,async ()=>{
  const intent=amount(units.value);if(!intent)throw Error('Enter a whole number between 1 and 1,000,000.');
  out.value=new URL(payPath(identity,intent),location.href).href;
  studioValue.value='cyberpay:'+compact(identity)+':'+intent;
  out.hidden=false;clipboard.hidden=false;copyStudio.hidden=false;
 });
 clipboard.onclick=()=>copy(out.value,out,status);
 copyStudio.onclick=()=>copy(studioValue.value,studioValue,status);
 return form;
}
function statement(ctx,entries){
 const {el}=ctx;
 const list=entries.length?el('ul',{class:'bank-statement'},...entries.map(x=>{
  const title=x.kind==='reward'?'Publisher reward':x.kind==='cosmetic'?(x.note==='amber'?'Amber theme':'Orbit badge'):(x.outgoing?'To @':'From @')+(x.peer||'deleted account');
  return el('li',{},el('div',{},el('strong',{},title),el('time',{datetime:new Date(x.created*1000).toISOString()},new Date(x.created*1000).toLocaleString())),
   el('span',{class:x.outgoing?'bank-out':'bank-in'},(x.outgoing?'−':'+')+number(x.units)));
 })):el('p',{class:'muted'},'Payments, publisher rewards, and new cosmetic purchases will show here.');
 return el('section',{class:'bank-box bank-stack'},el('h2',{},'Recent activity'),list);
}
export async function openBank(ctx){
 const {el,nav,refresh}=ctx;
 const params=new URLSearchParams(location.search);
 const pay=compact(params.get('pay')),units=amount(params.get('amount'));
 const link=pay&&units?{identity:pay,units}:null;
 let state;
 try{
  state=await request('bank/status');
  if(!state.unlocked)return gate(ctx,state,link);
  const {entries}=await request('bank/history');
  const exit=el('button',{type:'button',class:'subtle'},'Lock bank');
  exit.onclick=async()=>{try{await request('bank/lock',{method:'POST'});await refresh()}catch(e){ctx.toast(e.message)}};
  const copyStatus=el('p',{class:'bank-status',role:'status'});
  const copyIdentity=el('button',{type:'button',class:'subtle'},'Copy identity');
  copyIdentity.onclick=()=>copy(state.identity,null,copyStatus);
  const identityCard=el('section',{class:'bank-box bank-id bank-stack'},el('div',{class:'bank-actions'},el('h2',{},'Cybernetic Identity'),exit),
   el('div',{class:'bank-card-number'},state.identity),
   el('p',{class:'muted'},'Share this 7–3–2 routing code to receive Cyber Units. It does not authorize spending.'),copyIdentity,copyStatus,
   el('div',{class:'bank-balance'},el('span',{},'Private balance'),el('strong',{},unit(state.balance))));
  return shell(ctx,el('div',{class:'bank-grid'},
   el('div',{class:'bank-stack'},identityCard,statement(ctx,entries)),
   el('div',{class:'bank-stack'},paymentForm(ctx,link),links(ctx,state.identity))
  ));
 }catch(e){
  if(e.status===401)return shell(ctx,el('div',{class:'bank-box bank-stack'},el('h2',{},'Sign into CYBERNET'),el('p',{},'Your bank identity belongs to your CYBERNET account.'),nav('?view=account&next=bank'+(link?'&pay='+link.identity+'&amount='+link.units:''),'Open Account','primary')));
  return shell(ctx,el('div',{class:'bank-box bank-stack'},el('h2',{},'Bank unavailable'),el('p',{role:'status'},e.message),el('button',{type:'button',class:'subtle',click:refresh},'Try again')));
 }
}
