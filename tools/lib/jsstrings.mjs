// Extract words that appear inside string/template literals of JS source (very tolerant scanner).
export function stringWords(js){
  const words=new Set(); let i=0; const n=js.length;
  const add=(s)=>{ for(const w of s.split(/[^A-Za-z0-9_-]+/)) if(w) words.add(w); };
  while(i<n){
    const c=js[i];
    if(c==='/'&&js[i+1]==='/'){ const e=js.indexOf('\n',i); i=e<0?n:e; continue; }
    if(c==='/'&&js[i+1]==='*'){ const e=js.indexOf('*/',i+2); i=e<0?n:e+2; continue; }
    if(c==='"'||c==="'"||c==='`'){
      let j=i+1, buf='';
      while(j<n&&js[j]!==c){ if(js[j]==='\\'){ buf+=' '; j+=2; continue; } buf+=js[j]; j++; }
      add(buf); i=j+1; continue;
    }
    i++;
  }
  return words;
}
