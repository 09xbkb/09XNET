// Tiles use N/E/S/W bitmasks. A cable conducts only across reciprocal ports.
export const N=1,E=2,S=4,W=8;
const div=(i,w)=>[i%w,Math.floor(i/w)];
function bit(from,to,w){
 const [x,y]=div(from,w),[X,Y]=div(to,w);
 if(x===X&&Y===y-1)return N;if(y===Y&&X===x+1)return E;
 if(x===X&&Y===y+1)return S;if(y===Y&&X===x-1)return W;
 throw new RangeError('Non-neighboring cable');
}
export function rotateMask(mask,turns=1){
 for(let j=0;j<((turns%4)+4)%4;j++)mask=((mask<<1)&15)|(mask>>3);
 return mask;
}
const rooms=[
 {name:'Power',label:'01 / AUXILIARY POWER',note:'Turn the cable tiles to connect POWER to RELAY and wake the station.',w:4,h:3,path:[0,1,5,6,10,11],initial:[0,2,1,0,1,1,2,2,1,0,1,0],log:['SHIFT 044 • I. VALE','The relay went dark nine minutes ago. We switched to reserve, but the distress beacon kept sending. It isn’t using our power.']},
 {name:'Routing',label:'02 / SIGNAL ROUTING',note:'Trace the working route through the junctions and restore the routing bus.',w:5,h:4,path:[0,5,6,1,2,7,8,13,12,17,18,19],initial:[0,2,1,2,3,2,1,1,3,1,3,0,1,2,3,2,1,3,1,0],log:['SHIFT 045 • I. VALE','I checked the outbound channel. Every transmission is a copy of the same message, except for the timestamp. Each new copy is dated a minute further into our future.']},
 {name:'Uplink',label:'03 / LONG-RANGE UPLINK',note:'Complete the last route to send the record out of the station.',w:5,h:5,path:[4,3,8,7,2,1,6,5,10,15,16,11,12,13,18,17,22,23,24],initial:[2,1,3,2,0,1,1,3,2,1,2,3,1,2,2,3,2,1,3,3,1,2,3,1,0],log:['FINAL ENTRY • I. VALE','We left the relay on so someone could find the record. It was never a distress call. It was a reply. I hope we answered the right question.']},
];
export const puzzles=rooms.map((room,i)=>{
 const rng=[N|E,E|W,N|W,N|S,S|E,S|W];
 const masks=Array.from({length:room.w*room.h},(_,j)=>rng[(j*7+i*3+Math.floor(j/room.w))%rng.length]);
 room.path.forEach((p,j)=>{masks[p]=(j?bit(p,room.path[j-1],room.w):0)|(j<room.path.length-1?bit(p,room.path[j+1],room.w):0)});
 // One T-junction in each of the larger puzzles gives a legitimate side branch.
 if(i===1)masks[7]|=S;
 if(i===2)masks[13]|=E;
 return Object.freeze({...room,masks,start:room.path[0],end:room.path.at(-1)});
});
const dirs=[[0,-1,N,S],[1,0,E,W],[0,1,S,N],[-1,0,W,E]];
export function trace(tile,turns){
 const masks=tile.masks.map((m,i)=>rotateMask(m,turns[i]||0));
 const active=new Set([tile.start]),queue=[tile.start];
 for(let cursor=0;cursor<queue.length;cursor++){
  const i=queue[cursor],x=i%tile.w,y=Math.floor(i/tile.w);
  for(const [dx,dy,edge,back] of dirs){
   const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=tile.w||ny>=tile.h||!(masks[i]&edge))continue;
   const next=ny*tile.w+nx;
   if(active.has(next)||!(masks[next]&back))continue;
   active.add(next);queue.push(next);
  }
 }
 return {active,masks,solved:active.has(tile.end)};
}
export const startState=()=>({room:0,turns:[...puzzles[0].initial],complete:false,recovered:0});
export function validateSave(raw){
 if(!raw||!Number.isInteger(raw.room)||raw.room<0||raw.room>=puzzles.length)return null;
 const p=puzzles[raw.room];
 if(!Array.isArray(raw.turns)||raw.turns.length!==p.masks.length||!raw.turns.every(v=>Number.isInteger(v)&&v>=0&&v<=3)||raw.turns[p.start]!==0||raw.turns[p.end]!==0)return null;
 const done=trace(p,raw.turns).solved;
 const recovered=Math.min(raw.room+1,Math.max(raw.room+(done?1:0),Number.isSafeInteger(raw.recovered)?raw.recovered:raw.room));
 return {room:raw.room,turns:[...raw.turns],complete:Boolean(raw.complete&&raw.room===puzzles.length-1&&done),recovered};
}
export function moveCursor(index,dx,dy,w,h){
 return Math.max(0,Math.min(h-1,Math.floor(index/w)+dy))*w+Math.max(0,Math.min(w-1,(index%w)+dx));
}

const portNames=[[N,'up'],[E,'right'],[S,'down'],[W,'left']];
export function nextHint(tile,turns){
 if(trace(tile,turns).solved)return null;
 for(let step=1;step<tile.path.length-1;step++){
  const index=tile.path[step],required=bit(index,tile.path[step-1],tile.w)|bit(index,tile.path[step+1],tile.w);
  const mask=rotateMask(tile.masks[index],turns[index]||0);
  if((mask&required)===required)continue;
  const count=[1,2,3].find(t=>(rotateMask(mask,t)&required)===required);
  return {index,count,row:Math.floor(index/tile.w)+1,column:index%tile.w+1,ports:portNames.filter(([p])=>required&p).map(([,name])=>name)};
 }
 return null;
}
