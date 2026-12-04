export const themes={amber:['#f4c785','#231108'],violet:['#c5a5ff','#1a102a'],teal:['#9de2de','#061f25']};
export const limits={sites:2,pages:20,file:10_000_000,storage:100_000_000};
export const seed=[
 {id:'cybernews',edition:'CEO',portal:true,name:'CYBERNEWS',tag:'Official · News',description:'Official updates, release notes and announcements from CYBERNET.',theme:'violet',pages:[
  {id:'home',title:'CYBERNEWS',blocks:[{type:'text',text:'Read the latest from around CYBERNET.'},{type:'link',text:'The Archive',url:'09X.ARCHIVE.CEO'},{type:'link',text:'Bank',url:'09X.BANK.CEO'}]}
 ]},
 {id:'archive',edition:'CEO',portal:true,name:'THE ARCHIVE',tag:'Official · Collections',description:'Browse photos, videos, documents, books, and files curated by the 09X Foundation.',theme:'amber',pages:[
  {id:'home',title:'THE ARCHIVE',blocks:[{type:'text',text:'Explore the 09X Foundation’s collections.'},{type:'link',text:'CYBERNEWS',url:'09X.CYBERNEWS.CEO'},{type:'link',text:'Bank',url:'09X.BANK.CEO'}]}
 ]},
 {id:'bank',edition:'CEO',portal:true,name:'CYBERNET Bank',tag:'Official · Cyber Units',description:'Set up a Cybernetic Identity, view your private balance, and send Cyber Units.',theme:'teal',pages:[
  {id:'home',title:'CYBERNET Bank',blocks:[{type:'text',text:'Manage Cyber Units, a fictional currency with no cash value.'},{type:'link',text:'CYBERNEWS',url:'09X.CYBERNEWS.CEO'},{type:'link',text:'The Archive',url:'09X.ARCHIVE.CEO'}]}
 ]},
 {"id":"gravitylab","edition":"CEO","portal":true,"name":"Gravity Lab","tag":"Official · Games","description":"Low-gravity rover stunts across a lunar crater.","theme":"amber","pages":[{"id":"home","title":"Gravity Lab","blocks":[{"type":"text","text":"Low-gravity rover stunts across a lunar crater. free play, stunt rings, jumps and gravity presets."}]}]},
 {"id":"signalrun","edition":"CEO","portal":true,"name":"Signal Run","tag":"Official · Games","description":"Race a fading signal across neon streets and rooftops.","theme":"violet","pages":[{"id":"home","title":"Signal Run","blocks":[{"type":"text","text":"Race a fading signal across neon streets and rooftops. courier deliveries, rooftop shortcuts, time trials."}]}]},
 {"id":"deadlink","edition":"CEO","portal":true,"name":"Deadlink","tag":"Official · Games","description":"Restore an abandoned relay through interactive station puzzles.","theme":"teal","pages":[{"id":"home","title":"Deadlink","blocks":[{"type":"text","text":"Restore an abandoned relay through interactive station puzzles. power, routing, uplink and recovered logs."}]}]},
];
const official=new Set(seed.map(s=>s.id));
export const aliases=Object.freeze({orbit:'archive',radio:'cybernews'});
export const reserved=new Set(['admin','support','www','studio','map','search','directory','help','console','orbit','radio','lumaoutpost','firstcontact',...official]);
export function paymentLink(value){
 if(typeof value!=='string')return null;
 const match=/^cyberpay:([0-9]{12}|[0-9]{7}-[0-9]{3}-[0-9]{2}):(1000000|[1-9][0-9]{0,5})$/i.exec(value.trim());
 if(!match)return null;
 return {pay:match[1].replace(/-/g,''),amount:Number(match[2])};
}
export function paymentPath({pay,amount}){return '?site=bank&tier=CEO&pay='+encodeURIComponent(pay)+'&amount='+encodeURIComponent(amount)}
export function legacyPortal(id,edition){return (edition==null||String(edition).toUpperCase()==='AG')&&Object.hasOwn(aliases,id)?aliases[id]:null}
export function validName(x){return /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/.test(x)&&!x.includes('--')}
export const editionNames={AG:'Agency',FD:'Foundation',CEO:'Founder'};
export function address(input){
 if(typeof input!=='string')return null;
 const text=input.trim();
 const current=/^(?:https?:\/\/)?09x\.([a-z0-9-]+)\.(ag|fd|ceo)(?:\/([a-z0-9-]+))?\/?$/i.exec(text);
 if(current){
  const [,raw,edition,page='home']=current;
  const id=raw.toLowerCase(),p=page.toLowerCase();
  return validName(id)&&validName(p)?{site:id,page:p,edition:edition.toUpperCase()}:null;
 }
 const old=/^(?:https?:\/\/)?(?:www\.)?([a-z0-9-]+)\.09x(?:\/([a-z0-9-]+))?\/?$/i.exec(text);
 if(!old)return null;
 const id=old[1].toLowerCase(),p=old[2]?.toLowerCase()||'home';
 return validName(id)&&validName(p)?{site:id,page:p}:null;
}
export const netAddress=(id,edition='AG',page='home')=>'09X.'+(official.has(id)?id.toUpperCase():id)+'.'+(Object.hasOwn(editionNames,edition)?edition:'AG')+(page==='home'?'':'/'+page);
export const sitePath=(site,page='home',edition)=>'?site='+encodeURIComponent(site)+(page==='home'?'':'&page='+encodeURIComponent(page))+(edition?'&tier='+encodeURIComponent(edition):'');
export function search(sites,term){const words=term.toLowerCase().trim().split(/\s+/).filter(Boolean);return sites.flatMap(s=>s.pages.map(p=>{const headline=(p.title+' '+s.id+' '+s.name).toLowerCase();const body=(s.description+' '+p.blocks.map(b=>b.text).join(' ')).toLowerCase();const rank=words.reduce((n,w)=>n+(headline.includes(w)?5:body.includes(w)?1:0),0);return {site:s,page:p,rank}})).filter(r=>!words.length||words.every(w=>(r.page.title+' '+r.site.id+' '+r.site.name+' '+r.site.description+' '+r.page.blocks.map(b=>b.text).join(' ')).toLowerCase().includes(w))).sort((a,b)=>b.rank-a.rank)}
export function edges(sites){
 const known=new Map(sites.map(s=>[s.id,s.edition||'AG']));
 return [...new Set(sites.flatMap(s=>s.pages.flatMap(p=>p.blocks.filter(b=>b.type==='link').map(b=>address(b.url||''))).filter(a=>a&&a.site!==s.id&&known.has(a.site)&&(!a.edition||a.edition===known.get(a.site))).map(a=>[s.id,a.site].sort().join(':'))))].map(e=>e.split(':'))
}
