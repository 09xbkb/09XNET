import {hasDiscovery,outpost} from './first-contact.mjs';
import {address,legacyPortal,netAddress,seed,sitePath} from './model.mjs';
import {request} from './api.mjs';

const tiers=['CEO','FD','AG'];
const palette={CEO:'#c4a0ff',FD:'#96ead5',AG:'#9dbbfa'};
const accent={cybernews:'#a6f4d3',archive:'#f5c384',bank:'#b8a7ff',gravitylab:'#ffbd78',signalrun:'#b794ff',deadlink:'#77e5b4',lumaoutpost:'#86ffca'};
const TAU=Math.PI*2;
export const AXIS=.72;
export const ZOOM_MIN=.55, ZOOM_MAX=9;
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));

export function orbitLayout(sites){
 const groups=[],nodes=[];
 let radius=116;
 for(const edition of tiers){
  const list=sites.filter(s=>(s.edition||'AG')===edition).sort((a,b)=>a.id.localeCompare(b.id));
  if(!list.length){radius+=37;continue}
  let offset=0;
  while(offset<list.length){
   const capacity=Math.max(10,Math.round(radius/12));
   const band=list.slice(offset,offset+capacity),count=band.length;
   const group={edition,radius,rate:(edition==='FD'?-1:1)*(.036*(116/radius)),nodes:[]};
   band.forEach((site,i)=>{
    const angle=-Math.PI/2+(count===2?Math.PI/3:Math.PI/9)+(i/count)*TAU+(groups.length%2)*.49;
    const point={site,angle,group};group.nodes.push(point);nodes.push(point);
   });
   groups.push(group);radius+=35;offset+=band.length;
  }
  radius+=7;
 }
 return {groups,nodes,outer:groups.at(-1)?.radius??116};
}

export function zoomCamera(camera,factor,baseX,baseY,atX,atY){
 const z=clamp(camera.z*factor,ZOOM_MIN,ZOOM_MAX),ratio=z/camera.z;
 return {z,x:atX-baseX-(atX-baseX-camera.x)*ratio,y:atY-baseY-(atY-baseY-camera.y)*ratio};
}

const compact=s=>({
 id:s.id,name:s.name,edition:s.edition||'AG',
 links:s.links||[...new Map(s.pages.flatMap(p=>p.blocks).filter(b=>b.type==='link')
  .map(b=>address(b.url)).filter(Boolean).map(a=>[a.site+':'+(a.edition||''),a])).values()]
});
function svg(tag,attrs={}){
 const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
 for(const [name,value] of Object.entries(attrs))node.setAttribute(name,value);
 return node;
}

export async function loadGalaxy(){
 const cached=[...seed,...(hasDiscovery()?[outpost]:[])].map(compact);let fallback=false,cursor='',previous=null;
 try{
  while(previous!==cursor){
   previous=cursor;
   const result=await request('map/catalog'+(cursor?'?after='+encodeURIComponent(cursor):''));
   for(const item of result.sites)cached.push(compact(item));
   if(!result.next)break;
   cursor=result.next;
  }
 }catch{fallback=true}
 return {sites:[...new Map(cached.map(site=>[site.id,site])).values()],fallback};
}

export function makeGalaxy(ctx,{sites,fallback}){
 const {el,nav}=ctx;
 const map=el('section',{class:'galaxy-page','aria-labelledby':'galaxy-heading'});
 const field=el('div',{class:'galaxy-field',tabindex:'0',role:'region','aria-label':'Interactive orbital map','aria-describedby':'galaxy-help'});
 const help=el('p',{id:'galaxy-help',class:'sr-only'},'Drag or use the arrow keys to move. Pinch, scroll, or use + and − to zoom. Use the planet links to visit a published site. Press Home to recenter.');
 const canvas=svg('svg',{'aria-hidden':'true',class:'galaxy-orbits'});
 const web=svg('g',{class:'galaxy-connections'}),orbitLayer=svg('g');
 canvas.append(orbitLayer,web);
 const hub=el('div',{class:'galaxy-hub','aria-hidden':'true'},el('span',{class:'galaxy-core'},el('span',{},'09X')),el('span',{class:'galaxy-center-title'},'CYBERNET'));
 const status=el('output',{class:'galaxy-level','aria-label':'Zoom level'},'100%');
 const button=(label,icon)=>el('button',{type:'button',class:'galaxy-control','aria-label':label,title:label},icon);
 const zoomIn=button('Zoom in','+'),zoomOut=button('Zoom out','−'),reset=button('Recenter map','⌖');
 const pause=button('Pause orbits','Ⅱ');
 const controls=el('div',{class:'galaxy-tools','aria-label':'Map controls'},zoomOut,status,zoomIn,reset,pause);
 const note=fallback?el('span',{class:'galaxy-notice',role:'status'},'Some sites are unavailable offline.'):null;
 const data=orbitLayout(sites),markers=data.nodes;
 for(const ring of data.groups){
  ring.element=svg('ellipse',{class:'galaxy-orbit','stroke':palette[ring.edition]});orbitLayer.append(ring.element);
 }
 for(const point of markers){
  const {site}=point,destination=netAddress(site.id,site.edition);
  const link=nav(sitePath(site.id,'home',site.edition),[
   el('span',{class:'galaxy-planet','aria-hidden':'true'}),
   el('span',{class:'galaxy-name','aria-hidden':'true'},site.name)
  ],'galaxy-node');
  const color=accent[site.id]||palette[site.edition]||palette.AG;
  link.title=destination;link.setAttribute('aria-label',site.name+' ('+destination+')');
  link.style.setProperty('--planet',color);
  link.style.setProperty('--planet-size',(site.id==='cybernews'?24:site.id==='archive'?22:site.id==='bank'?20:18)+'px');
  point.element=link;point.label=link.lastElementChild;
  field.append(link);
 }
 field.prepend(canvas,hub);map.append(el('h1',{id:'galaxy-heading',class:'sr-only'},'CYBERNET orbital map'),help,field,controls);if(note)map.append(note);

 function mount(){
  let camera={z:1,x:0,y:0},width=0,height=0,scale=1,baseX=0,baseY=0;
  let timer=0,previous=0,drawn=0,phase=0,active=true,dragged=false,suppress=0,focused=null,hover=null,highlighted=null;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');let paused=reduced.matches;
  const events=new AbortController(),opts={signal:events.signal};
  const pointers=new Map(),links=new Map(markers.map(item=>[item.site.id,item]));
  const lines=[];
  function size(){
   width=field.clientWidth;height=field.clientHeight;
   baseX=width/2;baseY=height*.47;
   scale=Math.max(.10,Math.min((width-94)/(2*data.outer),(height-120)/(2*data.outer*AXIS),1.55));
   canvas.setAttribute('viewBox','0 0 '+width+' '+height);
   paint();start();
  }
  function position(){
   return [baseX+camera.x,baseY+camera.y,scale*camera.z];
  }
  function syncControls(){
   status.value=Math.round(camera.z*100)+'%';
   zoomOut.disabled=camera.z<=ZOOM_MIN;zoomIn.disabled=camera.z>=ZOOM_MAX;
   pause.textContent=paused?'▶':'Ⅱ';
   pause.setAttribute('aria-label',paused?'Resume orbits':'Pause orbits');
   pause.title=paused?'Resume orbits':'Pause orbits';
  }
  function setZoom(factor,x=baseX,y=baseY){
   camera=zoomCamera(camera,factor,baseX,baseY,x,y);bound();syncControls();paint();
  }
  function bound(){
   const limit=Math.max(width,height,data.outer*scale*camera.z)*1.35;
   camera.x=clamp(camera.x,-limit,limit);camera.y=clamp(camera.y,-limit,limit);
  }
  function selection(item){
   if(highlighted)highlighted.element.classList.remove('galaxy-lit');
   highlighted=item;
   lines.length=0;web.replaceChildren();
   if(!item)return;
   item.element.classList.add('galaxy-lit');
   for(const raw of item.site.links){
    const next=links.get(legacyPortal(raw.site,raw.edition)||raw.site);
    if(!next||next===item||(!legacyPortal(raw.site,raw.edition)&&raw.edition&&raw.edition!==next.site.edition))continue;
    const line=svg('line',{stroke:palette[item.site.edition]||palette.AG});lines.push({target:next,line});web.append(line);
   }
  }
  function paint(){
   if(!width||!height)return;
   const [cx,cy,k]=position(), dense=markers.length>16;
   hub.style.transform='translate3d('+cx+'px,'+cy+'px,0) translate(-50%,-50%)';
   for(const ring of data.groups){
    ring.element.setAttribute('cx',cx);ring.element.setAttribute('cy',cy);
    ring.element.setAttribute('rx',ring.radius*k);ring.element.setAttribute('ry',ring.radius*k*AXIS);
   }
   const claimed=[];
   for(const point of markers){
    const theta=point.angle+phase*point.group.rate;
    const x=cx+Math.cos(theta)*point.group.radius*k, y=cy+Math.sin(theta)*point.group.radius*k*AXIS;
    point.x=x;point.y=y;
    point.element.style.transform='translate3d('+x.toFixed(2)+'px,'+y.toFixed(2)+'px,0) translate(-50%,-50%)';
    // Labels stay horizontal and never squeeze to a letter-wide column.
    const half=Math.min(55,6+point.site.name.length*2.9);
    const shift=clamp(x,half+4,width-half-4)-x;
    point.label.style.setProperty('--label-shift',shift+'px');
    const nearUI=y>height-67||y<15;
    const collides=dense&&claimed.some(a=>Math.abs(a[0]-x)<a[2]+half&&Math.abs(a[1]-y)<24);
    const hide=(nearUI||collides)&&point!==highlighted;
    point.label.classList.toggle('galaxy-name-hidden',hide);
    if(!hide&&dense)claimed.push([x,y,half]);
   }
   if(highlighted)for(const {target,line} of lines){
    line.setAttribute('x1',highlighted.x);line.setAttribute('y1',highlighted.y);
    line.setAttribute('x2',target.x);line.setAttribute('y2',target.y);
   }
  }
  function frame(at){
   timer=0;if(!active||paused||document.hidden)return;
   if(previous)phase+=Math.min(.08,(at-previous)/1000);
   previous=at;
   if(!drawn||at-drawn>(markers.length>90?42:15)){drawn=at;paint()}
   start();
  }
  function start(){
   if(active&&!paused&&!document.hidden&&!timer)timer=requestAnimationFrame(frame);
  }
  function refreshMotion(){
   previous=0;
   if(paused||document.hidden){cancelAnimationFrame(timer);timer=0;paint()}
   else start();
   syncControls();
  }
  function recenter(){camera={z:1,x:0,y:0};syncControls();paint()}
  zoomIn.onclick=()=>setZoom(1.25);zoomOut.onclick=()=>setZoom(1/1.25);reset.onclick=recenter;
  pause.onclick=()=>{paused=!paused;refreshMotion()};
  reduced.addEventListener('change',e=>{paused=e.matches;refreshMotion()},opts);
  document.addEventListener('visibilitychange',refreshMotion,opts);
  field.addEventListener('wheel',e=>{
   e.preventDefault();const r=field.getBoundingClientRect(), unit=e.deltaMode===1?16:e.deltaMode===2?height:1;
   setZoom(Math.exp(clamp(-e.deltaY*unit*.0028,-.6,.6)),e.clientX-r.left,e.clientY-r.top);
  },{...opts,passive:false});
  field.addEventListener('keydown',e=>{
   if(e.altKey||e.ctrlKey||e.metaKey)return;
   if(e.key==='+'||e.key==='='){e.preventDefault();setZoom(1.25);return}
   if(e.key==='-'){e.preventDefault();setZoom(1/1.25);return}
   if(e.key==='Home'){e.preventDefault();recenter();return}
   const delta={ArrowLeft:[40,0],ArrowRight:[-40,0],ArrowUp:[0,40],ArrowDown:[0,-40]}[e.key];
   if(delta){e.preventDefault();camera.x+=delta[0];camera.y+=delta[1];bound();paint()}
  },opts);
  field.addEventListener('pointerdown',e=>{
   if(e.button!==0&&e.pointerType!=='touch')return;
   if(!pointers.size){dragged=false;suppress=0}
   pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY});
   if(pointers.size>1)dragged=true;
  },opts);
  field.addEventListener('pointermove',e=>{
   const old=pointers.get(e.pointerId);if(!old)return;
   const x=e.clientX,y=e.clientY;
   const other=[...pointers].find(([id])=>id!==e.pointerId)?.[1];
   if(!dragged&&Math.hypot(x-old.startX,y-old.startY)>6)dragged=true;
   if(dragged){
    if(!field.hasPointerCapture(e.pointerId))field.setPointerCapture(e.pointerId);
    if(other){
     const before=Math.hypot(old.x-other.x,old.y-other.y),after=Math.hypot(x-other.x,y-other.y);
     const rect=field.getBoundingClientRect();
     if(before>6)setZoom(after/before,(old.x+other.x)/2-rect.left,(old.y+other.y)/2-rect.top);
     camera.x+=(x-old.x)/2;camera.y+=(y-old.y)/2;
    }else{camera.x+=x-old.x;camera.y+=y-old.y}
    e.preventDefault();bound();paint();
   }
   old.x=x;old.y=y;
  },opts);
  function release(e){if(!pointers.delete(e.pointerId))return;if(dragged)suppress=performance.now()+375}
  window.addEventListener('pointerup',release,opts);
  window.addEventListener('pointercancel',release,opts);
  field.addEventListener('click',e=>{
   if(e.detail>0&&performance.now()<suppress){e.preventDefault();e.stopPropagation()}
  },{...opts,capture:true});
  for(const point of markers){
   point.element.addEventListener('pointerenter',()=>{hover=point;selection(point);paint()},opts);
   point.element.addEventListener('pointerleave',()=>{hover=null;selection(focused);paint()},opts);
   point.element.addEventListener('focus',()=>{
    focused=point;selection(point);
    if(point.x<22||point.x>width-22||point.y<22||point.y>height-54){
     camera.x+=baseX-point.x;camera.y+=baseY-point.y;bound()
    }
    paint();
   },opts);
   point.element.addEventListener('blur',()=>{focused=null;selection(hover);paint()},opts);
  }
  const resize=new ResizeObserver(size);resize.observe(field);
  size();syncControls();start();
  return ()=>{active=false;resize.disconnect();events.abort();cancelAnimationFrame(timer)};
 }
 return {node:map,mount};
}
