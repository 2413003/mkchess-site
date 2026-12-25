#!/usr/bin/env node
/*
  One header and one footer for the whole site.

  The home page (index.html) holds the site's header and footer: the menu button, logo and calendar
  button at the top, the menu that slides in, and the footer with its links. Every other page shows
  a copy of them. This tool makes the copies, so the pages can never drift apart:

    node tools/make-header-footer.mjs            rewrite the copies
    node tools/make-header-footer.mjs --check    say whether the copies still match the home page (changes nothing)

  Run it after any change to the home page's header, footer or menu, and publish what it changes.
  It needs Chrome (CHROME_PATH=/usr/bin/google-chrome, as for the other tools here).

  What it writes
    assets/css/header-footer.css   the home page's style rules that shape its header and footer, and no others
    in each page of PAGES          the blocks between the  mk:header  and  mk:footer  comments, and the "?v=…" on the
                                   page's links to header-footer.css and header-footer.js (it changes when either file does)

  How the copy is kept exact
    - The markup is the home page's own, with only the addresses changed so they work from another folder.
    - The style rules are the home page's own, word for word, picked by asking Chrome which rules can touch
      the header or footer. They are kept in their original order and each is fenced in with ".mkhf" so
      that it cannot touch anything else on a page.
    - Most of their sizes are in "rem", multiples of the page's base text size, so the copies' pages are
      given the home page's base size (html { font-size }, 8 to 13px depending on the screen). Those pages'
      own styles must therefore use px, never rem. (An earlier version turned each rem into a calculation
      instead; Firefox rounds the two differently, by a few hundredths of a pixel.)
    - The copies sit inside the same three boxes as on the home page (.site-wrapper > .site-main > .inner),
      and the tool checks that every rule of the home page picks out the same parts in both places.

  The menu's behaviour on those pages is in assets/js/header-footer.js (the home page has its own script).
  Run this tool after changing that file too, so that the pages ask for the new copy.
*/
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import postcss from 'postcss';
import selParser from 'postcss-selector-parser';
import { launch } from './lib/browser.mjs';
import { ROOT } from './lib/paths.mjs';

const CHECK = process.argv.includes('--check');
const SCOPE = 'mkhf';
const CSS_OUT = 'assets/css/header-footer.css';
const JS_FILE = 'assets/js/header-footer.js';
// Each page that carries a copy, and how to get from it to the top of the site.
// 404.html is shown at any address, so it sets <base href="/"> and its links are written from the top.
export const PAGES = [
  ['bletchley/index.html', '../'], ['unity-place/index.html', '../'], ['national-badminton-centre/index.html', '../'],
  ['lion-and-sun/index.html', '../'], ['willen-lake/index.html', '../'], ['schools/index.html', '../'],
  ['privacy/index.html', '../'], ['careers/session-leader/index.html', '../../'], ['404.html', ''],
];

const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const fail = (msg) => { console.error('make-header-footer: ' + msg); process.exit(1); };
function between(s, open, close) {
  const i = s.indexOf(open); if (i < 0) fail('the home page has no ' + open);
  const j = s.indexOf(close, i); if (j < 0) fail('the home page has no ' + close + ' after ' + open);
  return s.slice(i, j + close.length);
}

// ---------------------------------------------------------------------------------------------
// 1. The home page's header, footer and the icons they use
// ---------------------------------------------------------------------------------------------
const home = read('index.html');
const header = between(home, '<header id="header">', '</header>');
// The footer carries two snippets of the home page's own code (a script and a style block). Their
// boxes stay, empty, so everything keeps its place; the styles are picked up below with the rest.
const footer = between(home, '<footer id="footer">', '</footer>')
  .replace(/<script\b[\s\S]*?<\/script>/g, '').replace(/<style\b[\s\S]*?<\/style>/g, '');

const spriteOpen = /<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" version="1\.1"[^>]*display="none"[^>]*>/.exec(home);
if (!spriteOpen) fail('cannot find the icon sheet at the top of the home page');
const spriteBody = home.slice(spriteOpen.index + spriteOpen[0].length, home.indexOf('</svg>', spriteOpen.index));
const usedIcons = [...new Set([...(header + footer).matchAll(/xlink:href="#(icon-[0-9a-z-]+)"/g)].map((m) => m[1]))];
const symbols = [...spriteBody.matchAll(/<symbol id="(icon-[0-9a-z-]+)"[\s\S]*?<\/symbol>/g)];
for (const id of usedIcons) if (!symbols.some((m) => m[1] === id)) fail('icon ' + id + ' is used but not drawn in the icon sheet');
const sprite = spriteOpen[0] + symbols.filter((m) => usedIcons.includes(m[1])).map((m) => m[0]).join('') + '</svg>';

// Addresses: "#membership" is a section of the home page, "assets/…" and "privacy/" are files of the site.
function fixUrl(v, prefix) {
  if (v === '#' || v === '') return v;                                   // the menu buttons: handled by script
  if (/^([a-z][a-z0-9+.-]*:|\/)/i.test(v)) return v;                     // https:, mailto:, /already-from-the-top
  return prefix + v;
}
function relink(html, prefix) {
  return html
    .replace(/(?<![:\w-])(href|src)="([^"]*)"/g, (m, a, v) => `${a}="${fixUrl(v, prefix)}"`)   // not xlink:href (icons)
    .replace(/(?<![:\w-])srcset="([^"]*)"/g, (m, v) => 'srcset="' + v.split(',').map((part) => {
      const t = part.trim().split(/\s+/); t[0] = fixUrl(t[0], prefix); return t.join(' ');
    }).join(', ') + '"');
}
const NOTE = 'a copy of the home page\'s, written by tools/make-header-footer.mjs: change the home page and run the tool, not this';
const wrap = (cls, inner) => `<div class="site-wrapper ${SCOPE} ${SCOPE}-${cls}"><div class="site-main"><div class="inner">${inner}</div></div></div>`;
const headerBlock = (prefix) => `<!-- mk:header · ${NOTE} -->\n${sprite}\n${wrap('top', relink(header, prefix))}\n<!-- /mk:header -->`;
const footerBlock = (prefix) => `<!-- mk:footer · ${NOTE} -->\n${wrap('foot', relink(footer, prefix))}\n<!-- /mk:footer -->`;
const RE_HEADER = /<!-- mk:header\b[\s\S]*?<!-- \/mk:header -->/;
const RE_FOOTER = /<!-- mk:footer\b[\s\S]*?<!-- \/mk:footer -->/;

// ---------------------------------------------------------------------------------------------
// 2. The home page's style rules, in order
// ---------------------------------------------------------------------------------------------
const cssFile = (/assets\/c\/site\.[0-9a-f]+\.css/.exec(home) || fail('cannot find the home page\'s stylesheet'))[0];
const sources = [{ name: cssFile, css: read(cssFile) }];
{ // every <style> in the page, in order. #mk-c repeats rules of the stylesheet (it is the fast-start subset).
  const re = /<style([^>]*)>([\s\S]*?)<\/style>/g; let m, n = 0;
  while ((m = re.exec(home))) { n++; if (/id="mk-c"/.test(m[1])) continue; sources.push({ name: 'style ' + n, css: m[2] }); }
}
const DYNAMIC = new Set([':hover', ':focus', ':active', ':focus-visible', ':focus-within', ':visited', ':target']);
const STATES = new Set(['is-open', 'is-away']);   // classes that script adds later (the open menu, and how it leaves): like :hover, they say when, not which element
const isPseudoEl = (v) => v.startsWith('::') || [':before', ':after', ':first-letter', ':first-line'].includes(v);
function matchable(sel) {              // the selector with :hover, ::before and the like taken off, to ask "which element is this about?"
  const out = selParser((root) => {
    root.walkPseudos((p) => { const v = p.value.toLowerCase(); if (isPseudoEl(v) || DYNAMIC.has(v)) p.remove(); });
    root.walkClasses((c) => { if (STATES.has(c.value)) c.remove(); });
  }).processSync(sel).trim();
  return out === '' || /^[>+~]/.test(out) || /[>+~]\s*$/.test(out) ? out.replace(/^\s*$/, '*').replace(/([>+~])\s*$/, '$1 *') : out;
}
const rules = [];        // { src, media: [..], selectors: [..], decls: [{prop, value, important}] }
const fontFaces = [];    // text of each @font-face
const keyframes = new Map();
for (const src of sources) {
  let root; try { root = postcss.parse(src.css); } catch (e) { fail('cannot read the styles in ' + src.name + ': ' + e.message); }
  (function walk(nodes, media) {
    for (const n of nodes) {
      if (n.type === 'rule') {
        const decls = n.nodes.filter((d) => d.type === 'decl').map((d) => ({ prop: d.prop, value: d.value, important: !!d.important }));
        if (decls.length) rules.push({ src: src.name, media, selectors: n.selectors, decls });
      } else if (n.type === 'atrule') {
        const name = n.name.toLowerCase();
        if (name === 'media' || name === 'supports') walk(n.nodes || [], media.concat('@' + name + ' ' + n.params.replace(/\s+/g, ' ').trim()));
        else if (name === 'font-face') fontFaces.push(n.nodes.map((d) => d.prop + ':' + d.value).join(';'));
        else if (/keyframes$/.test(name)) keyframes.set(n.params.trim(), n.toString());
      }
    }
  })(root.nodes, []);
}
for (const r of rules) r.match = r.selectors.map((s) => { try { return matchable(s); } catch (e) { return null; } });

// ---------------------------------------------------------------------------------------------
// 3. Ask Chrome which rules touch the header and footer, on the home page and in a copy
// ---------------------------------------------------------------------------------------------
const uniq = [...new Set(rules.flatMap((r) => r.match).filter(Boolean))];
const browser = await launch();
const page = await (await browser.newContext()).newPage();
await page.setContent('<!doctype html><title>x</title>');
const asked = await page.evaluate(({ homeHtml, sels, pageHtml }) => {
  const parse = (h) => new DOMParser().parseFromString(h, 'text/html');
  // name every part of the header and footer once, so the same part can be recognised in every version
  const base = parse(homeHtml);
  let k = 0; for (const id of ['header', 'footer']) { const r = base.getElementById(id); r.setAttribute('data-k', id); for (const e of r.querySelectorAll('*')) e.setAttribute('data-k', e.id || 'n' + (++k)); }
  for (const e of base.querySelectorAll('#footer script, #footer style')) e.remove();   // as in the copies
  const hd = base.getElementById('header').outerHTML, ft = base.getElementById('footer').outerHTML;
  const copy = parse(pageHtml.replace('{HEADER}', hd).replace('{FOOTER}', ft));
  const states = { both: () => 0, desktop: (d) => d.querySelectorAll('[data-visibility="mobile"]').forEach((e) => e.remove()), phone: (d) => d.querySelectorAll('[data-visibility="desktop"]').forEach((e) => e.remove()) };
  const frames = (d) => { // the three boxes around the header (and, in a copy, around the footer too)
    const out = []; for (const id of ['header', 'footer']) { const el = d.getElementById(id); const I = el.parentElement, M = I.parentElement, W = M.parentElement; out.push([W, 'W'], [M, 'M'], [I, 'I']); } return out; };
  const res = {};
  for (const [state, strip] of Object.entries(states)) {
    const H = base.cloneNode(true), C = copy.cloneNode(true); strip(H); strip(C);
    const parts = (d) => [...d.querySelectorAll('#header, #header *, #footer, #footer *')].map((e) => [e, e.getAttribute('data-k')]);
    const hp = parts(H), cp = parts(C), hf = frames(H), cf = frames(C);
    for (const sel of sels) {
      const r = res[sel] || (res[sel] = { parts: 0, frames: '', differs: [], err: null });
      try {
        const a = hp.filter(([e]) => e.matches(sel)).map(([, key]) => key), b = cp.filter(([e]) => e.matches(sel)).map(([, key]) => key);
        r.parts += a.length;
        if (a.join() !== b.join()) r.differs.push(state + ': parts home[' + a.slice(0, 4) + '] copy[' + b.slice(0, 4) + ']');
        const fa = [...new Set(hf.filter(([e]) => e.matches(sel)).map(([, key]) => key))].join(''), fbAll = cf.filter(([e]) => e.matches(sel)).map(([, key]) => key);
        const fb = [...new Set(fbAll)].join('');
        if (fa !== fb || fbAll.length !== fa.length * 2) r.differs.push(state + ': boxes home[' + fa + '] copy[' + fbAll.join('') + ']');
        for (const ch of fa) if (!r.frames.includes(ch)) r.frames += ch;
      } catch (e) { r.err = String(e).slice(0, 80); }
    }
  }
  return res;
}, {
  homeHtml: home, sels: uniq,
  pageHtml: `<!doctype html><html lang="en-GB"><head><title>x</title></head><body class="mkp"><a class="mkp-skip" href="#main">Skip</a>`
    + `<div class="site-wrapper ${SCOPE} ${SCOPE}-top"><div class="site-main"><div class="inner">{HEADER}</div></div></div><main id="main" class="mkp-wrap"><p>x</p></main>`
    + `<div class="site-wrapper ${SCOPE} ${SCOPE}-foot"><div class="site-main"><div class="inner">{FOOTER}</div></div></div></body></html>`,
});

// ---------------------------------------------------------------------------------------------
// 4. Build the stylesheet
// ---------------------------------------------------------------------------------------------
const declText = (d) => d.map((x) => `${x.prop}:${x.value.replace(/url\((['"]?)assets\//g, 'url($1../')}${x.important ? '!important' : ''}`).join(';');
function fence(sel, where) {     // where: 'in' = a part inside the copy, 'box' = the outer box itself
  if (where === 'in') return '.' + SCOPE + ' ' + sel;
  return selParser((root) => {
    const s = root.first; if (root.length !== 1 || s.some((n) => n.type === 'combinator')) throw new Error('cannot fence ' + sel);
    const cls = selParser.className({ value: SCOPE }); const pe = s.nodes.find((n) => n.type === 'pseudo' && isPseudoEl(n.value.toLowerCase()));
    if (pe) s.insertBefore(pe, cls); else s.append(cls);
  }).processSync(sel);
}
const problems = [];
let kept = [];
for (const r of rules) {
  const sels = [];
  r.selectors.forEach((s, i) => {
    const a = asked[r.match[i]];
    if (!r.match[i] || !a || a.err) { problems.push('cannot test the selector ' + s + ' (' + r.src + ')'); return; }
    if (a.differs.length) problems.push('"' + s + '" (' + r.src + ') picks out different parts on the home page and in a copy: ' + a.differs[0]);
    if (a.parts || /[MI]/.test(a.frames)) sels.push(fence(s, 'in'));
    if (a.frames.includes('W')) sels.push(fence(s, 'box'));
  });
  if (sels.length) kept.push({ media: r.media.join(' '), sel: sels.join(','), decl: declText(r.decls), src: r.src, raw: r });
}
if (problems.length) fail('the home page has style rules this tool cannot carry over safely:\n  ' + [...new Set(problems)].slice(0, 12).join('\n  '));

// The home page hides the header version it is not using (the desktop one up to 736px wide, the phone one from 737px)
// in a style block of its own in <head>, until its script has taken that version out of the page. The copies get the
// same from the rule written further down, which goes by data-visibility and so covers their menus too; the home
// page's own rule is therefore left out of their stylesheet. If the home page's rule changes, look at this again.
const isHeaderSwitch = (k) => /^@media \((max-width: ?736px|min-width: ?737px)\)$/.test(k.media) && /^\.mkhf (#desktop|#mobile|\[id="desktop"\]|\[id="mobile"\])(,\.mkhf (#desktop|#mobile|\[id="desktop"\]|\[id="mobile"\]))*$/.test(k.sel) && /^display:\s*none\s*!important$/.test(k.decl);
const switches = kept.filter(isHeaderSwitch).length;
if (!switches) fail('the home page no longer hides its unused header at 736/737px. Check how it now chooses between them and update this tool.');
kept = kept.filter((k) => !isHeaderSwitch(k));
// A rule repeated word for word later on wins from there anyway: keep only its last appearance.
const last = new Map(); kept.forEach((k, i) => last.set(k.media + '|' + k.sel + '|' + k.decl, i));
kept = kept.filter((k, i) => last.get(k.media + '|' + k.sel + '|' + k.decl) === i);

// What the header and footer inherit from the home page's <html> and <body>, given to the outer box of each copy.
const INHERITED = new Set(['color', 'font-family', 'font-style', 'font-weight', 'font-variant', 'letter-spacing', 'line-height', 'text-align', 'text-indent', 'text-transform', 'white-space', 'word-spacing', 'word-wrap', 'overflow-wrap', 'word-break', 'direction', '-webkit-text-size-adjust', 'text-size-adjust', 'cursor']);
const body = new Map(), rootVars = new Map(), baseSize = [];
for (const r of rules) {
  r.selectors.forEach((s) => {
    const t = s.trim();
    for (const d of r.decls) {
      if (t === 'body' && !r.media.length && INHERITED.has(d.prop) && !(body.get(d.prop)?.important && !d.important)) body.set(d.prop, d);
      if (t === 'body' && r.media.length && INHERITED.has(d.prop)) problems.push('body changes ' + d.prop + ' at some widths');
      if (t === ':root' && d.prop.startsWith('--') && !r.media.length && r.src === cssFile) rootVars.set(d.prop, d.value);
      if (t === 'html' && d.prop === 'font-size') baseSize.push([r.media.join(' '), d.value]);
    }
  });
}
if (problems.length) fail(problems.join('\n  '));
// the base text size: the last plain  html { font-size }  wins (an earlier one is part of the reset), then one per screen width
const plainSize = baseSize.filter(([m, v]) => m === '' && !/%$/.test(v)).pop();
if (!plainSize) fail('cannot find the home page\'s base text size (html { font-size })');
const sizeByWidth = baseSize.filter(([m]) => m !== '');
const used = (name) => kept.some((k) => k.decl.includes('var(' + name)) || [...rootVars.values()].some((v) => v.includes('var(' + name));
const context = [...[...rootVars].filter(([n]) => used(n)).map(([n, v]) => `${n}:${v}`),
  'font-size:1rem', ...[...body.values()].map((d) => `${d.prop}:${d.value}`),
  // the other pages set these on their own <body>; the home page leaves them alone
  'font-style:normal', 'font-weight:400', 'font-variant:normal', 'font-stretch:normal', 'letter-spacing:normal', 'text-transform:none', 'white-space:normal',
  '-webkit-font-smoothing:auto', '-moz-osx-font-smoothing:auto', 'text-size-adjust:none'];
const seen = new Set(); const ctx = context.filter((c) => { const p = c.slice(0, c.indexOf(':')); if (seen.has(p)) return false; seen.add(p); return true; });
// (declarations from the home page's <body> come first in "context", so they win over the neutral values listed after them)

const fontCss = fontFaces.map((f) => '@font-face{' + f.replace(/url\((['"]?)assets\//g, 'url($1../') + '}').join('\n');
const frames = [...new Set(kept.flatMap((k) => [...k.decl.matchAll(/animation(?:-name)?:\s*([\w-]+)/g)].map((m) => m[1])))].filter((n) => keyframes.has(n)).map((n) => keyframes.get(n));

const out = [];
out.push(`/* The site's header and footer on every page except the home page.
   Written by tools/make-header-footer.mjs from the home page's own rules. Do not edit: change the home page, then run the tool.
   .${SCOPE} is the box around each copy. */`);
out.push(fontCss);
out.push(`/* the pages' own rules for pictures must not reach in here */\n.${SCOPE} img{display:inline;max-width:none}`);
out.push(`/* the home page's base text size: its header and footer are measured in multiples of it ("rem").
   Because of this, the page's own styles must use px, never rem. */\nhtml{font-size:${plainSize[1]}}`);
for (const [media, size] of sizeByWidth) out.push(`${media}{html{font-size:${size}}}`);
out.push(`/* what else the home page's <html> and <body> give its header and footer */\n.site-wrapper.${SCOPE}{${ctx.join(';')}}`);
out.push('/* the home page\'s rules */');
{ let cur = null, buf = [];
  const flush = () => { if (!buf.length) return; out.push(cur ? `${cur}{\n${buf.join('\n')}\n}` : buf.join('\n')); buf = []; };
  for (const k of kept) { if (k.media !== cur) { flush(); cur = k.media; } buf.push(`${k.sel}{${k.decl}}`); }
  flush(); }
if (frames.length) out.push(frames.join('\n'));
out.push(`/* only in the copies */
.site-wrapper.${SCOPE}{min-height:0}                      /* on the home page this box holds the whole page and fills the screen */
.site-wrapper.${SCOPE}-foot{z-index:100;background:#fff}  /* the menu slides in from here and must cover the page */
/* ...and so this box must not clip. The open menu is a fixed box that covers the screen. Safari can cut such a box off at
   the edge of a box around it that clips and has a z-index (webkit.org/b/160953): the menu then opens out of sight, down
   where the footer is, and the menu button seems dead. On the home page the same box holds the whole page, so nothing is cut. */
.site-wrapper.${SCOPE}-foot{overflow:visible}
@media (max-width:736px){.${SCOPE} [data-visibility="desktop"]{display:none!important}}
@media (min-width:737px){.${SCOPE} [data-visibility="mobile"]{display:none!important}}`);
const css = out.filter(Boolean).join('\n') + '\n';

// Check it: no box around the menu may clip. The browsers these tools can run all show the menu either way, so no menu test can catch this.
await page.setContent(`<!doctype html><html lang="en-GB"><head><title>x</title><style>${css}</style></head><body class="mkp">${wrap('top', header)}<main id="main"><p>x</p></main>${wrap('foot', footer)}</body></html>`);
const clipping = await page.evaluate(() => ['sidebar', 'sidebar2'].flatMap((id) => {
  const found = [];
  for (let e = document.getElementById(id).parentElement; e; e = e.parentElement) {
    const s = getComputedStyle(e);
    if (s.overflowX !== 'visible' || s.overflowY !== 'visible' || s.clipPath !== 'none' || s.contain !== 'none') found.push(`<${e.tagName.toLowerCase()} class="${e.className}">`);
  }
  return found;
}));
await browser.close();
if (clipping.length) fail('a box around the menu clips its contents, so Safari may hide the open menu on every page but the home page (see "only in the copies" in this file): ' + [...new Set(clipping)].join(', '));

// ---------------------------------------------------------------------------------------------
// 5. Write, or check
// ---------------------------------------------------------------------------------------------
// Each page asks for the stylesheet and the script under a name that changes whenever either of them does
// (…header-footer.css?v=1a2b3c4d), so a browser can never pair a new page, or a new one of the two, with an old copy of the other.
const version = crypto.createHash('sha1').update(css).update(read(JS_FILE)).digest('hex').slice(0, 8);
const stamp = (html) => html.replace(/(assets\/css\/header-footer\.css|assets\/js\/header-footer\.js)(\?v=[0-9a-f]+)?(?=")/g, (m, f) => f + '?v=' + version);
const changes = [];
const put = (file, text) => { const f = path.join(ROOT, file); const old = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null; if (old === text) return; changes.push(file); if (!CHECK) fs.writeFileSync(f, text); };
put(CSS_OUT, css);
for (const [file, prefix] of PAGES) {
  const html = read(file);
  if (!RE_HEADER.test(html) || !RE_FOOTER.test(html)) fail(file + ' has no mk:header / mk:footer comments to fill. Add "<!-- mk:header --><!-- /mk:header -->" after <body> and "<!-- mk:footer --><!-- /mk:footer -->" before </body>.');
  const next = html.replace(RE_HEADER, () => headerBlock(prefix)).replace(RE_FOOTER, () => footerBlock(prefix));
  const own = next.replace(RE_HEADER, '').replace(RE_FOOTER, '');
  const clash = [...new Set([...(header + footer).matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]))].filter((id) => new RegExp('\\bid="' + id + '"').test(own));
  if (clash.length) fail(file + ' uses an id that the header or footer also uses: ' + clash.join(', '));
  for (const need of [CSS_OUT, JS_FILE]) if (!own.includes(need + '"') && !own.includes(need + '?v=')) fail(file + ' does not load ' + need);
  put(file, stamp(next));
}
const summary = `${kept.length} rules, ${(css.length / 1024).toFixed(1)} KB, ${usedIcons.length} icons, ${PAGES.length} pages`;
if (CHECK) {
  if (changes.length) { console.error('Out of date: ' + changes.join(', ') + '\nRun  node tools/make-header-footer.mjs  and publish what it changes.'); process.exit(1); }
  console.log('The header and footer on every page match the home page (' + summary + ').');
} else console.log(changes.length ? 'Rewrote ' + changes.join(', ') + ' (' + summary + ').' : 'Nothing to change (' + summary + ').');
