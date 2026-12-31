// Check — behaviour: loading, deep links, navigation, slideshows, video, fallbacks, menus (side by side with the capture where it applies).
// usage: node 7-behaviour.mjs      exit code 1 if a check fails
import { launch, ctxFor } from './lib/browser.mjs'; import { serve } from './lib/serve.mjs'; import { LIVE, ROOT } from './lib/paths.mjs';
import fs from 'node:fs'; import path from 'node:path';
if (!fs.existsSync(path.join(LIVE, 'index.html'))) { console.error('This check compares the page with a saved copy of the old Carrd site (tools/.cache/live), which is not kept in the repo. See tools/README.md.'); process.exit(1); }
const refSrv = await serve(LIVE), newSrv = await serve(ROOT); const REF = refSrv.url, CAND = newSrv.url;
const BLOCK3P = /maps\.google|google\.com\/maps|maps\.googleapis|github\.io|typeform/;
const results = []; const ok = (name, pass, info = '') => { results.push({ name, pass }); console.log((pass ? 'PASS ' : 'FAIL ') + name + (info ? '  — ' + info : '')); };
const browser = await launch();
async function page(base, w = 390, h = 844, opts = {}) {
  const ctx = await ctxFor(browser, w, h, opts); const p = await ctx.newPage();
  p._errors = []; p.on('pageerror', (e) => p._errors.push(e.message));
  p._reqs = []; p.on('request', (r) => p._reqs.push(r.url()));
  await p.route((u) => BLOCK3P.test(u.href), (r) => r.abort());
  return p;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 1. home loads clean; only what the first screen needs is fetched
{
  const p = await page(CAND); await p.route(/klaviyo|googletagmanager/, (r) => r.abort());
  await p.goto(CAND, { waitUntil: 'load' }); await sleep(1500);
  const local = p._reqs.filter((u) => u.startsWith(CAND) && !/search\.js|images\/search\//.test(u));   // search comes once the page is in
  ok('home: no JS errors', p._errors.length === 0, p._errors.join(' | '));
  ok('home: no video downloaded', !local.some((u) => /\.mp4/.test(u)));
  ok('home: no Google Fonts request from the page', !p._reqs.some((u) => /fonts\.googleapis\.com|fonts\.gstatic\.com/.test(u)));
  ok('home: under 16 requests to the site', local.length < 16, local.length + ' requests');
  const st = await p.evaluate(() => ({ active: document.querySelector('section.active')?.id, shown: [...document.querySelectorAll('.site-main>.inner>section')].filter((s) => getComputedStyle(s).display !== 'none').map((s) => s.id), bootStyle: [...document.head.querySelectorAll('style')].some((s) => /section:not\(#/.test(s.textContent)), font: document.fonts.check('800 16px Sora'), desktopOnly: document.querySelectorAll('[data-visibility="desktop"]').length, avif: mkFast.avif }));
  ok('home: only the home section is shown', st.active === 'home-section' && st.shown.length === 1, JSON.stringify(st.shown));
  ok('home: start-up hide rule removed once the site script has run', !st.bootStyle);
  ok('home: Sora font loaded from the site', st.font);
  ok('home: desktop-only blocks removed on a phone', st.desktopOnly === 0, String(st.desktopOnly));
  ok('home: AVIF detected', st.avif === true);
  await p.context().close();
}
// 2. analytics + sign-up form script: neither during load nor straight after a tap; analytics a second later; the form's when the form is near
{
  const is = (re) => (u) => re.test(u), G = is(/gtag\/js/), K = is(/klaviyo\.js/);
  const p = await page(CAND, 390, 844); const seen = []; await p.route(/klaviyo|googletagmanager/, (r) => { seen.push(r.request().url()); r.abort(); });
  await p.goto(CAND, { waitUntil: 'load' }); await sleep(800);
  ok('third-party: nothing requested during load', seen.length === 0, seen.join(','));
  await p.mouse.click(5, 300); await sleep(700);
  ok('third-party: nothing straight after a tap, so that what was tapped comes first', seen.length === 0, seen.join(','));
  await sleep(4500);
  ok('third-party: then analytics, but not the form script while at the top of the page', seen.some(G) && !seen.some(K), seen.join(','));
  await p.evaluate(() => scrollTo(0, 900)); await sleep(800);
  ok('third-party: the form script as the form comes near', seen.some(K), seen.join(','));
  ok('third-party: each script requested once', seen.filter(G).length === 1 && seen.filter(K).length === 1, seen.join(' , '));
  await p.context().close();
  const q = await page(CAND); const seen2 = []; await q.route(/klaviyo|googletagmanager/, (r) => { seen2.push(r.request().url()); r.abort(); });
  await q.goto(CAND, { waitUntil: 'load' }); await sleep(5200);
  ok('third-party: analytics by itself a few seconds after load when nobody interacts', seen2.some(G), seen2.length + ' requests');
  await q.context().close();
}
// 3. deep links open the right section straight away, with the full stylesheet applied before first paint
for (const sec of ['bletchley', 'membership', 'volunteer', 'nextevent']) {
  const [r, c] = [await page(REF), await page(CAND)];
  for (const x of [r, c]) await x.route(/klaviyo|googletagmanager/, (rt) => rt.abort());
  await Promise.all([r.goto(REF + '#' + sec, { waitUntil: 'load' }), c.goto(CAND + '#' + sec, { waitUntil: 'load' })]); await sleep(1200);
  const f = () => ({ active: document.querySelector('section.active')?.id, title: document.title, y: scrollY, h: document.documentElement.scrollHeight, shown: [...document.querySelectorAll('.site-main>.inner>section')].filter((s) => getComputedStyle(s).display !== 'none').length });
  const [a, b] = [await r.evaluate(f), await c.evaluate(f)];
  ok(`deep link #${sec}: same section, title and scroll as live`, a.active === b.active && a.title === b.title && a.y === b.y && b.shown === 1, JSON.stringify([a, b]));
  ok(`deep link #${sec}: no JS errors`, c._errors.length === 0, c._errors.join(' | '));
  await r.context().close(); await c.context().close();
}
// 4. unknown hash falls back to home exactly like live
{
  const [r, c] = [await page(REF), await page(CAND)]; for (const x of [r, c]) await x.route(/klaviyo|googletagmanager/, (rt) => rt.abort());
  await Promise.all([r.goto(REF + '#sessions', { waitUntil: 'load' }), c.goto(CAND + '#sessions', { waitUntil: 'load' })]); await sleep(800);
  const f = () => ({ active: document.querySelector('section.active')?.id, hash: location.hash });
  const [a, b] = [await r.evaluate(f), await c.evaluate(f)];
  ok('unknown hash: same fallback as live', JSON.stringify(a) === JSON.stringify(b), JSON.stringify([a, b]));
  await r.context().close(); await c.context().close();
}
// 5. tapping through before the big stylesheet has arrived never shows an unstyled section
{
  const p = await page(CAND); await p.route(/klaviyo|googletagmanager/, (r) => r.abort());
  let released = false; await p.route(/assets\/c\/site\./, async (r) => { await sleep(1800); released = true; r.continue(); });
  await p.goto(CAND, { waitUntil: 'load' });
  await p.evaluate(() => { window.__log = []; const o = new MutationObserver(() => { const a = document.querySelector('section.active'); window.__log.push([a && a.id, [...document.styleSheets].some((s) => s.href && /assets\/c\/site\./.test(s.href) && (() => { try { return s.cssRules.length > 100; } catch (e) { return false; } })())]); }); o.observe(document.querySelector('.site-main .inner'), { attributes: true, subtree: true, attributeFilter: ['class'] }); });
  await p.click('#image80 a', { timeout: 5000 });
  await sleep(300);
  const early = await p.evaluate(() => document.querySelector('section.active')?.id);
  await sleep(2600);
  const late = await p.evaluate(() => ({ active: document.querySelector('section.active')?.id, log: window.__log }));
  const unstyled = late.log.filter(([id, css]) => id && id !== 'home-section' && !css);
  ok('early tap: navigation waits for the stylesheet', early === 'home-section' && late.active === 'unity-place-section', JSON.stringify([early, late.active]));
  ok('early tap: target section never shown before its styles', unstyled.length === 0, JSON.stringify(late.log.slice(0, 6)));
  ok('early tap: no JS errors', p._errors.length === 0, p._errors.join(' | '));
  await p.context().close();
}
// 6. normal navigation: section switches at once, images + slideshows come in, back button works
{
  const p = await page(CAND); await p.route(/klaviyo|googletagmanager/, (r) => r.abort());
  await p.goto(CAND, { waitUntil: 'load' }); await sleep(700);
  await p.click('#image80 a'); await sleep(1500);
  let st = await p.evaluate(() => ({ active: document.querySelector('section.active')?.id, imgs: [...document.querySelectorAll('section.active img')].filter((i) => i.offsetParent).map((i) => [i.currentSrc.split('/').pop(), i.complete && i.naturalWidth > 0]) }));
  ok('navigate: card opens its section', st.active === 'unity-place-section', st.active);
  ok('navigate: visible images loaded as AVIF', st.imgs.length > 0 && st.imgs.filter(([n, c]) => c).length >= 1 && st.imgs.every(([n]) => !n || /\.avif$|\.svg$/.test(n)), JSON.stringify(st.imgs.slice(0, 5)));
  await p.goBack(); await sleep(500);
  ok('navigate: back returns home', (await p.evaluate(() => document.querySelector('section.active')?.id)) === 'home-section');
  for (const sec of ['nextevent', 'volunteer', 'membership', 'history', 'chess-set']) {
    await p.evaluate((s) => { location.hash = '#' + s; }, sec); await sleep(500);
    await p.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 500) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } }); await sleep(1500);
    st = await p.evaluate(() => ({ slides: [...document.querySelectorAll('section.active .slideshow-component')].filter((e) => e.offsetParent).map((e) => ({ id: e.id, n: e.querySelectorAll('.bg > div').length, vis: e.querySelectorAll('.bg > div.visible').length, src: (e.querySelector('.bg > div') || { style: {} }).style.backgroundImage })), deferredPending: [...document.querySelectorAll('section.active .deferred img')].filter((i) => i.offsetParent && i.dataset.src !== 'done').length, broken: [...document.querySelectorAll('section.active img')].filter((i) => i.offsetParent && i.complete && i.naturalWidth === 0 && i.getAttribute('src')).length, videos: [...document.querySelectorAll('section.active video')].map((v) => [v.preload, !!v.poster, v.getAttribute('src')]) }));
    ok(`section ${sec}: slideshows started (${st.slides.length})`, st.slides.every((s) => s.n > 0 && s.vis >= 1 && /assets\/i\/.*\.avif/.test(s.src)), JSON.stringify(st.slides.map((s) => [s.id, s.n, s.vis, s.src.slice(0, 60)])));
    ok(`section ${sec}: lazy images all revealed, none broken`, st.deferredPending === 0 && st.broken === 0, JSON.stringify([st.deferredPending, st.broken]));
    if (st.videos.length) ok(`section ${sec}: videos have posters; players with controls are primed`, st.videos.every((v) => v[1] && /assets\/v\//.test(v[2])), JSON.stringify(st.videos));
  }
  ok('navigate: no JS errors across sections', p._errors.length === 0, p._errors.join(' | '));
  await p.context().close();
}
// 7. click-to-play video works
{
  const p = await page(CAND); await p.route(/klaviyo|googletagmanager/, (r) => r.abort());
  await p.goto(CAND + '#nextevent', { waitUntil: 'load' }); await sleep(800);
  const thumb = p.locator('.video-component .player.thumbnail:visible').first(); await thumb.scrollIntoViewIfNeeded(); await thumb.click(); await sleep(1500);
  const v = await p.evaluate(() => { const v = document.querySelector('.video-component.is-active video'); return v ? { src: v.getAttribute('src'), ready: v.readyState, err: v.error && v.error.code } : null; });
  ok('video: tap on thumbnail starts the player', !!v && /assets\/v\/video01\.mp4/.test(v.src) && !v.err && v.ready >= 1, JSON.stringify(v));
  await p.context().close();
}
// 8. browsers without AVIF get WebP
{
  const p = await page(CAND); await p.route(/klaviyo|googletagmanager/, (r) => r.abort());
  await p.route(/\.avif(\?|$)/, (r) => r.abort());
  await p.addInitScript(() => { const I = window.Image; window.Image = function () { const i = new I(); const d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src'); Object.defineProperty(i, 'src', { set(v) { if (/^data:image\/avif/.test(v)) { setTimeout(() => i.onerror && i.onerror(), 0); } else d.set.call(i, v); }, get() { return d.get.call(i); } }); return i; }; });
  await p.goto(CAND, { waitUntil: 'load' }); await sleep(1500);
  const st = await p.evaluate(() => ({ avif: mkFast.avif, imgs: [...document.querySelectorAll('section.active img')].filter((i) => i.offsetParent && i.getBoundingClientRect().top < 2500).map((i) => [i.currentSrc.split('/').pop(), i.naturalWidth > 0]) }));
  ok('no-AVIF browser: photos fall back to WebP and show', st.avif === false && st.imgs.length >= 3 && st.imgs.slice(0, 3).every(([n, okk]) => /\.webp$/.test(n) && okk), JSON.stringify(st.imgs.slice(0, 4)));
  await p.evaluate(() => { location.hash = '#history'; }); await sleep(2500);
  const sl = await p.evaluate(() => [...document.querySelectorAll('section.active .slideshow-component')].filter((e) => e.offsetParent).map((e) => (e.querySelector('.bg > div.visible') || { style: {} }).style.backgroundImage));
  ok('no-AVIF browser: slideshows use WebP', sl.length === 0 || sl.every((s) => /\.webp/.test(s)), JSON.stringify(sl.slice(0, 3)));
  await p.context().close();
}
// 9. menus behave the same as live (phone + desktop)
for (const [w, h, sel] of [[390, 844, '#opensidebarmobile a'], [1440, 900, '#opensidebardesktop a']]) {
  const [r, c] = [await page(REF, w, h), await page(CAND, w, h)]; for (const x of [r, c]) await x.route(/klaviyo|googletagmanager/, (rt) => rt.abort());
  await Promise.all([r.goto(REF, { waitUntil: 'load' }), c.goto(CAND, { waitUntil: 'load' })]); await sleep(800);
  const f = async (pg) => { await pg.click(sel); await sleep(900); return pg.evaluate(() => { const s = document.querySelector('#sidebar'), s2 = document.querySelector('#sidebar2'); const g = (e) => e ? [Math.round(e.getBoundingClientRect().width), e.className] : null; return [g(s), g(s2), getComputedStyle(document.querySelector('#main') || document.body).marginLeft]; }); };
  const [a, b] = [await f(r), await f(c)];
  ok(`menu at ${w}px opens the same as live`, JSON.stringify(a) === JSON.stringify(b), JSON.stringify([a, b]));
  await r.context().close(); await c.context().close();
}
await browser.close(); refSrv.close(); newSrv.close();
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed` + (failed.length ? '\nFAILED: ' + failed.map((f) => f.name).join('; ') : ''));
process.exit(failed.length ? 1 : 0);
