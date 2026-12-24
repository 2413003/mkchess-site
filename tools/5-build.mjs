// Step 5 — turn the captured page into the fast version. Same markup, same look; lighter delivery.
// Every change made to the page is in this file, and each one says why it is there.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import zlib from 'node:zlib';
import postcss from 'postcss';
import { optimize as svgo } from 'svgo';
import sharp from 'sharp';
import { tokenize, getAttr, setAttr } from './lib/htmltok.mjs';
import { LIVE, CACHE as WORK, ROOT as OUT, TOOLS as HERE, needsSource } from './lib/paths.mjs';
needsSource('5-build.mjs');   // it writes index.html, which is now edited by hand
const TP_DELAY = 4000; // analytics + sign-up script load this long after the page has loaded, or at the first interaction if sooner

const html = fs.readFileSync(path.join(LIVE, 'index.html'), 'utf8');
const plan = JSON.parse(fs.readFileSync(path.join(WORK, 'plan.json'), 'utf8'));
const cssAn = JSON.parse(fs.readFileSync(path.join(WORK, 'css-analysis.json'), 'utf8'));
const toks = tokenize(html);
const T = (k) => html.slice(k.s, k.e);
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const clean = (u) => u.replace(/\?v=[0-9a-f]+$/, '').replace(/\\\//g, '/');
const sha = (b) => crypto.createHash('sha1').update(b).digest('hex').slice(0, 10);
const write = (rel, data) => { const f = path.join(OUT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); };
const must = (cond, msg) => { if (!cond) throw new Error('BUILD CHECK FAILED: ' + msg); };

// ---------------------------------------------------------------- CSS
function cssBuild(mainCss) {
  const pick = (keep) => {
    const root = postcss.parse(mainCss); const rules = [];
    root.walkRules((r) => { if (r.parent.type === 'atrule' && /keyframes/i.test(r.parent.name)) return; rules.push(r); });
    must(rules.length === cssAn.analysis.length, 'stylesheet changed since analysis (' + rules.length + ' vs ' + cssAn.analysis.length + ' rules) - rerun cssan.mjs');
    rules.forEach((r, i) => { if (!keep(cssAn.analysis[i])) r.remove(); });
    root.walkAtRules('media', (a) => { if (!a.nodes || a.nodes.length === 0) a.remove(); });
    // compact whitespace only; never touch selectors or values
    root.walk((n) => {
      n.raws.before = ''; n.raws.after = '';
      if (n.type === 'decl') { n.raws.between = ':'; }
      if (n.type === 'rule') { n.raws.between = ''; n.raws.semicolon = false; n.selector = n.selector.trim(); }
      if (n.type === 'atrule') { n.raws.between = ''; n.raws.afterName = ' '; n.raws.semicolon = false; }
    });
    return root.toString();
  };
  const isCrit = (a) => a.alive && (a.where.includes('chrome') || a.where.includes('global') || a.where.includes('home'));
  return { full: pick((a) => a.alive), critical: pick(isCrit) };
}

// ---------------------------------------------------------------- images
const svgCanon = {};
const fbWidth = (nat) => Math.min(800, nat[0]); // must match 4-encode.mjs
function phoneCap(sizes) {
  // On very dense phone screens, ask for ~2.4x instead of 3x+. Only for images whose layout does not depend on file size.
  const parts = sizes.split(/,\s*(?=\(|[^()]*$)/).map((s) => s.trim());
  const entries = parts.map((p) => { const m = /^\(max-width:(\d+)px\)\s+(.*)$/.exec(p); return m ? { max: +m[1], expr: m[2] } : { max: Infinity, expr: p }; });
  const at = (vw) => entries.find((e) => vw <= e.max).expr;
  const scale = (expr, f) => { const px = /^(\d+(?:\.\d+)?)px$/.exec(expr); if (px) return Math.ceil(+px[1] * f) + 'px'; const inner = /^calc\((.*)\)$/.exec(expr); return 'calc((' + (inner ? inner[1] : expr) + ')*' + f + ')'; };
  const e1 = at(360), e2 = at(480); const out = [];
  for (const [res, f] of [['2.9', 0.8], ['2.5', 0.88]]) {
    if (e1 !== e2) out.push(`(max-width:360px) and (min-resolution:${res}dppx) ${scale(e1, f)}`);
    out.push(`(max-width:480px) and (min-resolution:${res}dppx) ${scale(e2, f)}`);
  }
  return out.concat(parts).join(', ');
}
function imgAttrs(p) {
  const base = 'assets/i/' + p.name;
  const srcset = p.ws.map((w) => `${base}-${w}.avif ${w}w`).join(', ');
  const fb = `${base}-${fbWidth(p.nat)}.webp`;
  const sizes = p.dep ? p.sizes : phoneCap(p.sizes);
  return { srcset, fb, sizes };
}

// ---------------------------------------------------------------- pass 1: facts about the page
let mainCss = null, mainJsTok = null, firstStyleTok = null;
const sections = []; const points = {};
{
  let curSection = null;
  for (const k of toks) {
    if (k.type === 'raw' && k.parent === 'style' && mainCss === null) { mainCss = T(k); firstStyleTok = k; }
    if (k.type === 'raw' && k.parent === 'script' && T(k).includes('new slideshowBackground(') && T(k).includes('ready.run();')) mainJsTok = k;
    if (k.type === 'tag' && !k.close && k.name === 'section') { const id = getAttr(T(k), 'id'); if (id && /-section$/.test(id)) { curSection = id.replace(/-section$/, ''); sections.push(curSection); } }
    if (k.type === 'tag' && !k.close) { const sp = getAttr(T(k), 'data-scroll-id'); if (sp && curSection) points[sp] = curSection; }
  }
}
must(mainCss && mainJsTok, 'main stylesheet / site script not found');
must(sections[0] === 'home', 'first section is not home');

// ---------------------------------------------------------------- stylesheet + fonts
const { full, critical } = cssBuild(mainCss);
const cssName = `assets/c/site.${sha(full)}.css`;
write(cssName, full);
const FONT_RANGES = {
  'latin-ext': 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF',
  latin: 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD',
};
let fontCss = '';
for (const wght of [300, 400, 500, 600, 700, 800]) for (const sub of ['latin-ext', 'latin']) {
  fontCss += `@font-face{font-family:'Sora';font-style:normal;font-weight:${wght};font-display:swap;src:url(assets/f/sora-${sub}.woff2) format('woff2');unicode-range:${FONT_RANGES[sub].replace(/, /g, ',')}}`;
}
// tools/fonts holds the exact files Google Fonts serves for Sora (all weights in one variable file per alphabet)
for (const sub of ['latin', 'latin-ext']) write(`assets/f/sora-${sub}.woff2`, fs.readFileSync(path.join(HERE, 'fonts', `sora-${sub}.woff2`)));

// ---------------------------------------------------------------- site script patches
let js = T(mainJsTok);
const patch = (from, to, n = 1) => { const c = js.split(from).length - 1; must(c === n, `expected ${n}x ${JSON.stringify(from.slice(0, 60))}, found ${c}`); js = js.split(from).join(to); };
// no placeholder -> no pointless request for the page itself as a "background image"
patch("p.style.backgroundImage = 'url(' + i.src + ')';", "if (i.getAttribute('src')) p.style.backgroundImage = 'url(' + i.src + ')';");
// lazily-revealed images: hand the browser the responsive set
patch('i._startLoad = Date.now();i.src = src;', "i._startLoad = Date.now();if (i.dataset.srcset) {i.sizes = i.dataset.sizes;i.srcset = i.dataset.srcset;}i.src = src;");
// slideshows that used to preload on page load now preload when their section is about to open
patch('} else {this.preinit();}', '} else {mkFast.when(this.$target, function() {_this.preinit();});}');
patch('_this.start();}}, 250);', '_this.start();}}, 50);');
// slideshow images -> responsive lookups
const S = {};
{
  const re = /new slideshowBackground\('([^']+)',\s*\{/g; let m; const edits = [];
  while ((m = re.exec(js))) {
    const id = m[1]; let depth = 1, i = re.lastIndex; while (depth > 0 && i < js.length) { const c = js[i]; if (c === '{') depth++; else if (c === '}') depth--; i++; }
    const sp = plan.slidePlan[id]; must(sp, 'no plan for ' + id);
    let k = 0; const body = js.slice(re.lastIndex, i - 1);
    const nb = body.replace(/src:\s*'([^']+)'/g, (all, u) => { must(clean(u) === sp.imgs[k].src, 'slide order mismatch ' + id); return `get src() {return mkFast.bg('${id}', ${k++});}`; });
    must(k === sp.imgs.length, 'slide count mismatch ' + id);
    edits.push([re.lastIndex, i - 1, nb]);
    S[id] = { b: mergeBoxes(sp.boxes), c: sp.contain ? 1 : 0, i: sp.imgs.map((im) => [im.name, +(im.nat[0] / im.nat[1]).toFixed(4), im.ws, fbWidth(im.nat)]) };
  }
  for (const [a, b, nb] of edits.reverse()) js = js.slice(0, a) + nb + js.slice(b);
  must(!/src:\s*'assets\/images\//.test(js), 'unconverted slideshow image left');
}
function mergeBoxes(b) { const out = []; for (const x of b) { const p = out[out.length - 1]; if (p && p[1] === x[1] && p[2] === x[2]) p[0] = x[0]; else out.push([...x]); } return out; }
// click-to-play videos
const videoCanon = {}; const videoOut = {};
for (const f of fs.readdirSync(path.join(LIVE, 'assets/videos')).filter((f) => /\.mp4$/.test(f)).sort()) {
  const h = sha(fs.readFileSync(path.join(LIVE, 'assets/videos', f))); if (!videoCanon[h]) videoCanon[h] = f; videoOut['assets/videos/' + f] = 'assets/v/' + videoCanon[h];
}
const posterOut = (p) => { const pp = plan.posterPlan[p]; must(pp, 'no poster plan ' + p); return `assets/i/${pp.name}-p.webp`; };
js = js.replace(/"src":\s*"(assets\\\/videos\\\/[^"]+)"/g, (all, u) => { const o = videoOut[clean(u)]; must(o, 'video ' + u); return `"src": "${o.replace(/\//g, '\\/')}"`; });
js = js.replace(/"poster":\s*"(assets\\\/videos\\\/[^"]+)"/g, (all, u) => `"poster": "${posterOut(clean(u)).replace(/\//g, '\\/')}"`);
must(!/assets\\\/videos/.test(js) && !/assets\/videos/.test(js), 'unconverted video path in script');
patch('ready.run();})();', 'ready.run();})();mkFast.ready();');
js = 'mkFast.S=' + JSON.stringify(S) + ';' + js;

// ---------------------------------------------------------------- pass 2: rewrite the markup
function cfDecode(hex) { const k = parseInt(hex.slice(0, 2), 16); let s = ''; for (let i = 2; i < hex.length; i += 2) s += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ k); try { return decodeURIComponent(escape(s)); } catch (e) { return s; } }
const isGFont = (u) => /^https?:\/\/fonts\.(googleapis|gstatic)\.com/.test(u || '');
const isDeferrable = (u) => /googletagmanager\.com\/gtag\/js|static\.klaviyo\.com\/onsite\/js/.test(u || '');
let out = ''; let mk = 0; let inHead = false; let headDone = false; let curSection = null; let where = 'pre'; let homeImgs = 0; let lcp = null;
const stats = { imgs: 0, lazy: 0, iframes: 0, videos: 0, fontLinks: 0, deferred3p: 0, emails: 0, cfScripts: 0 };
for (let ti = 0; ti < toks.length; ti++) {
  const k = toks[ti]; let s = T(k);
  if (k.type === 'tag') {
    if (k.name === 'head' && !headDone) { inHead = !k.close; if (k.close) headDone = true; } // pasted-in documents further down have their own <head> tags
    if (k.name === 'header' && !k.close && getAttr(s, 'id') === 'header') where = 'header';
    if (k.name === 'footer' && !k.close && getAttr(s, 'id') === 'footer') where = 'footer';
    if (k.name === 'section' && !k.close) { const id = getAttr(s, 'id') || ''; if (/-section$/.test(id)) { curSection = id.replace(/-section$/, ''); where = 'section'; } }
  }
  // --- the big stylesheet -> inline critical rules (+ fonts) ; rest is loaded separately
  if (k === firstStyleTok) {
    out += critical;
    continue;
  }
  if (k.type === 'tag' && k.name === 'style' && !k.close && toks[ti + 1] === firstStyleTok) { out += '<style>' + fontCss + '</style><style id="mk-c">'; continue; }
  if (k.type === 'tag' && k.name === 'style' && k.close && toks[ti - 1] === firstStyleTok) {
    out += `</style><script>mkFast.deep&&document.write('<link rel="stylesheet" href="${cssName}">')</script><noscript><link rel="stylesheet" href="${cssName}"></noscript>`;
    continue;
  }
  if (k.type === 'raw' && k.parent === 'style') { // custom styles: drop remote font imports only
    const n = s.replace(/@import\s+url\(\s*["']?https?:\/\/fonts\.googleapis\.com[^)]*\)\s*;?/g, '');
    out += n; continue;
  }
  if (k === mainJsTok) { out += js; continue; }
  if (k.type !== 'tag' || k.close) {
    out += s; continue;
  }
  // --- opening tags
  if (k.name === 'link') {
    const href = getAttr(s, 'href');
    if (isGFont(href)) {
      stats.fontLinks++;
      if (inHead) { must(!out.includes('<!--MK-LOADER-->'), 'more than one font link in head'); out += `<!--MK-LOADER--><link rel="preload" href="assets/f/sora-latin.woff2" as="font" type="font/woff2" crossorigin />`; continue; }
      s = setAttr(setAttr(setAttr(s, 'href', null), 'rel', 'mk-off'), 'data-mk-href', href); out += s; continue; // keep the element (document structure), drop the request
    }
  }
  if (k.name === 'script') {
    const src = getAttr(s, 'src');
    if (src && /\/cdn-cgi\/scripts\/.*email-decode/.test(src)) { // Cloudflare-only helper; addresses are decoded at build time instead
      must(toks[ti + 1].type === 'tag' && toks[ti + 1].close && toks[ti + 1].name === 'script', 'unexpected email-decode script shape'); ti++; stats.cfScripts++; continue;
    }
    if (src && isDeferrable(src)) { stats.deferred3p++; out += `<script type="text/plain" data-mk-src="${src.replace(/&/g, '&amp;')}">`; continue; }
  }
  if (k.name === 'a' || k.name === 'span') {
    const cls = getAttr(s, 'class') || ''; const cf = getAttr(s, 'data-cfemail');
    if (/\b__cf_email__\b/.test(cls) && cf) { // element is replaced by the plain address (what the Cloudflare script did in the browser)
      const t1 = toks[ti + 1], t2 = toks[ti + 2];
      must(t1.type === 'text' && t2.type === 'tag' && t2.close && t2.name === k.name, 'unexpected protected-email shape'); out += '<!---->' + esc(cfDecode(cf)) + '<!---->'; ti += 2; stats.emails++; continue;
    }
    const href = getAttr(s, 'href') || '';
    const m = /^\/cdn-cgi\/l\/email-protection#([0-9a-f]+)$/.exec(href);
    if (m) { s = setAttr(s, 'href', 'mailto:' + cfDecode(m[1])); stats.emails++; out += s; continue; }
  }
  if (k.name === 'img' || k.name === 'video' || k.name === 'iframe') {
    const id = mk++;
    if (k.name === 'iframe') {
      if (getAttr(s, 'loading') === undefined) s = setAttr(s, 'loading', 'lazy');
      // embeds in the opening section wait until the page itself has loaded (they would otherwise compete with its first photos)
      const fsrc = getAttr(s, 'src');
      if (where === 'section' && curSection === sections[0] && fsrc && getAttr(s, 'data-src') === undefined) { s = setAttr(s, 'src', null); s = setAttr(s, 'data-mk-src', fsrc); stats.heldFrames = (stats.heldFrames || 0) + 1; }
      stats.iframes++; out += s; continue;
    }
    if (k.name === 'video') {
      const src = clean(getAttr(s, 'src') || ''); const poster = getAttr(s, 'poster');
      must(videoOut[src], 'video file ' + src);
      s = setAttr(s, 'src', videoOut[src]); if (poster) { s = setAttr(s, 'poster', null); s = setAttr(s, 'data-poster', posterOut(clean(poster))); }
      s = setAttr(s, 'preload', 'none'); stats.videos++; out += s; continue;
    }
    // img
    const p = plan.imgPlan[id]; const rawSrc = getAttr(s, 'data-src') || getAttr(s, 'src') || '';
    must(p && clean(rawSrc) === p.src, 'image plan mismatch at #' + id + ' ' + rawSrc);
    stats.imgs++;
    if (/\.svg$/.test(p.src)) { // vector logo: same file, tidied
      s = setAttr(s, 'src', 'assets/i/' + svgName(p.src)); out += s; continue;
    }
    must(!p.skip, 'no variants for ' + p.src);
    const a = imgAttrs(p);
    if (p.deferred) {
      s = setAttr(s, 'data-src', a.fb); s = setAttr(s, 'data-srcset', a.srcset); s = setAttr(s, 'data-sizes', a.sizes);
    } else {
      s = setAttr(s, 'src', a.fb); s = setAttr(s, 'srcset', a.srcset); s = setAttr(s, 'sizes', a.sizes);
      let eager = where === 'header';
      if (where === 'section' && curSection === 'home') { homeImgs++; if (homeImgs <= 3) eager = true; if (homeImgs === 1) { s = setAttr(s, 'fetchpriority', 'high'); lcp = [a.srcset, a.sizes]; } }
      if (!eager) { s = setAttr(s, 'loading', 'lazy'); s = setAttr(s, 'decoding', 'async'); stats.lazy++; }
    }
    // pin the box to the original photo's exact proportions (resized files round to whole pixels)
    must(getAttr(s, 'style') === undefined, 'img already has a style attribute');
    s = setAttr(s, 'style', `aspect-ratio:${p.nat[0]}/${p.nat[1]}`);
    out += s; continue;
  }
  out += s;
}
function svgName(src) { const h = sha(fs.readFileSync(path.join(LIVE, src))); if (!svgCanon[h]) svgCanon[h] = src; return path.basename(svgCanon[h]); }

// ---------------------------------------------------------------- loader script (first thing in <head> after charset)
const avifProbe = (await sharp({ create: { width: 1, height: 1, channels: 3, background: '#000' } }).avif({ quality: 30, effort: 0 }).toBuffer()).toString('base64');
let rt = fs.readFileSync(path.join(HERE, 'runtime.js'), 'utf8');
rt = rt.replace('__SECTIONS__', JSON.stringify(sections)).replace('__POINTS__', JSON.stringify(points)).replace('__CSS__', JSON.stringify(cssName))
  .replace('__AVIF__', avifProbe).replace('__TP_DELAY__', String(TP_DELAY)).replace(/__LCP__/g, JSON.stringify(lcp));
const { minify } = await import('terser').catch(() => ({ minify: null }));
if (minify) rt = (await minify(rt, { compress: { passes: 2 }, mangle: true, ecma: 5, format: { comments: false } })).code;
const anchor = '<!--MK-LOADER-->'; must(out.split(anchor).length === 2, 'loader anchor');
must(out.indexOf('name="viewport"') > -1 && out.indexOf('name="viewport"') < out.indexOf(anchor), 'loader must come after the viewport meta');
out = out.replace(anchor, '<script>' + rt + '</script>');

// ---------------------------------------------------------------- other files
fs.mkdirSync(path.join(OUT, 'assets/i'), { recursive: true });
for (const src of Object.values(svgCanon)) {
  const r = svgo(fs.readFileSync(path.join(LIVE, src), 'utf8'), { multipass: true, floatPrecision: 2 }); write('assets/i/' + path.basename(src), r.data);
}
for (const f of ['assets/images/favicon.png', 'assets/images/apple-touch-icon.png']) if (!fs.existsSync(path.join(OUT, f)) && fs.existsSync(path.join(LIVE, f))) write(f, fs.readFileSync(path.join(LIVE, f)));
// only one stylesheet version is kept
for (const f of fs.readdirSync(path.join(OUT, 'assets/c'))) if ('assets/c/' + f !== cssName) fs.rmSync(path.join(OUT, 'assets/c', f));
write('index.html', out);

// ---------------------------------------------------------------- report + sanity
const gz = (b) => zlib.gzipSync(Buffer.from(b), { level: 6 }).length;
must(!/fonts\.googleapis\.com/.test(out.replace(/data-mk-href="[^"]*"/g, '')), 'a Google Fonts request is still in the page');
must(!/cdn-cgi/.test(out), 'Cloudflare-only URL left in page');
must(!/assets\/images\/(?!favicon|apple-touch-icon|share)/.test(out), 'old image path left: ' + (out.match(/assets\/images\/(?!favicon|apple-touch-icon|share)[^"' )]*/) || [''])[0]);
const missing = [...out.matchAll(/assets\/(?:i|v|f|c)\/[A-Za-z0-9_.\-]+/g)].map((m) => m[0]).filter((f, i, a) => a.indexOf(f) === i && !fs.existsSync(path.join(OUT, f)));
must(missing.length === 0, 'referenced files missing: ' + missing.slice(0, 5).join(', '));
console.log(JSON.stringify(stats));
console.log(`index.html ${out.length} bytes (gzip ${gz(out)}) | was ${html.length} (gzip ${gz(html)})`);
console.log(`critical css ${critical.length} (gzip ${gz(critical)}) | ${cssName} ${full.length} (gzip ${gz(full)}) | loader ${rt.length} (gzip ${gz(rt)})`);
console.log('sections', sections.length, 'scroll points', Object.keys(points).length, 'slideshows', Object.keys(S).length);
