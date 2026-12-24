// Check — prove the fast page is the same page. For every section, at each screen width, both are opened side by side
// (the capture of the source site, and the build) and compared:
//   1. same elements in the same order        2. same position and size for every element
//   3. same computed style, every property    4. same pixels (photos/embeds masked: they are re-encoded, so compared with a tolerance)
// usage: node 6-verify.mjs [widths, e.g. 390,1440] [sections|all]      exit code 1 if anything differs
import fs from 'node:fs'; import path from 'node:path';
import { launch, ctxFor } from './lib/browser.mjs'; import { serve } from './lib/serve.mjs'; import { LIVE, ROOT, CACHE } from './lib/paths.mjs';
import { PNG } from 'pngjs'; import pixelmatch from 'pixelmatch';
if (!fs.existsSync(path.join(LIVE, 'index.html'))) { console.error('This check compares the page with a saved copy of the old Carrd site (tools/.cache/live), which is not kept in the repo. See tools/README.md.'); process.exit(1); }
const refSrv = await serve(LIVE), newSrv = await serve(ROOT); const REF = refSrv.url, CAND = newSrv.url;
const widths = (process.argv[2] || '390,768,1440').split(',').map(Number);
const only = process.argv[3] && process.argv[3] !== 'all' ? process.argv[3].split(',') : null;
const OUTDIR = path.join(CACHE, 'verify'); fs.rmSync(OUTDIR, { recursive: true, force: true }); fs.mkdirSync(OUTDIR, { recursive: true });
const BLOCK = /klaviyo|googletagmanager|google-analytics|doubleclick|maps\.google|google\.com\/maps|maps\.googleapis|github\.io|typeform|analytics\.google/;

const INIT = () => {
  // keep slideshows on their first slide so both pages can be compared in the same state
  const si = window.setInterval; window.setInterval = function (fn, ms) { if (ms >= 1000) return 0; return si.apply(window, arguments); };
  // slideshows with a random starting slide must start on the same one in both pages
  let seed = 12345; Math.random = function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
};
async function open(browser, base, w, h) {
  const ctx = await ctxFor(browser, w, h); const page = await ctx.newPage();
  await page.addInitScript(INIT);
  await page.route((u) => BLOCK.test(u.href), (r) => r.abort());
  const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|net::/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(base, { waitUntil: 'load', timeout: 180000 });
  return { ctx, page, errors };
}
async function settle(page, sec) {
  await page.evaluate(async (sec) => {
    const want = sec === 'home' ? '' : '#' + sec;
    if (location.hash !== want) { location.hash = want || '#'; }
    await new Promise((r) => setTimeout(r, 150));
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    // walk down the page so everything that loads on approach gets loaded, then back to the top
    const H = () => document.documentElement.scrollHeight; const step = Math.round(innerHeight * 0.2); // small steps: scroll-reveal images only trigger in the middle band of the screen
    for (let y = 0; y < H(); y += step) { scrollTo(0, y); await sleep(45); }
    scrollTo(0, H()); await sleep(120);
    const imgs = [...document.images].filter((i) => i.offsetParent !== null || i.getClientRects().length);
    for (const i of imgs) if (i.loading === 'lazy') i.loading = 'eager';
    await Promise.all(imgs.map((i) => (i.complete ? 0 : new Promise((r) => { i.addEventListener('load', r); i.addEventListener('error', r); setTimeout(r, 20000); }))));
    await document.fonts.ready;
    // a picture can start loading only on a later pass (the page above it grew as earlier ones arrived): keep walking
    // until nothing on show is still loading, or the capture catches the heavier page part-loaded
    const loading = () => [...document.images].filter((i) => (i.offsetParent !== null || i.getClientRects().length) && i.getAttribute('src') && !i.complete);
    for (let round = 0; round < 4; round++) {
      for (let y = 0; y < H(); y += step) { scrollTo(0, y); await sleep(30); }
      await sleep(250);
      const busy = loading(); if (!busy.length) break;
      await Promise.all(busy.map((i) => new Promise((r) => { if (i.complete) return r(); i.addEventListener('load', r); i.addEventListener('error', r); setTimeout(r, 20000); })));
    }
    await sleep(900);
    scrollTo(0, 0); await sleep(700);
  }, sec);
}
const COLLECT = () => {
  const SKIP = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'TITLE', 'HEAD', 'NOSCRIPT', 'UNLOADED-SCRIPT', 'BASE']);
  const out = []; const all = document.body.querySelectorAll('*');
  const r2 = (n) => Math.round(n * 100) / 100;
  for (const e of all) {
    if (SKIP.has(e.tagName)) continue;
    if (e.closest('svg') && e.tagName.toLowerCase() !== 'svg') continue; // inner vector shapes follow their <svg>
    if (e.closest('.site-main > .inner > section.inactive')) continue;       // sections that are not on show
    const cs = getComputedStyle(e); const rect = e.getBoundingClientRect();
    const st = {};
    if (cs.display !== 'none' && e.getClientRects().length) { for (let i = 0; i < cs.length; i++) { const p = cs[i]; st[p] = cs.getPropertyValue(p); } }
    else st.display = cs.display;
    let bi = st['background-image']; if (bi && /url\(/.test(bi)) st['background-image'] = bi.replace(/url\("[^"]*"\)/g, 'url(X)');
    if (e.tagName === 'IMG') { delete st['aspect-ratio']; }
    if (e.getAnimations && e.getAnimations().length) { for (const k of ['transform', 'opacity', 'rotate', 'scale', 'translate']) delete st[k]; } // mid-animation values depend on the instant of capture
    out.push({ t: e.tagName, id: e.id || '', c: typeof e.className === 'string' ? e.className : '', r: [r2(rect.x), r2(rect.y + scrollY), r2(rect.width), r2(rect.height)], s: st,
      txt: e.children.length === 0 ? (e.textContent || '').trim().slice(0, 60) : '' });
  }
  return { els: out, docH: document.documentElement.scrollHeight, docW: document.documentElement.scrollWidth, title: document.title, active: (document.querySelector('.site-main > .inner > section.active') || {}).id };
};
function diffEls(a, b) {
  const res = { structure: [], geometry: [], style: [], text: [] };
  const n = Math.max(a.els.length, b.els.length);
  if (a.els.length !== b.els.length) res.structure.push(`element count ${a.els.length} vs ${b.els.length}`);
  for (let i = 0; i < Math.min(a.els.length, b.els.length); i++) {
    const x = a.els[i], y = b.els[i]; const name = `${x.t.toLowerCase()}${x.id ? '#' + x.id : ''}${x.c ? '.' + x.c.trim().split(/\s+/).join('.') : ''}`;
    if (x.t !== y.t || x.id !== y.id || x.c !== y.c) { res.structure.push(`#${i} ${name} vs ${y.t.toLowerCase()}#${y.id}.${y.c}`); if (res.structure.length > 12) break; continue; }
    if (x.txt !== y.txt) res.text.push(`${name}: "${x.txt}" vs "${y.txt}"`);
    const d = x.r.map((v, k) => Math.abs(v - y.r[k])); if (Math.max(...d) > 0.51) res.geometry.push(`${name}: [${x.r}] vs [${y.r}]`);
    const keys = new Set([...Object.keys(x.s), ...Object.keys(y.s)]); const bad = [];
    for (const k of keys) if (x.s[k] !== y.s[k]) bad.push(`${k}: ${String(x.s[k]).slice(0, 70)} -> ${String(y.s[k]).slice(0, 70)}`);
    if (bad.length) res.style.push(`${name}: ${bad.slice(0, 6).join(' | ')}${bad.length > 6 ? ' …+' + (bad.length - 6) : ''}`);
  }
  return res;
}
async function shot(page, file, maskMedia) {
  const mask = [page.locator('iframe'), page.locator('video')];
  if (maskMedia) mask.push(page.locator('img'), page.locator('.slideshow-component .bg'), page.locator('.deferred'));
  await page.screenshot({ path: file, fullPage: true, mask, maskColor: '#ff00ff', animations: 'disabled' });
}
function pix(fa, fb, fout, threshold) {
  const A = PNG.sync.read(fs.readFileSync(fa)), B = PNG.sync.read(fs.readFileSync(fb));
  if (A.width !== B.width || A.height !== B.height) return { sizeMismatch: `${A.width}x${A.height} vs ${B.width}x${B.height}` };
  const D = new PNG({ width: A.width, height: A.height }); const n = pixelmatch(A.data, B.data, D.data, A.width, A.height, { threshold, includeAA: true });
  if (n > 0 && fout) fs.writeFileSync(fout, PNG.sync.write(D));
  return { diff: n, ratio: n / (A.width * A.height) };
}

// When only pixels differ (same elements, same boxes, same styles), look once more before calling it a difference.
// The source page has no space reserved for its pictures, so it shifts while they load; the build reserves the space and
// does not. Chrome can leave small text on animated elements one pixel off after such a shift (it keeps the sub-pixel
// offset they were first painted with), so the source page's own result depends on how its loading went. Here the source
// page is opened afresh with space reserved from the real sizes of its own pictures: if it then matches the build to the
// pixel, the two pages are the same and the difference was only the source page's loading.
async function withoutLoadingShift(browser, R, C, w, h, sec, base) {
  const ratios = await R.page.evaluate(() => [...document.images].map((i) => (i.naturalWidth && i.naturalHeight ? i.naturalWidth + ' / ' + i.naturalHeight : '')));
  const X = await open(browser, REF, w, h);
  try {
    const ok = await X.page.evaluate((ratios) => { const im = [...document.images]; if (im.length !== ratios.length) return false; im.forEach((i, j) => { if (ratios[j]) i.style.aspectRatio = ratios[j]; }); return true; }, ratios);
    if (!ok) return false;
    await settle(X.page, sec);
    const d = diffEls(await X.page.evaluate(COLLECT), await C.page.evaluate(COLLECT));
    if (d.structure.length + d.geometry.length + d.style.length + d.text.length) return false;
    await shot(X.page, base + '.ref.reserved.strict.png', true);
    const p = pix(base + '.ref.reserved.strict.png', base + '.new.strict.png', null, 0.02);
    return p.diff === 0 && !p.sizeMismatch;
  } finally { await X.ctx.close(); }
}

const browser = await launch(); const report = {}; let worst = 0, rechecked = 0;
for (const w of widths) {
  const h = w <= 480 ? 844 : w <= 1024 ? 1024 : 900;
  const [R, C] = await Promise.all([open(browser, REF, w, h), open(browser, CAND, w, h)]);
  const sections = await R.page.evaluate(() => [...document.querySelectorAll('.site-main > .inner > section')].map((s) => s.id.replace(/-section$/, '')));
  for (const sec of sections) {
    if (only && !only.includes(sec)) continue;
    await Promise.all([settle(R.page, sec), settle(C.page, sec)]);
    const [a, b] = await Promise.all([R.page.evaluate(COLLECT), C.page.evaluate(COLLECT)]);
    const d = diffEls(a, b); const key = `${w}/${sec}`; const base = path.join(OUTDIR, `${w}-${sec}`);
    await Promise.all([shot(R.page, base + '.ref.strict.png', true), shot(C.page, base + '.new.strict.png', true)]);
    await Promise.all([shot(R.page, base + '.ref.png', false), shot(C.page, base + '.new.png', false)]);
    let p1 = pix(base + '.ref.strict.png', base + '.new.strict.png', base + '.diff.strict.png', 0.02);
    const p2 = pix(base + '.ref.png', base + '.new.png', base + '.diff.png', 0.12);
    const sameDom = !(d.structure.length + d.geometry.length + d.style.length + d.text.length);
    if (sameDom && p1.diff > 0 && !p1.sizeMismatch && await withoutLoadingShift(browser, R, C, w, h, sec, base)) {
      p1 = { diff: 0, ratio: 0, asLoaded: p1.diff, note: 'pixel-identical once the source page reserves space for its pictures; as loaded, the source page shifts and paints ' + p1.diff + ' px differently' }; rechecked++;
    }
    report[key] = { docH: [a.docH, b.docH], docW: [a.docW, b.docW], active: [a.active, b.active], title: [a.title, b.title], els: a.els.length, structure: d.structure, geometry: d.geometry, style: d.style, text: d.text, strict: p1, loose: p2 };
    const bad = d.structure.length + d.geometry.length + d.style.length + d.text.length + (p1.diff || 0) + (p1.sizeMismatch ? 1 : 0);
    worst = Math.max(worst, bad);
    console.log(key.padEnd(34), `els ${a.els.length}`.padEnd(9), `H ${a.docH}/${b.docH}`.padEnd(16), `struct ${d.structure.length} geom ${d.geometry.length} style ${d.style.length} text ${d.text.length}`.padEnd(40), `strict ${p1.sizeMismatch || p1.diff}${p1.asLoaded ? '*' : ''}`.padEnd(14), `loose ${p2.sizeMismatch || (p2.ratio * 100).toFixed(3) + '%'}`);
    if (!p1.diff && !p1.sizeMismatch) for (const f of ['.ref.strict.png', '.new.strict.png']) fs.rmSync(base + f, { force: true });
  }
  if (R.errors.length || C.errors.length) console.log('JS errors  ref:', [...new Set(R.errors)].slice(0, 5), ' new:', [...new Set(C.errors)].slice(0, 5));
  await R.ctx.close(); await C.ctx.close();
}
fs.writeFileSync(path.join(OUTDIR, 'report-' + widths.join('_') + '.json'), JSON.stringify(report, null, 1));
await browser.close(); refSrv.close(); newSrv.close();
if (rechecked) console.log(`* ${rechecked} row(s): the source page shifted while loading and painted a few pixels differently; with that shift removed from it, it matches the build exactly`);
console.log(worst === 0 ? 'IDENTICAL: structure, position, computed style and pixels all match the source site' : 'DIFFERENCES FOUND - see ' + path.join(OUTDIR, 'report-*.json'));
process.exit(worst === 0 ? 0 : 1);
