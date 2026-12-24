// Step 2 — look at the captured page in a real browser and record two things:
//   a) css-analysis.json  which style rules can never apply, and which sections each remaining rule can touch
//   b) measure.json       how big every image / slideshow is drawn at a range of screen widths
import fs from 'node:fs'; import path from 'node:path';
import postcss from 'postcss'; import sp from 'postcss-selector-parser';
import { launch, ctxFor } from './lib/browser.mjs'; import { tokenize, setAttr } from './lib/htmltok.mjs'; import { stringWords } from './lib/jsstrings.mjs';
import { serve } from './lib/serve.mjs'; import { LIVE, CACHE } from './lib/paths.mjs';

const html = fs.readFileSync(path.join(LIVE, 'index.html'), 'utf8');
const toks = tokenize(html); const T = (k) => html.slice(k.s, k.e);
const browser = await launch();

// ------------------------------------------------------------------ a) stylesheet
{
  let css = null, jsText = '';
  for (const k of toks) {
    if (k.type === 'raw' && k.parent === 'style' && css === null) css = T(k);
    if (k.type === 'raw' && (k.parent === 'script' || k.parent === 'unloaded-script')) jsText += T(k) + '\n';
    if (k.type === 'tag' && !k.close) { const m = T(k).match(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*')/g); if (m) jsText += m.map((x) => '"' + x.replace(/"/g, "'") + '"').join('\n') + '\n'; }
  }
  // any class name that appears inside a string in any script might be added at runtime -> treated as "could be on any element"
  const words = stringWords(jsText);
  // the page exactly as delivered, with scripts switched off
  let staticHtml = ''; for (const k of toks) { let s = T(k); if (k.type === 'tag' && !k.close && k.name === 'script') s = s.replace(/^<script/i, '<script type="text/plain" data-x'); staticHtml += s; }
  const root = postcss.parse(css); const rules = [];
  root.walkRules((r) => { if (r.parent.type === 'atrule' && /keyframes/i.test(r.parent.name)) return; rules.push(r); });
  const esc = (s) => s.replace(/([^A-Za-z0-9_-])/g, '\\$1');
  const parsed = rules.map((r, idx) => {
    const sels = [];
    sp((rootSel) => { rootSel.each((sel) => {
      const comps = []; let cur = { parts: [], ident: false }; const combs = [];
      sel.each((n) => {
        if (n.type === 'combinator') { comps.push(cur); combs.push(n.value === ' ' ? ' ' : n.value.trim()); cur = { parts: [], ident: false }; return; }
        if (n.type === 'class') { if (words.has(n.value)) return; cur.parts.push('.' + esc(n.value)); cur.ident = true; return; }
        if (n.type === 'id') { cur.parts.push('#' + esc(n.value)); cur.ident = true; return; }
        if (n.type === 'tag') { cur.parts.unshift(n.value); return; }
        // pseudo-classes, pseudo-elements and attribute tests are dropped: that only ever widens what a selector may match
      });
      comps.push(cur); sels.push({ comps, combs });
    }); }).processSync(r.selector);
    return { idx, sels };
  });
  const compStr = (c) => (c.parts.length ? c.parts.join('') : '*');
  const prefix = (s, k) => { let out = compStr(s.comps[0]); for (let i = 1; i < k; i++) out += (s.combs[i - 1] === ' ' ? ' ' : s.combs[i - 1]) + compStr(s.comps[i]); return out; };
  const queries = new Set(); for (const p of parsed) for (const s of p.sels) for (let k = 1; k <= s.comps.length; k++) queries.add(prefix(s, k));
  const ctx = await ctxFor(browser, 1440, 900); const page = await ctx.newPage();
  await page.route('**/*', (r) => (r.request().url() === 'http://static.test/' ? r.fulfill({ body: staticHtml, contentType: 'text/html; charset=utf-8' }) : r.abort()));
  await page.goto('http://static.test/', { waitUntil: 'domcontentloaded' });
  const res = await page.evaluate((qlist) => {
    const memo = new Map();
    const where = (e) => { if (memo.has(e)) return memo.get(e); let x = e, w = 'chrome'; while (x) { if (x.tagName === 'SECTION' && x.parentElement && x.parentElement.classList.contains('inner') && x.parentElement.parentElement && x.parentElement.parentElement.classList.contains('site-main')) { w = x.id.replace(/-section$/, ''); break; } x = x.parentElement; } memo.set(e, w); return w; };
    const out = {}; for (const q of qlist) { let els; try { els = document.querySelectorAll(q); } catch (e) { out[q] = { err: 1 }; continue; } const s = new Set(); for (const e of els) s.add(where(e)); out[q] = { n: els.length, w: [...s] }; }
    return out;
  }, [...queries]);
  await ctx.close();
  const analysis = parsed.map((p) => {
    let alive = false; const where = new Set();
    for (const s of p.sels) {
      const n = s.comps.length; let k = 0; for (let j = 1; j <= n; j++) { const r = res[prefix(s, j)]; if (r && !r.err && r.n > 0) k = j; else break; }
      if (k === n) { alive = true; for (const w of res[prefix(s, n)].w) where.add(w); continue; }
      // the selector stops matching at a step with nothing identifying in it (e.g. "> div"): it may target an element a script creates later -> keep
      if (!s.comps[k].ident) { alive = true; if (k === 0) where.add('global'); else for (const w of res[prefix(s, k)].w) where.add(w); }
    }
    return { idx: p.idx, alive, where: [...where] };
  });
  fs.writeFileSync(path.join(CACHE, 'css-analysis.json'), JSON.stringify({ analysis }));
  console.log(`stylesheet: ${rules.length} rules, ${analysis.filter((a) => !a.alive).length} can never apply`);
}

// ------------------------------------------------------------------ b) drawn sizes
{
  // number every <img>/<video>/<iframe> in source order so measurements can be matched back to the markup
  let annotated = '', n = 0; const map = [];
  for (const k of toks) { let s = T(k); if (k.type === 'tag' && !k.close && ['img', 'video', 'iframe'].includes(k.name)) { map.push({ i: n, name: k.name, src: s }); s = setAttr(s, 'data-mk', String(n)); n++; } annotated += s; }
  fs.writeFileSync(path.join(CACHE, 'mkmap.json'), JSON.stringify(map));
  const srv = await serve(LIVE); const BASE = srv.url;
  const widths = (process.env.MK_WIDTHS || '320,360,375,390,412,430,480,481,600,736,737,768,834,980,981,1024,1180,1280,1281,1366,1440,1536,1680,1681,1920,1921,2560').split(',').map(Number);
  const result = {};
  for (const w of widths) {
    const h = w <= 480 ? 844 : w <= 1024 ? 1024 : 900;
    const ctx = await ctxFor(browser, w, h); const page = await ctx.newPage();
    await page.route((u) => /klaviyo|googletagmanager|google-analytics|doubleclick|maps\.google|google\.com\/maps|github\.io|typeform/.test(u.href), (r) => r.abort());
    await page.route(BASE, (r) => r.fulfill({ body: annotated, contentType: 'text/html; charset=utf-8' }));
    await page.goto(BASE, { waitUntil: 'load', timeout: 180000 });
    const sections = await page.evaluate(() => [...document.querySelectorAll('.site-main > .inner > section')].map((s) => s.id.replace(/-section$/, '')));
    const out = {};
    for (const sec of sections) {
      out[sec] = await page.evaluate(async (sec) => {
        location.hash = sec === 'home' ? '#' : '#' + sec; await new Promise((r) => setTimeout(r, 60));
        const act = document.querySelector('.site-main > .inner > section.active');
        const roots = [['section', act], ['header', document.querySelector('#header')], ['footer', document.querySelector('#footer')]].filter((x) => x[1]);
        const imgsAll = roots.flatMap((r) => [...r[1].querySelectorAll('img')]);
        for (const i of imgsAll) { if (i.dataset.src && i.dataset.src !== 'done') { i.src = i.dataset.src; i.dataset.src = 'done'; i.style.opacity = 1; } }
        await Promise.all(imgsAll.map((i) => (i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; setTimeout(r, 15000); }))));
        window.dispatchEvent(new Event('resize')); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const snap = (e) => { const r = e.getBoundingClientRect(); return [Math.round(r.width * 100) / 100, Math.round(r.height * 100) / 100]; };
        const rec = [], all = [];
        for (const [where, root] of roots) for (const e of root.querySelectorAll('img,video,iframe')) { const cs = getComputedStyle(e); const [w, h] = snap(e); rec.push({ mk: +e.dataset.mk, tag: e.tagName, where, w, h, fit: cs.objectFit, disp: e.offsetParent !== null || cs.position === 'fixed', nw: e.naturalWidth || 0, nh: e.naturalHeight || 0, deferred: !!e.closest('.deferred'), comp: (e.closest('[id]') || {}).id || '' }); all.push(e); }
        // does the layout follow the file's own pixel size? (swap in a stand-in 1/8 the size and see if anything moves)
        const imgs = all.filter((e) => e.tagName === 'IMG' && e.naturalWidth > 0); const before = imgs.map(snap); const saved = imgs.map((e) => e.src);
        await Promise.all(imgs.map((e) => new Promise((r) => { const nw = e.naturalWidth, nh = e.naturalHeight; e.onload = e.onerror = r; e.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${nw} ${nh}" width="${nw / 8}" height="${nh / 8}"><rect width="100%" height="100%"/></svg>`); setTimeout(r, 3000); })));
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const after = imgs.map(snap);
        imgs.forEach((e, i) => { rec[all.indexOf(e)].dep = Math.abs(after[i][0] - before[i][0]) > 0.5 || Math.abs(after[i][1] - before[i][1]) > 0.5; });
        await Promise.all(imgs.map((e, i) => new Promise((r) => { e.onload = e.onerror = r; e.src = saved[i]; setTimeout(r, 8000); })));
        const slides = [...document.querySelectorAll('.slideshow-component')].filter((e) => e.offsetParent !== null).map((e) => { const r = (e.querySelector('.bg') || e).getBoundingClientRect(); return { id: e.id, w: Math.round(r.width * 100) / 100, h: Math.round(r.height * 100) / 100 }; });
        return { rec, slides };
      }, sec);
    }
    result[w] = out; await ctx.close(); process.stdout.write(`  measured at ${w}px\r`);
  }
  srv.close();
  fs.writeFileSync(path.join(CACHE, 'measure.json'), JSON.stringify(result));
  console.log(`drawn sizes recorded at ${widths.length} screen widths        `);
}
await browser.close();
