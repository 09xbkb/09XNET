const editableSelector='input,textarea,[contenteditable]:not([contenteditable="false"])';
const textTypes=new Set(['text','search','password','email','url','tel','number']);
const closest=(node,selector)=>node?.closest?.(selector)||node?.parentElement?.closest?.(selector)||null;

export function installNoLongPress(doc,{guardTextTouch=false,now=()=>performance.now()}={}){
 let touchEdit=null, touchUntil=0;
 const block=e=>e.preventDefault();
 const blockDrag=e=>{if(now()<touchUntil||!closest(e.target,'[draggable="true"]'))block(e);};
 const protectClipboard=e=>{if(now()<touchUntil||!closest(e.target,editableSelector))block(e);};
 const clearSelection=()=>{
  const selection=doc.getSelection?.();
  if(selection&&!selection.isCollapsed&&
   (!closest(doc.activeElement,editableSelector)||now()<touchUntil))selection.removeAllRanges();
 };
 const start=e=>{
  touchUntil=now()+1200;
  touchEdit=null;
  if(!guardTextTouch||e.touches.length!==1)return;
  const field=closest(e.target,editableSelector);
  if(!field||field.disabled||(field.tagName==='INPUT'&&!textTypes.has(field.type)))return;
  const t=e.changedTouches[0];if(!t)return;
  // Keep iOS's native text loupe from starting, even in editable controls.
  if(!e.cancelable)return;
  e.preventDefault();
  touchEdit={field,id:t.identifier,x:t.clientX,y:t.clientY,start:now(),moved:false};
 };
 const move=e=>{
  if(!touchEdit)return;
  const current=Array.from(e.changedTouches).find(t=>t.identifier===touchEdit.id);
  if(current&&Math.hypot(current.clientX-touchEdit.x,current.clientY-touchEdit.y)>10)touchEdit.moved=true;
 };
 const end=e=>{
  const finished=touchEdit;
  if(!finished||!Array.from(e.changedTouches).some(t=>t.identifier===finished.id))return;
  touchEdit=null;touchUntil=now()+400;
  if(e.type==='touchend'&&!finished.moved&&now()-finished.start<425&&finished.field.isConnected){
   // Synchronous focus on a real short tap retains the iOS keyboard gesture.
   finished.field.focus();
   const f=finished.field;
   if(typeof f.selectionStart==='number'&&f.selectionStart!==f.selectionEnd)f.setSelectionRange(f.selectionEnd,f.selectionEnd);
  }
 };
 const listeners=[
  ['contextmenu',block,true],['selectstart',block,true],['dragstart',blockDrag,true],
  ['copy',protectClipboard,true],['cut',protectClipboard,true],['paste',protectClipboard,true],
  ['selectionchange',clearSelection,false],['touchstart',start,{capture:true,passive:false}],
  ['touchmove',move,{capture:true,passive:true}],['touchend',end,true],['touchcancel',end,true],
 ];
 for(const [type,fn,opt] of listeners)doc.addEventListener(type,fn,opt);
 return ()=>{for(const [type,fn,opt] of listeners)doc.removeEventListener(type,fn,opt);};
}
if(typeof document!=='undefined'&&typeof navigator!=='undefined'){
 const ios=/(iPhone|iPad|iPod)/.test(navigator.userAgent)||(/Mac/.test(navigator.platform||'')&&navigator.maxTouchPoints>1);
 installNoLongPress(document,{guardTextTouch:ios});
}
