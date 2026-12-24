// Step 3 — decide what to generate: for every photo the pixel widths worth having, and for every place a photo
// is used the exact "sizes" description, so each screen fetches the smallest file that still looks identical.
// Reads the measurements from step 2; writes plan.json.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import sharp from 'sharp';
import { tokenize, getAttr } from './lib/htmltok.mjs'; import { LIVE, CACHE } from './lib/paths.mjs';
const html=fs.readFileSync(path.join(LIVE,'index.html'),'utf8');
const m=JSON.parse(fs.readFileSync(path.join(CACHE,'measure.json'),'utf8')); const map=JSON.parse(fs.readFileSync(path.join(CACHE,'mkmap.json'),'utf8'));
// facts about every captured raster image (identical files are stored once, under the first name)
const info={};
{ const files=[]; const walk=d=>{ for(const f of fs.readdirSync(d).sort()){ const p=path.join(d,f); if(fs.statSync(p).isDirectory()) walk(p); else if(/\.(jpe?g|png)$/i.test(f)) files.push(p); } }; walk(path.join(LIVE,'assets'));
  for(const f of files){ let md; try{ md=await sharp(f).metadata(); }catch(e){ continue; } const rot=md.orientation&&md.orientation>=5;
    info[path.relative(LIVE,f).split(path.sep).join('/')]={w:rot?md.height:md.width,h:rot?md.width:md.height,alpha:!!md.hasAlpha,hash:crypto.createHash('md5').update(fs.readFileSync(f)).digest('hex').slice(0,10)}; } }
const VW=Object.keys(m).map(Number).sort((a,b)=>a-b);
const LADDER=[240,320,400,480,580,700,880,1040,1200,1320,1600,2000];
const RANGES=[[0,360],[361,480],[481,736],[737,980],[981,1280],[1281,1680],[1681,1920],[1921,99999]];
const dprRange=vw=> vw<=480?[2,2.5]:[1,2];
const clean=u=>u.replace(/\?v=[0-9a-f]+$/,'').replace(/\\\//g,'/');
// canonical name per content hash
const canonByHash={}; const canon={};
for(const p of Object.keys(info).sort()){ const h=info[p].hash; if(!canonByHash[h]) canonByHash[h]=p; canon[p]=canonByHash[h]; }
const nameOf=p=>{ const c=canon[p]; const rel=c.replace(/^assets\/(images|videos)\//,'').replace(/\.[a-z0-9]+$/i,''); return rel.replace(/\//g,'-'); };
// ---- usages
const usage={}; // canon path -> {needLo,needHi}
const addNeed=(p,lo,hi)=>{ const c=canon[p]; if(!c){ console.log('unknown image',p); return; } const u=usage[c]=usage[c]||{lo:Infinity,hi:0,n:0}; u.lo=Math.min(u.lo,lo); u.hi=Math.max(u.hi,hi); u.n++; };
const elems={}; // mk -> {src, per vw {w,h,fit,eff,dep}}
for(const vw of VW) for(const [sec,d] of Object.entries(m[vw])) for(const r of d.rec){ if(r.tag!=='IMG') continue; const e=elems[r.mk]=elems[r.mk]||{mk:r.mk,vw:{},secs:new Set(),dep:false,deferred:r.deferred,fit:r.fit,where:r.where,comp:r.comp};
  e.secs.add(r.where==='section'?sec:r.where); if(r.dep) e.dep=true; if(r.disp&&r.w>0&&r.nw>0){ const eff=r.fit==='cover'?Math.max(r.w,r.h*r.nw/r.nh): r.fit==='contain'?Math.min(r.w,r.h*r.nw/r.nh): r.w; const cur=e.vw[vw]; if(!cur||cur.eff<eff) e.vw[vw]={w:r.w,h:r.h,eff}; } }
for(const e of Object.values(elems)){ const tag=map[e.mk].src; const ds=getAttr(tag,'data-src'); const s=getAttr(tag,'src'); e.src=clean(ds||s); e.isDeferred=!!ds; e.ratio=info[e.src]?info[e.src].w/info[e.src].h:0;
  let lo=Infinity,hi=0; for(const [vw,v] of Object.entries(e.vw)){ const [a,b]=dprRange(+vw); lo=Math.min(lo,v.eff*a); hi=Math.max(hi,v.eff*b); }
  if(hi===0){ lo=540; hi=1280; e.never=true; } e.lo=lo; e.hi=hi; if(/\.(jpe?g|png)$/i.test(e.src)) addNeed(e.src,lo,hi); }
// slideshows: parse configs from main script
const toks=tokenize(html); let mainJs=''; for(const k of toks) if(k.type==='raw'&&k.parent==='script'){ const s=html.slice(k.s,k.e); if(s.includes('new slideshowBackground(')) mainJs=s; }
const slides={}; const re=/new slideshowBackground\('([^']+)',\s*\{/g; let mm;
while((mm=re.exec(mainJs))){ const id=mm[1]; let depth=1,i=re.lastIndex; while(depth>0&&i<mainJs.length){ const c=mainJs[i]; if(c==='{')depth++; else if(c==='}')depth--; i++; } const body=mainJs.slice(re.lastIndex,i-1);
  const imgs=[...body.matchAll(/src:\s*'([^']+)'/g)].map(x=>clean(x[1])); const defer=/defer:\s*true/.test(body); const contain=/preserveImageAspectRatio:\s*true/.test(body);
  slides[id]={id,imgs,defer,contain,vw:{},secs:new Set()}; }
for(const vw of VW) for(const [sec,d] of Object.entries(m[vw])) for(const s of d.slides){ if(!slides[s.id]) continue; if(s.w>0&&s.h>0){ const cur=slides[s.id].vw[vw]; if(!cur||cur.w<s.w) slides[s.id].vw[vw]={w:s.w,h:s.h}; slides[s.id].secs.add(sec); } }
for(const s of Object.values(slides)){ for(const p of s.imgs){ const inf=info[p]; if(!inf){ console.log('slide img missing',p); continue; } let lo=Infinity,hi=0; for(const [vw,v] of Object.entries(s.vw)){ const ar=inf.w/inf.h; const eff=s.contain?Math.min(v.w,v.h*ar):Math.max(v.w,v.h*ar); const [a,b]=dprRange(+vw); lo=Math.min(lo,eff*a); hi=Math.max(hi,eff*b); } if(hi===0){ lo=540; hi=1280; } addNeed(p,lo,hi); } }
// posters (plain single file each)
const posters=new Set(); for(const k of toks) if(k.type==='tag'&&k.name==='video'&&!k.close){ const p=getAttr(html.slice(k.s,k.e),'poster'); if(p) posters.add(clean(p)); }
for(const x of mainJs.matchAll(/"?poster"?:\s*["']([^"']+)["']/g)) posters.add(clean(x[1]));
// ---- variants per canonical image
const variants={};
for(const [c,u] of Object.entries(usage)){ const nat=info[c].w; const lo=Math.min(u.lo,nat), hi=Math.min(u.hi,nat,2000);
  let ws=LADDER.filter(w=>w>=lo*0.85&&w<=nat);
  const top=ws.find(w=>w>=hi*0.97); if(top!==undefined) ws=ws.filter(w=>w<=top); else { ws=ws.filter(w=>w<hi); if(nat>=hi*0.97||ws.length===0||nat>ws[ws.length-1]*1.08) ws.push(Math.min(nat, Math.max(nat>hi?Math.ceil(hi):nat, 0))); }
  ws=[...new Set(ws)].sort((a,b)=>a-b); if(ws.length===0) ws=[nat];
  variants[c]={name:nameOf(c),nat:[info[c].w,info[c].h],alpha:info[c].alpha,ws,need:[Math.round(lo),Math.round(hi)],uses:u.n}; }
// ---- sizes strings
function fitLine(pts){ // pts [[x,y]] -> expression string or null when not (near) linear
  const ys=pts.map(p=>p[1]); const mx=Math.max(...ys), mn=Math.min(...ys);
  if(mx-mn<=0.6) return {k:'c',v:mx};
  const n=pts.length, sx=pts.reduce((s,p)=>s+p[0],0), sy=pts.reduce((s,p)=>s+p[1],0), sxx=pts.reduce((s,p)=>s+p[0]*p[0],0), sxy=pts.reduce((s,p)=>s+p[0]*p[1],0);
  const A=(n*sxy-sx*sy)/(n*sxx-sx*sx), B=(sy-A*sx)/n; const res=Math.max(...pts.map(p=>Math.abs(A*p[0]+B-p[1])));
  if(n>=2&&res<1.0&&A>0) return {k:'l',A,B,mx};
  return null;
}
function show(f,mul,add){ // mul/add: safety margin for images whose layout follows the file size
  if(f.k==='c') return px(f.v*mul+add);
  const a100=Math.round(f.A*mul*10000)/100; const bb=Math.ceil(f.B*mul+add);
  return Math.abs(bb)<1 ? `${a100}vw` : `calc(${a100}vw ${bb<0?'-':'+'} ${Math.abs(bb)}px)`;
}
function sizesFor(e){ const parts=[]; const mul=e.dep?1.03:1, add=e.dep?2:0;
  for(const [a,b] of RANGES){ const vs=VW.filter(v=>v>=a&&v<=b&&e.vw[v]); 
    if(vs.length===0){ parts.push([a,b,null]); continue; }
    const fit=e.fit==='cover'||e.fit==='contain';
    let expr=null;
    if(fit&&e.ratio){ const fw=fitLine(vs.map(v=>[v,e.vw[v].w])), fh=fitLine(vs.map(v=>[v,e.vw[v].h*e.ratio]));
      if(fw&&fh){ if(fw.k==='c'&&fh.k==='c') expr=px((e.fit==='cover'?Math.max(fw.v,fh.v):Math.min(fw.v,fh.v))*mul+add); else expr=`${e.fit==='cover'?'max':'min'}(${show(fw,mul,add)}, ${show(fh,mul,add)})`; } }
    else { const f=fitLine(vs.map(v=>[v,e.vw[v].eff])); if(f) expr=show(f,mul,add); }
    if(expr){ parts.push([a,b,expr]); continue; }
    // not linear over the range: step through the measured widths (upper envelope)
    let prev=null; for(const v of vs){ const cur=e.vw[v].eff; const val=prev===null?cur:Math.max(prev,cur); parts.push([a,v===vs[vs.length-1]?b:v,px(val*mul+add)]); prev=cur; }
  }
  for(let i=0;i<parts.length;i++) if(!parts[i][2]){ let j=i-1; while(j>=0&&!parts[j][2]) j--; let k=i+1; while(k<parts.length&&!parts[k][2]) k++; parts[i][2]= (j>=0?parts[j][2]:null) || (k<parts.length?parts[k][2]:null) || '100vw'; }
  const merged=[]; for(const p of parts){ if(merged.length&&merged[merged.length-1][2]===p[2]) merged[merged.length-1][1]=p[1]; else merged.push([...p]); }
  return merged.map((p,i)=> i<merged.length-1 ? `(max-width:${p[1]}px) ${p[2]}` : p[2]).join(', ');
}
function px(v){ return Math.ceil(v)+'px'; }
const imgPlan={};
for(const e of Object.values(elems)){ const c=canon[e.src]; if(!c||!variants[c]){ imgPlan[e.mk]={src:e.src,skip:true}; continue; }
  imgPlan[e.mk]={mk:e.mk,src:e.src,canon:c,name:variants[c].name,nat:variants[c].nat,ws:variants[c].ws,sizes:sizesFor(e),dep:e.dep,deferred:e.isDeferred,fit:e.fit,secs:[...e.secs],never:!!e.never,comp:e.comp}; }
const slidePlan={}; for(const s of Object.values(slides)){ // per-slideshow lookup: [[maxVw, needCssWidth-per-image-ratio? ]] -> store box sizes per range (max)
  const boxes=RANGES.map(([a,b])=>{ const pts=VW.filter(v=>v>=a&&v<=b&&s.vw[v]); if(!pts.length) return null; return [b, Math.ceil(Math.max(...pts.map(v=>s.vw[v].w))), Math.ceil(Math.max(...pts.map(v=>s.vw[v].h)))]; });
  for(let i=0;i<boxes.length;i++) if(!boxes[i]){ let j=i-1; while(j>=0&&!boxes[j]) j--; let k=i+1; while(k<boxes.length&&!boxes[k]) k++; const srcb=(j>=0?boxes[j]:null)||(k<boxes.length?boxes[k]:null)||[0,640,480]; boxes[i]=[RANGES[i][1],srcb[1],srcb[2]]; }
  slidePlan[s.id]={id:s.id,defer:s.defer,contain:s.contain,secs:[...s.secs],boxes,imgs:s.imgs.map(p=>({src:p,canon:canon[p],name:variants[canon[p]]?.name,nat:variants[canon[p]]?.nat,ws:variants[canon[p]]?.ws}))}; }
const posterPlan={}; for(const p of posters){ posterPlan[p]={canon:canon[p],name:nameOf(p),nat:[info[canon[p]].w,info[canon[p]].h]}; }
fs.writeFileSync(path.join(CACHE,'plan.json'),JSON.stringify({variants,imgPlan,slidePlan,posterPlan,canon},null,1));
const nvar=Object.values(variants).reduce((a,v)=>a+v.ws.length,0); console.log('canonical images',Object.keys(variants).length,'variants',nvar,'posters',posters.size);
