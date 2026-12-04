import {N,E,S,W,puzzles,startState,trace,validateSave,moveCursor,nextHint} from './dead-game-puzzles.mjs';

const SLOT='cybernet.deadlink.v1';
const option=(id,label,choices,def)=>({id,label,choices:choices.map(([id,label])=>({id,label})),default:def});
export const spec={
 name:'Deadlink',eyebrow:'DEADLINK / RELAY 02',description:'The station went dark. Something kept calling.',poster:'./dead-game-title.svg',
 modes:[{id:'new',label:'New Game',description:'Start at Auxiliary Power.'},{id:'continue',label:'Continue',description:'Resume the last saved relay panel on this device.'}],
 modeAvailable:id=>id!=='continue'||Boolean(readSave()),
 progress:id=>{
  const saved=id==='continue'?readSave():null;
  return saved?(saved.complete?'Transmission sent · review the station logs':`Room ${saved.room+1}/3 · ${puzzles[saved.room].name} · saved on this device`):'';
 },
 confirm:id=>id==='new'&&readSave()?'Start a new transmission? Your first move in New Game replaces the current saved run on this device.':null,
 guide:['Rotate a tile until its ends touch the neighboring cables.','Green cables are receiving power. Work outward from POWER toward RELAY.','Use Hint for one suggested turn, or open Recovered Logs to follow the story.'],
 restartLabel:'Restart Puzzle',
 controls:{keyboard:'Arrow keys or WASD select tiles. Space or Enter rotates. H shows a hint; L or Q opens logs.',controller:'D-pad or left stick selects. A / Cross rotates. Y / Triangle shows a hint; X / Square opens logs.',touch:'Tap a tile to rotate it. Use the station controls to read logs and advance.'},
 touch:[],options:[
  option('audio','Relay sounds',[['on','On'],['off','Off']],'on'),
  option('glow','Panel brightness',[['standard','Standard'],['low','Soft glow']],'standard'),
 ]
};
function readSave(){try{return validateSave(JSON.parse(localStorage.getItem(SLOT)||'null'));}catch{return null}}
function save(state){try{localStorage.setItem(SLOT,JSON.stringify(state));return true;}catch{return false;}}
function el(tag,cls,text){
 const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;
}
const NS='http://www.w3.org/2000/svg';
function tileGraphic(mask){
 const svg=document.createElementNS(NS,'svg');svg.setAttribute('viewBox','0 0 48 48');svg.setAttribute('preserveAspectRatio','none');svg.setAttribute('aria-hidden','true');
 const d=[[N,24,0],[E,48,24],[S,24,48],[W,0,24]].filter(([dir])=>mask&dir);
 const path=document.createElementNS(NS,'path');
 if(d.length===2&&((mask!==N+S)&&(mask!==W+E))){
  path.setAttribute('d',`M${d[0][1]} ${d[0][2]} Q 24 24 ${d[1][1]} ${d[1][2]}`);
 }else path.setAttribute('d',d.map(([,x,y])=>`M24 24L${x} ${y}`).join(' '));
 svg.append(path);return svg;
}
const descriptions=[[N,'north'],[E,'east'],[S,'south'],[W,'west']];
function ensureCSS(){
 if(!document.querySelector('link[data-dead-game]')){
  const ref=document.createElement('link');ref.rel='stylesheet';ref.href=new URL('./dead-game-screen.css',import.meta.url).href;ref.dataset.deadGame='';document.head.append(ref);
 }
}
export function startGame(ctx,mode){
 ensureCSS();
 let state=mode==='continue'?(readSave()||startState()):startState();
 let saveFailed=false;
 function checkpoint(){if(!save(state)&&!saveFailed){saveFailed=true;ctx.announce('Progress is not saved. This browser is blocking local storage.');}}
 let current=puzzles[state.room],cursor=current.path[1],logsOpen=false,logCursor=Math.max(0,state.recovered-1),isDisposed=false,station=null,boardState,buttons=[],audio=null,dialogAction=null;
 let hold={direction:null,time:0,last:0},hinted=null;
 const game=el('section','dl-game'), backdrop=el('div','dl-backdrop'), shadow=el('div','dl-shade'),
  board=el('section','dl-console'), top=el('header','dl-head'), code=el('p','dl-ident'), title=el('h2','dl-title'), note=el('p','dl-note'),
  endpoints=el('div','dl-endpoints'), source=el('span','dl-source','ϟ  POWER'), relay=el('span','dl-relay','◉  RELAY'),
  grid=el('div','dl-grid'), guidance=el('p','dl-guidance'), hintButton=el('button','dl-action','Hint'), led=el('span','dl-led'), meter=el('output','dl-meter'), sheet=el('aside','dl-log'),
  actions=el('div','dl-actions'), logButton=el('button','dl-action','Recovered logs'), nextButton=el('button','dl-action dl-next'),
  roomNav=el('ol','dl-rooms'), right=el('div','dl-board-side');
 game.setAttribute('aria-label','Deadlink relay puzzle');board.setAttribute('aria-label','Relay terminal');
 backdrop.setAttribute('aria-hidden','true');shadow.setAttribute('aria-hidden','true');
 sheet.hidden=true;grid.setAttribute('role','group');grid.setAttribute('aria-label','Rotate cable tiles');
 logButton.type='button';nextButton.type='button';hintButton.type='button'; logButton.onclick=()=>toggleLogs(true);
 nextButton.onclick=()=>state.room===puzzles.length-1&&!logsOpen?toggleLogs(true):next();
 hintButton.onclick=()=>showHint();
 guidance.setAttribute('role','status');guidance.setAttribute('aria-live','polite');
 roomNav.setAttribute('aria-label','Relay rooms');
 title.id='dl-room-name';board.setAttribute('aria-labelledby',title.id);
 top.append(code,title,note);endpoints.append(source,relay);actions.append(hintButton,logButton,nextButton);right.append(led,meter);board.append(top,endpoints,grid,guidance,actions,right);game.append(backdrop,shadow,board,roomNav,sheet);ctx.surface.append(game);
 void import('./dead-game-station.mjs').then(({mountStation})=>{
  if(!isDisposed)station=mountStation(backdrop);
 }).catch(()=>{});
 function sound(kind){
  if(ctx.settings.audio==='off')return;
  const C=window.AudioContext||window.webkitAudioContext;if(!C)return;
  try{
   if(!audio)audio=new C();if(audio.state==='suspended')void audio.resume().catch(()=>{});
   for(let i=0;i<(kind==='connected'?3:1);i++){
    const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+i*.095;
    o.type=kind==='connected'?'sine':'triangle';o.frequency.setValueAtTime(kind==='connected'?[380,550,730][i]:170,t);
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.05,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+.105);
    o.connect(g).connect(audio.destination);o.start(t);o.stop(t+.115);
   }
  }catch{}
 }
 function describe(i){
  const x=i%current.w+1,y=Math.floor(i/current.w)+1;
  const terminal=i===current.start?'Power source':i===current.end?'Relay receiver':'Cable';
  return `${terminal}, row ${y}, column ${x}. Ports ${descriptions.filter(([dir])=>boardState.masks[i]&dir).map(([,label])=>label).join(' and ')}.${boardState.active.has(i)?' Powered.':''}`;
 }
 function showHint(){
  const hint=nextHint(current,state.turns);
  if(!hint)return;
  cursor=hint.index;hinted=hint.index;
  const count=hint.count===1?'once':hint.count===2?'twice':'three times';
  guidance.textContent=`Rotate the highlighted tile ${count}. Its ends should point ${hint.ports.join(' and ')}.`;
  refreshTiles(false);
  buttons[cursor]?.focus({preventScroll:true});
 }
 function move(dx,dy,focus=false){
  cursor=moveCursor(cursor,dx,dy,current.w,current.h);
  refreshTiles(false);
  if(focus)buttons[cursor]?.focus({preventScroll:true});
 }
 function act(i){
  if(logsOpen||boardState.solved)return;
  cursor=i;
  if(i===current.start||i===current.end){refreshTiles(false);return;}
  state.turns[i]=(state.turns[i]+1)%4;const prev=boardState.solved;
  boardState=trace(current,state.turns);
  if(boardState.solved&&!prev){
   state.recovered=Math.max(state.recovered,state.room+1);
   ctx.announce('Relay online. Log recovered.');
   sound('connected');
  }else sound('click');
  if(i===hinted){hinted=null;guidance.textContent='';}
  checkpoint();render(false);
 }
 function next(){
  if(!boardState.solved)return;
  if(state.room===puzzles.length-1){
   state.complete=true;checkpoint();toggleLogs(false);
   ctx.result('Transmission Away','The signal in the logs was a reply, not a distress call. Now you’ve sent one back. All three station logs are recovered.'+(saveFailed?'':' Your progress is saved on this device.'));
   return;
  }
  state.room++;
  current=puzzles[state.room];state.turns=[...current.initial];cursor=current.path[1];hold={direction:null,time:0,last:0};
  hinted=null;guidance.textContent='';toggleLogs(false);checkpoint();render(true);ctx.announce(current.name+' panel unlocked.');
 }
 function toggleLogs(open){
  logsOpen=open;sheet.hidden=!open;
  if(open){logCursor=Math.max(0,state.recovered-1);renderLog();sheet.querySelector('h3')?.focus({preventScroll:true});}
  else if(game.contains(document.activeElement)&&sheet.contains(document.activeElement))logButton.focus({preventScroll:true});
 }
 function renderLog(){
  const h=el('h3','dl-log-title',state.complete?'Transmission archived':state.room===2&&boardState.solved?'Final transmission':'Recovered logs');h.tabIndex=-1;
  const close=el('button','dl-action','Close logs');close.onclick=()=>toggleLogs(false);
  const content=el('div','dl-log-copy');
  const f=el('footer','dl-log-actions');
  if(state.recovered){
   const [date,message]=puzzles[logCursor].log;
   content.append(el('p','dl-ident',date),el('p','',message));
   const prev=el('button','dl-action','Previous log'),next=el('button','dl-action','Next log');
   prev.disabled=logCursor===0;next.disabled=logCursor===state.recovered-1;
   prev.onclick=()=>changeLog(-1);next.onclick=()=>changeLog(1);f.append(prev,next);
  }else content.append(el('p','','No logs recovered yet. Bring a station panel online to read its entry.'));
  if(boardState.solved&&!state.complete){
   const go=el('button','dl-action dl-next',state.room===2?'Send Transmission':'Next room');go.onclick=()=>next();f.append(go);dialogAction=go;
  }else dialogAction=close;
  f.append(close);sheet.replaceChildren(h,content,f);sheet.setAttribute('aria-label','Recovered logs');
 }
 function changeLog(d){
  if(state.recovered){logCursor=Math.max(0,Math.min(state.recovered-1,logCursor+d));renderLog();}
 }
 function refreshTiles(updateSVG){
  buttons.forEach((b,i)=>{
   b.classList.toggle('powered',boardState.active.has(i));
   b.classList.toggle('selected',i===cursor);
   b.classList.toggle('hinted',i===hinted);
   b.setAttribute('aria-label',describe(i));
   b.tabIndex=i===cursor?0:-1;
   if(updateSVG){
    b.replaceChildren(tileGraphic(boardState.masks[i]));
    if(i===current.start)b.append(el('span','dl-terminal','ϟ'));
    if(i===current.end)b.append(el('span','dl-terminal','◉'));
   }
  });
 }
 function render(rebuild){
  boardState=trace(current,state.turns);
  code.textContent=current.label;title.textContent=current.name;note.textContent=current.note;
  if(rebuild){
   grid.style.setProperty('--dl-cols',current.w);
   grid.style.setProperty('--dl-rows',current.h);
   buttons=current.masks.map((_,i)=>{
    const b=el('button','dl-tile');b.type='button';b.onclick=()=>act(i);
    if(i===current.start||i===current.end)b.classList.add('fixed');
    // Prevent native key clicks from firing in addition to the Game Mode input handler.
    b.onkeydown=e=>{if(e.code==='Space'||e.code==='Enter')e.preventDefault();};
    return b;
   });
   grid.replaceChildren(...buttons);
  }
  refreshTiles(true);
  board.classList.toggle('connected',boardState.solved);
  relay.classList.toggle('connected',boardState.solved);
  led.textContent=boardState.solved?'◉':'△';
  meter.textContent=boardState.solved?'LINK ONLINE':'NO CARRIER';
  logButton.textContent='Recovered logs · '+state.recovered+'/3';
  hintButton.hidden=boardState.solved;
  nextButton.hidden=!boardState.solved||state.complete;
  nextButton.textContent=state.room===puzzles.length-1?'Read final transmission':'Next room';
  if(boardState.solved)guidance.textContent=state.complete?'Transmission sent. Review the recovered logs.':'Connected. The station recovered a log.';
  else if(!guidance.textContent)guidance.textContent=state.room===0?'Rotate tiles to extend the green path from power to relay.':'';
  roomNav.replaceChildren(...puzzles.map((p,i)=>{
   const li=el('li',i===state.room?'current':i<state.recovered?'complete':'',p.name);
   if(i===state.room)li.setAttribute('aria-current','step');return li;
  }));
  ctx.hud('RELAY 02  /  '+(state.room+1)+' OF 3');
 }
 function restart(){
  state.turns=[...current.initial];state.complete=false;cursor=current.path[1];hinted=null;guidance.textContent='';toggleLogs(false);checkpoint();render(true);
  ctx.announce('Puzzle reset.');
 }
 function update(dt,input){
  station?.update(dt,state.room);
  game.classList.toggle('dl-soft',ctx.settings.glow==='low');
  if(!input)return;
  const {down,pressed,x=0,y=0}=input;
  const dir=Math.abs(x)>.45&&Math.abs(x)>=Math.abs(y)?(x<0?'left':'right'):Math.abs(y)>.45?(y<0?'up':'down'):
   ['left','right','up','down'].find(k=>down(k))||null;
  let direction=dir,repeat=false;
  if(dir&&dir===hold.direction){hold.time+=dt;if(hold.time>.40&&hold.time-hold.last>.14){hold.last=hold.time;repeat=true;}}
  else{hold={direction:dir,time:0,last:0};repeat=Boolean(dir);}
  const keyDirs={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down'};
  const discrete=Object.keys(keyDirs).find(k=>pressed(k));
  if(discrete){direction=keyDirs[discrete];repeat=true;}
  if(((pressed('secondary')&&!pressed('back'))||pressed('KeyL')||pressed('KeyX')||(pressed('back')&&logsOpen))&&(!pressed('primary')||logsOpen)){toggleLogs(!logsOpen);return;}
  const primary=pressed('primary')||pressed('Space')||pressed('Enter');
  if(logsOpen){
   if(repeat){if(direction==='left')changeLog(-1);if(direction==='right')changeLog(1);}
   if(primary){const focused=document.activeElement;if(sheet.contains(focused)&&focused?.matches('button:not(:disabled)'))focused.click();else dialogAction?.click();}
   return;
  }
  if(pressed('reset')||pressed('KeyH')){showHint();return;}
  if(repeat&&direction){
   const delta={left:[-1,0],right:[1,0],up:[0,-1],down:[0,1]}[direction];
   move(delta[0],delta[1],!!discrete);
  }
  if(primary){
   const active=document.activeElement;
   if(active===logButton){toggleLogs(true);return;}
   if(active===hintButton){showHint();return;}
   if(active===nextButton||(boardState.solved&&!state.complete)){nextButton.click();return;}
   act(cursor);
  }
 }
 render(true);
 if(state.complete){toggleLogs(true);}
 return {update,restart,dispose(){isDisposed=true;station?.dispose();if(audio)void audio.close().catch(()=>{});game.remove();}};
}
