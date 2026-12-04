// Stylized custom relay hall: geometry rather than a pre-rendered concept image.
import * as T from './game-vendor/three.module.min.js';

export function mountStation(host){
 let renderer;
 try{renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});}catch{return null}
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(53,1,.1,90);
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.3));
 renderer.setClearColor('#080e17',1);renderer.outputColorSpace=T.SRGBColorSpace;
 scene.fog=new T.FogExp2(0x081719,.036);
 renderer.domElement.className='dl-station-canvas';host.append(renderer.domElement);
 const materials=[];
 const mat=(color,args={})=>{const m=new T.MeshStandardMaterial({color,roughness:.65,metalness:.45,...args});materials.push(m);return m;};
 const floor=mat(0x203436),dark=mat(0x17272b),rail=mat(0x505a50,{metalness:.6}),glass=mat(0x134242,{roughness:.15,opacity:.24,transparent:true}),lining=mat(0x697777),neon=mat(0x43ff9f,{emissive:0x19f590,emissiveIntensity:1.8}),warm=mat(0xffda93,{emissive:0xff9744,emissiveIntensity:1.7}),violet=mat(0x6d53c6,{roughness:.8,emissive:0x3d2c8c,emissiveIntensity:.85});
 const boxes=new Map(),links=[];
 function box(x,y,z,a,b,c,m){const k=a+','+b+','+c;let g=boxes.get(k);if(!g){g=new T.BoxGeometry(a,b,c);boxes.set(k,g);}
  const mesh=new T.Mesh(g,m);mesh.position.set(x,y,z);scene.add(mesh);return mesh;
 }
 function sphere(x,y,z,r,m){const g=new T.SphereGeometry(r,24,16),v=new T.Mesh(g,m);v.position.set(x,y,z);scene.add(v);links.push(g);return v;}
 function ring(x,y,z,r,m){const g=new T.TorusGeometry(r,.07,8,36),v=new T.Mesh(g,m);v.position.set(x,y,z);v.rotation.x=Math.PI/2;scene.add(v);links.push(g);return v;}
 const hem=new T.HemisphereLight(0x92c0e8,0x3f5746,2.2);scene.add(hem);
 scene.add(new T.AmbientLight(0x468286,.7));
 for(let j=0;j<8;j++){
  const z=4-j*4;
  box(0,-.23,z,14,.42,4,floor);
  box(0,-.02,z,14,.035,.05,lining);
  box(0,5.9,z,14,.30,4,dark);
  box(0,5.55,z,14,.28,.36,lining);
  for(const s of [-1,1]){
   box(s*6.65,2.77,z,.36,5.6,.47,lining);
   box(s*6.62,2.82,z-1.9,.24,5.8,3.5,glass);
   const beam=box(s*6,5.04,z,.28,1.7,.34,lining);beam.rotation.z=s*Math.PI/4;
   box(s*5.2,.83,z, .13,1.65,.12,rail);
   box(s*5.2,1.62,z-2,.14,.11,4.1,rail);
   box(s*5.2,.73,z-2,.09,.065,4.1,rail);
   box(s*4.85,.06,z-1.1,.16,.055,1.45,neon);
   box(s*4.7,5.35,z,.17,.06,2.15,warm);
   for(let k=1;k<4;k++)box(s*1.7,.011,z-k*.9,.19,.025,.45,warm);
  }
 }
 box(0,2.8,-25,14,5.95,.5,dark);
 box(0,2.25,-24.65,3.4,4.5,.27,lining);
 box(0,2.14,-24.44,2.98,4.2,.29,violet);
 box(0,2.06,-24.25,2.58,3.78,.31,dark);
 box(0,3.93,-23.99,2.29,.11,.30,warm);
 for(let j=0;j<2;j++)for(let k=0;k<3;k++){
  const x=j===0?7.8:-7.8;const z=-4-k*7;
  box(x,2.7,z,.48,5.4,.48,lining);
  box(x,2.7,z,.24,.25,.65,neon);
 }
 const core=box(9,3,-15,1.05,7,1.05,neon);
 for(const y of [.85,2.45,4.9])ring(9,y,-15,2.3,neon);
 sphere(-11.8,4.2,-24,4.7,violet);
 const stars=new Float32Array(300);let n=73;const rand=()=>((n=Math.imul(1664525,n)+1013904223|0)>>>0)/2**32;
 for(let i=0;i<stars.length;i+=3){stars[i]=(rand()-.5)*62;stars[i+1]=rand()*15;stars[i+2]=-30+rand()*25;}
 const gs=new T.BufferGeometry();gs.setAttribute('position',new T.BufferAttribute(stars,3));links.push(gs);
 const ms=new T.PointsMaterial({color:0xb9d9ff,size:.084,sizeAttenuation:true});materials.push(ms);scene.add(new T.Points(gs,ms));
 for(const [x,y,z,col,brightness] of [[4.5,2,-5,0x2cf5a3,46],[-3,2,-13,0x7d7bff,32],[3,1.3,2,0xfba54e,27]]){
  const p=new T.PointLight(col,brightness,29,2);p.position.set(x,y,z);scene.add(p);
 }
 let width=0,height=0,time=0,lastDraw=-1,oldRoom=-1;
 return {
  update(dt,room){
   time+=dt;
   const w=host.clientWidth,h=host.clientHeight;
   if(!w||!h)return;
   const resized=w!==width||h!==height;
   if(!resized&&room===oldRoom&&time-lastDraw<.032)return;
   if(resized){width=w;height=h;cam.aspect=w/h;cam.updateProjectionMatrix();renderer.setSize(w,h,false);}
   lastDraw=time;oldRoom=room;
   cam.position.set(-1+room*.95+Math.sin(time*.24)*.14,2.4,-2-room*3.7);
   cam.lookAt(3+room*.65,2.7,-23);
   core.rotation.y=time*.12;
   renderer.render(scene,cam);
  },
  dispose(){
   [...boxes.values(),...links].forEach(g=>g.dispose());materials.forEach(m=>m.dispose());
   renderer.dispose();renderer.domElement.remove();
  },
 };
}
