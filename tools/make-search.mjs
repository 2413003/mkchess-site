#!/usr/bin/env node
/*
  Makes the site's search: writes assets/js/search.js, the one file that finds things and draws them.

    node tools/make-search.mjs            write it
    node tools/make-search.mjs --check    say whether it is up to date (changes nothing)

  Run it after changing  src/search  or the words on a page that search reads, then run make-header-footer.mjs, which gives
  every page the new version. Dates and cancellations need nothing: search reads assets/js/sessions.js as people use it.

  What goes in
    src/search/pages.mjs    what can be found, and the other words people might type for it
    src/search/search.js    finding and drawing
    src/search/search.css   how what it draws looks
    the pages themselves    for things marked "read", the facts and the questions and answers on the page

  Everything search can say has to be on the site: a line in pages.mjs that is not on the page it leads to stops the tool.
*/
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import vm from 'node:vm';
import { minify } from 'terser';
import { ROOT } from './lib/paths.mjs';
import { PAGES, SAME, PLAIN } from '../src/search/pages.mjs';

const CHECK = process.argv.includes('--check');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const problems = [];
const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 8);   // as in make-header-footer.mjs

// Pictures for what isn't a session. The rest are in every page's icon sheet: icon-mk-membership and so on, and the footer's.
const ICONS = {
  careers: '<rect x="3.5" y="7.5" width="17" height="12.25" rx="2.25"/><path d="M8.75 7.5V6a1.75 1.75 0 0 1 1.75-1.75h3A1.75 1.75 0 0 1 15.25 6v1.5M3.5 12.75h17"/>',
  safety: '<path d="M12 3.5 5 6.1v5.65c0 4.2 2.9 7.3 7 8.75 4.1-1.45 7-4.55 7-8.75V6.1z"/><path d="m9 11.75 2.15 2.15L15.2 9.8"/>',
  people: '<circle cx="9" cy="8.25" r="3.25"/><path d="M3 19.5c.5-3.3 3-5.1 6-5.1s5.5 1.8 6 5.1"/><path d="M15.75 5.3a3 3 0 0 1 0 5.9M17.5 14.7c1.9.6 3.2 2.2 3.5 4.8"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11.25v4.75M12 8v.01"/>',
  mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="2.25"/><path d="m4.25 7.25 7.75 6 7.75-6"/>',
  lock: '<rect x="5.5" y="10.5" width="13" height="9.5" rx="2.25"/><path d="M8.25 10.5V8a3.75 3.75 0 0 1 7.5 0v2.5"/>',
};

// ---------- reading a page ----------
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', pound: '£' };
const text = (h) => h.replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/g, ' ').replace(/<\/?(p|li|div|h\d|br|section|summary|details)\b[^>]*>/g, ' ').replace(/<[^>]+>/g, '')
  .replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n)).replace(/&(\w+);/g, (m, n) => ENT[n] ?? m).replace(/\s+/g, ' ').trim();
const plain = (s) => s.toLowerCase().replace(/[’‘']/g, '').replace(/[^a-z0-9£.]+/g, ' ').replace(/\.( |$)/g, ' ').replace(/£ /g, '£').replace(/\s+/g, ' ').trim();
const home = read('index.html');
function own(url) {        // the page's own part, without the header and footer copies; or the section of the home page
  if (url.startsWith('#')) { const i = home.indexOf('<section id="' + url.slice(1) + '-section"'); if (i < 0) { problems.push('the home page has no section ' + url); return ''; } return home.slice(i, home.indexOf('</section>', i)); }
  const h = read(url + 'index.html');
  return h.slice(h.indexOf('<!-- /mk:header -->'), h.indexOf('<!-- mk:footer'));
}
const sentences = (s) => s.split(/(?<=[.!?])\s+(?=[A-Z0-9£])/);
function facts(url) {      // [answer, question] for each thing the page says
  const h = own(url), out = [], seen = new Set();
  const add = (a, q) => { const k = a + '|' + q; if (a && !seen.has(k)) { seen.add(k); out.push(q ? [a, q] : [a]); } };
  for (const m of h.matchAll(/<p class="mkp-lede">([\s\S]*?)<\/p>/g)) for (const s of sentences(text(m[1]))) add(s, '');
  for (const m of h.matchAll(/<h3>([\s\S]*?)<\/h3>((?:<p>[\s\S]*?<\/p>)+)/g)) for (const p of m[2].matchAll(/<p>([\s\S]*?)<\/p>/g)) for (const s of sentences(text(p[1]))) add(s, text(m[1]));
  for (const m of h.matchAll(/<summary>([\s\S]*?)<\/summary>\s*<p>([\s\S]*?)<\/p>/g)) add(text(m[2]), text(m[1]));
  if (/class="mkj-facts"/.test(h)) {   // a job's page
    for (const m of h.match(/<ul class="mkj-facts">([\s\S]*?)<\/ul>/)[1].matchAll(/<li>([\s\S]*?)<\/li>/g)) add(text(m[1]), '');
    for (const m of h.matchAll(/<h2>([^<]*)<\/h2>\s*<ul class="mkj-list">([\s\S]*?)<\/ul>/g)) for (const li of m[2].matchAll(/<li>([\s\S]*?)<\/li>/g)) add(text(li[1]), text(m[1]));
  }
  if (!out.length) problems.push(url + ': found nothing to read on the page');
  return out;
}

// ---------- the sessions, from the one schedule ----------
const sandbox = { window: {}, localStorage: { getItem: () => null } }; vm.runInNewContext(read('assets/js/sessions.js'), sandbox);
const { SESSIONS } = sandbox.window.MKC;

// ---------- what goes in the file ----------
const pages = [];
for (const p of PAGES) {
  const s = p.session && SESSIONS[p.session];
  if (p.session && !s) { problems.push('sessions.js has no session called ' + p.session); continue; }
  const said = p.says || [], where = p.url.startsWith('http') || p.url.startsWith('mailto:') ? p.on || '' : p.url;
  const on = where ? plain(text(own(where))) : '';
  let faq = '';
  if (p.faq && said.length) {
    try { const r = await fetch('https://2413003.github.io/' + p.faq + '/', { signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error(r.status); faq = plain(text(await r.text())); } catch (e) { faq = null; }
  }
  for (const f of said) {
    const a = Array.isArray(f) ? f[1] : f; if (on.includes(plain(a)) || (faq && faq.includes(plain(a)))) continue;
    if (faq === null) console.warn(`(could not reach the questions at ${p.faq}, so did not check: "${a}")`); else problems.push(`${p.url}: the page doesn't say "${a}"`);
  }
  for (const n of p.line?.match(/£?\d+\.\d+/g) || []) if (!on.replace(/£ /g, '£').includes(n)) problems.push(`${p.url}: the page doesn't mention ${n}`);
  if (p.session && !fs.existsSync(path.join(ROOT, 'assets/images/search', p.url.replace(/\/$/, '') + '.webp'))) problems.push('no picture: assets/images/search/' + p.url.replace(/\/$/, '') + '.webp');
  if (p.icon && !ICONS[p.icon] && !home.includes(`<symbol id="${p.icon.startsWith('icon-') ? p.icon : 'icon-mk-' + p.icon}"`)) problems.push('no icon called ' + p.icon);
  const f = [...(p.read ? facts(p.url) : []), ...said.map((x) => (Array.isArray(x) ? [x[1], x[0], x[2], x[3]].filter((y, i, a) => y || a.slice(i).some(Boolean)) : [x]))];
  const o = { u: p.url, t: p.title || `${s.title} · ${s.place.replace(/ Tavern$/, '')}`, k: p.words.replace(/\s+/g, ' ').trim() };
  if (s) o.s = p.session; else { o.l = p.line; o.i = p.icon; }
  if (f.length) o.f = f;
  pages.push(o);
}
if (problems.length) { console.error('make-search:\n  ' + [...new Set(problems)].join('\n  ')); process.exit(1); }

const used = new Set(PAGES.map((p) => p.icon));
const data = { pages, same: SAME, plain: PLAIN, icons: Object.fromEntries(Object.entries(ICONS).filter(([k]) => used.has(k))) };
const css = read('src/search/search.css').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').replace(/\s*([{};,>])\s*/g, '$1').replace(/: /g, ':').replace(/;}/g, '}').trim();
const src = read('src/search/search.js').replace('__DATA__', () => JSON.stringify(data)).replace('__CSS__', () => JSON.stringify(css));
const js = '/* Written by tools/make-search.mjs from src/search. Do not edit this file. */\n' + (await minify(src, { compress: { passes: 2 }, mangle: true, format: { ascii_only: false } })).code + '\n';

const want = [['assets/js/search.js', js], ['index.html', home.replace(/(src="assets\/js\/search\.js)(\?v=[0-9a-f]{8})?(?=")/g, (m, a) => a + '?v=' + hash(js))]];
if (!/src="assets\/js\/search\.js/.test(home)) { console.error('make-search: the home page has no link to assets/js/search.js'); process.exit(1); }
const changed = want.filter(([f, t]) => !fs.existsSync(path.join(ROOT, f)) || read(f) !== t);
const sum = `${pages.length} things to find, ${pages.reduce((n, p) => n + (p.f || []).length, 0)} facts, ${(js.length / 1024).toFixed(1)} KB`;
if (CHECK) {
  if (changed.length) { console.error('Out of date: ' + changed.map(([f]) => f).join(', ') + '\nRun  node tools/make-search.mjs  and then  node tools/make-header-footer.mjs, and publish what they change.'); process.exit(1); }
  console.log('Search is up to date (' + sum + ').');
} else {
  for (const [f, t] of changed) fs.writeFileSync(path.join(ROOT, f), t);
  console.log(changed.length ? 'Wrote ' + changed.map(([f]) => f).join(', ') + ' (' + sum + '). Now run make-header-footer.mjs.' : 'Nothing to change (' + sum + ').');
}
