import {request} from './api.mjs';
import {netAddress,sitePath} from './model.mjs';

const LIMIT=12;
export function makeDock({el,nav,toast,symbol}){
 const node=el('section',{class:'personal-dock','aria-label':'Private Dock',hidden:''});
 let pins=[],revision=0,editing=false,picking=false,saving=false,searchGeneration=0,dragging=null;
 const status=el('p',{class:'dock-status',role:'status'});
 const list=el('ol',{class:'dock-pins','aria-label':'Pinned sites'});
 const btn=(text,fn,attributes={})=>el('button',{type:'button',class:'dock-button',click:fn,...attributes},text);
 const heading=el('div',{class:'dock-heading'});
 const actions=el('div',{class:'dock-actions'});
 const editor=el('div',{class:'dock-picker',hidden:''});
 const closePicker=()=>{
  ++searchGeneration;
  picking=false;
  editor.hidden=true;
  editor.replaceChildren();
 };
 const load=async()=>{const response=await request('dock');pins=response.sites;revision=response.revision;};
 const save=async()=>{
  if(saving)return;
  closePicker();saving=true;paint();status.textContent='Saving…';
  try{
   const response=await request('dock',{method:'PUT',data:{pins:pins.map(pin=>pin.id),revision}});
   pins=response.sites;revision=response.revision;editing=false;
   status.textContent='';toast('Dock saved');
  }catch(error){status.textContent=error.message;}
  finally{saving=false;paint();heading.querySelector(editing?'.dock-done':'button')?.focus();}
 };
 const cancel=async()=>{
  closePicker();saving=true;paint();status.textContent='';
  try{await load();editing=false;}catch(error){status.textContent=error.message;}
  finally{saving=false;paint();heading.querySelector('button')?.focus();}
 };
 const choose=()=>{
  if(!editing)editing=true;
  if(picking){closePicker();paint();return;}
  picking=true;editor.hidden=false;status.textContent='';paint();
  const box=el('input',{type:'search',placeholder:'Name or 09X address','aria-label':'Find a site to pin',maxlength:'100',autocomplete:'off',spellcheck:'false'});
  const matches=el('ul',{class:'dock-matches','aria-label':'Matching sites'});
  const resultStatus=el('p',{role:'status',class:'dock-status'});
  const show=async()=>{
   const generation=++searchGeneration;
   resultStatus.textContent='Finding sites…';matches.replaceChildren();
   try{
    const data=await request('dock?q='+encodeURIComponent(box.value.trim()));
    if(generation!==searchGeneration||!picking)return;
    const options=data.sites.filter(site=>!pins.some(p=>p.id===site.id));
    resultStatus.textContent=options.length?'':'No unpinned sites match.';
    for(const site of options){
     const pick=btn([el('strong',{},site.name),el('small',{},netAddress(site.id,site.edition))],()=>{
      if(pins.length>=LIMIT||pins.some(p=>p.id===site.id))return;
      pins=[...pins,site];closePicker();paint();status.textContent=site.name+' added. Select Done to save.';
      list.children[pins.length-1]?.querySelector('a')?.focus();
     },{class:'dock-match'});
     matches.append(el('li',{},pick));
    }
   }catch(error){if(generation===searchGeneration&&picking)resultStatus.textContent=error.message;}
  };
  let timer;
  box.addEventListener('input',()=>{
   ++searchGeneration;
   clearTimeout(timer);timer=setTimeout(()=>{if(box.isConnected)void show();},160);
  });
  box.addEventListener('keydown',e=>{
   if(e.key==='Escape'){closePicker();paint();actions.querySelector('.dock-add')?.focus();}
   if(e.key==='Enter'){e.preventDefault();clearTimeout(timer);void show();}
  });
  editor.replaceChildren(box,btn('Close picker',()=>{closePicker();paint();actions.querySelector('.dock-add')?.focus();}),resultStatus,matches);
  box.focus();void show();
 };
 const reorder=(from,to,control)=>{
  if(saving||!editing||from===to||from<0||to<0||from>=pins.length||to>=pins.length)return;
  const [site]=pins.splice(from,1);pins.splice(to,0,site);paint();
  const target=list.children[to]?.querySelector(control||'a');
  if(target&&!target.disabled)target.focus();
  else list.children[to]?.querySelector('a')?.focus();
  status.textContent=site.name+' moved to position '+(to+1)+'.';
 };
 const shortcut=site=>{
  const glyph=({cybernews:'newspaper',archive:'archive',bank:'bank'})[site.id]||'console';
  return nav(sitePath(site.id,'home',site.edition),[
   el('span',{class:'dock-glyph','aria-hidden':'true'},symbol?.(glyph)||'◈'),
   el('span',{class:'dock-label',title:site.name+' · '+netAddress(site.id,site.edition)},el('strong',{},site.name),el('small',{},netAddress(site.id,site.edition)))
  ],'dock-shortcut'+(site.id==='cybernews'?' dock-news':''));
 };
 function paint(){
  node.classList.toggle('dock-editing',editing);
  heading.replaceChildren(el('div',{class:'dock-title'},el('h2',{},'Private Dock'),el('small',{},'Only you can see this')),editing
   ? el('div',{class:'dock-controls'},btn('Cancel',cancel,{disabled:saving?'':null}),btn('Done',save,{class:'dock-button dock-done',disabled:saving?'':null}))
   : btn('Edit Dock',()=>{editing=true;status.textContent='';paint();heading.querySelector('.dock-done')?.focus();}));
  list.replaceChildren(...pins.map((site,index)=>{
   const name=site.name;
   const li=el('li',{class:'dock-pin'},shortcut(site));
   if(editing){
    const grab=el('span',{class:'dock-grab',draggable:'true','aria-hidden':'true'},'⠿');
    grab.addEventListener('dragstart',e=>{dragging=index;e.dataTransfer?.setData('text/plain',String(index));if(e.dataTransfer)e.dataTransfer.effectAllowed='move';});
    grab.addEventListener('dragend',()=>{dragging=null;list.querySelectorAll('.dock-drop').forEach(x=>x.classList.remove('dock-drop'));});
    li.addEventListener('dragover',e=>{if(dragging!==null){e.preventDefault();li.classList.add('dock-drop');}});
    li.addEventListener('dragleave',()=>li.classList.remove('dock-drop'));
    li.addEventListener('drop',e=>{if(dragging!==null){e.preventDefault();const from=dragging;dragging=null;reorder(from,index);}});
    li.append(el('div',{class:'dock-pin-controls'},grab,
     btn('←',()=>reorder(index,index-1,'.dock-earlier'),{class:'dock-button dock-earlier','aria-label':'Move '+name+' earlier',title:'Move earlier',disabled:index===0||saving?'':null}),
     btn('→',()=>reorder(index,index+1,'.dock-later'),{class:'dock-button dock-later','aria-label':'Move '+name+' later',title:'Move later',disabled:index===pins.length-1||saving?'':null}),
     btn('×',()=>{
      pins.splice(index,1);paint();status.textContent=name+' removed. Select Done to save.';
      const next=list.children[Math.min(index,pins.length-1)]?.querySelector('.dock-remove')||actions.querySelector('.dock-add');next?.focus();
     },{class:'dock-button dock-remove','aria-label':'Remove '+name,title:'Remove',disabled:saving?'':null})
    ));
   }
   return li;
  }));
  actions.replaceChildren(...(!pins.length?[el('span',{class:'dock-empty'},'Pin your favorite CYBERNET sites here.')]:[]),
   pins.length<LIMIT?btn(picking?'Close site search':'+ Add site',choose,{class:'dock-button dock-add','aria-expanded':String(picking),disabled:saving?'':null})
    :el('small',{class:'dock-empty'},'12 sites pinned'));
 }
 // Leave the featured sites visible until the signed-in Dock has loaded.
 void load().then(()=>{paint();node.hidden=false;}).catch(()=>{});
 node.append(heading,list,actions,editor,status);
 return {node};
}

export function makeDockSiteButton({el,toast},site){
 let pinned=false,count=0;
 const label=()=>pinned?'Remove from Dock':'Pin to Dock';
 const accept=data=>{pinned=data.sites.some(pin=>pin.id===site.id);count=data.sites.length;};
 const paint=()=>{
  node.textContent=label();node.disabled=!pinned&&count>=LIMIT;
  node.title=node.disabled?'Dock is full. Remove a pin first.':'';
 };
 const node=el('button',{type:'button',class:'subtle dock-site-button',hidden:'',click:async()=>{
  if(node.disabled)return;
  const willPin=!pinned;node.disabled=true;
  try{
   const current=await request('dock');
   accept(current);
   if(pinned===willPin){toast(pinned?'Already pinned to your Dock':'Already removed from your Dock');return;}
   if(willPin&&count>=LIMIT){toast('Dock is full. Remove a pin first.');return;}
   const ids=current.sites.map(pin=>pin.id);
   const data=await request('dock',{method:'PUT',data:{pins:willPin?[...ids,site.id]:ids.filter(id=>id!==site.id),revision:current.revision}});
   accept(data);toast(pinned?'Pinned to your Dock':'Removed from your Dock');
  }catch(error){toast(error.message);}
  finally{paint();}
 }},'Pin to Dock');
 void request('dock').then(data=>{accept(data);paint();node.hidden=false;}).catch(()=>{});
 return node;
}
