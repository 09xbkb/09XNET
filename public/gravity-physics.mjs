export const PRESETS={low:{g:8.4,readout:'0.35 G'},standard:{g:15.6,readout:'0.65 G'},heavy:{g:24,readout:'1.00 G'}};
export const ramps=[
 {x:0,start:28,len:25,width:14,h:7.4},
 {x:-29,start:95,len:35,width:18,h:10},
 {x:38,start:120,len:25,width:16,h:8.6},
 {x:0,start:180,len:34,width:21,h:12.2},
];
export const rings=[{x:0,s:77,y:17.3,r:8.8},{x:-29,s:156,y:23,r:10},{x:38,s:172,y:20,r:8.5},{x:0,s:250,y:23,r:12}];
export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const sm=(a,b,t)=>{t=clamp((t-a)/(b-a),0,1);return t*t*(3-2*t)};
export function moonGround(x,s){
 const rad=Math.hypot(x,s-126);
 const basin=sm(88,153,rad), far=sm(155,295,rad);
 const ripple=1.33*Math.sin(x*.077+s*.087)+1.15*Math.cos(x*.135-s*.07)+.71*Math.sin(x*.23+s*.166);
 const teeth=(.42+.32*Math.sin(Math.atan2(s-126,x)*8)+.22*Math.cos(Math.atan2(s-126,x)*23));
 return basin*(ripple*1.4+(1-far)*teeth*10)+far*(3.5*Math.sin(x*.054+s*.051)+5*Math.sin(x*.02-s*.043))+(1-basin)*ripple*.23;
}
export function floorAt(x,s){
 let h=moonGround(x,s),ramp=null;
 if(Math.abs(x)<7.05&&s>=-15&&s<=28)h=Math.max(h,.15);
 for(const a of ramps){
  if(s>=a.start&&s<=a.start+a.len&&Math.abs(x-a.x)<=a.width/2){
   const rampH=.17+a.h*((s-a.start)/a.len)**2;
   if(rampH>=h){h=rampH;ramp=a}
  }
 }
 return {h,ramp};
}
export function spawn(mode){
 const s=mode==='long'?112:0,x=mode==='long'?38:0,y=floorAt(x,s).h+1.25;
 return {x,s,y,yaw:0,pitch:0,roll:0,speed:0,vy:0,air:false,launchX:x,launchS:s,flight:0,twist:0,spinFlight:0,tiltFlight:0,flips:0,time:0,cleared:new Set(),best:0,finished:false};
}
export function advance(a,dt,{steer=0,throttle=0,brake=0,reverse=null,tilt=0,spin=0}= {},gravity='low'){
 const g=(PRESETS[gravity]||PRESETS.low).g,oldS=a.s,oldX=a.x,oldY=a.y,events=[];
 a.time+=dt;
 if(!a.air){
  if(reverse!==null&&brake>0){
   // A dedicated touch brake stops the rover in either direction; only the stick commands reverse.
   a.speed=Math.sign(a.speed)*Math.max(0,Math.abs(a.speed)-22*brake*dt);
  }else{
   const drive=reverse===null?14.5*throttle-22*brake:reverse>0?-18*reverse:14.5*throttle;
   a.speed=clamp(a.speed+(drive-(drive?0:3.2)*Math.sign(a.speed)-.125*a.speed)*dt,-8,33.5);
   if(!drive&&Math.abs(a.speed)<.13)a.speed=0;
  }
  a.yaw+=steer*dt*clamp(a.speed*.072,-.6,1.36);
 }else{
  const dp=clamp(tilt,-1,1)*dt*3.9,dr=clamp(spin,-1,1)*dt*4.1;
  a.pitch+=dp;a.roll+=dr;a.tiltFlight+=dp;a.spinFlight+=dr;
  a.twist=Math.max(Math.abs(a.tiltFlight),Math.abs(a.spinFlight));
  // Tiny landing assist in neutral; an upside-down rover still needs user input.
  const level=angle=>{const wrapped=Math.atan2(Math.sin(angle),Math.cos(angle));return Math.abs(wrapped)<.56?angle-wrapped*dt*2.4:angle;};
  if(Math.abs(tilt)<.1)a.pitch=level(a.pitch);
  if(Math.abs(spin)<.1)a.roll=level(a.roll);
  a.flight+=dt;
 }
 a.x+=Math.sin(a.yaw)*a.speed*dt;a.s+=Math.cos(a.yaw)*a.speed*dt;
 const f=floorAt(a.x,a.s),oldF=floorAt(oldX,oldS),base=f.h+1.25;
 if(!a.air){
  const slope=(f.h-oldF.h)/dt;
  if(oldF.ramp&&!f.ramp&&a.speed>7.0&&oldS>=oldF.ramp.start+oldF.ramp.len-.8){
   a.air=true;a.vy=Math.max(1, a.speed*(2*oldF.ramp.h/oldF.ramp.len)*Math.cos(a.yaw));a.launchX=oldX;a.launchS=oldS;a.flight=0;a.twist=0;a.spinFlight=0;a.tiltFlight=0;events.push({type:'launch'});
  }else if(slope< -4&&oldY>base+.23&&Math.abs(a.speed)>6){
   a.air=true;a.vy=0;a.launchX=oldX;a.launchS=oldS;a.flight=0;a.twist=0;a.spinFlight=0;a.tiltFlight=0;
  }else{
   a.y=base;
   const next=floorAt(a.x+Math.sin(a.yaw)*.65,a.s+Math.cos(a.yaw)*.65).h;
   const target=Math.atan2(clamp(next-f.h,-.5,.7),.65);
   a.pitch+=(target-a.pitch)*Math.min(1,dt*11);
   a.roll+=(-steer*Math.min(Math.abs(a.speed)*.012,.20)-a.roll)*Math.min(1,dt*8);
  }
 }else{
  a.vy-=g*dt;a.y+=a.vy*dt;
  if(a.y<=base&&a.vy<0){
   const distance=Math.hypot(a.s-a.launchS,a.x-a.launchX);
   const angle=n=>Math.atan2(Math.sin(n),Math.cos(n));
   const clean=Math.abs(angle(a.pitch))<.72&&Math.abs(angle(a.roll))<.65;
   const flips=Math.floor((Math.abs(a.tiltFlight)+.58)/(Math.PI*2))+Math.floor((Math.abs(a.spinFlight)+.58)/(Math.PI*2));
   const scored=a.flight>.45&&distance>7;
   a.air=false;a.pitch=0;a.roll=0;a.y=base;a.vy=0;if(!clean)a.speed*=.3;
   if(scored){a.best=Math.max(a.best,clean?distance:0);if(clean)a.flips+=flips;events.push({type:'land',clean,distance,flips});}
  }
 }
 if(a.air)rings.forEach((r,i)=>{
  if(a.cleared.has(i)||oldS>=r.s||a.s<r.s)return;
  const t=(r.s-oldS)/(a.s-oldS),x=oldX+(a.x-oldX)*t,y=oldY+(a.y-oldY)*t;
  if(Math.hypot(x-r.x,y-r.y)<r.r-.55){a.cleared.add(i);events.push({type:'ring',i});}
 });
 if(Math.abs(a.x)>290||a.s>420||a.s< -126)events.push({type:'escaped'});
 return events;
}
