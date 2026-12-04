const base='./api/network/';
export async function request(path, options={}) {
 const method=options.method||'GET', headers=options.headers||{};
 let body=options.body;
 if(options.data!==undefined){headers['Content-Type']='application/json';body=JSON.stringify(options.data)}
 let response;try{response=await fetch(base+path,{method,headers,body,credentials:'same-origin',cache:'no-store'})}catch{throw new Error('The network is unavailable. Reconnect and try again.')}
 let payload;try{payload=await response.json()}catch{throw new Error('Shared CYBERNET storage is unavailable. Try again online.')}
 if(!response.ok)throw Object.assign(new Error(payload.error||'CYBERNET could not complete this action.'),{status:response.status});
 return payload
}
export const mediaURL=id=>base+'media/'+encodeURIComponent(id);
export async function cloudUpload(file,name=file.name){return request('upload',{method:'POST',body:file,headers:{'Content-Type':file.type,'X-Upload-Name':encodeURIComponent(name)}})}
export async function saveCloud(state){const saved=await request('studio',{method:'PUT',data:{sites:state.sites,revision:state.revision}});state.revision=saved.revision}
