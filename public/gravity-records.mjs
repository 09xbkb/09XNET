const key='cybernet-gravity-personal-v1';
export const GRAVITY_CHALLENGES=Object.freeze({
 ring:{target:0,gravity:'low',label:'Ring Run',format:v=>v.toFixed(2)+' s'},
 landing:{target:60,gravity:'standard',label:'Clean Landing',format:v=>v.toFixed(1)+' m'},
 long:{target:110,gravity:'low',label:'Long Jump',format:v=>v.toFixed(1)+' m'},
});
const safe=(v,min=0)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<1000;
export function getGravityRecords(storage){
 try{
  storage??=globalThis.localStorage;
  const data=JSON.parse(storage.getItem(key))||{},records={};
  for(const id of ['ring','landing','long'])if(safe(data[id]?.value,.1)&&Number.isSafeInteger(data[id].flips)&&data[id].flips>=0&&data[id].flips<=20)records[id]={value:data[id].value,flips:data[id].flips};
  if(safe(data.free?.value))records.free={value:data.free.value};
  return records;
 }catch{return {}}
}
export function scoreGravity(prior,mode,value,flips=0,storage){
 if(mode!=='free'&&!Object.hasOwn(GRAVITY_CHALLENGES,mode)||!safe(value,.1))return false;
 const old=prior[mode], cleanFlips=Number.isSafeInteger(flips)&&flips>=0&&flips<=20?flips:0;
 const improvement=!old||(mode==='ring'?value<old.value-.005:mode==='landing'&&cleanFlips!==old.flips?cleanFlips>old.flips:value>old.value+.05);
 if(!improvement)return false;
 prior[mode]=mode==='free'?{value}:{value,flips:cleanFlips};
 try{(storage??globalThis.localStorage).setItem(key,JSON.stringify(prior));}catch{}
 return true;
}
export function gravityProgress(id,records=getGravityRecords()){
 const mode=typeof id==='string'?id:id?.id, rec=records[mode];
 if(!rec)return '';
 if(mode==='free')return 'Crater best: '+rec.value.toFixed(1)+' m';
 const config=GRAVITY_CHALLENGES[mode];
 return config?'Personal best: '+config.format(rec.value)+(mode==='landing'&&rec.flips?' · '+rec.flips+(rec.flips===1?' flip':' flips'):''):'';
}
