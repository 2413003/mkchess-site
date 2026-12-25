/*
  The account page (account/): sign in, say who is coming, see the sessions that suit.

  What is kept
    In Firebase, one record per person (people/<their id>): who is coming, town or city, and, if a parent
    chooses to add it, their children's school. No child's name, age or anything else about a child.
    On the visitor's own device, so that every page can suit them, and draw them signed in, without
    loading any of this: mk-who (see sessions.js) and mk-me (these details, and the photo or initial
    for the header). Both are cleared when they sign out.

  `backend` is firebase.js on the site (through later.js, so that the page never waits for it), and demo.js in the preview, which keeps everything in the page.
  Rebuild after a change:  cd src/account && npm install && npm run build
*/
import { backend } from 'backend';
import { codes } from './codes.js';

const $ = (id) => document.getElementById('mka-' + id);
const HOME = 'Milton Keynes';
const WHO = { adult: 'Me', teen: 'Me, under 18', parent: 'My children', both: 'My children and me' };
const MKC = window.MKC;
let user = null, me = null, busy = false, link = window.MK_RESET || '';   // link: someone came from the password email

// ---------- small helpers ----------
const store = {
  who() { return MKC.who(); },
  me() { try { return JSON.parse(localStorage.getItem('mk-me')) || {}; } catch (e) { return {}; } },
  keep(more) {   // null: signed out
    try {
      const all = more && { ...this.me(), ...more };
      if (all) localStorage.setItem('mk-me', JSON.stringify(all)); else localStorage.removeItem('mk-me');
      if (all && all.who) localStorage.setItem('mk-who', all.who); else localStorage.removeItem('mk-who');
    } catch (e) { /* private browsing: this page still works */ }
    if (window.mkPaint) window.mkPaint();   // the header
  },
};
// Why they left for Google ('in' or 'delete'), kept while this tab is away.
const away = {
  get() { try { return sessionStorage.getItem('mka-away') || ''; } catch (e) { return ''; } },
  set(w) { try { if (w) sessionStorage.setItem('mka-away', w); else sessionStorage.removeItem('mka-away'); } catch (e) { /* private browsing */ } },
};
async function leave(why, go) { away.set(why); try { await go(); away.set(''); } catch (e) { away.set(''); throw e; } }
const track = (name, method) => { if (window.gtag) window.gtag('event', name, { method }); };
const tidy = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const isHome = (city) => /^(milton keynes|mk)$/i.test(city);

// Messages appear just above the button they are about.
function say(text, error, above) {
  const m = $('msg');
  if (text && above && m.nextElementSibling !== above) above.before(m);
  m.textContent = text || ''; m.classList.toggle('is-error', !!error);
}
function show(name, focus) {
  for (const n of ['in', 'wait', 'new', 'who', 'you']) if ($(n)) $(n).hidden = n !== name;
  say('');
  if (focus) { window.scrollTo(0, 0); const h = $(name).querySelector('h1'); h.focus({ preventScroll: true }); }
}
const MESSAGES = {
  [codes.wrong]: 'Wrong password. If you joined with Google, use the Google button.',
  [codes.many]: 'Too many tries. Wait a few minutes, then try again.',
  [codes.offline]: 'No connection. Try again.',
  [codes.email]: 'Check your email address.',
  [codes.expired]: 'That link has expired. Enter your email, then press “Forgot password?”.',
};
// Runs one thing at a time, with its button off meanwhile. Returns true when it worked.
async function run(button, job) {
  if (busy) return false;
  busy = true; if (button) button.disabled = true; say('');
  try { await job(); return true; }
  catch (e) { if (e.code !== codes.closed) say(MESSAGES[e.code] || 'Something went wrong. Try again.', true, button); return false; }
  finally { busy = false; if (button) button.disabled = false; }
}

// ---------- signing in ----------
// Google refuses to sign people in inside the Instagram and Facebook apps' own browsers.
if (/FBAN|FBAV|Instagram/i.test(navigator.userAgent)) { $('google').hidden = true; $('or').hidden = true; }
{ const logo = $('google').querySelector('img'); if (logo.complete && !logo.naturalWidth) logo.remove(); else logo.addEventListener('error', () => logo.remove()); }
$('google').addEventListener('click', () => run($('google'), () => leave('in', () => backend.google())));
addEventListener('pageshow', (e) => { if (e.persisted && away.get()) location.reload(); });   // the Back button, from Google

const email = $('email'), password = $('password');
function wrong(input, text) { input.setAttribute('aria-invalid', 'true'); input.focus(); say(text, true, $('go')); }
for (const i of [email, password]) i.addEventListener('input', () => { i.removeAttribute('aria-invalid'); say(''); });
$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const address = email.value.trim();
  if (!/^\S+@\S+\.\S+$/.test(address)) return wrong(email, 'Check your email address.');
  if ($('pass').hidden) { $('pass').hidden = false; $('forgot').hidden = false; password.focus(); return; }
  if (password.value.length < 8) return wrong(password, 'Use 8 characters or more.');
  await run($('go'), async () => { const isNew = await backend.email(address, password.value); track(isNew ? 'sign_up' : 'login', 'email'); });
});
$('forgot').addEventListener('click', async () => {
  const address = email.value.trim();
  if (!/^\S+@\S+\.\S+$/.test(address)) return wrong(email, 'Check your email address.');
  if (await run($('forgot'), () => backend.reset(address))) say('If there’s an account for ' + address + ', a reset link is on its way.', false, $('go'));
});

// ---------- a new password, from the link in the email ----------
function oldLink() {   // back to the sign-in form, ready to send another
  if (user) return location.replace(location.pathname);
  link = ''; $('pass').hidden = false; $('forgot').hidden = false; show('in', true); say(MESSAGES[codes.expired], true, $('go'));
}
$('new-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const pw = $('new-password');
  if (pw.value.length < 8) { pw.focus(); return say('Use 8 characters or more.', true, $('new-go')); }
  await run($('new-go'), async () => {
    try { await backend.newPassword(link, $('new-email').value || await backend.resetFor(link), pw.value); } catch (err) { if (err.code === codes.expired) return oldLink(); throw err; }
    location.replace(location.pathname);   // signed in: start the page afresh
  });
});

// ---------- who's coming ----------
for (const b of document.querySelectorAll('[data-who]')) b.addEventListener('click', async () => {
  const next = { who: b.dataset.who, city: (me && me.city) || HOME };
  if (me && me.school && (next.who === 'parent' || next.who === 'both')) next.school = me.school;
  if (await save(b, next)) { show('you', true); draw(); }
});
async function save(button, next) {
  return run(button, async () => { await backend.save(next); me = next; remember(); });
}
const remember = () => store.keep({ who: me.who, city: me.city, school: me.school || '' });
// Their photo, or their initial, for the header. The photo is kept on the device so that no page has to fetch it.
async function face(u) {
  const old = store.me(), letter = ((u.name || u.email || '').match(/[\p{L}\p{N}]/u) || [''])[0].toUpperCase();
  store.keep({ email: u.email, password: u.password, letter, ...(u.photo === old.from ? {} : { photo: '', from: '' }) });
  if (!u.photo || u.photo === old.from) return;
  try {
    const blob = await (await fetch(u.photo, { referrerPolicy: 'no-referrer' })).blob();
    if (!/^image\/(jpeg|png|webp)$/.test(blob.type) || blob.size > 40000) return;
    const r = new FileReader();
    r.onload = () => { if (user && user.email === u.email) store.keep({ photo: r.result, from: u.photo }); };
    r.readAsDataURL(blob);
  } catch (e) { /* the initial stays */ }
}
$('edit-who').addEventListener('click', () => {
  for (const b of document.querySelectorAll('[data-who]')) b.setAttribute('aria-pressed', String(b.dataset.who === me.who));
  show('who', true);
});

// ---------- your sessions ----------
const CHEV = '<svg class="mkc-chev" viewBox="0 0 10 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 2l6 6-6 6"/></svg>';
function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; }
function row(o) {   // the next date of one session, in the look the site already has for a list of dates
  const s = o.session, li = el('li', 'mkc-row'), a = el('a'), date = el('span', 'mkc-date'), main = el('span', 'mkc-main');
  a.href = '../' + s.page;
  date.append(el('span', 'w', MKC.MONTHS[o.date.getMonth()].slice(0, 3)), el('span', 'd', String(o.date.getDate())));
  main.append(el('span', 'mkc-title', s.title), el('span', 'mkc-meta', s.place), el('span', 'mkc-meta', MKC.DAYS[o.date.getDay()] + ' ' + MKC.timeRange(s)));
  a.append(date, main); a.insertAdjacentHTML('beforeend', CHEV); li.append(a);
  return li;
}
function draw() {
  const next = MKC.keysFor(me.who).map((k) => MKC.next(k, false)).filter(Boolean).sort((a, b) => a.date - b.date);
  $('list').replaceChildren(...next.map(row));
  const away = !isHome(me.city);
  $('city-note').hidden = !away;
  $('city-note').textContent = away ? 'Nothing in ' + me.city + ' yet. These are in ' + HOME + '.' : '';
  $('v-who').textContent = WHO[me.who];
  $('v-city').textContent = me.city;
  $('v-school').textContent = me.school || 'Add';
  $('school').hidden = me.who !== 'parent' && me.who !== 'both';
  $('as').textContent = user && user.email ? 'Signed in as ' + user.email : '';
}

// ---------- changing details ----------
function fold(button, form, open) { button.setAttribute('aria-expanded', String(open)); form.hidden = !open; }
for (const b of document.querySelectorAll('[data-edit]')) {
  const field = b.dataset.edit, form = b.parentNode.querySelector('form'), input = form.querySelector('input');
  b.addEventListener('click', () => { const open = form.hidden; fold(b, form, open); if (open) { input.value = me[field] || ''; input.focus(); input.select(); } });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const next = { ...me }, v = tidy(input.value);
    if (v) next[field] = field === 'city' && isHome(v) ? HOME : v; else if (field === 'school') delete next.school; else next.city = HOME;
    if (await save(form.querySelector('button'), next)) { fold(b, form, false); draw(); b.focus(); }
  });
}
$('out').addEventListener('click', () => run($('out'), () => backend.signOut()));
$('delete').addEventListener('click', () => {
  const form = $('delete-form'), open = form.hidden;
  $('delete-pass').hidden = !(user && user.password);
  fold($('delete'), form, open);
});
$('delete-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const pw = $('delete-password');
  const go = () => backend.remove(pw.value);
  if (await run(e.target.querySelector('button'), () => (user && user.password ? go() : leave('delete', go)))) { fold($('delete'), e.target, false); say('Your account is deleted.', false, $('google')); }
  pw.value = '';
});

// ---------- start ----------
// Someone who was signed in last time sees their sessions straight away, while Firebase confirms it.
const seen = store.me(), last = store.who();
let checked = false, note = null;   // note: something to say once the right screen is up
const came = away.get();
away.set('');
if (link) show('new');
else if (came) { if (came === 'delete') $('wait').querySelector('h1').textContent = 'Deleting your account…'; show('wait'); }
else if (last) {
  me = { who: last, city: seen.city || HOME, ...(seen.school ? { school: seen.school } : {}) };
  if (seen.email) user = { email: seen.email, password: seen.password };
  show('you'); draw();
} else if (!seen.email) show('in');
async function onUser(u) {
  user = u;
  if (link) { if (!checked) { checked = true; backend.resetFor(link).then((address) => { $('new-email').value = address; }, (e) => { if (e.code === codes.expired) oldLink(); }); } return; }
  if (!u) { me = null; store.keep(null); password.value = ''; show('in'); if (note) { say(...note, $('google')); note = null; } return; }
  face(u);
  try { me = await backend.load(); }
  catch (e) { if (me) { draw(); return; } show('who'); say('Couldn’t load your details. Check your connection and reload.', true, document.querySelector('.mka-choices')); return; }
  if (!me) { store.keep({ who: '', city: '', school: '' }); show('who', true); return; }
  remember();
  if ($('who').hidden || !last) show('you');
  draw();
  if (note) { say(...note, $('list')); note = null; }
}
(async () => {
  if (came) {
    const slow = setTimeout(() => { show('in'); say('Something went wrong. Try again.', true, $('google')); }, 20000);
    try {
      const back = await backend.returned();
      if (back && came === 'in') track(back.isNew ? 'sign_up' : 'login', 'Google');
      if (back && back.confirmed && came === 'delete') { await backend.removeNow(); note = ['Your account is deleted.', false]; }
    } catch (e) { if (e.code !== codes.closed) note = [MESSAGES[e.code] || 'Something went wrong. Try again.', true]; }
    clearTimeout(slow);
  }
  backend.onUser(onUser);
})();
