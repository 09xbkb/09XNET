import {studioCodeLimits} from '../public/studio-code.mjs';
const MAX_HISTORY=5, HISTORY_BYTES=150_000;
const utf8=new TextEncoder();
export function cleanStudioCode(value){
 if(value==null)return {};
 if(typeof value!=='object'||Array.isArray(value))throw Object.assign(new Error('Enter HTML and CSS as plain text.'),{status:400});
 const {html='',css=''}=value;
 if(typeof html!=='string'||typeof css!=='string'||html.length>studioCodeLimits.html||css.length>studioCodeLimits.css){
  throw Object.assign(new Error('Code per page is limited to 8,000 HTML and 6,000 CSS characters.'),{status:400});
 }
 return html.trim()||css.trim()?{code:{html,css}}:{};
}
export function withStudioHistory(previous,draft,published,now=Date.now()){
 let versions=Array.isArray(previous?.history)?previous.history:[];
 if(previous?.published&&JSON.stringify(previous.published)!==JSON.stringify(published)){
  versions=[{id:crypto.randomUUID(),archived:now,site:previous.published},...versions];
 }
 // Limit workspace amplification: history is never accepted from the client.
 // Large old snapshots can be skipped while smaller restorable versions remain.
 let bytes=0;
 const history=[];
 for(const entry of versions){
  if(history.length>=MAX_HISTORY)break;
  const size=utf8.encode(JSON.stringify(entry)).byteLength+1;
  if(bytes+size>HISTORY_BYTES)continue;
  history.push(entry);bytes+=size;
 }
 return history.length?{draft,published,history}:{draft,published};
}
