export const games=['gravitylab','signalrun','deadlink'];
const key='cybernet-first-contact:discovered';
let open=false;
export function hasDiscovery(){try{return open||localStorage.getItem(key)==='yes'}catch{return open}}
export function unlockDiscovery(){const first=!hasDiscovery();open=true;try{localStorage.setItem(key,'yes')}catch{}return first}
export const outpost={id:'lumaoutpost',name:'LUMA OUTPOST',theme:'teal',edition:'AG',description:'A quiet world discovered by delivering the relay package in Signal Run.',tag:'Signal Run · Discovery',pages:[{id:'home',title:'Luma Outpost',blocks:[{type:'text',text:'Courier, we received your package. This is Luma Outpost, an independent observatory out beyond the last known orbit.'},{type:'text',text:'This is a sample creator world. Publish a site in Studio and your site can join the same map.'},{type:'link',text:'Play Signal Run',url:'09X.SIGNALRUN.CEO'}]}]};
