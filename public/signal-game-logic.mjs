export const ROUTES=Object.freeze({
 street:{name:'Streetline',difficulty:'Beginner',lane:-14,y:5.5,width:12,signal:45,roofs:[[0,28],[31,59],[63,98],[101,134],[138,177]],pads:[17,54,93,129]},
 sky:{name:'Skybridges',difficulty:'Standard',lane:0,y:12,width:9,signal:40,roofs:[[0,25],[29,51],[55,78],[82,104],[109,133],[137,161]],pads:[18,46,73,98,127]},
 overhead:{name:'Overhead',difficulty:'Expert',lane:14,y:18,width:7,signal:37,roofs:[[0,22],[28,45],[51,73],[79,99],[105,124],[130,150]],pads:[15,39,66,93,118]}
});
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
export const floorAt=(r,d,x)=>Math.abs(x-r.lane)<=r.width/2+.23?r.roofs.findIndex(([a,b])=>d>=a-1.6&&d<=b):-1;
export const newRun=route=>({x:route.lane,y:route.y,d:2,vy:0,speed:0,grounded:true,checkpoint:0,elapsed:0,penalty:0,boost:0,cooldown:0,delay:0,pads:new Set(),status:'running',falls:0,started:false,coyote:0,jumpBuffer:0});
export function resetToCheckpoint(s,r){s.x=r.lane;s.d=r.roofs[s.checkpoint][0]+(s.checkpoint===0?2:2.7);s.y=r.y;s.vy=0;s.speed=0;s.grounded=true;s.boost=0;s.cooldown=0;s.delay=.4;s.coyote=0;s.jumpBuffer=0;s.pads.delete(s.checkpoint);}
export function simulate(s,r,dt,command,timeTrial=false,practice=false){
 if(s.status!=='running')return null;
 dt=clamp(dt,0,.05);
 if(!s.started){
  if(Math.abs(command.forward||0)>.05||Math.abs(command.steer||0)>.05||command.jump||command.boost)s.started=true;
  else return null;
 }
 s.elapsed+=dt;
 if(!practice&&!timeTrial&&s.elapsed+s.penalty>=r.signal){s.status='lost';return 'lost';}
 if(s.delay>0){s.delay-=dt;return null;}
 if(command.reset){if(!practice)s.penalty+=3;s.falls++;resetToCheckpoint(s,r);return 'reset';}
 s.coyote=s.grounded?.12:Math.max(0,s.coyote-dt);
 s.jumpBuffer=command.jump?.13:Math.max(0,s.jumpBuffer-dt);
 s.cooldown=Math.max(0,s.cooldown-dt);s.boost=Math.max(0,s.boost-dt);
 let event=null;
 if(command.boost&&s.cooldown<=0){s.boost=1.32;s.cooldown=3.4;event='boost';}
 if(s.grounded&&!s.pads.has(s.checkpoint)&&r.pads[s.checkpoint]!=null&&Math.abs(s.d-r.pads[s.checkpoint])<1.3&&Math.abs(s.x-r.lane)<2.3&&s.speed>4){s.pads.add(s.checkpoint);s.boost=Math.max(s.boost,.92);event='pad';}
 if(s.jumpBuffer>0&&(s.grounded||s.coyote>0)){s.grounded=false;s.coyote=0;s.jumpBuffer=0;s.vy=8.9;event='jump';}
 const goal=command.forward>0?command.forward*(s.boost>0?19:12.7):command.forward*(s.boost>0?7:5);
 s.speed+=(goal-s.speed)*Math.min(dt*(s.grounded?7:3),1);
 s.x+=command.steer*(s.boost>0?5.1:5.9)*dt;s.d=Math.max(0,s.d+s.speed*dt);
 const floor=floorAt(r,s.d,s.x);
 if(s.grounded&&floor<0){s.grounded=false;s.vy=-.15;}
 if(!s.grounded){
  const old=s.y;
  s.vy-=18.8*dt;s.y+=s.vy*dt;
  if(floor>=0&&s.vy<=0&&old>=r.y&&s.y<=r.y){s.y=r.y;s.vy=0;s.grounded=true;event='land';}
 }
 if(s.grounded&&floor>=0)s.checkpoint=Math.max(s.checkpoint,floor);
 if(s.y<r.y-6){if(!practice)s.penalty+=5;s.falls++;resetToCheckpoint(s,r);return 'fall';}
 const delivery=r.roofs.at(-1)[1]-5;
 if(s.d>=delivery&&s.grounded&&Math.abs(s.x-r.lane)<r.width/2){s.status='won';return 'won';}
 return event;
}

const recordKey=(mode,route)=>mode==='time-trial'?'cybernet-signal-run-best-'+ROUTES[route].name:'cybernet-signal-delivery-'+route;
export function readRecord(storage,mode,route){
 if(!ROUTES[route]||!['time-trial','run'].includes(mode))return null;
 try{const value=Number(storage.getItem(recordKey(mode,route)));return Number.isFinite(value)&&value>0?value:null;}catch{return null;}
}
export function saveRecord(storage,mode,route,elapsed){
 if(!ROUTES[route]||!['time-trial','run'].includes(mode)||!Number.isFinite(elapsed)||elapsed<=0)return false;
 const best=readRecord(storage,mode,route);
 if(best!==null&&best<=elapsed)return false;
 try{storage.setItem(recordKey(mode,route),String(elapsed));return true;}catch{return false;}
}
export function jumpCue(state,route){
 const i=state.checkpoint,end=route.roofs[i][1];const metres=end-state.d;
 if(!state.started)return 'Move forward when ready. The clock starts with you.';
 if(state.delay>0)return 'Checkpoint restored';
 if(i===route.roofs.length-1)return 'Finish: enter the green relay';
 if(!state.grounded)return 'Aim for the green landing strip';
 if(metres<=3.45&&metres>=0)return 'Jump now • keep holding forward';
 if(metres<=7.8&&metres>0)return route.difficulty==='Expert'?'Amber edge ahead • boost, then jump':'Amber edge ahead • keep moving';
 return 'Follow the center line toward the next roof';
}
