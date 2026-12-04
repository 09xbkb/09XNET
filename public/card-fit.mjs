// Keep short labels at their design size. Shrink only when the actual text
// doesn't fit, and allow wrapping rather than going below a readable minimum.
export function fittingSize(high,low,fits){
 if(fits(high))return high;
 if(!fits(low))return null;
 let left=low,right=high;
 for(let i=0;i<8&&right-left>.08;i++){
  const middle=(left+right)/2;
  if(fits(middle))left=middle;else right=middle;
 }
 return Math.floor(left*100)/100;
}

export function watchCardText(root){
 const columns=[...root.querySelectorAll('.card-label')];
 if(!columns.length)return ()=>{};
 let frame=0,active=true;
 const pending=new Set(),widths=new WeakMap();
 const put=column=>{
  if(!active)return;
  pending.add(column);
  if(!frame)frame=requestAnimationFrame(draw);
 };
 function draw(){
  frame=0;
  const styles=getComputedStyle(root.ownerDocument.documentElement);
  const rem=Number.parseFloat(styles.fontSize)||16;
  for(const column of pending){
   if(!column.isConnected||!column.clientWidth)continue;
   widths.set(column,column.clientWidth);
   for(const label of column.children){
    label.style.removeProperty('font-size');
    label.dataset.fitSingle='';
    const high=Number.parseFloat(getComputedStyle(label).fontSize);
    const low=Math.min(high,rem*(label.tagName==='SMALL'?.75:.875));
    const size=fittingSize(high,low,n=>{
     label.style.fontSize=n+'px';
     return label.scrollWidth<=label.clientWidth;
    });
    if(size===null){
     label.style.removeProperty('font-size');
     delete label.dataset.fitSingle;
    }else if(size===high)label.style.removeProperty('font-size');
    else label.style.fontSize=size+'px';
   }
  }
  pending.clear();
 }
 const all=()=>columns.forEach(put);
 all();
 let ro;
 if('ResizeObserver' in globalThis){
  ro=new ResizeObserver(entries=>{
   for(const {target} of entries)if(widths.get(target)!==target.clientWidth)put(target);
  });
  columns.forEach(column=>ro.observe(column));
 }
 addEventListener('resize',all,{passive:true});
 root.ownerDocument.fonts?.ready.then(all,()=>{});
 return ()=>{
  active=false;ro?.disconnect();removeEventListener('resize',all);
  cancelAnimationFrame(frame);pending.clear();
 };
}
