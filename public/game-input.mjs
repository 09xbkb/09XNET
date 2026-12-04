const keymap={
 left:['ArrowLeft','KeyA'],right:['ArrowRight','KeyD'],up:['ArrowUp','KeyW'],down:['ArrowDown','KeyS'],
 primary:['Space','Enter','KeyE'],secondary:['ShiftLeft','ShiftRight','KeyQ'],reset:['KeyR'],look:['KeyF'],
 gas:['ArrowUp','KeyW'],brake:['ArrowDown','KeyS']
};
const gamepads={left:[14],right:[15],up:[12],down:[13],primary:[0],secondary:[1,2],reset:[3],look:[5],gas:[7],brake:[6]};
export const menuEdges=['up','down','left','right','select','back','pause'];
export const gameBoundKeys=new Set([...Object.values(keymap).flat(),'Escape','Backspace','Tab','KeyL','KeyH']);
const deadzone=x=>Math.abs(x||0)<.20?0:Math.sign(x)*Math.min(1,(Math.abs(x)-.20)/.80);
const clamp=x=>Math.min(1,Math.max(-1,x));
const button=(pad,i)=>Boolean(pad?.buttons?.[i]?.pressed);
export function normalizeTouchStick(dx,dy,travel){
 if(!Number.isFinite(dx)||!Number.isFinite(dy)||!(travel>0))return {x:0,y:0};
 const distance=Math.hypot(dx,dy),ratio=clamp((distance/travel-.14)/.86);
 if(ratio<=0)return {x:0,y:0};
 return {x:dx/distance*ratio,y:dy/distance*ratio};
}
export function makeFrame({keys=new Set(),touch=new Set(),pad,previous=new Set(),mouse=[0,0],touchStick=null}={}){
 const active=new Set(), mark=(id,condition)=>{if(condition)active.add(id);};
 const control=(id)=>keymap[id]?.some(k=>keys.has(k))||touch.has(id)||gamepads[id]?.some(i=>button(pad,i));
 for(const id of Object.keys(keymap))mark(id,control(id));
 for(const id of keys)active.add(id);
 for(const id of touch)active.add(id);
 mark('select',keys.has('Enter')||keys.has('Space')||button(pad,0));
 mark('back',keys.has('Backspace')||button(pad,1));
 mark('pause',keys.has('Escape')||button(pad,9));
 const px=deadzone(pad?.axes?.[0]),py=deadzone(pad?.axes?.[1]);
 mark('up',py<-.55);mark('down',py>.55);mark('left',px<-.55);mark('right',px>.55);
 const x=touchStick?touchStick.x:clamp(px+(control('right')?1:0)-(control('left')?1:0)),y=touchStick?touchStick.y:clamp(py+(control('down')?1:0)-(control('up')?1:0));
 const gas=Math.min(1,Math.max(touch.has('gas')||keymap.gas.some(k=>keys.has(k))?1:0,pad?.buttons?.[7]?.value||0));
 const brake=Math.min(1,Math.max(touch.has('brake')||keymap.brake.some(k=>keys.has(k))?1:0,pad?.buttons?.[6]?.value||0));
 const available={active,x,y,touchDrive:touchStick,lookX:clamp(deadzone(pad?.axes?.[2])+mouse[0]),lookY:clamp(deadzone(pad?.axes?.[3])+mouse[1]),gas,brake,down:id=>active.has(id),pressed:id=>active.has(id)&&!previous.has(id)};
 return available;
}
