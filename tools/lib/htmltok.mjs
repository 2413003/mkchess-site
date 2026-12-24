// Tiny HTML tokenizer that respects raw-text elements; returns tokens with positions so edits can be surgical.
// token: {type:'tag'|'text'|'raw'|'comment'|'doctype', s, e, name, close, raw}
const RAW = new Set(['script','style','unloaded-script','textarea','title']);
export function tokenize(html){
  const out=[]; let i=0; const n=html.length;
  while(i<n){
    const lt=html.indexOf('<',i);
    if(lt<0){ out.push({type:'text',s:i,e:n}); break; }
    if(lt>i) out.push({type:'text',s:i,e:lt});
    if(html.startsWith('<!--',lt)){ let e=html.indexOf('-->',lt+4); e=e<0?n:e+3; out.push({type:'comment',s:lt,e}); i=e; continue; }
    if(html[lt+1]==='!'){ let e=html.indexOf('>',lt); e=e<0?n:e+1; out.push({type:'doctype',s:lt,e}); i=e; continue; }
    const m=/^<(\/?)([a-zA-Z][a-zA-Z0-9-]*)/.exec(html.slice(lt,lt+80));
    if(!m){ out.push({type:'text',s:lt,e:lt+1}); i=lt+1; continue; }
    // find end of tag respecting quotes
    let j=lt+m[0].length, q=null;
    for(;j<n;j++){ const c=html[j]; if(q){ if(c===q) q=null; } else if(c==='"'||c==="'") q=c; else if(c==='>') break; }
    const e=j+1; const name=m[2].toLowerCase(); const close=!!m[1];
    out.push({type:'tag',s:lt,e,name,close});
    i=e;
    if(!close && RAW.has(name)){
      const re=new RegExp('</'+name+'\\s*>','ig'); re.lastIndex=i; const mm=re.exec(html);
      const end=mm?mm.index:n; if(end>i) out.push({type:'raw',s:i,e:end,parent:name}); i=end;
    }
  }
  return out;
}
export function attrs(tagSrc){
  // returns ordered list [{name,value,quote,s,e}] relative to tagSrc
  const res=[]; const re=/\s+([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g; let m;
  const start=/^<\/?[a-zA-Z][a-zA-Z0-9-]*/.exec(tagSrc)[0].length; re.lastIndex=start;
  while((m=re.exec(tagSrc))){ res.push({name:m[1].toLowerCase(), value: m[2]!==undefined?m[2]:m[3]!==undefined?m[3]:m[4]!==undefined?m[4]:null, s:m.index, e:m.index+m[0].length}); }
  return res;
}
export function getAttr(tagSrc,name){ const a=attrs(tagSrc).find(x=>x.name===name); return a?a.value===null?'':a.value:undefined; }
export function setAttr(tagSrc,name,value){
  const list=attrs(tagSrc); const a=list.find(x=>x.name===name);
  const piece = value===true? ' '+name : ' '+name+'="'+String(value).replace(/&/g,'&amp;').replace(/"/g,'&quot;')+'"';
  if(a){ if(value===null||value===undefined) return tagSrc.slice(0,a.s)+tagSrc.slice(a.e); return tagSrc.slice(0,a.s)+piece+tagSrc.slice(a.e); }
  if(value===null||value===undefined) return tagSrc;
  // insert before closing '>' or '/>'
  const m=/\s*\/?>$/.exec(tagSrc); return tagSrc.slice(0,m.index)+piece+tagSrc.slice(m.index);
}
