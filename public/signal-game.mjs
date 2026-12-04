import * as T from './game-vendor/three.module.min.js';
import {ROUTES,newRun,simulate,jumpCue,readRecord,saveRecord} from './signal-game-logic.mjs';

export const spec={
 name:'Signal Run',eyebrow:'CYBERNET COURIER DIVISION',description:'One package. One district. Deliver the signal before it fades.',
 modes:[{id:'practice',label:'Practice Run',description:'Learn the jumps with unlimited retries and no clock.'},{id:'run',label:'Start Run',description:'Deliver before the signal runs out to discover Luma Outpost.'},{id:'time-trial',label:'Time Trial',description:'Race your fastest delivery. Falls add five seconds.'}],
 guide:['Start with Streetline, the widest and easiest route. Practice has no clock.','Hold forward and aim for the center. Jump just before the amber roof edge.','Run through amber boost pads for free speed. Land at a green strip to save your checkpoint.'],
 progress(mode){
  const id=typeof mode==='string'?mode:mode?.id;
  if(id==='practice')return 'No timer · safe checkpoint retries';
  const bests=Object.entries(ROUTES).flatMap(([route,r])=>{
   let n=null;try{n=readRecord(localStorage,id,route);}catch{}
   return n===null?[]:[r.name+' '+speedLabel(n)];
  });
  return bests.length?'Best: '+bests.join(' / '):'No personal best yet';
 },
 restartLabel:'Restart Run',
 controls:{keyboard:'WASD / arrows to move · Space to jump · Shift to boost · R to reset · Esc to pause',controller:'Left stick / D-pad to move · A / Cross to jump · X / Square or RT / R2 to boost · Menu / Options to pause',touch:'Hold Move to sprint and steer with Left or Right. Tap Jump at a roof edge and Boost for extra distance.'},
 touch:[{id:'left',label:'Left',side:'left'},{id:'up',label:'Move',side:'left'},{id:'right',label:'Right',side:'left'},{id:'secondary',label:'Boost',side:'right'},{id:'primary',label:'Jump',side:'right'}],
 options:[{id:'route',label:'Route (next run)',choices:Object.entries(ROUTES).map(([id,r])=>({id,label:r.name+' · '+r.difficulty})),default:'street'}],
};
const MINT=0x70ffca, AMBER=0xffb561, VIOLET=0xa555ff, ROOF=0x262237;
const TAU=Math.PI*2, clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
function rng(seed){let n=seed;return ()=>{n=(1664525*n+1013904223)>>>0;return n/0x100000000}}
const time=n=>Math.floor(Math.max(0,n)/60).toString().padStart(2,'0')+':'+Math.floor(Math.max(0,n)%60).toString().padStart(2,'0');
const speedLabel=n=>n.toFixed(2)+'s';
function texture(canvas){const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;return tex}
function facadeTexture(){
 const c=document.createElement('canvas');c.width=128;c.height=256;const p=c.getContext('2d'),random=rng(824);
 p.fillStyle='#181428';p.fillRect(0,0,128,256);
 for(let row=0;row<20;row++)for(let col=0;col<8;col++){
  const x=4+col*16,y=2+row*13;
  p.fillStyle='#0c0a16';p.fillRect(x-2,y-1,12,9);
  p.fillStyle=['#211e37','#352b47','#222539','#a35a9e','#ffb150','#547abc'][Math.floor(random()*6)];
  if(random()>.23){p.fillRect(x,y,8,5);p.fillStyle='#16102488';p.fillRect(x+3,y,1,5);}
 }
 return texture(c)
}
function sign(text, backing, color){
 const c=document.createElement('canvas');c.width=512;c.height=128;const p=c.getContext('2d');
 p.fillStyle=backing;p.fillRect(0,0,c.width,c.height);p.strokeStyle=color;p.lineWidth=4;p.strokeRect(6,6,500,116);
 p.font='bold 63px system-ui';p.textAlign='center';p.textBaseline='middle';p.shadowBlur=12;p.shadowColor=color;p.fillStyle=color;p.fillText(text,256,62,454);
 return texture(c);
}
function attachText(scene,x,y,z,text,size,color='#cba2ff',bg='#1a0d27'){
 const mesh=new T.Mesh(new T.PlaneGeometry(size,size/4),new T.MeshBasicMaterial({map:sign(text,bg,color),side:T.DoubleSide}));
 mesh.position.set(x,y,z);scene.add(mesh);return mesh;
}
function box(scene,mat,w,h,d,x,y,z){
 const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),mat);mesh.position.set(x,y,z);scene.add(mesh);return mesh;
}
function perspectiveScene(canvas,route){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.25;
 const scene=new T.Scene();scene.background=new T.Color(0x110b22);scene.fog=new T.FogExp2(0x25143d,.0122);
 const camera=new T.PerspectiveCamera(61,1,.08,250);
 const horizon=new T.Mesh(new T.SphereGeometry(225,24,14),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,
  vertexShader:`varying vec3 vSky;void main(){vSky=position;gl_Position=projectionMatrix * modelViewMatrix * vec4(position,1.0);}`,
  fragmentShader:`varying vec3 vSky;void main(){
   vec3 v=normalize(vSky);float hi=smoothstep(-.08,.46,v.y), glow=exp(-abs(v.y+.045)*7.0) * (.45+.55*max(0.,-v.z));
   gl_FragColor=vec4(mix(vec3(.15,.069,.227),vec3(.028,.013,.061),hi)+glow * vec3(.081,.031,.092),1.);
  }`
 }));horizon.renderOrder=-10;scene.add(horizon);
 scene.add(new T.HemisphereLight(0xbf9cff,0x514865,2.65));
 const key=new T.DirectionalLight(0xf9caff,2.5);key.position.set(-40,60,35);scene.add(key);
 const glow=(color)=>new T.MeshBasicMaterial({color,toneMapped:false});
 const metal=(color)=>new T.MeshStandardMaterial({color,roughness:.62,metalness:.22});
 const mint=glow(MINT),amber=glow(AMBER),purple=glow(VIOLET),lane=metal(ROOF),side=metal(0x181528),rail=metal(0x39334c),asphalt=metal(0x141326);
 const facade=new T.MeshBasicMaterial({map:facadeTexture(),color:0xbe9dd4});
 box(scene,asphalt,195,.45,450,0,-.4,-125);

 // Layer distant, varied towers and their illuminated spires around the three traversable corridors.
 const random=rng(29054);
 for(let row=0;row<13;row++)for(const col of [-7,-6,-5,-4,-3,3,4,5,6,7]){
  if(random()<.22)continue;
  const x=col*10+(random()-.5)*4,d=row*18-34+random()*8,w=5+random()*4,l=5+random()*7,h=12+random()*37;
  box(scene,[facade,facade,side,side,facade,facade],w,h,l,x,h/2,-d);
  if(random()>.45){
   const marker=random()>.4?purple:amber;box(scene,marker,w*.78,.08,.08,x,h+.035,-d+l/2-.12);
   if(random()>.72)box(scene,marker,.072,h*.36,.073,x+w*.49,h*.73,-d+l*.51);
   if(random()>.62){box(scene,rail,.14,4,.14,x,h+2,-d);box(scene,marker,.19,.42,.19,x,h+4,-d);}
  }
 }
 for(let i=0;i<3;i++){
  let d=34+i*54, x=route.lane+(i%2===0?24:-24);
  attachText(scene,x,19+i*3,-d,['CYBERNET','NIGHT DISTRICT','RELAY 09X'][i],9,i===2?'#83ffd2':'#ce88ff');
 }
 
 for(const r of Object.values(ROUTES)){
  const current=r===route, edge=current?purple:glow(0x655185);
  for(let i=0;i<r.roofs.length;i++){
   const [a,b]=r.roofs[i], mid=(a+b)/2,d=b-a;
   const width=r.width;
   box(scene,[facade,facade,lane,side,facade,facade],width,r.y,d,r.lane,r.y/2,-mid);
   box(scene,lane,width,.08,d,r.lane,r.y-.04,-mid);
   for(const dx of [-1,1]){
    box(scene,edge,.075,.033,d-.12,r.lane+dx*(width/2-.12),r.y+.025,-mid);
    if(current){
     box(scene,rail,.12,.36,Math.max(2,d-8),r.lane+dx*(width/2-.04),r.y+.16,-mid);
     box(scene,rail,.65,.5,1.8,r.lane+dx*(width/2-.65),r.y+.27,-a-2.2);
    }
   }
   if(current){
    // Amber approach line tells the player where to jump; a bright edge frames the target.
    if(i<r.roofs.length-1){
     box(scene,amber,width*.87,.055,.12,r.lane,r.y+.025,-b+.26);
     for(let j=0;j<3;j++){
      for(const side of [-1,1]){
       const stripe=box(scene,amber,.13,.045,1,r.lane+side*.42,r.y+.03,-b+1+j*.85);
       stripe.rotation.y=side*.73;
      }
     }
    }
    if(i){box(scene,mint,width*.77,.06,.12,r.lane,r.y+.028,-a-.2);}
    if(r.pads[i]!=null){
     const pad=r.pads[i];box(scene,side,3.0,.11,2.35,r.lane,r.y+.04,-pad);
     const rim=new T.LineLoop(new T.BufferGeometry().setFromPoints([[-1.47,1.08],[1.47,1.08],[1.47,-1.08],[-1.47,-1.08]].map(([x,z])=>new T.Vector3(r.lane+x,r.y+.12,-pad+z))),new T.LineBasicMaterial({color:AMBER}));
     scene.add(rim);
     for(let j=0;j<3;j++)for(const dx of [-1,1]){
      const strip=box(scene,amber,.11,.04,.83,r.lane+dx*.28,r.y+.118,-pad+.56-j*.48);strip.rotation.y=dx*.8;
     }
    }
   }
  }
 }
 // Low street light bands, the courier network, and frameable moon over the roof line.
 for(const x of [-23,-7,7,23]){
  box(scene,rail,.11,.06,250,x,.02,-110);
  for(let d=-10;d<205;d+=9)box(scene,glow(0x5849a1),.36,.075,1.25,x,.04,-d);
 }
 const moon=new T.Mesh(new T.SphereGeometry(12,24,16),glow(0x8478bb));moon.position.set(-72,83,-208);scene.add(moon);

 const relayD=route.roofs.at(-1)[1]-5;
 const relay=new T.Group();relay.position.set(route.lane,route.y,-relayD);scene.add(relay);
 box(relay,side,3.6,.15,3.0,0,.085,0);
 for(const dx of [-1,1]){
  box(relay,rail,.25,3.8,.34,dx*1.7,1.9,0);box(relay,mint,.072,3.64,.08,dx*1.7,1.88,.207);
 }
 box(relay,rail,3.72,.47,.43,0,3.72,0);
 box(relay,mint,3.15,.071,.073,0,3.59,.25);
 attachText(relay,0,4.25,0,'DELIVERY',3.7,'#98ffdc','#082620');
 const pulse=new T.Mesh(new T.TorusGeometry(1.45,.065,8,48),mint);pulse.rotation.x=Math.PI/2;pulse.position.y=.16;relay.add(pulse);

 // Suit is built from recognizable human anatomy, with independent running/air poses.
 const body=new T.Group();scene.add(body);
 const suit=metal(0x242039), fabric=metal(0x4b3a63), boots=metal(0x141222), visor=metal(0x6657a0);
 const capsule=(parent,mat,r,length,x,y,z)=>{
  const mesh=new T.Mesh(new T.CapsuleGeometry(r,length,4,7),mat);
  mesh.position.set(x,y,z);parent.add(mesh);return mesh;
 };
 const hips=box(body,boots,.38,.19,.25,0,.74,0);
 capsule(body,suit,.23,.35,0,1.1,0);
 const head=new T.Mesh(new T.SphereGeometry(.173,14,9),suit);head.position.set(0,1.57,-.019);body.add(head);
 box(body,visor,.268,.087,.11,0,1.591,-.142);box(body,mint,.168,.028,.042,0,1.595,-.201);
 box(body,fabric,.34,.38,.2,0,1.155,.237);
 box(body,mint,.284,.094,.06,0,1.185,.355);
 const arms=[],legs=[];
 for(const dx of [-1,1]){
  const arm=new T.Group();arm.position.set(dx*.235,1.28,0);body.add(arm);arms.push(arm);
  capsule(arm,fabric,.085,.22,dx*.046,-.125,0);capsule(arm,boots,.075,.15,dx*.062,-.38,-.038);
  box(arm,visor,.12,.068,.14,dx*.072,-.34,-.028);
  const leg=new T.Group();leg.position.set(dx*.145,.755,0);body.add(leg);legs.push(leg);
  capsule(leg,suit,.106,.24,0,-.187,0);capsule(leg,fabric,.092,.19,0,-.475,0);
  box(leg,boots,.18,.13,.28,0,-.70,-.048);
 }
 const rainData=[], rain=new Float32Array(150*6);
 for(let k=0;k<150;k++)rainData.push([random()*40-20,random()*24,random()*54-27,random()*.4+.2]);
 const rainGeom=new T.BufferGeometry();rainGeom.setAttribute('position',new T.BufferAttribute(rain,3));
 const weather=new T.LineSegments(rainGeom,new T.LineBasicMaterial({color:0xbaa2e6,transparent:true,opacity:.22,depthWrite:false}));weather.frustumCulled=false;scene.add(weather);
 const aim=new T.Vector3(),wanted=new T.Vector3(),camPos=new T.Vector3();
 let anim=0,lastW=0,lastH=0;
 function render(s,dt,steer=0){
  anim+=dt;const p=s.speed*(s.grounded?1:.56),stride=Math.sin(anim*(5+Math.abs(p)*.45))*Math.min(.88,Math.abs(p)*.079);
  body.position.set(s.x,s.y+(s.grounded?Math.abs(stride)*.06:0),-s.d);
  body.rotation.y=-steer*.39;hips.rotation.y=-steer*.1;
  legs.forEach((n,i)=>n.rotation.x=(s.grounded?stride*(i===0?1:-1):i===0?.47:-.65));
  arms.forEach((n,i)=>{n.rotation.x=s.grounded?-stride*(i===0?1:-1):i===0?-.77:.41;n.rotation.z=(i===0?-1:1)*(s.grounded?.10:.29)});
  pulse.scale.setScalar(1+Math.sin(anim*3)*.1);
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(w>0&&h>0&&(w!==lastW||h!==lastH)){lastW=w;lastH=h;renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.55));renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
  const mobile=lastW<550, back=mobile?6.2:6.4;
  wanted.set(s.x+(mobile?.16:.70)+steer*.45,s.y+2.55,-s.d+back+(s.boost>0?.55:0));
  if(!dt||camPos.lengthSq()===0||camPos.distanceTo(wanted)>13)camPos.copy(wanted);else camPos.lerp(wanted,1-Math.exp(-dt*11));
  camera.position.copy(camPos);horizon.position.copy(camPos);aim.set(s.x+steer*.20,s.y+1.27,-s.d-7.3);camera.lookAt(aim);
  rainData.forEach(([x,y,z,len],i)=>{
   const base=i*6,dropY=route.y+((y-anim*14)%24+24)%24-4,dropZ=-s.d+z;
   rain[base]=s.x+x;rain[base+1]=dropY;rain[base+2]=dropZ;
   rain[base+3]=s.x+x-.11;rain[base+4]=dropY-len;rain[base+5]=dropZ+.09;
  });
  rainGeom.attributes.position.needsUpdate=true;renderer.render(scene,camera);
 }
 function dispose(){
  const mats=new Set(), geos=new Set(), maps=new Set();
  scene.traverse(o=>{if(o.geometry)geos.add(o.geometry);for(const m of [].concat(o.material||[])){mats.add(m);if(m.map)maps.add(m.map);}});
  geos.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());maps.forEach(tx=>tx.dispose());
  renderer.dispose();renderer.forceContextLoss();
 }
 return {render,dispose};
}
function fallbackScene(canvas,route){
 const c=canvas.getContext('2d');
 if(!c)throw new Error('This device could not start the game renderer.');
 const rand=rng(5), city=Array.from({length:60},()=>[rand(),rand(),rand()]);
 return {render(s){
  const k=Math.min(devicePixelRatio||1,1.5),w=Math.max(10,canvas.clientWidth*k|0),h=Math.max(10,canvas.clientHeight*k|0);
  if(w!==canvas.width||h!==canvas.height){canvas.width=w;canvas.height=h;}
  const grad=c.createLinearGradient(0,0,0,h);grad.addColorStop(0,'#150921');grad.addColorStop(1,'#46265f');c.fillStyle=grad;c.fillRect(0,0,w,h);
  city.forEach(([x,y,wd],i)=>{const base=h*.69,ht=h*(.16+y*.40);c.fillStyle=i%2?'#312045':'#23142f';c.fillRect(x*w,base-ht,w*(.022+wd*.055),ht);});
  const point=(x,z,y=0)=>{const f=h*.92/(z+9);return [w/2+(x-s.x)*f,h*.40+(3.25-y)*f]};
  const poly=(pts,fill,line)=>{c.beginPath();pts.forEach((p,i)=>i?c.lineTo(...p):c.moveTo(...p));c.closePath();c.fillStyle=fill;c.fill();c.strokeStyle=line;c.lineWidth=3;c.stroke();};
  [...route.roofs].reverse().forEach(([a,b],index)=>{
   if(b<s.d-7||a>s.d+105)return;
   const z0=Math.max(-7,a-s.d),z1=b-s.d;
   poly([point(route.lane-route.width/2,z0),point(route.lane-route.width/2,z1),point(route.lane+route.width/2,z1),point(route.lane+route.width/2,z0)],'#272134','#b26aff');
   if(index>0&&z1>-5){
    poly([point(route.lane-route.width*.44,z1-.5),point(route.lane-route.width*.44,z1-.18),point(route.lane+route.width*.44,z1-.18),point(route.lane+route.width*.44,z1-.5)],'#ffd284','#ffd284');
   }
   if(index<route.roofs.length-1&&a>s.d-5){
    poly([point(route.lane-route.width*.39,z0+.15),point(route.lane-route.width*.39,z0+.35),point(route.lane+route.width*.39,z0+.35),point(route.lane+route.width*.39,z0+.15)],'#80ffcc','#80ffcc');
   }
  });
  for(const pad of route.pads){const z=pad-s.d;if(z>-4&&z<90)poly([point(route.lane-1.3,z-1),point(route.lane-1.3,z+1),point(route.lane+1.3,z+1),point(route.lane+1.3,z-1)],'#735545','#ffb561');}
  const relay=route.roofs.at(-1)[1]-s.d-5;
  if(relay>-4&&relay<61){const [x,y]=point(route.lane,relay);const f=h/(relay+9);c.strokeStyle='#70ffca';c.lineWidth=4;c.strokeRect(x-f,y-f*2.4,f*2,f*2.4);}
  const [x,y]=point(s.x,1.8,s.y-route.y);const sz=h/215;
  c.strokeStyle='#201827';c.lineWidth=3.2*sz;c.lineCap='round';c.beginPath();c.moveTo(x,y-6*sz);c.lineTo(x-2.2*sz,y);c.moveTo(x,y-6*sz);c.lineTo(x+2.2*sz,y);c.stroke();
  c.fillStyle='#29223a';c.fillRect(x-3*sz,y-11*sz,6*sz,6*sz);c.beginPath();c.arc(x,y-12*sz,2*sz,0,TAU);c.fill();
  c.fillStyle='#70ffca';c.fillRect(x-2.9*sz,y-9.7*sz,5.8*sz,1.7*sz);
 },dispose(){}};
}
export function startGame(ctx,mode){
 const routeId=Object.hasOwn(ROUTES,ctx.settings?.route)?ctx.settings.route:'street';
 const route=ROUTES[routeId],trial=mode==='time-trial',practice=mode==='practice';
 let state=newRun(route),view;
 const makeCanvas=()=>{const c=document.createElement('canvas');c.style.cssText='position:absolute;inset:0;width:100%;height:100%;display:block';c.setAttribute('aria-label','Third-person view of the Signal Run courier');ctx.surface.append(c);return c;};
 let canvas=makeCanvas();
 try{view=perspectiveScene(canvas,route);}catch{
  canvas.remove();canvas=makeCanvas();view=fallbackScene(canvas,route);ctx.announce('Lightweight graphics mode');
 }
 const hint=document.createElement('div');hint.className='signal-game-cue';
 hint.style.cssText='position:absolute;z-index:1;pointer-events:none;top:clamp(3.65rem,13%,6rem);left:50%;transform:translateX(-50%);max-width:90%;width:max-content;text-align:center;background:#160e24db;color:#eee0ff;border:1px solid #785b92;padding:.28em .7em;border-radius:1rem;font:600 clamp(.75rem,2vw,.93rem) system-ui;letter-spacing:.01em';
 ctx.surface.append(hint);
 let lastHUD='';
 const restart=()=>{state=newRun(route);lastHUD='';hint.textContent=practice?'Move forward and follow the rooftop markers.':jumpCue(state,route);view.render(state,0);};
 restart();
 ctx.announce(route.name+' · '+route.difficulty+' · '+(practice?'No countdown in Practice.':'Jump at the amber roof edges.'));
 return {
  update(dt,input){
   const forward=clamp(input.y? -input.y : (input.down('up')||input.down('KeyW') ? 1 : input.down('down')||input.down('KeyS') ? -1 : 0),-1,1);
   const steer=clamp(input.x||((input.down('right')||input.down('KeyD')?1:0)-(input.down('left')||input.down('KeyA')?1:0)),-1,1);
   const event=simulate(state,route,dt,{forward,steer,jump:input.pressed('primary')||input.pressed('Space'),boost:input.pressed('secondary')||input.pressed('ShiftLeft')||input.pressed('ShiftRight')||input.gas>.5,reset:input.pressed('reset')||input.pressed('KeyR')},trial,practice);
   const remaining=Math.max(0,route.signal-state.elapsed-state.penalty);
   const signal=Math.ceil(remaining/route.signal*5);
   const meter='▰'.repeat(signal)+'▱'.repeat(5-signal);
   const status=route.name.toUpperCase()+'  ·  '+(practice?'PRACTICE':trial?'TIME '+time(state.elapsed+state.penalty):'SIGNAL '+meter+' '+time(remaining))+'  ·  ROOF '+(state.checkpoint+1)+'/'+route.roofs.length+'  ·  '+(state.boost>0?'BOOST ACTIVE':state.cooldown>0?'BOOST RECHARGING':'BOOST READY');
   if(status!==lastHUD){ctx.hud(status);lastHUD=status;}
   const cue=practice&&!state.started?'Move forward and follow the rooftop markers.':jumpCue(state,route);
   if(hint.textContent!==cue)hint.textContent=cue;
   hint.style.borderColor=cue.startsWith('Jump now')?'#ffba68':'#785b92';
   hint.style.color=cue.startsWith('Jump now')?'#ffe0ba':'#eee0ff';
   view.render(state,dt,steer);
   if(event==='reset'||event==='fall'){
    const seconds=event==='reset'?3:5;
    ctx.announce('Checkpoint: roof '+(state.checkpoint+1)+(practice?' · No penalty':trial?' · +'+seconds+'s':' · Signal −'+seconds+'s'));
   }
   if(event==='pad')ctx.announce('Boost pad · free speed');
   if(event==='lost')ctx.result('Signal lost','Reached roof '+(state.checkpoint+1)+' of '+route.roofs.length+'. Retry this run or try Practice from the title screen.');
   if(event==='won'){
    const elapsed=state.elapsed+state.penalty;let best=false;
    if(!practice)try{best=saveRecord(localStorage,mode,routeId,elapsed);}catch{}
    ctx.result(practice?'Practice complete':'Signal delivered',practice?'Now try Start Run to deliver the package and discover Luma Outpost.':route.name+' complete · '+speedLabel(elapsed)+(best?' · New personal best':''),{unlock:!practice});
   }
  },
  restart,
  dispose(){view.dispose();canvas.remove();hint.remove();}
 };
}
