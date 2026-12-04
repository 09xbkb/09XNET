import assert from 'node:assert/strict';
import {orbitLayout,zoomCamera,ZOOM_MIN,ZOOM_MAX} from '../public/galaxy.mjs';
const layout=orbitLayout([
 {id:'test-ag',edition:'AG'},{id:'test-fd',edition:'FD'},{id:'test-ceo',edition:'CEO'},
 ...Array.from({length:260},(_,i)=>({id:'project-'+i,edition:'AG'}))
]);
assert.equal(layout.nodes.length,263);
assert.equal(new Set(layout.nodes.map(x=>x.site.id)).size,263);
assert.equal(layout.nodes[0].site.id,'test-ceo');
assert.ok(layout.nodes.find(x=>x.site.id==='test-fd').group.radius>layout.nodes[0].group.radius);
assert.ok(layout.nodes.find(x=>x.site.id==='test-ag').group.radius>layout.nodes.find(x=>x.site.id==='test-fd').group.radius);
assert.ok(layout.nodes.every(x=>Number.isFinite(x.angle)&&x.group.rate!==0));
const a={z:1,x:10,y:-8}, b=zoomCamera(a,2,200,250,315,195);
assert.deepEqual(b,{z:2,x:-95,y:39});
assert.equal(zoomCamera(a,.001,0,0,0,0).z,ZOOM_MIN);
assert.equal(zoomCamera(a,99,0,0,0,0).z,ZOOM_MAX);
console.log('Orbit coverage, tier spacing, and anchored/capped zoom passed.');
