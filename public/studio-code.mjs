// Purposefully small, presentational HTML vocabulary. Generate fresh tags rather than
// passing markup through the browser's HTML parser (no SVG, foreign content or URLs).
export const studioCodeLimits=Object.freeze({html:8000,css:6000});
const tags=new Set('div span section article main header footer aside h1 h2 h3 h4 h5 h6 p ul ol li dl dt dd figure figcaption strong em b i small mark s u sub sup code pre blockquote hr br abbr time'.split(' '));
const voids=new Set(['hr','br']);
const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const textMarkup=s=>s.replace(/&(?!(?:#(?:\d+|x[\da-f]+)|[a-z][\da-z]*);)/gi,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
export function presentationalHTML(input){
 const tokens=String(input??'').replace(/<!--[\s\S]*?(?:-->|$)|<(script|style|iframe|textarea|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'').match(/<(?:"[^"]*"|'[^']*'|[^"'<>])*>|[^<]+|</g)||[];
 return tokens.map(token=>{
  if(token[0]!=='<'||token==='<')return textMarkup(token);
  const m=/^<(\/?)([a-z][a-z\d]*)\b([\s\S]*)>$/i.exec(token);
  if(!m)return '';
  const [,close,raw,attrs]=m,tag=raw.toLowerCase();
  if(!tags.has(tag)||attrs&&!/^[\s/]/.test(attrs))return '';
  if(close)return voids.has(tag)?'':'</'+tag+'>';
  const attr=[];
  for(const m of attrs.matchAll(/([^\s=/"'<>]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))|([^\s=/"'<>]+)/g)){
   const name=m[1]?.toLowerCase(),v=m[2]??m[3]??m[4]??'';
   if((name==='class'||name==='id')&&/^[a-z\d_ -]{1,180}$/i.test(v))attr.push(name+'="'+esc(v)+'"');
   if((name==='title'||name==='aria-label')&&v)attr.push(name+'="'+esc(v.slice(0,200))+'"');
  }
  return '<'+tag+(attr.length?' '+attr.join(' '):'')+'>';
 }).join('');
}
export const framePolicy="default-src 'none'; style-src 'unsafe-inline'; script-src 'none'; img-src 'none'; connect-src 'none'; frame-src 'none'; child-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'";
export function studioCodeDocument(code){
 // Escaping every less-than prevents a raw-text closing tag in an arbitrary CSS string.
 const css=String(code?.css??'').replace(/</g,'\\3c ');
 const html=presentationalHTML(code?.html);
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+framePolicy+'"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Creator canvas</title><style>html{color-scheme:dark}body{margin:0;padding:clamp(12px,4vw,40px);background:#100d18;color:#f5f2ff;font:16px/1.55 system-ui,sans-serif;overflow-wrap:anywhere}*{box-sizing:border-box}:root,:root *{-webkit-touch-callout:none!important;-webkit-user-select:none!important;user-select:none!important}\n'+css+'</style></head><body>'+html+'</body></html>';
}
export function studioCodeFrame(el,page){
 if(!page?.code?.html?.trim())return null;
 // No allow flags: the creator canvas has an opaque origin and cannot script,
 // submit, open popups, or leave the frame. Its CSS is scoped to this document.
 return el('div',{class:'studio-code-frame'},el('div',{class:'studio-code-boundary'},'Creator canvas'),el('iframe',{
  title:'Creator canvas for '+page.title,sandbox:'',referrerpolicy:'no-referrer',
  srcdoc:studioCodeDocument(page.code)
 }));
}
