import assert from 'node:assert/strict';
import {ROUTES,newRun,simulate,jumpCue,readRecord,saveRecord} from '../public/signal-game-logic.mjs';
const input=(properties={})=>({steer:0,forward:0,...properties});
for(const r of Object.values(ROUTES)){
 for(const mode of ['run','time-trial','practice']){
  const s=newRun(r);let jumped=-1;
  for(let i=0;i<60*50&&s.status==='running';i++){
   const [start,end]=r.roofs[s.checkpoint];
   const jump=s.grounded&&s.checkpoint<r.roofs.length-1&&s.d>=end-2.5&&s.checkpoint!==jumped;
   if(jump)jumped=s.checkpoint;
   simulate(s,r,1/60,input({forward:1,jump,boost:jump&&r===ROUTES.overhead}),mode==='time-trial',mode==='practice');
  }
  assert.equal(s.status,'won',r.name+' must be completable in '+mode);
  assert.equal(s.falls,0);
  assert.ok(s.elapsed<r.signal);
 }
}
const r=ROUTES.sky,s=newRun(r);
for(let i=0;i<600;i++)simulate(s,r,1/60,input({forward:1}));
assert.ok(s.falls>0);assert.ok(s.penalty>=5);
const empty=newRun(r);
for(let i=0;i<2600;i++)simulate(empty,r,1/60,input());
assert.equal(empty.elapsed,0,'new players may read without losing signal');
simulate(empty,r,1/60,input({forward:1}));
for(let i=0;i<2600;i++)simulate(empty,r,1/60,input());
assert.equal(empty.status,'lost');
const practice=newRun(r);
for(let i=0;i<4500;i++)simulate(practice,r,1/60,input({forward:1}),false,true);
assert.equal(practice.status,'running');
assert.equal(practice.penalty,0);
assert.ok(practice.elapsed>r.signal&&practice.falls>0);
const manual=newRun(r);
simulate(manual,r,1/60,input({forward:1}));
assert.equal(simulate(manual,r,1/60,input({reset:true})),'reset');
assert.equal(manual.penalty,3);
const edge=newRun(r);
edge.started=true;edge.d=r.roofs[0][1]-2;
assert.match(jumpCue(edge,r),/Jump now/);
edge.d=r.roofs[0][1]-.01;edge.speed=12;
simulate(edge,r,1/60,input({forward:1}));
assert.equal(edge.grounded,false);
simulate(edge,r,1/60,input({forward:1,jump:true}));
assert.ok(edge.vy>0,'slightly late jumps work at the roof edge');
const storage=new Map();
const local={getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)};
assert.equal(saveRecord(local,'run','street',17.333),true);
assert.equal(saveRecord(local,'run','street',22),false);
assert.equal(readRecord(local,'run','street'),17.333);
assert.equal(readRecord(local,'time-trial','street'),null);
assert.equal(saveRecord(local,'time-trial','street',12),true);
assert.equal(saveRecord(local,'practice','street',5),false);
console.log('Signal Run: all nine route/mode combinations, practice, contextual jump timing, checkpoint recovery, and personal bests verified.');
