import {makeFrame,gameBoundKeys,normalizeTouchStick} from './game-input.mjs';
import {hasDiscovery,unlockDiscovery} from './first-contact.mjs';
import {netAddress} from './model.mjs';
const loaders={
 gravitylab:()=>import('./gravity-game.mjs'),
 signalrun:()=>import('./signal-game.mjs'),
 deadlink:()=>import('./dead-game.mjs'),
};
export const isGame=id=>Object.hasOwn(loaders,id);
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
const write=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value))}catch{}};
const deviceType=()=>matchMedia('(pointer: coarse)').matches?'touch':'keyboard';
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const devices=[['keyboard','Keyboard & mouse'],['controller','Controller'],['touch','Touch']];
const currentPad=()=>{try{return Array.from(navigator.getGamepads?.()||[]).find(p=>p&&p.mapping==='standard')||null}catch{return null}};
export async function openGame(ctx,id){
 const {el,nav}=ctx;
 let mod;
 try{mod=await loaders[id]()}catch{
  return {node:ctx.panel('CYBERNET GAME MODE','Game could not load','Reconnect and reload to get the game files.',nav('?view=directory','Back to Directory','subtle')),mount:()=>()=>{}};
 }
 const {spec,startGame}=mod;
 const pref='cybernet-game:'+id, saved=read(pref,{})||{};
 const options=Array.isArray(spec.options)?spec.options:[];
 const settings=Object.fromEntries(options.map(o=>[o.id,o.choices.some(c=>c.id===saved[o.id])?saved[o.id]:o.default]));
 let game=null,mode=null,screen='title',canvasActive=false,optsFrom='title',resultData=null,frameId=0,cleanup=[],connected=false,fullscreen=false,nativeSeen=false,fsRequest=0,initialDevice=deviceType(),device=initialDevice;
 let helpFrom='title',confirmAction=null,manualGuide=null,blurOptions=[];
 let stickPointer=null,stick={x:0,y:0},joystick=null;
 let previous=new Set(),keys=new Set(),keyPulse=new Set(),touchPulse=new Set(),pointers=new Map(),mouse=[0,0],last=0,noticeTimer=0;

 const stage=el('section',{class:'game-stage '+id,tabindex:'-1','aria-label':spec.name+' Game Mode','data-input':initialDevice,'data-screen':'title'});
 const surface=el('div',{class:'game-surface'});
 const background=el('div',{class:'game-title-art','aria-hidden':'true'});
 const scene=el('div',{class:'game-title-image'});
 const assets={gravitylab:['gravity-title.png',510,34,1020,322],signalrun:['signal-title.png',620,62,906,305],deadlink:['deadlink-title.png',578,32,950,320]};
 const [asset,x,y,w,h]=assets[id];
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox',[x,y,w,h].join(' '));svg.setAttribute('preserveAspectRatio','xMidYMid slice');svg.style.width='100%';svg.style.height='100%';
 const photo=document.createElementNS('http://www.w3.org/2000/svg','image');photo.setAttribute('href','./game-art/'+asset);photo.setAttribute('width','1536');photo.setAttribute('height','1024');svg.append(photo);scene.append(spec.poster?el('img',{src:spec.poster,alt:''}):svg);background.append(scene);
 const hudLabel=el('output',{class:'game-hud','aria-live':'off',hidden:''});
 const notice=el('div',{class:'game-notice',role:'status',hidden:''});
 const touchGuide=el('p',{class:'game-orientation',hidden:''},'Rotate for a wider view, or keep playing here.');
 const topPause=el('button',{class:'game-pause-button',type:'button',hidden:'',click:()=>show('pause')},'Ⅱ  Pause');
 const touch=el('div',{class:'game-touch',hidden:'','aria-label':'Touch game controls'});
 const layer=el('div',{class:'game-layer'});
 const all=el('section',{class:'game-host'},stage);
 stage.append(background,surface,hudLabel,notice,touchGuide,topPause,touch,layer);
 const banner=el('div',{class:'game-webbar'},nav('?view=directory','Directory'),el('span',{},netAddress(id,'CEO')),nav('?view=map','Galaxy Map'));
 all.prepend(banner);
 const textOf=value=>Array.isArray(value)?value.join(' · '):String(value||'');
 const button=(label,action,hint='',cls='')=>el('button',{class:'game-option '+cls,type:'button',click:action},el('strong',{},label),hint&&el('small',{},hint));
 const goDirectory=()=>ctx.go('?view=directory');
 const goMap=()=>ctx.go('?view=map');
 const changedSpace=()=>{
  // When the browser exits native fullscreen with Esc, it may consume the key.
  const actual=document.fullscreenElement===stage||document.webkitFullscreenElement===stage;
  if(nativeSeen&&!actual){nativeSeen=false;setFull(false);if(screen==='play')show('pause');return;}
  if(actual){nativeSeen=true;setFull(true);}
 };
 function setFull(on){
  fullscreen=on;all.classList.toggle('game-immersive',on);
  document.body.classList.toggle('game-mode-open',on&&all.isConnected);
  for(const [node,was] of blurOptions)node.inert=was;
  blurOptions=on&&connected?[...document.querySelectorAll('body > .network-header, body > footer, body > .skip')].map(node=>[node,node.inert]):[];
  for(const [node] of blurOptions)node.inert=true;
  if(screen!=='play')draw(false);
 }
 async function toggleFull(){
  const task=++fsRequest;
  if(fullscreen){
   if(document.fullscreenElement===stage||document.webkitFullscreenElement===stage){
    try{await (document.exitFullscreen?.()??document.webkitExitFullscreen?.())}catch{}
   }
   if(task===fsRequest&&connected)setFull(false);
   return;
  }
  setFull(true);
  const ask=stage.requestFullscreen||stage.webkitRequestFullscreen;
  if(ask)try{await ask.call(stage);}catch{if(connected&&task===fsRequest)announce('Game Mode fills the page.');}
  else announce('Game Mode fills the page.');
  if(connected&&task===fsRequest&&screen==='play')stage.focus({preventScroll:true});
 }
 function setDevice(kind){
  if(device===kind)return;
  device=kind;stage.dataset.input=kind;
  const legend=stage.querySelector('.game-legend');
  if(legend)legend.textContent=promptText();
  const controlDescription=stage.querySelector('.game-control-description');
  if(controlDescription&&!manualGuide)controlDescription.textContent=textOf(spec.controls?.[device]);
 }
 const promptText=()=>device==='controller'?'D-pad or stick · Move   |   A / Cross · Select   |   B / Circle · Back':device==='touch'?'Tap to select · Pause is at the top': 'Arrows · Move   |   Enter · Select   |   Esc · Pause or back';
 function announce(message){
  notice.textContent=message;notice.hidden=!message;clearTimeout(noticeTimer);
  if(message)noticeTimer=setTimeout(()=>{notice.hidden=true;},3800);
 }
 const hud=text=>{if(text!==hudLabel.textContent)hudLabel.textContent=text||'';};
 function result(title,detail,flags={}){
  const discovered=flags.unlock===true&&unlockDiscovery();
  resultData={title,detail,discovered,hasOutpost:flags.unlock===true&&hasDiscovery()};
  show('result');
 }
 function disposeGame(){
  try{game?.dispose?.()}catch(e){console.warn('Game cleanup failed',e)}
  game=null;canvasActive=false;surface.replaceChildren();hud('');
 }
 function launch(which){
  if(!which||spec.modeAvailable?.(which)===false)return;
  disposeGame();mode=which;resultData=null;canvasActive=true;
  try{
   game=startGame({surface,hud,announce,result,settings},mode);
   if(!game?.update)throw new Error('Game did not initialize.');
   if(!resultData)show('play');
  }catch(error){disposeGame();console.warn('Game initialization failed',error);result('Game could not start','Try again, or check that your browser has graphics acceleration enabled.');}
 }
 function restart(){
  if(game&&game.restart){try{game.restart();show('play');return;}catch{}}
  launch(mode);
 }
 function title(){
  disposeGame();mode=null;show('title');
 }
 function fullButton(){
  return button(fullscreen?'Exit Fullscreen':'Fullscreen',toggleFull,fullscreen?'Keep this game open':'Enter Game Mode');
 }
 function helpScreen(){
  helpFrom=screen;manualGuide=null;show('help');
 }
 function confirmMenu(heading,detail,label,action,back='pause'){
  confirmAction={heading,detail,label,action,back};show('confirm');
 }
 function titleFromPause(){
  confirmMenu('Return to title?','This ends the current session. Saved records and checkpoints stay on this device.','Return to Title',title);
 }
 function restartFromPause(label){
  if(id==='gravitylab'&&mode==='free'){restart();return;}
  confirmMenu(label+'?','This starts the current run or puzzle over.','Start Over',restart);
 }
 function modeButton(m,i){
  const available=spec.modeAvailable?.(m.id)!==false;
  const record=available?spec.progress?.(m.id):null;
  const hint=!available?'Start a New Game first.':[m.description,record].filter(Boolean).join(' • ');
  const start=()=>{const detail=spec.confirm?.(m.id);if(detail)confirmMenu(m.label+'?',detail,m.label,()=>launch(m.id),screen);else launch(m.id);};
  const b=button(m.label,start,hint,i===0?'game-highlight':'');
  if(!available)b.disabled=true;
  return b;
 }
 function optionsScreen(){
  const from=screen;optsFrom=from==='pause'?'pause':'title';show('options');
 }
 function show(next){
  screen=next;stage.dataset.screen=next;layer.scrollTop=0;topPause.hidden=next!=='play';hudLabel.hidden=next==='title'||next==='challenges'||next==='options'&&!canvasActive;
  touch.hidden=next!=='play'||(!(spec.touch||[]).length&&!spec.touchStick);touchGuide.hidden=next!=='play';
  surface.inert=next!=='play';
  if(next!=='play'){pointers.clear();resetStick();touchPulse.clear();for(const b of touch.querySelectorAll('[data-held]'))b.removeAttribute('data-held');}
  draw(true);
 }
 function optionRow(option,immediate=false){
  const current=option.choices.find(c=>c.id===settings[option.id])||option.choices[0];
  const change=(direction=1)=>{
   const i=option.choices.findIndex(c=>c.id===settings[option.id]);
   const next=option.choices[(i+direction+option.choices.length)%option.choices.length];
   settings[option.id]=next.id;write(pref,settings);
   if(immediate)announce(option.label+': '+next.label);
   draw(false,option.id);
  };
  const b=button(option.label,()=>change(),current.label,'game-choice');b.onCycle=change;
  b.dataset.option=option.id;
  b.setAttribute('aria-label',option.label+': '+current.label+'. Change '+option.label.toLowerCase());
  return b;
 }
 function menuKeys(){
  return [...layer.querySelectorAll('button:not(:disabled),a[href]')].filter(n=>!n.hidden);
 }
 function draw(focus=false,reselect){
  const oldName=document.activeElement?.textContent,had=layer.contains(document.activeElement);
  layer.replaceChildren();
  if(screen==='play'){layer.hidden=true;if(focus&&connected)stage.focus({preventScroll:true});return;}
  layer.hidden=false;
  let heading,eyebrow,description,items,extras=[];
  if(screen==='title'){
   heading=spec.name;eyebrow=spec.eyebrow||'CYBERNET · GAME MODE';description=spec.description;
   const starter=id==='gravitylab'?[modeButton(spec.modes[0],0),button('Challenges',()=>show('challenges'),'Ring Run · Clean Landing · Long Jump')]:spec.modes.map(modeButton);
   items=[...starter,button('How to Play',helpScreen),button('Options',optionsScreen),fullButton(),button('Back to Directory',goDirectory)];
  }else if(screen==='challenges'){
   heading='Challenges';eyebrow=spec.name;description='Choose a stunt to try.';
   items=[...spec.modes.slice(1).map(modeButton),fullButton(),button('Back',()=>show('title'))];
  }else if(screen==='pause'){
   heading='Paused';eyebrow=spec.name;description='Your game is held here.';
   const label=typeof spec.restartLabel==='function'?spec.restartLabel(mode):spec.restartLabel||'Restart';
   items=[button('Resume',()=>show('play'),'', 'game-highlight'),button(label,()=>restartFromPause(label)),...options.filter(o=>o.id==='gravity'&&mode==='free').map(o=>optionRow(o,true)),button('How to Play',helpScreen),button('Controls & Settings',optionsScreen),fullButton(),button('Return to Title',titleFromPause)];
  }else if(screen==='confirm'){
   ({heading,detail:description}=confirmAction);eyebrow=spec.name;
   items=[button(confirmAction.back==='pause'?'Keep Playing':'Cancel',()=>show(confirmAction.back),'', 'game-highlight'),button(confirmAction.label,confirmAction.action)];
  }else if(screen==='help'){
   heading='How to Play';eyebrow=spec.name;description='';
   const dev=manualGuide||device;
   items=[...devices.map(([key,label])=>{
     const b=button(label,()=>{manualGuide=key;draw(false);},key===dev?'Showing controls':'');
     b.setAttribute('aria-pressed',String(key===dev));return b;
   }),button('Back',()=>show(helpFrom))];
   extras=[el('p',{class:'game-control-description',role:'status'},textOf(spec.controls?.[dev])),
    spec.guide?.length&&el('ul',{class:'game-guide'},spec.guide.map(t=>el('li',{},t)))];
  }else if(screen==='options'){
   heading='Controls & Settings';eyebrow=spec.name;description='';
   items=[...options.map(o=>optionRow(o)),fullButton(),button('Back',()=>show(optsFrom))];
  }else{
   heading=resultData?.title||'Run finished';eyebrow=spec.name;description=resultData?.detail;
   items=[resultData?.hasOutpost&&button('Open Galaxy Map',goMap,'Luma Outpost is on this map now.','game-highlight'),button('Play Again',restart),fullButton(),button('Return to Title',title)];
  }
  const panel=el('div',{class:'game-menu game-menu-'+screen},el('p',{class:'game-eyebrow'},eyebrow),el(screen==='title'?'h1':'h2',{},heading),description&&el('p',{class:'game-description'},description),
   screen==='options'&&el('p',{class:'game-control-description'},textOf(spec.controls?.[device])),
   extras,
   resultData?.discovered&&screen==='result'&&el('p',{class:'game-unlock'},'New world discovered · Luma Outpost'),
   el('div',{class:'game-options'},items),
   el('p',{class:'game-legend'},promptText()));
  layer.append(panel);
  if(connected&&(focus||had||reselect)){
   const target=reselect?[...layer.querySelectorAll('.game-choice')].find(n=>n.dataset.option===reselect):!focus?menuKeys().find(n=>n.textContent===oldName):null;
   focusMenu(target||menuKeys()[0]);
  }
 }
 function focusMenu(target){
  if(!target)return;
  target.focus({preventScroll:true});
  const a=target.getBoundingClientRect(),b=layer.getBoundingClientRect();
  if(a.top<b.top+8)layer.scrollTop+=a.top-b.top-8;
  if(a.bottom>b.bottom-8)layer.scrollTop+=a.bottom-b.bottom+8;
 }
 function stepMenu(direction){
  const candidates=menuKeys();if(!candidates.length)return;
  const old=candidates.indexOf(document.activeElement);
  focusMenu(candidates[old<0?0:(old+direction+candidates.length)%candidates.length]);
 }
 function onMenuInput(input){
  if(input.pressed('pause')||input.pressed('back')){
   if(screen==='pause')show('play');
   else if(screen==='options')show(optsFrom);
   else if(screen==='help')show(helpFrom);
   else if(screen==='confirm')show(confirmAction.back);
   else if(screen==='result'||screen==='challenges')title();
   else if(fullscreen)void toggleFull();
   return;
  }
  if(input.pressed('up'))stepMenu(-1);
  else if(input.pressed('down'))stepMenu(1);
  else if(input.pressed('select')){
   const buttons=menuKeys(),target=buttons.includes(document.activeElement)?document.activeElement:buttons[0];
   target?.click();
  }else if((input.pressed('left')||input.pressed('right'))&&document.activeElement?.matches('.game-choice'))document.activeElement.onCycle?.(input.pressed('left')?-1:1);
 }
 function frame(now){
  if(!connected)return;
  const delta=last?clamp((now-last)/1000,0,0.04):0;last=now;
  const pad=currentPad(), touchIds=new Set([...pointers.values(),...touchPulse]), fromPad=pad&&(pad.buttons.some(b=>b.pressed)||pad.axes.some(v=>Math.abs(v)>.3));
  if(fromPad)setDevice('controller');
  const input=makeFrame({keys:new Set([...keys,...keyPulse]),touch:touchIds,pad,previous,mouse,touchStick:device==='touch'&&spec.touchStick?stick:null});keyPulse.clear();touchPulse.clear();previous=input.active;mouse=[0,0];
  if(screen==='play'){
   if(input.pressed('pause'))show('pause');
   else if(delta)try{game?.update(delta,input)}catch(error){
    console.warn('Game update failed',error);disposeGame();result('Game paused unexpectedly','Try again if you want to restart this run.');
   }
  }else if(!document.querySelector('dialog[open]')&&(fullscreen||stage.contains(document.activeElement)||document.activeElement===document.body))onMenuInput(input);
  if(game&&screen!=='play')game.renderPaused?.();
  frameId=requestAnimationFrame(frame);
 }
 const two=[el('div',{class:'game-touch-bank game-touch-left'}),el('div',{class:'game-touch-bank game-touch-right'})];
 touch.append(...two);
 function resetStick(){
  const pointer=stickPointer;stickPointer=null;stick={x:0,y:0};
  if(!joystick)return;
  joystick.style.setProperty('--stick-x','0px');joystick.style.setProperty('--stick-y','0px');
  joystick.removeAttribute('data-held');
  if(pointer!==null&&joystick.hasPointerCapture?.(pointer))joystick.releasePointerCapture(pointer);
 }
 if(spec.touchStick){
  joystick=el('div',{class:'game-joystick','aria-label':'Driving stick: forward, reverse and steer',role:'img'},el('span',{class:'joystick-axis','aria-hidden':'true'},'▲'),el('span',{class:'joystick-knob','aria-hidden':'true'}));
  const updateStick=e=>{
   const rect=joystick.getBoundingClientRect(),travel=Math.min(rect.width,rect.height)*.33;
   stick=normalizeTouchStick(e.clientX-rect.left-rect.width/2,e.clientY-rect.top-rect.height/2,travel);
   joystick.style.setProperty('--stick-x',stick.x*travel+'px');joystick.style.setProperty('--stick-y',stick.y*travel+'px');
  };
  joystick.addEventListener('pointerdown',e=>{
   if(stickPointer!==null||e.button!==0)return;e.preventDefault();setDevice('touch');stickPointer=e.pointerId;
   joystick.setPointerCapture(e.pointerId);joystick.setAttribute('data-held','');updateStick(e);
  });
  joystick.addEventListener('pointermove',e=>{if(e.pointerId===stickPointer)updateStick(e);});
  for(const type of ['pointerup','pointercancel','lostpointercapture'])joystick.addEventListener(type,e=>{if(e.pointerId===stickPointer)resetStick();});
  two[0].append(joystick);
 }

 for(const t of (spec.touch||[])){
  const b=el('button',{class:'game-touch-key game-touch-'+t.id,type:'button','aria-label':t.label},t.label);
  const release=e=>{pointers.delete(e.pointerId);if(![...pointers.values()].includes(t.id))b.removeAttribute('data-held');};
  b.addEventListener('pointerdown',e=>{e.preventDefault();setDevice('touch');b.setPointerCapture(e.pointerId);pointers.set(e.pointerId,t.id);touchPulse.add(t.id);b.setAttribute('data-held','');});
  for(const evt of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(evt,release);
  two[t.side==='left'?0:1].append(b);
 }
 draw(false);
 function mount(){
  connected=true;draw(true);
  const on=(target,type,fn,opts)=>{target.addEventListener(type,fn,opts);cleanup.push(()=>target.removeEventListener(type,fn,opts));};
  const inGame=e=>all.contains(document.activeElement)||stage.contains(e.target);
  on(window,'keydown',e=>{
   if(!inGame(e)||e.target?.matches?.('input,textarea,select,[contenteditable]'))return;
   if(e.code==='Tab'){if(fullscreen&&screen!=='play'){e.preventDefault();stepMenu(e.shiftKey?-1:1);}return;}
   if(!gameBoundKeys.has(e.code))return;
   // Let focused links and ordinary buttons retain native Enter/Space behavior on menus.
   if(screen!=='play'&&['Enter','Space'].includes(e.code)&&e.target?.matches?.('button,a'))return;
   e.preventDefault();keys.add(e.code);if(!e.repeat)keyPulse.add(e.code);setDevice('keyboard');
  });
  on(window,'keyup',e=>keys.delete(e.code));
  on(window,'blur',()=>{keys.clear();keyPulse.clear();touchPulse.clear();pointers.clear();resetStick();for(const b of touch.querySelectorAll('[data-held]'))b.removeAttribute('data-held');});
  on(document,'visibilitychange',()=>{if(document.hidden&&screen==='play'){keys.clear();keyPulse.clear();show('pause');}});
  on(document,'fullscreenchange',changedSpace);on(document,'webkitfullscreenchange',changedSpace);
  on(stage,'pointerdown',e=>{if(e.target.closest?.('.game-touch'))return;setDevice(e.pointerType==='touch'?'touch':'keyboard');if(screen==='play'&&e.target===surface)stage.focus({preventScroll:true});});
  on(surface,'pointermove',e=>{if(screen==='play'&&e.pointerType==='mouse'&&e.buttons){mouse=[clamp(e.movementX/16,-1,1),clamp(e.movementY/16,-1,1)];}});
  frameId=requestAnimationFrame(frame);
  return ()=>{
   connected=false;fsRequest++;cancelAnimationFrame(frameId);clearTimeout(noticeTimer);
   cleanup.forEach(fn=>fn());cleanup=[];disposeGame();keys.clear();pointers.clear();resetStick();
   document.body.classList.remove('game-mode-open');
   for(const [node,was] of blurOptions)node.inert=was;blurOptions=[];
   if(document.fullscreenElement===stage)document.exitFullscreen?.().catch(()=>{});
  };
 }
 return {node:all,mount};
}
