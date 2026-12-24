// Step 1 — capture the source site: its page and every image/video it references, untouched.
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { LIVE, SITE, needsSource } from './lib/paths.mjs';
needsSource('1-capture.mjs');

const curl = (url, out) => execFileSync('curl', ['-sS', '--fail', '-m', '300', '--retry', '3', '-o', out, url], { stdio: ['ignore', 'pipe', 'pipe'] });
fs.mkdirSync(LIVE, { recursive: true });
const tmp = path.join(LIVE, 'index.html.tmp');
curl(SITE, tmp);
const html = fs.readFileSync(tmp, 'utf8');
if (!/<section id="home-section"/.test(html) || html.length < 100000) throw new Error('That does not look like the MK Chess page - nothing was changed.');
if (/\bmkFast\b/.test(html)) { fs.rmSync(tmp, { force: true }); throw new Error('That address already serves the fast page from this repo - there is nothing to copy.'); }
const prev = fs.existsSync(path.join(LIVE, 'index.html')) ? fs.readFileSync(path.join(LIVE, 'index.html'), 'utf8') : '';
// Cloudflare re-scrambles protected e-mail addresses on every request; ignore that when deciding whether the page changed
const norm = (s) => s.replace(/data-cfemail="[0-9a-f]+"/g, 'data-cfemail=""').replace(/email-protection#[0-9a-f]+/g, 'email-protection#');
const changed = norm(prev) !== norm(html);
fs.renameSync(tmp, path.join(LIVE, 'index.html'));

const refs = new Set();
for (const m of html.matchAll(/assets(?:\\?\/)[A-Za-z0-9_.\\\/-]+\.(?:jpe?g|png|svg|gif|webp|mp4|webm)(\?v=[0-9a-f]+)?/g)) refs.add(m[0].replace(/\\\//g, '/'));
let fetched = 0, kept = 0;
for (const ref of [...refs].sort()) {
  const rel = ref.replace(/\?.*$/, ''); const out = path.join(LIVE, rel);
  // the page stamps a version on every asset URL; a file is only fetched again when that stamp changes
  const stamp = out + '.v'; const v = (ref.match(/\?v=([0-9a-f]+)/) || [, ''])[1];
  if (fs.existsSync(out) && fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8') === v) { kept++; continue; }
  fs.mkdirSync(path.dirname(out), { recursive: true });
  try { curl(SITE + ref, out + '.tmp'); } catch (e) { console.log('  could not fetch', ref, '(skipped: it is missing on the source site too)'); fs.rmSync(out + '.tmp', { force: true }); continue; }
  const head = fs.readFileSync(out + '.tmp').subarray(0, 64).toString('latin1');
  if (/<!DOCTYPE|<html/i.test(head) && !/\.svg$/.test(rel)) { fs.rmSync(out + '.tmp'); console.log('  not a media file:', ref, '(skipped)'); continue; }
  fs.renameSync(out + '.tmp', out); fs.writeFileSync(stamp, v); fetched++;
}
// the address-unscrambling helper the source site relies on (used only when comparing against the capture)
const cf = (html.match(/\/cdn-cgi\/scripts\/[^"']+email-decode\.min\.js/) || [])[0];
if (cf) { const out = path.join(LIVE, cf); fs.mkdirSync(path.dirname(out), { recursive: true }); try { curl(SITE + cf.slice(1), out); } catch (e) { /* optional */ } }
console.log(`captured ${SITE}: page ${changed ? 'CHANGED' : 'unchanged'}, ${refs.size} media files (${fetched} fetched, ${kept} already here)`);
fs.writeFileSync(path.join(LIVE, '..', 'capture.json'), JSON.stringify({ site: SITE, at: new Date().toISOString(), changed, files: refs.size }));
