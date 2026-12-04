import * as T from './game-vendor/three.module.min.js';
import {PRESETS,advance,spawn,clamp,moonGround,floorAt,ramps,rings} from './gravity-physics.mjs';
import {GRAVITY_CHALLENGES,getGravityRecords,scoreGravity,gravityProgress} from './gravity-records.mjs';

export const spec={
 name:'Gravity Lab',eyebrow:'09X / LUNAR RESEARCH DIVISION',
 description:'Six wheels. Three gravity settings. A crater built for bad ideas.',
 poster:'./gravity-menu.webp',
 guide:[
  'First drive: accelerate and follow the orange centerline straight through the mint ring.',
  'Tilt or roll in the air. Level the rover before touching down to score a clean landing.',
  'To try a fresh jump, use Reset Rover in Pause. Free Play lets you change gravity without restarting.',
 ],
 progress:gravityProgress,
 modes:[{id:'free',label:'Free Play',description:'Explore the crater, switch gravity, and go as big as you like.'},
 {id:'ring',label:'Ring Run',description:'Follow the orange runway and clear the first mint ring as fast as you can.'},
 {id:'landing',label:'Clean Landing',description:'Use standard gravity to land a 60 m jump. Clean flips beat distance alone.'},
 {id:'long',label:'Long Jump',description:'Line up on the east ramp and land a jump of at least 110 m.'}],
 restartLabel:'Reset Rover',
 controls:{keyboard:'W/↑ gas · S/↓ brake · A/D steer · Shift boost · Arrows air tilt · R reset · drag to look',
 controller:'RT gas · LT brake · left stick steer / air tilt · A boost · X reset · right stick look',
 touch:'Left stick: up to move forward, down to reverse, left/right to steer. In the air, tilt and roll with the stick. Accelerate and Brake are on the right.'},
 touchStick:true,
 touch:[{id:'brake',label:'Brake',side:'right'},{id:'gas',label:'Accelerate',side:'right'}],
 options:[{id:'gravity',label:'Gravity Preset',choices:[{id:'low',label:'Low • 0.35 G'},{id:'standard',label:'Standard • 0.65 G'},{id:'heavy',label:'Heavy • 1.00 G'}],default:'low',modes:['free']}]
};

const material=(color,roughness=.76,metalness=.12,emissive=0)=>new T.MeshStandardMaterial({color,roughness,metalness,emissive,emissiveIntensity:emissive ? .8 : 0});
const DARK=0x171d25, MID=0x39414e, ORANGE=0xff761e, MINT=0x9bf8db;
const box=(a,b,c,m,x=0,y=0,z=0)=>{const o=new T.Mesh(new T.BoxGeometry(a,b,c),m);o.position.set(x,y,z);return o};
const cylinder=(top,bottom,l,m,x=0,y=0,z=0,n=16)=>{const o=new T.Mesh(new T.CylinderGeometry(top,bottom,l,n),m);o.position.set(x,y,z);return o};
const randFactory=seed=>()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
const pos=(o,x,y,s)=>{o.position.set(x,y,-s);return o};
function verticesGeometry(coords,indices){
 const geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute(coords,3));geom.setIndex(indices);geom.computeVertexNormals();return geom;
}
function makePanel(mat,w,l,h,x,s,rot=0){
 const o=box(w,.055,l,mat,x,h,-s);o.rotation.y=rot;return o;
}
function chord(parent,a,b,r,m){
 const v=new T.Vector3(...b).sub(new T.Vector3(...a)),q=cylinder(r,r,v.length(),m,0,0,0,8);
 q.position.set((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);q.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());parent.add(q);
}
// Batch immobile set dressing by material to keep draw calls low on phones.
function bakeStatic(scene){
 const groups=new Map();
 scene.updateMatrixWorld(true);
 scene.traverse(node=>{
  if(!node.isMesh||node.isInstancedMesh||!node.geometry?.attributes.normal||!node.material?.isMeshStandardMaterial||node.material.map||node.material.vertexColors||node.material.fog===false)return;
  const peers=groups.get(node.material)||[];
  peers.push(node);groups.set(node.material,peers);
 });
 for(const [mat,peers] of groups){
  if(peers.length<2)continue;
  const xyz=[],normals=[],ids=[];
  for(const node of peers){
   const g=node.geometry.clone().applyMatrix4(node.matrixWorld);
   const pp=g.getAttribute('position'),nn=g.getAttribute('normal'),offset=xyz.length/3;
   for(let v=0;v<pp.count;v++){
    xyz.push(pp.getX(v),pp.getY(v),pp.getZ(v));
    normals.push(nn.getX(v),nn.getY(v),nn.getZ(v));
   }
   const index=g.getIndex();
   if(index){for(let v=0;v<index.count;v++)ids.push(offset+index.getX(v));}
   else for(let v=0;v<pp.count;v++)ids.push(offset+v);
   g.dispose();node.removeFromParent();node.geometry.dispose();
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));g.setIndex(ids);
  scene.add(new T.Mesh(g,mat));
 }
}
function makeTerrain(scene){
 const ground=new T.PlaneGeometry(830,940,105,116);ground.rotateX(-Math.PI/2);ground.translate(0,0,-122);
 const pp=ground.getAttribute('position'),cc=[],c1=new T.Color(0x626e86),c2=new T.Color(0xc9d0db),c=new T.Color();
 for(let i=0;i<pp.count;i++){
  const x=pp.getX(i),s=-pp.getZ(i),h=moonGround(x,s);pp.setY(i,h);
  const hash=Math.sin(x*89.32+s*113.7)*.5+.5;
  c.copy(c1).lerp(c2,clamp(.32+hash*.13+.027*h+.13*Math.cos(x*.02+s*.031),0,1));
  cc.push(c.r,c.g,c.b);
 }
 ground.setAttribute('color',new T.Float32BufferAttribute(cc,3));ground.computeVertexNormals();
 scene.add(new T.Mesh(ground,new T.MeshStandardMaterial({vertexColors:true,roughness:.99,metalness:.06})));
 const random=randFactory(582),rockmat=[material(0x555e70),material(0x8a93a3),material(0x444852)];
 let rocks=rockmat.map(m=>new T.InstancedMesh(new T.DodecahedronGeometry(1,0),m,100));
 const d=new T.Object3D();rocks.forEach((batch,b)=>{for(let i=0;i<100;i++){
   let x=(random()-.5)*440,s=(random()-.12)*412;
   if(Math.abs(x)<58&&s<269&&s> -30)x=Math.sign(x||1)*(60+random()*55);
   const r=.34+random()**3*5;d.position.set(x,moonGround(x,s)+r*.20,-s);d.rotation.set(random()*.9,random()*7,random()*1.2);
   d.scale.set(r*(1+random()),r*.45,r);d.updateMatrix();batch.setMatrixAt(i,d.matrix);
  }scene.add(batch)});
 return ground;
}
function makeSky(scene){
 const stars=randFactory(83), points=[];
 for(let i=0;i<1800;i++){
  const theta=stars()*Math.PI*2,y=.02+stars()*.97,p=Math.sqrt(1-y*y);
  points.push(Math.cos(theta)*p*470,y*470,Math.sin(theta)*p*470-50);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points,3));
 scene.add(new T.Points(g,new T.PointsMaterial({color:0xc9c7ff,size:.65,transparent:true,opacity:.78,sizeAttenuation:true,fog:false})));
 const planet=new T.Mesh(new T.SphereGeometry(25,38,28),new T.MeshStandardMaterial({color:0x766cc3,roughness:1,metalness:.03,fog:false,emissive:0x14104b,emissiveIntensity:.75}));
 planet.position.set(-145,103,-337);scene.add(planet);
 const halo=new T.Mesh(new T.SphereGeometry(25.35,36,24),new T.ShaderMaterial({vertexShader:`varying vec3 n;varying vec3 viewDir;void main(){n=normalize(normalMatrix*normal);vec4 v=modelViewMatrix*vec4(position,1.);viewDir=normalize(-v.xyz);gl_Position=projectionMatrix*v;}`,fragmentShader:`varying vec3 n;varying vec3 viewDir;void main(){float a=pow(1.-abs(dot(normalize(n),normalize(viewDir))),3.);gl_FragColor=vec4(.50,.33,1.,a*.8);}`,transparent:true,side:T.BackSide,blending:T.AdditiveBlending,depthWrite:false}));
 halo.position.copy(planet.position);scene.add(halo);
}
function makeTrack(scene){
 const runway=material(0x171f2e,.68,.28),sides=material(0x434957,.79,.32),amber=material(0xf88b28,.5,.14,0x9d4212),silver=material(0xc9dcdf,.65,.2,0x283846);
 scene.add(box(14,.22,43,runway,0,.04,-6.5));
 for(const x of [-6.2,6.2])scene.add(makePanel(amber,.18,41,.167,x,6));
 for(let ss=-9;ss<=27;ss+=4.5)scene.add(makePanel(silver,.15,1.9,.18,0,ss));
 for(const a of ramps){
  const {x,start,len,width,h}=a;const coords=[],inds=[];const N=24;
  for(let i=0;i<=N;i++){
   const s=start+len*i/N,y=.17+h*(i/N)**2;
   coords.push(x-width/2,y,-s,x+width/2,y,-s);
   if(i<N){const j=i*2;inds.push(j,j+1,j+2,j+1,j+3,j+2);}
  }
  scene.add(new T.Mesh(verticesGeometry(coords,inds),runway));
  for(const side of [-1,1]){
   const vs=[],ix=[];
   for(let i=0;i<=N;i++){
    const s=start+len*i/N,y=.17+h*(i/N)**2,edge=x+width/2*side;
    vs.push(edge,y,-s,edge,moonGround(edge,s)-.35,-s);
    if(i<N){const j=i*2;ix.push(j,j+2,j+1,j+1,j+2,j+3);}
    if(i%2===0){
     const t=i/N,dy=2*h*t/len;
     if(i!==N){const stripe=makePanel(amber,.29,len/N*1.3,y+.038,edge-side*.44,s);stripe.rotation.x=Math.atan(dy);scene.add(stripe);}
    }
   }
   const sideMat=sides.clone();sideMat.side=T.DoubleSide;
   scene.add(new T.Mesh(verticesGeometry(vs,ix),sideMat));
  }
  for(let i=5;i<N-1;i+=5){
   const t=i/N,s=start+len*t,y=.17+h*t*t,ang=Math.atan(2*h*t/len);
   for(const d of [-1,1]){
    const stripe=makePanel(amber,width*.270,.35,y+.035,x+d*width*.137,s,-d*.39);stripe.rotation.x=ang;scene.add(stripe);
   }
  }
 }
 rings.forEach(r=>{
  const shell=material(0x35454b,.65,.46),light=material(MINT,.33,.15,0x2eeaa8);
  const outer=new T.Mesh(new T.TorusGeometry(r.r,.64,8,48),shell);pos(outer,r.x,r.y,r.s);scene.add(outer);
  const inner=new T.Mesh(new T.TorusGeometry(r.r-.23,.16,9,52),light);pos(inner,r.x,r.y,r.s-.52);scene.add(inner);
  for(const side of [-1,1]){
   const x=r.x+side*(r.r-.76),h=r.y-r.r*.50;
   const foot=box(3.75,h+1.2,4,shell);pos(foot,x,(h-1.2)/2,r.s);scene.add(foot);
   const beacon=box(.55,.55,4.3,light);pos(beacon,x,h,r.s);scene.add(beacon);
  }
  for(let i=0;i<12;i++){
   const t=i*Math.PI/6,q=box(.83,1.6,1.58,i%3===0?amber:sides,r.x+Math.cos(t)*r.r,r.y+Math.sin(t)*r.r,-r.s);
   q.rotation.z=t;scene.add(q);
  }
 });
}
function makeLandmarks(scene){
 const labels=[
  [-8.3,8,3.6,'A / MINT GATE','CENTER RUNWAY','#9df9d6'],
  [43.4,118,4.1,'C / EAST RAMP','LONG JUMP','#ffc28c'],
  [-40,92,4.3,'B / WEST RAMP','CRATER LOOP','#ffa775'],
  [-12.8,181,4.7,'D / HIGH RISE','EXPERT JUMPS','#9df9d6']
 ];
 const trim=material(0x2a3140,.83,.4), ember=material(0xff8a55,.4,.24,0xb65b25),green=material(0xa8ffcb,.39,.35,0x49de99);
 for(const [x,s,y,title,sub,color] of labels){
  const canvas=document.createElement('canvas');canvas.width=640;canvas.height=144;
  const c=canvas.getContext('2d');
  c.fillStyle='#10131c';c.fillRect(0,0,640,144);
  c.strokeStyle=color;c.lineWidth=7;c.strokeRect(5,5,630,134);
  c.fillStyle=color;c.font='800 60px system-ui';c.fillText(title,25,70);
  c.fillStyle='#f8ede2';c.font='600 28px system-ui';c.fillText(sub,28,114);
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;
  const w=8.2,h=w*144/640,z=-s;
  const sign=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tex,side:T.DoubleSide}));
  sign.position.set(x,y,z);scene.add(sign);
  for(const d of [-1,1]){const base=moonGround(x+d*w*.43,s),top=y-h/2;
   scene.add(box(.19,Math.max(.12,top-base),.2,trim,x+d*w*.43,(base+top)/2,z));
  }
 }
 // Low bollards tell the player which apron leads to the east ramp.
 for(const [x,start] of [[6.7,10],[-6.7,10],[30,114],[46,114]]){
  for(let n=0;n<4;n++){
   const s=start+n*4,y=floorAt(x,s).h;
   scene.add(box(.45,.65,.46,trim,x,y+.29,-s),box(.37,.16,.47,x>20?green:ember,x,y+.57,-s+.02));
  }
 }
}
function makeHangar(scene){
 const metal=material(0x353a43,.72,.39),dark=material(0x1e242d,.83,.26),amber=material(0xd77f35,.62,.19,0x623416),lamp=material(0xffd7a0,.55,.14,0xffac57);
 const origin=pos(new T.Group(),0,0,-20);scene.add(origin);
 origin.add(box(22,.5,20,dark,0,.05,0));
 origin.add(box(22,.58,20,metal,0,8.35,0));
 origin.add(box(.65,8.4,20,dark,-10.8,4.3,0),box(.65,8.4,20,dark,10.8,4.3,0),box(22,8.4,.75,metal,0,4.3,10));
 for(const z of [-9.8,-4,3,9]){
   for(const side of [-1,1]){
    origin.add(box(1.12,8.95,1.25,metal,side*10.25,4.42,z));
    origin.add(box(.22,5.5,1.33,amber,side*9.67,3.1,z));
    origin.add(box(.5,.12,4,lamp,side*5,7.97,z));
   }
   origin.add(box(22,1.0,1.2,dark,0,7.9,z));
 }
 for(const side of [-1,1]){
   for(let i=0;i<8;i++)origin.add(box(.23,.036,1.1,amber,side*8,.33,-9.4+i*2.6));
   const crate=box(2.4,1.9,2.4,metal,side*8.6,1.2,6.8);origin.add(crate,box(2.44,.21,2.47,amber,side*8.6,1.55,6.8));
 }
 origin.add(box(20,.32,.56,lamp,0,7.1,-10.36));
 const sign=document.createElement('canvas');sign.width=512;sign.height=128;const cx=sign.getContext('2d');
 cx.fillStyle='#171921';cx.fillRect(0,0,512,128);
 cx.strokeStyle='#bc6b38';cx.lineWidth=4;cx.strokeRect(6,6,500,116);
 cx.fillStyle='#f3e0c9';cx.font='700 55px system-ui';cx.fillText('09X / LAB 01',36,82);
 const tex=new T.CanvasTexture(sign);tex.colorSpace=T.SRGBColorSpace;
 const mark=new T.Mesh(new T.PlaneGeometry(7.5,1.88),new T.MeshBasicMaterial({map:tex}));
 mark.position.set(0,6.1,-10.39);mark.rotation.y=Math.PI;origin.add(mark);
}
function makeRover(scene){
 const model=new T.Group(),chassis=new T.Group();
 const body=material(DARK,.43,.45),panel=material(MID,.50,.42),trim=material(ORANGE,.43,.33,0x642309),tire=material(0x11131c,.91,.03),treads=material(0x252936,.92,.06);
 const shell=material(0x484d56,.54,.54),glass=material(0x172f48,.20,.56,0x09203c);
 const mint=material(0xbeffe1,.3,.24,0x77ffd2),red=material(0xff402f,.32,.20,0xff2819);
 scene.add(model);model.add(chassis);
 chassis.add(box(2.08,.58,4.45,body,0,.08));
 chassis.add(box(2.4,.31,3.98,panel,0,-.28));
 chassis.add(box(2.0,.24,1.47,shell,0,.48,1.32));
 chassis.add(box(1.94,.20,.95,panel,0,.51,-1.65));
 // Wedge cabin, front armored windshield, and side glazing.
 const cabin=new T.Mesh(verticesGeometry([-1.03,.28,-1.42,1.03,.28,-1.42,1.05,.32,.77,-1.05,.32,.77,-.8,1.19,-.59,.8,1.19,-.59,.86,1.19,.52,-.86,1.19,.52],[0,1,5,0,5,4,4,5,6,4,6,7,3,7,6,3,6,2,0,4,7,0,7,3,1,2,6,1,6,5]),panel);
 chassis.add(cabin);
 const screen=box(1.49,.038,1.05,glass,0,.804,-1.02);screen.rotation.x=-.811;chassis.add(screen);
 for(const side of [-1,1]){
  chassis.add(box(.08,.47,.87,glass,side*.894,.83,-.02));
  chassis.add(box(.059,.061,2.22,trim,side*1.056,.37,.13));
  chassis.add(box(.23,.15,4.15,trim,side*1.13,-.13,0));
  for(const z of [-1.57,0,1.56]){
   chassis.add(box(.83,.14,1.19,panel,side*1.26,.38,z));
   chord(chassis,[side*.98,.14,z],[side*1.47,-.37,z+.19],.081,trim);
   chord(chassis,[side*1.03,.43,z-.29],[side*1.57,-.39,z],.049,shell);
  }
  chassis.add(box(.64,.135,.084,red,side*.65,.42,2.085));
  chassis.add(box(.68,.145,.085,mint,side*.67,.42,-2.13));
  chassis.add(box(.31,.12,.11,shell,side*1.02,.02,-2.20));
 }
 chassis.add(box(1.88,.26,.37,shell,0,-.02,2.10),box(2.1,.20,.4,body,0,-.12,-2.18));
 chassis.add(box(1.61,.077,1.21,body,0,1.199,.035),box(1.29,.14,.28,shell,0,1.257,.38));
 chassis.add(box(.76,.065,.084,mint,0,1.31,.525));
 chord(chassis,[.55,1.26,.77],[.70,1.91,1.03],.022,shell);
 chassis.add(box(.09,.06,.1,red,.7,1.92,1.03));
 const wheels=[];
 for(const side of [-1,1])for(const z of [-1.57,0,1.56]){
   const axle=new T.Group(),wheel=new T.Group();wheel.rotation.z=Math.PI/2;axle.position.set(side*1.41,-.43,z);axle.add(wheel);
   const body=cylinder(.75,.75,.58,tire,0,0,0,20);
   wheel.add(body,cylinder(.57,.57,.605,trim,0,0,0,18),cylinder(.473,.473,.625,shell,0,0,0,14),cylinder(.19,.19,.68,panel,0,0,0,12));
   const crags=new T.InstancedMesh(new T.BoxGeometry(.145,.59,.10),treads,18),tread=new T.Object3D();
   for(let i=0;i<18;i++){
    const a=i*Math.PI/9;tread.position.set(Math.cos(a)*.735,0,Math.sin(a)*.735);tread.rotation.y=-a;tread.updateMatrix();crags.setMatrixAt(i,tread.matrix);
   }
   wheel.add(crags);
   wheels.push({axle,wheel,z});chassis.add(axle);
 }
 return {model,chassis,wheels};
}
function shadows(scene){
 const canvas=document.createElement('canvas');canvas.width=128;canvas.height=128;
 const c=canvas.getContext('2d'),g=c.createRadialGradient(64,64,6,64,64,62);
 g.addColorStop(0,'rgba(0,0,0,.8)');g.addColorStop(.58,'rgba(0,0,0,.58)');g.addColorStop(1,'rgba(0,0,0,0)');
 c.fillStyle=g;c.fillRect(0,0,128,128);
 const tex=new T.CanvasTexture(canvas);
 const shade=new T.Mesh(new T.PlaneGeometry(6,8),new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,opacity:.62}));
 shade.rotation.x=-Math.PI/2;scene.add(shade);return shade;
}
export function startGame(ctx,mode='free'){
 if(typeof mode!=='string')mode=mode?.id||'free';
 if(mode==='challenges')mode='ring';
 let renderer;
 try{renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});}
 catch{throw new Error('Gravity Lab needs WebGL. Try opening CYBERNET in a hardware-accelerated browser.');}
 renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.55));
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
 const canvas=renderer.domElement;canvas.setAttribute('aria-label','Gravity Lab lunar rover driving view');
 canvas.style.cssText='width:100%;height:100%;display:block;touch-action:none;cursor:grab;';
 ctx.surface.append(canvas);
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(63,1,.12,786);
 scene.background=new T.Color(0x080b26);scene.fog=new T.FogExp2(0x191925,.0027);
 scene.add(new T.HemisphereLight(0xc3d9ff,0x9c84ab,2.2));
 const sun=new T.DirectionalLight(0xfffff2,3.35);sun.position.set(-95,123,49);scene.add(sun);
 const rim=new T.DirectionalLight(0x8b71fa,1.08);rim.position.set(76,18,-105);scene.add(rim);
 makeSky(scene);makeTerrain(scene);makeTrack(scene);makeHangar(scene);makeLandmarks(scene);bakeStatic(scene);
 const rover=makeRover(scene),shade=shadows(scene);
 const challenge=GRAVITY_CHALLENGES[mode]||null, records=getGravityRecords();
 let a=spawn(mode),camAngle=0,camUp=0,previousHud='',boost=0,boostEnergy=1,carry=0,time=0,clockStarted=false;
 let guidance='';
 const aim=new T.Vector3(),lookPos=new T.Vector3(),camTo=new T.Vector3();
 const monitor=new ResizeObserver(()=>redraw());monitor.observe(ctx.surface);
 let ptr=null;
 function down(e){if(ptr===null){ptr=[e.pointerId,e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);canvas.style.cursor='grabbing';}}
 function move(e){if(!ptr||ptr[0]!==e.pointerId)return;camAngle-=.008*(e.clientX-ptr[1]);camUp=clamp(camUp-.01*(e.clientY-ptr[2]),-2.7,6);ptr=[e.pointerId,e.clientX,e.clientY];}
 function up(e){if(ptr?.[0]===e.pointerId){ptr=null;canvas.style.cursor='grab';}}
 canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move);canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);
 const resetCamera=()=>{
  camAngle=0;camUp=0;boostEnergy=1;boost=0;carry=0;clockStarted=false;guidance='';a=spawn(mode);
  cam.position.set(a.x,a.y+5.65,-a.s+10.7);aim.set(a.x,a.y+1.01,-a.s-4);
 };
 function redraw(){
  const w=ctx.surface.clientWidth,h=ctx.surface.clientHeight;if(!w||!h)return;
  if(cam.aspect!==w/h||canvas.width!==Math.floor(w*renderer.getPixelRatio())||canvas.height!==Math.floor(h*renderer.getPixelRatio())){
   cam.aspect=w/h;cam.updateProjectionMatrix();renderer.setSize(w,h,false);
  }
  renderer.render(scene,cam);
 }
 function draw(dt,steer){
  rover.model.position.set(a.x,a.y,-a.s);rover.model.rotation.y=-a.yaw;
  // Pitch animation raises the nose along negative world-Z. Rolls remain independent.
  rover.chassis.rotation.set(a.pitch,0,a.roll,'ZXY');
  for(const {axle,wheel,z} of rover.wheels){axle.rotation.y=z<0?-steer*.26:0;wheel.rotateY(-a.speed*dt/.72);}
  shade.position.set(a.x,floorAt(a.x,a.s).h+.040,-a.s);shade.material.opacity=clamp(.73-(a.y-shade.position.y)*.026,.12,.67);
  const orbit=a.yaw+camAngle,pull=10.3+Math.abs(a.speed)*.066;
  camTo.set(a.x-Math.sin(orbit)*pull,a.y+4.65+camUp,-a.s+Math.cos(orbit)*pull);
  camTo.y=Math.max(camTo.y,floorAt(camTo.x,-camTo.z).h+1.8);
  const ease=1-Math.exp(-dt*7);
  if(dt)cam.position.lerp(camTo,ease);
  lookPos.set(a.x+Math.sin(a.yaw)*6.4,a.y+.43,-a.s-Math.cos(a.yaw)*6.4);
  if(dt)aim.lerp(lookPos,ease);cam.lookAt(aim);redraw();
 }
 resetCamera();draw(0,0);
 const label=mode==='ring'?'RING RUN':mode==='landing'?'CLEAN LANDING':mode==='long'?'LONG JUMP':'FREE PLAY';
 const met=challenge?.target||0;
 function finish(title,detail){if(!a.finished){a.finished=true;ctx.result(title,detail);}}
 function update(dt,input){
  if(input.pressed('reset')||input.pressed('KeyR'))resetCamera();
  const grav=challenge?.gravity||(PRESETS[ctx.settings.gravity]?ctx.settings.gravity:'low');
  const bool=(...keys)=>keys.some(input.down);
  const steer=input.x||0;
  let throttle=input.gas??(bool('gas','KeyW')?1:0);
  const brake=input.brake??(bool('brake','KeyS')?1:0);
  const reverse=input.touchDrive?Math.max(0,input.touchDrive.y):null;
  if(input.touchDrive)throttle=Math.max(throttle,-input.touchDrive.y);
  const py=bool('ArrowUp')?-1:bool('ArrowDown')?1:bool('KeyW','KeyS')?0:input.y||0;
  if(!input.touchDrive&&bool('primary','ShiftLeft','ShiftRight')&&boostEnergy>.12&&throttle>0&&!a.air){boostEnergy=clamp(boostEnergy-dt*.56,0,1);boost=1;throttle*=1.6;}
  else{boostEnergy=clamp(boostEnergy+dt*.21,0,1);boost=0;}
  const lx=input.lookX||0,ly=input.lookY||0;
  if(Math.abs(lx)>.12)camAngle-=lx*dt*2.0;if(Math.abs(ly)>.12)camUp=clamp(camUp-ly*dt*6,-2.7,6);
  if(a.finished){return;}
  if(!clockStarted&&(throttle>.05||brake>.05||reverse>.05))clockStarted=true;
  carry+=Math.min(.08,dt);
  while(carry>=1/120){
   const events=clockStarted?advance(a,1/120,{steer,throttle,brake,reverse,tilt:py,spin:steer},grav):[];
   for(const e of events){
    if(e.type==='escaped'){resetCamera();ctx.announce('Outside the lab. Rover reset.');break;}
    if(e.type==='ring'){
     ctx.announce('Ring '+a.cleared.size+' cleared');
     if(mode==='ring'&&e.i===0){
      const best=scoreGravity(records,mode,a.time);
      finish('Ring cleared',`${a.time.toFixed(2)} s · ${best?'New personal best on this device.':gravityProgress(mode,records)}`);
     }
    }
    if(e.type==='land'){
     ctx.announce(e.clean?`Clean landing · ${e.distance.toFixed(1)} m${e.flips?' · '+e.flips+' flips':''}`:'Rough landing · level the rover before touchdown');
     if(e.clean&&mode==='free'&&scoreGravity(records,mode,e.distance))ctx.announce(`New crater best · ${e.distance.toFixed(1)} m`);
     if(e.clean&&(mode==='landing'||mode==='long')&&e.distance>=met){
      const best=scoreGravity(records,mode,e.distance,e.flips);
      finish('Challenge complete',`${e.distance.toFixed(1)} m · ${e.flips?e.flips+' clean '+(e.flips===1?'flip':'flips'):'Six wheels down'} · ${best?'New personal best on this device.':gravityProgress(mode,records)}`);
     }
    }
   }
   carry=Math.max(0,carry-1/120);
  }
  time+=dt;
  if(time>.12){
   time=0;
   const txt=`${label} • ${PRESETS[grav].readout}   |   ${Math.round(Math.abs(a.speed)*3.6)} km/h${boost?' · BOOST':''}\n${mode==='ring'?'Clear the first mint ring':mode==='landing'||mode==='long'?'Clean jump ≥ '+met+' m':'Rings '+a.cleared.size+' / '+rings.length+' • Best '+Math.round(a.best)+' m'}${a.air?' • AIRBORNE':''}`;
   if(txt!==previousHud){ctx.hud(txt);previousHud=txt;}
  }
  draw(dt,steer);
 }
 function dispose(){
  monitor.disconnect();scene.traverse(n=>{if(n.geometry)n.geometry.dispose();if(n.material){if(n.material.map)n.material.map.dispose();n.material.dispose();}});
  renderer.dispose();renderer.forceContextLoss();canvas.remove();
 }
 return {update,dispose,restart(){resetCamera();previousHud='';draw(0,0);}};
}
