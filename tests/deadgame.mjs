import assert from 'node:assert/strict';
import {spec} from '../public/dead-game.mjs';
import {N,E,S,W,puzzles,rotateMask,trace,startState,validateSave,moveCursor,nextHint} from '../public/dead-game-puzzles.mjs';
assert.deepEqual([N,E,S,W].map(m=>rotateMask(m)),[E,S,W,N]);
assert.equal(rotateMask(N|E,4),N|E);
assert.equal(rotateMask(N,-1),W);
assert.equal(moveCursor(3,1,0,4,3),3);
assert.equal(moveCursor(0,0,-1,4,3),0);
assert.equal(moveCursor(3,0,1,4,3),7);
assert.deepEqual(spec.modes.map(m=>m.id),['new','continue']);
assert.equal(spec.restartLabel,'Restart Puzzle');
for(const p of puzzles){
 const initial=trace(p,p.initial),solvedState=p.initial.map(()=>0),solved=trace(p,solvedState);
 assert.equal(initial.solved,false,`${p.name} not solved on load`);
 assert.equal(solved.solved,true,`${p.name} solvable`);
 assert.ok(solved.active.has(p.start)&&solved.active.has(p.end));
 assert.ok(p.path.every(i=>solved.active.has(i)));
 assert.equal(p.initial[p.start],0);
 assert.equal(p.initial[p.end],0);
 for(const i of p.path.slice(1,-1)){
  let vulnerable=false;
  for(const turn of [1,2,3]){
   const broken=solvedState.slice();broken[i]=turn;
   vulnerable ||= !trace(p,broken).solved;
  }
  assert.ok(vulnerable,`${p.name} reciprocal path can break at tile ${i}`);
 }
}
const initial=startState();
assert.deepEqual(validateSave(initial),initial);
assert.equal(validateSave(null),null);
assert.equal(validateSave({...initial,room:4}),null);
assert.equal(validateSave({...initial,turns:[1]}),null);
assert.equal(validateSave({...initial,turns:initial.turns.map((v,i)=>i===0?1:v)}),null);
const last={room:2,turns:puzzles[2].masks.map(()=>0),complete:true,recovered:3};
assert.deepEqual(validateSave(last),last);
assert.equal(validateSave({...last,turns:[...puzzles[2].initial]}).complete,false);
console.log('Deadlink: verified all three relay puzzles, broken paths, navigation bounds, mode contract, and saved progress validation.');

assert.equal(spec.modeAvailable('new'),true);
assert.equal(spec.modeAvailable('continue'),false);
for(const p of puzzles){
 const turns=[...p.initial];
 const touched=new Set();
 for(let i=0;i<p.path.length;i++){
  const hint=nextHint(p,turns);
  if(!hint)break;
  assert.ok(hint.count>=1&&hint.count<=3);
  assert.ok(![p.start,p.end].includes(hint.index));
  assert.ok(!touched.has(hint.index));
  touched.add(hint.index);
  turns[hint.index]=(turns[hint.index]+hint.count)%4;
 }
 assert.equal(trace(p,turns).solved,true);
 assert.equal(nextHint(p,turns),null);
}
assert.equal(validateSave({...initial,recovered:1}).recovered,1);
globalThis.localStorage={getItem:()=>JSON.stringify(last)};
assert.equal(spec.modeAvailable('continue'),true);
assert.match(spec.progress('continue'),/Transmission sent/);
assert.match(spec.confirm('new'),/replaces/);
assert.equal(spec.confirm('continue'),null);
delete globalThis.localStorage;
