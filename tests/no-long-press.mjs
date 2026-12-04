import assert from 'node:assert/strict';
import {installNoLongPress} from '../public/no-long-press.mjs';
const registered=new Map();let time=3000,cleared=0,focus=0;
const obj=(matches=false)=>({closest:()=>matches?{}:null});
const ordinary=obj(),field={tagName:'INPUT',type:'search',isConnected:true,disabled:false,
 closest:s=>s.startsWith('input')?field:null,focus:()=>{focus++}};
const selection={isCollapsed:false,removeAllRanges:()=>cleared++};
const doc={activeElement:ordinary,getSelection:()=>selection,addEventListener:(n,fn)=>registered.set(n,fn),removeEventListener:n=>registered.delete(n)};
const uninstall=installNoLongPress(doc,{guardTextTouch:true,now:()=>time});
const dispatch=(name,target=ordinary,fields={})=>{
 let count=0;registered.get(name)({type:name,target,preventDefault:()=>count++, ...fields});return count;
};
assert.equal(dispatch('contextmenu'),1);assert.equal(dispatch('contextmenu',field),1);
assert.equal(dispatch('selectstart'),1);assert.equal(dispatch('paste'),1);assert.equal(dispatch('paste',field),0);
assert.equal(dispatch('dragstart',obj(true)),0);assert.equal(dispatch('dragstart'),1);
dispatch('selectionchange');assert.equal(cleared,1);
const at=(x=0)=>({identifier:7,clientX:x,clientY:0});
const touch=(name,target=field,point=at())=>dispatch(name,target,{touches:[point],changedTouches:[point],cancelable:true});
assert.equal(touch('touchstart'),1);time+=100;touch('touchend');assert.equal(focus,1);
assert.equal(touch('touchstart'),1);time+=700;touch('touchend');assert.equal(focus,1);
assert.equal(touch('touchstart'),1);touch('touchmove',field,at(25));time+=80;touch('touchend',field,at(25));assert.equal(focus,1);
assert.equal(touch('touchstart',ordinary),0);uninstall();assert.equal(registered.size,0);
console.log('Global callout, selection, editable tap focus and scrolling guards passed.');
