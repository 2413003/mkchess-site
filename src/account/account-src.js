/*
  The account page (account/): sign in, say who is coming, see the sessions that suit.

  What is kept
    In Firebase, one record per person (people/<their id>): who is coming, town or city, and, if someone under 18 or a parent
    chooses to add it, their school or their children's. Only they and the owner can read it. If they add an emergency contact (contacts/<their id>): their
    children's names, and a name and number for them and another adult. Only they and session staff can read it.
    If they press a switch under Notifications (reminders/<their id>): their email address, and on or off for each.
    Only they and session staff can read it.
    For the owner's list of accounts (accounts/<their id>, written by firebase.js as they sign in): their email address, whether it is
    confirmed, the name Google gave us, and when they joined. Only they and the owner can read it.
    If a volunteer or member of staff asks for a uniform (uniform/<their id>): their T-shirt size, name, email and home address. Only they
    and the owner can read it, and the home address is deleted when he marks the uniform as sent.
    On the visitor's own device, so that every page can suit them, and draw them signed in, without
    loading any of this: mk-who (see sessions.js) and mk-me (these details, their email, whether it still needs confirming, and yes or no to:
    emergency contact added, session emails on, cancellation emails on, member, session staff; how many sessions they helped at, and their T-shirt size or that it was sent (never their home address); for the owner, that he is, how many accounts there are, and how many uniforms to send). Both are cleared when they sign out.

  `backend` is firebase.js on the site (through later.js, so that the page never waits for it), and demo.js in the preview, which keeps everything in the page.
  Rebuild after a change:  cd src/account && npm install && npm run build
*/
import { backend } from 'backend';
import { codes } from './codes.js';
import { finder, letters } from './schools.js';

const $ = (id) => document.getElementById('mka-' + id);
const HOME = 'Milton Keynes';
const WHO = { adult: 'Me', teen: 'Me, under 18', parent: 'My children', both: 'My children and me' };
const STRIPE = 'https://billing.stripe.com/p/login/00waEX8KCbq39Vua3W7Re00';   // Stripe's own page: it emails a code, then shows the membership
const MKC = window.MKC;
let user = null, me = null, busy = false, link = window.MK_RESET || '';   // link: someone came from the password email
let proof = window.MK_CONFIRM || '';   // someone came from the "confirm your email" email
let undo = window.MK_UNDO || '';   // someone came from the email that says their address was changed, to put it back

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
// Why they left for Google ('in', 'uniform' or 'delete'), kept while this tab is away.
const away = {
  get() { try { return sessionStorage.getItem('mka-away') || ''; } catch (e) { return ''; } },
  set(w) { try { if (w) sessionStorage.setItem('mka-away', w); else sessionStorage.removeItem('mka-away'); } catch (e) { /* private browsing */ } },
};
async function leave(why, go) { away.set(why); try { await go(); away.set(''); } catch (e) { away.set(''); throw e; } }
const track = (name, method) => { if (window.gtag) window.gtag('event', name, { method }); };
const tidy = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const sessionsText = (n) => n + (n === 1 ? ' session' : ' sessions');
const hasChildren = (m) => m.who === 'parent' || m.who === 'both';
const isHome = (city) => /^(milton keynes|mk)$/i.test(city);

// Messages appear just above the button they are about.
function say(text, error, above) {
  const m = $('msg');
  if (text && above && m.nextElementSibling !== above) above.before(m);
  m.textContent = text || ''; m.classList.toggle('is-error', !!error);
}
let at = '';   // the screen that is up
function show(name, focus) {
  at = name;
  for (const n of ['in', 'wait', 'new', 'who', 'you', 'door', 'team', 'mail', 'all', 'send', 'uniform']) if ($(n)) $(n).hidden = n !== name;
  say('');
  if (focus) { window.scrollTo(0, 0); const h = $(name).querySelector('h1'); h.focus({ preventScroll: true }); }
}
const MESSAGES = {
  [codes.wrong]: 'Wrong password. If you joined with Google, use the Google button.',
  [codes.google]: 'This account opens with Google. Use the Google button.',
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
$('google').addEventListener('click', () => run($('google'), () => leave(linked() ? 'uniform' : 'in', () => backend.google())));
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

// ---------- confirming an email address ----------
// People who join with a password are sent a link (firebase.js). Until they press it, their page has a "Confirm your email" row,
// and they aren't shown as a member or a volunteer: anyone can type someone else's address.
$('confirm').addEventListener('click', async () => {
  if (await run($('confirm'), () => backend.sendConfirm())) say('Sent. It could be in your junk folder.', false, $('confirm'));
});
// The link opens somewhere else, so this page looks again each time they come back to it.
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || !user || !user.confirm) return;
  const u = user;
  if (await backend.confirmed().catch(() => false) && user === u) { say(''); u.confirm = false; store.keep({ confirm: undefined }); if (me) draw(); extras(); if (at === 'uniform') openKit(); }
});

// ---------- who's coming ----------
for (const b of document.querySelectorAll('[data-who]')) b.addEventListener('click', async () => {
  const next = { who: b.dataset.who, city: (me && me.city) || HOME };
  const kept = ((me && me.schools) || []).slice(0, SCHOOLS[next.who]); if (kept.length) next.schools = kept;
  if (await save(b, next)) { openSchool(false); show('you', true); draw(); }
});
async function save(button, next) {
  return run(button, async () => {
    if (me && hasChildren(me) && !hasChildren(next)) { await backend.dropContact(); store.keep({ contact: undefined }); }   // no children any more: nothing about them is kept
    await backend.save(next); me = next; remember();
  });
}
const remember = () => store.keep({ who: me.who, city: me.city, schools: me.schools, school: undefined });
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
  $('confirm-row').hidden = !(user && user.confirm);
  $('v-confirm').textContent = 'Open the link we sent to ' + (user ? user.email : '');
  $('v-who').textContent = WHO[me.who];
  $('v-city').textContent = me.city;
  const more = store.me(), schools = me.schools || [];
  $('school').hidden = !SCHOOLS[me.who]; $('contact').hidden = !hasChildren(me);
  $('l-school').textContent = me.who === 'teen' ? 'School' : schools.length > 1 ? 'Children’s schools' : 'Children’s school';
  $('v-schools').replaceChildren(...schools.map((s) => el('small', '', justName(s)))); $('v-school').textContent = schools.length ? '' : 'Add';
  $('v-contact').textContent = more.contact ? 'Added' : 'Add';
  for (const name of Object.values(SWITCHES)) $(name).checked = !!more[name];
  $('staff').hidden = !more.staff;
  $('owner').hidden = !more.owner; $('v-all').textContent = more.accounts || ''; $('v-send').textContent = more.toSend || '';
  // Paying members see their plan, and the row opens it in Stripe. Everyone else sees the plans.
  $('v-plan').textContent = more.plan || (more.helped !== undefined ? 'Volunteer' : '');
  $('help').hidden = more.helped === undefined;
  $('v-help').textContent = more.helped ? sessionsText(more.helped) : 'None yet';
  $('uniform-row').hidden = !(more.staff || more.helped !== undefined || more.uniform); $('v-uniform').textContent = more.uniform || 'Add';
  $('membership').href = more.plan ? STRIPE + '?prefilled_email=' + encodeURIComponent(user.email) : '../#membership';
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
    next[field] = !v || isHome(v) ? HOME : v;
    if (await save(form.querySelector('button'), next)) { fold(b, form, false); draw(); b.focus(); }
  });
}

// ---------- school ----------
// Someone under 18 has one, a parent can have several. They choose from every school within 30 miles (schools.js), which arrives when they open
// the row and is searched on their own device. One that isn't there can be added as they typed it. What is kept is "Loughton School, Milton Keynes".
const SCHOOLS = { adult: 0, teen: 1, parent: 5, both: 5 };   // the most each can have (as in firebase/firestore.rules)
const schoolRow = $('school-open'), schoolBox = $('school-find'), schoolList = $('school-list');
const justName = (s) => s.replace(/, [^,]*$/, '');
const touch = matchMedia('(pointer: coarse)');   // a phone: its keyboard covers half the screen
const why = () => (me && !me.schools ? 'Helps us choose where to run clubs.' : '');
let finding = null, offered = [], marked = -1;   // the list, once asked for; the schools under the box; which one the arrow keys are on
const getSchools = () => finding || (finding = fetch('../assets/data/schools.json').then((r) => { if (!r.ok) throw new Error(); return r.json(); }).then((all) => finder(all.schools)).catch((e) => { finding = null; throw e; }));
function openSchool(open) {
  fold(schoolRow, $('school-edit'), open); schoolBox.value = ''; offer([], why()); if (!open) return;
  const mine = me.schools || [], alone = me.who === 'teen';
  $('school-mine').replaceChildren(...mine.map((s) => {
    const li = el('li'), name = el('span', '', justName(s)), b = el('button', 'mka-remove', 'Remove'); b.type = 'button'; b.setAttribute('aria-label', 'Remove ' + justName(s));
    if (s !== justName(s)) name.append(el('small', '', s.slice(justName(s).length + 2)));
    b.addEventListener('click', () => keepSchools(mine.filter((x) => x !== s), $('school-mine'))); li.append(name, b); return li;
  }));
  schoolBox.hidden = !alone && mine.length >= SCHOOLS[me.who];
  schoolBox.placeholder = !mine.length ? 'Search by name or area' : alone ? 'Change school' : 'Add another school';
  getSchools().catch(() => {});
  if (touch.matches || innerHeight - schoolRow.getBoundingClientRect().bottom < 380) $('school').scrollIntoView();   // to the top, for room under it
  if (!schoolBox.hidden) schoolBox.focus({ preventScroll: true });
}
async function keepSchools(schools, above) {   // above: where to say so, if it doesn't save
  const { schools: was, ...next } = me; if (schools.length) next.schools = schools;
  if (!await save(above, next)) return schoolBox.focus({ preventScroll: true });
  openSchool(false); draw(); $('school').scrollIntoView({ block: 'nearest' }); schoolRow.focus({ preventScroll: true, focusVisible: !touch.matches });
}
const pick = (s) => { const mine = me.schools || []; keepSchools(me.who === 'teen' ? [s] : [...mine.filter((x) => x !== s), s], schoolList); };   // (under the box, where they are looking)
function mark(i) {
  const was = schoolList.children[marked], now = schoolList.children[i]; marked = i;
  if (was) was.setAttribute('aria-selected', 'false');
  if (now) { now.setAttribute('aria-selected', 'true'); now.scrollIntoView({ block: 'nearest' }); schoolBox.setAttribute('aria-activedescendant', now.id); } else schoolBox.removeAttribute('aria-activedescendant');
}
// rows: [what to keep, its name, where it is, the words typed], and for what they typed themselves just the first two
function offer(rows, note = '') {
  offered = rows.map((r) => r[0]); mark(-1);
  const found = rows.filter((r) => r[2] !== undefined).length;
  schoolList.replaceChildren(...rows.map(([s, name, where, hit], i) => {
    const li = el('li'); li.id = 'mka-s' + i; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', 'false');
    if (where === undefined) li.className = 'mka-new';
    for (const part of name.split(/([A-Za-z0-9\u00c0-\u024f'’]+)/)) { const n = hit ? letters(part, hit) : 0; if (n) li.append(el('i', '', part.slice(0, n))); li.append(part.slice(n)); }
    li.normalize();   // or a screen reader loses the spaces
    if (where) li.append(el('small', '', where));
    li.addEventListener('click', () => pick(s)); return li;
  }));
  schoolList.hidden = !rows.length; $('school-note').textContent = note; schoolBox.setAttribute('aria-expanded', String(!!rows.length));
  $('school-said').textContent = !schoolBox.value.trim() ? '' : found ? found + (found === 1 ? ' school' : ' schools') : 'No match';   // for screen readers
}
async function search() {
  const typed = tidy(schoolBox.value); let find = null;
  try { find = await getSchools(); if (at === 'you') say(''); } catch (e) { say(typed ? 'Couldn’t load the schools. Check your connection.' : '', true, schoolList); }
  if (!me || typed !== tidy(schoolBox.value)) return;   // they typed more while it loaded, or signed out
  const { rows, more, sure } = find ? find(typed, me.city) : { rows: [] }, both = (...s) => s.filter(Boolean).join(', ');
  const out = rows.map(({ school: s, hit }) => [both(s.name, s.town), s.name, both(s.area, s.town), hit]);
  const own = typed === typed.toLowerCase() ? typed.replace(/(^|[ -])[a-z]/g, (c) => c.toUpperCase()) : typed;
  if (typed.length > 2 && !sure) out.push([own, 'Add “' + own + '”']);
  offer(out, !typed ? why() : more ? 'Keep typing to see more.' : out.length ? '' : 'No match.');
  if (typed && touch.matches && schoolBox.getBoundingClientRect().top > 80) schoolBox.scrollIntoView();   // there are schools chosen above it
}
schoolRow.addEventListener('click', () => openSchool($('school-edit').hidden));
schoolBox.addEventListener('input', search);
schoolList.addEventListener('mousedown', (e) => e.preventDefault());   // the keyboard stays up until they have chosen
schoolBox.addEventListener('keydown', (e) => {
  const n = offered.length;
  if (e.key === 'ArrowDown' && n) { e.preventDefault(); mark(marked + 1 < n ? marked + 1 : 0); }
  else if (e.key === 'ArrowUp' && n) { e.preventDefault(); mark(marked > 0 ? marked - 1 : n - 1); }
  else if (e.key === 'Enter') { e.preventDefault(); if (offered[marked]) pick(offered[marked]); else if (touch.matches) schoolBox.blur(); else if (n) mark(0); }   // on a phone: the keyboard goes, and more of the list shows
  else if (e.key === 'Escape') { if (schoolBox.value) { schoolBox.value = ''; offer([], why()); } else { openSchool(false); schoolRow.focus(); } }
});

// ---------- notifications ----------
// Two switches. Each saves on its own, moves at once, and is put back if it didn't save.
const SWITCHES = { on: 'remind', cancelled: 'cancelled' };   // what each is called in the database, and here (its id, and in mk-me)
let pressed = {};   // since they signed in: what is still loading from before is then out of date
for (const [which, name] of Object.entries(SWITCHES)) $(name).addEventListener('change', async () => {
  const box = $(name), yes = box.checked, set = (v) => { store.keep({ [name]: v || undefined }); box.checked = v; };
  if (user.confirm) { set(false); return say('Confirm your email first.', true, $('notify')); }   // anyone can type someone else's address
  pressed[which] = true; set(yes); say(''); box.disabled = true;
  try { await backend.remind(which, yes); }
  catch (e) { set(!yes); say(MESSAGES[e.code] || 'That didn’t save. Try again.', true, $('notify')); }
  box.disabled = false;
  if (document.activeElement === document.body) box.focus({ preventScroll: true });   // being off while it saves loses a keyboard's place
});

// ---------- emergency contact ----------
const contactForm = $('contact-form'), field = { children: $('c-children'), name: $('c-name'), phone: $('c-phone'), other: $('c-other'), otherPhone: $('c-other-phone') };
const isPhone = (s) => /^[0-9 +()-]{7,20}$/.test(s) && s.replace(/\D/g, '').length >= 7;
for (const i of Object.values(field)) i.addEventListener('input', () => { i.removeAttribute('aria-invalid'); say(''); });
$('contact-open').addEventListener('click', () => run($('contact-open'), async () => {
  const open = contactForm.hidden;
  if (open) {
    const c = (await backend.contact()) || {};
    for (const k in field) field[k].value = c[k] || '';
    $('contact-remove').hidden = !c.children;
  }
  fold($('contact-open'), contactForm, open);
  if (open) field.children.focus();
}));
contactForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const button = contactForm.querySelector('[type=submit]'), c = {};
  for (const k in field) { const v = tidy(field[k].value); if (v) c[k] = v; }
  const bad = (k, text) => { field[k].setAttribute('aria-invalid', 'true'); field[k].focus(); say(text, true, button); };
  if (!c.children) return bad('children', 'Add your children’s names.');
  if (!c.name) return bad('name', 'Add your name.');
  if (!isPhone(c.phone || '')) return bad('phone', 'Check your mobile number.');
  if (c.otherPhone && !c.other) return bad('other', 'Add their name.');
  if (c.other && !isPhone(c.otherPhone || '')) return bad('otherPhone', 'Check their mobile number.');
  if (await run(button, async () => { await backend.saveContact(c); store.keep({ contact: true }); })) { fold($('contact-open'), contactForm, false); draw(); $('contact-open').focus(); }
});
$('contact-remove').addEventListener('click', async () => {
  if (await run($('contact-remove'), async () => { await backend.dropContact(); store.keep({ contact: undefined }); })) { fold($('contact-open'), contactForm, false); draw(); $('contact-open').focus(); }
});

// ---------- uniform ----------
// For volunteers and staff: a T-shirt size, and the home address to send it to. Those on the volunteer or staff list have a row for it. Anyone
// else comes by the link Galen gives them, mkchess.co.uk/uniform (uniform/index.html), which opens this page at #uniform: they sign in,
// and go straight to it. Their email has to be confirmed first, because anyone can type someone else's.
const kitForm = $('uniform-form'), kitFits = kitForm.elements.fit, kitSizes = kitForm.elements.size, kitField = { name: $('u-name'), address: $('u-address'), town: $('u-town'), postcode: $('u-postcode') };
let kit = null, called = '';   // what they have saved; the name we know them by
const FITS = { mens: 'Men’s', womens: 'Women’s' };
const shirt = (k) => (FITS[k.fit] ? FITS[k.fit] + ' ' : '') + k.size;   // (anyone who saved before there was a choice has no fit)
function linked() { return location.hash === '#uniform'; }
const tidyPostcode = (s) => { const m = /^([A-Z]{1,2}\d[A-Z\d]?)(\d[A-Z]{2})$/.exec(s.toUpperCase().replace(/[^A-Z\d]/g, '')); return m ? m[1] + ' ' + m[2] : ''; };
function drawKit(again) {
  const k = kit || {}, sent = k.sent && !k.postcode && !again;
  $('uniform-note').textContent = user.confirm ? 'First, open the link we sent to ' + user.email + '.' : sent ? shirt(k) + ', sent on ' + shortDay(k.sent) + '.' : '';
  $('uniform-note').hidden = kitForm.hidden = false; $(user.confirm || sent ? 'uniform-form' : 'uniform-note').hidden = true;
  $('uniform-resend').hidden = !user.confirm; $('uniform-again').hidden = user.confirm || !sent;
  kitForm.reset(); if (k.size) kitSizes.value = k.size; if (k.fit) kitFits.value = k.fit;
  kitField.name.value = (k.name || called).slice(0, 80); kitField.address.value = k.address || ''; kitField.town.value = k.town || (me && me.city) || HOME; kitField.postcode.value = k.postcode || '';
  $('uniform-remove').hidden = !k.postcode;
}
async function getKit() { kit = await backend.uniform(); if (!kit) called = await backend.knownAs(); }
async function openKit() {   // for those who come by the link
  try { await getKit(); drawKit(); } catch (e) { say('Couldn’t load your details. Check your connection and reload.', true, $('uniform-note')); }
}
$('uniform-open').addEventListener('click', () => run($('uniform-open'), async () => { await getKit(); drawKit(); history.pushState('uniform', ''); show('uniform', true); }));
$('uniform-back').addEventListener('click', () => { if (linked()) { history.replaceState(null, '', location.pathname); leaveKit(true); } else history.back(); });
function leaveKit(top) {
  if (!me) return show('who', true);
  draw(); top = top || $('uniform-row').hidden; show('you', top);
  if (!top) { $('uniform-open').focus({ preventScroll: true }); $('uniform-open').scrollIntoView({ block: 'center' }); }   // back where they were
}
$('uniform-resend').addEventListener('click', async () => { if (await run($('uniform-resend'), () => backend.sendConfirm())) say('Sent. It could be in your junk folder.', false, $('uniform-resend')); });
$('uniform-again').addEventListener('click', () => { drawKit(true); kitForm.querySelector(':checked').focus(); });
const allWell = () => { for (const i of kitForm.querySelectorAll('[aria-invalid]')) i.removeAttribute('aria-invalid'); say(''); };
kitForm.addEventListener('input', allWell);
kitForm.addEventListener('submit', async (e) => {
  e.preventDefault(); allWell();
  const button = kitForm.querySelector('[type=submit]'), k = { fit: kitFits.value, size: kitSizes.value, town: tidy(kitField.town.value), postcode: tidyPostcode(kitField.postcode.value), name: tidy(kitField.name.value) };
  k.address = kitField.address.value.split('\n').map(tidy).filter(Boolean).join('\n');
  const bad = (box, text) => { const choices = box.querySelector('div'); box.setAttribute('aria-invalid', 'true'); (choices ? choices.querySelector('input') : box).focus(); say(text, true, choices || box); };
  if (!k.fit) return bad($('u-fit'), 'Choose men’s or women’s.');
  if (!k.size) return bad($('u-size'), 'Choose a size.');
  if (!k.name) return bad(kitField.name, 'Add your name.');
  if (!k.address) return bad(kitField.address, 'Add your home address.');
  if (!k.town || (isHome(k.town) && k.postcode && !k.postcode.startsWith('MK'))) return bad(kitField.town, 'Check your town or city.');   // it starts as Milton Keynes
  if (!k.postcode) return bad(kitField.postcode, 'Check your postcode.');
  if (await run(button, async () => { await backend.saveUniform(k); kit = { ...kit, ...k }; store.keep({ uniform: shirt(k) }); })) { drawKit(); say('Saved. We’ll send it to you.', false, button); }
});
$('uniform-remove').addEventListener('click', async () => {
  if (await run($('uniform-remove'), async () => { await backend.dropUniform(); called = kit.name; kit = null; store.keep({ uniform: undefined }); })) { drawKit(); say('Removed.', false, kitForm.querySelector('[type=submit]')); }
});

// ---------- for session staff: everyone's emergency contacts ----------
// The database only gives this list to the people in its "staff" folder (firebase/firestore.rules), whatever a page asks for.
let door = [];
function person(name, phone) { const p = el('p'), a = el('a', '', phone); a.href = 'tel:' + phone.replace(/[^\d+]/g, ''); p.append(name + ' ', a); return p; }
function drawDoor() {
  const find = $('door-find').value.toLowerCase();
  const rows = door.filter((c) => [c.children, c.name, c.other].join(' ').toLowerCase().includes(find)).map((c) => {
    const li = el('li'); li.append(el('h2', '', c.children), person(c.name, c.phone)); if (c.other) li.append(person(c.other, c.otherPhone)); return li;
  });
  $('door-list').replaceChildren(...(rows.length ? rows : [el('li', '', door.length ? 'No match.' : 'None yet.')]));
}
$('door-find').addEventListener('input', drawDoor);
$('staff-open').addEventListener('click', () => run($('staff-open'), async () => {
  door = (await backend.contacts()).sort((a, b) => a.children.localeCompare(b.children));
  $('door-find').value = ''; $('door-find').hidden = door.length < 8; drawDoor();
  history.pushState('door', ''); show('door', true);
}));
const LISTS = ['door', 'team', 'mail', 'all', 'send'];
for (const n of LISTS) $(n + '-back').addEventListener('click', () => history.back());
addEventListener('popstate', (e) => {
  if (e.state === at || (at === 'uniform' && linked())) return;   // they closed the search box, which is a step of its own: nothing else has changed
  if (at === 'uniform') leaveKit(); else if (LISTS.includes(at)) { forget(); show('you', true); }
});
function forget() { door = []; team = []; wanted = []; everyone = []; kits = []; for (const n of ['door-list', 'team-list', 'mail-on', 'mail-off', 'all-list', 'send-list', 'send-sent']) $(n).replaceChildren(); }

// ---------- for session staff: who wants which emails ----------
let wanted = [];   // the addresses of those who do
for (const [which, title] of [['on', 'Session emails'], ['cancelled', 'Cancellation emails']]) $('mail-' + which + '-open').addEventListener('click', (e) => run(e.currentTarget, async () => {
  const all = (await backend.reminders()).sort((a, b) => a.email.localeCompare(b.email)), off = all.filter((r) => r[which] === false);
  wanted = all.filter((r) => r[which]).map((r) => r.email);
  $('mail').querySelector('h1').textContent = title;
  $('mail-on').replaceChildren(...(wanted.length ? wanted.map((a) => el('li', '', a)) : [el('li', '', 'None yet.')]));
  $('mail-off').replaceChildren(...off.map((r) => el('li', '', r.email)));
  $('mail-copy').hidden = !wanted.length; $('mail-no').hidden = !off.length;
  $('mail-copy').textContent = wanted.length === 1 ? 'Copy 1 email' : 'Copy ' + wanted.length + ' emails';
  history.pushState('mail', ''); show('mail', true);
}));
$('mail-copy').addEventListener('click', () => run($('mail-copy'), async () => { await navigator.clipboard.writeText(wanted.join(', ')); $('mail-copy').textContent = 'Copied'; }));

// ---------- for the owner: everyone with an account ----------
// The database only gives this list to the one person marked as owner in its "staff" folder (firebase/firestore.rules), whatever a page asks for.
let everyone = [];
const COMING = { adult: 'Adult', teen: 'Under 18', parent: 'Children', both: 'Adult and children' };
const shortDay = (d) => d.getDate() + ' ' + MKC.MONTHS[d.getMonth()].slice(0, 3) + (d.getFullYear() === new Date().getFullYear() ? '' : ' ' + d.getFullYear());
const flat = (s) => s.toLowerCase().replace(/’/g, "'");
const about = (a) => [COMING[a.who], ...(a.schools || []).map((s) => s.replace(/, Milton Keynes$/, '')), a.city && !isHome(a.city) && a.city, !a.confirmed && 'Email not confirmed'].filter(Boolean).join(' · ');
function drawAll() {
  const find = flat($('all-find').value.trim());
  const rows = everyone.filter((a) => flat([a.name, a.email, about(a)].join(' ')).includes(find)).map((a) => {
    const li = el('li'), top = el('div', 'mka-line'), mail = el('a', '', a.email), more = about(a); mail.href = 'mailto:' + a.email;
    const name = el('h2', '', a.name); if (!a.name) name.append(mail);
    top.append(name, el('time', '', shortDay(a.joined))); li.append(top);
    if (a.name) { const p = el('p'); p.append(mail); li.append(p); }
    if (more) li.append(el('p', '', more));
    return li;
  });
  $('all-list').replaceChildren(...(rows.length ? rows : [el('li', '', 'No match.')]));
}
$('all-find').addEventListener('input', drawAll);
$('all-open').addEventListener('click', () => run($('all-open'), async () => {
  everyone = await backend.accounts(); store.keep({ accounts: everyone.length }); $('v-all').textContent = everyone.length;
  $('all').querySelector('h1').textContent = everyone.length === 1 ? '1 account' : everyone.length + ' accounts';
  $('all-find').value = ''; $('all-find').hidden = everyone.length < 8; drawAll();
  history.pushState('all', ''); show('all', true);
}));

// ---------- for the owner: uniforms to send ----------
// Each has a button to mark it as sent, which deletes the home address for good, and, if the person isn't on the volunteer or staff list, one
// that adds them: parents know our DBS-checked volunteers by their uniform, so he should know who each one is for.
let kits = [], dropping = false;
const SIZES = [...kitSizes].map((i) => i.value);
const post = (k) => [k.address, k.town, k.postcode].join('\n');
function drawSend() {
  const wait = kits.filter((k) => k.postcode), sent = kits.filter((k) => !k.postcode).sort((a, b) => b.sent - a.sent), n = wait.length;
  const button = (k, text, look, job) => { const b = el('button', look, text); b.type = 'button'; b.setAttribute('aria-label', text + ': ' + k.name); b.addEventListener('click', () => job(b)); return b; };
  const change = async (b, job) => { if (await run(b, job)) { drawSend(); $('send').querySelector('h1').focus({ preventScroll: true }); } };
  const remove = (k) => button(k, 'Remove', 'mka-remove', (b) => { if (confirm('Remove ' + k.name + '?')) change(b, async () => { await backend.dropUniformOf(k.id); kits = kits.filter((x) => x !== k); }); });
  store.keep({ toSend: n || undefined }); $('v-send').textContent = n || '';
  $('send').querySelector('h1').textContent = (n || 'No') + (n === 1 ? ' uniform' : ' uniforms') + ' to send';
  const count = (some) => SIZES.map((s) => [some.filter((k) => k.size === s).length, s]).filter(([many]) => many).map((x) => x.join(' × ')).join(', ');
  $('send-sizes').textContent = [...Object.keys(FITS), undefined].map((f) => [FITS[f], count(wait.filter((k) => k.fit === f))]).filter(([, some]) => some).map(([f, some]) => (f ? f + ': ' : '') + some).join('\n'); $('send-sizes').hidden = !n;
  $('send-copy').hidden = !n; $('send-copy').textContent = n === 1 ? 'Copy address' : 'Copy ' + n + ' addresses';
  $('send-list').replaceChildren(...wait.map((k) => {
    const li = el('li'), top = el('div', 'mka-line'), mail = el('p'), a = el('a', '', k.email), acts = el('div', 'mka-acts'); a.href = 'mailto:' + k.email; mail.append(a);
    top.append(el('h2', '', k.name), el('b', '', shirt(k))); li.append(top, el('p', 'mka-post', post(k)), mail);
    if (k.sent) li.append(el('p', '', 'Had one on ' + shortDay(k.sent)));
    if (dropping) acts.append(remove(k));
    else {
      acts.append(button(k, 'Mark as sent', 'mka-act', (b) => { if (confirm('Sent ' + k.name + '’s uniform? Their address is then deleted.')) change(b, async () => { await backend.sentUniform(k.id); k.sent = new Date(); k.postcode = ''; }); }));
      if (!k.known) acts.append(button(k, 'Add to Volunteers', 'mka-act', async (b) => { if (await run(b, () => backend.addVolunteer(k.email.toLowerCase(), k.name))) { k.known = b.disabled = true; b.textContent = 'Added'; b.removeAttribute('aria-label'); } }));
    }
    li.append(acts); return li;
  }));
  $('send-done').hidden = !sent.length;
  $('send-sent').replaceChildren(...sent.map((k) => { const li = el('li'), top = el('div', 'mka-line'); top.append(el('h2', '', k.name), el('time', '', shirt(k) + ' · ' + shortDay(k.sent))); li.append(top); if (dropping) li.append(remove(k)); return li; }));
  $('send-share').className = n ? 'mka-link' : 'mka-btn mka-primary mka-top';
  $('send-edit').hidden = !kits.length; $('send-edit').textContent = dropping ? 'Done' : 'Remove someone';
}
$('send-open').addEventListener('click', () => run($('send-open'), async () => { kits = await backend.uniforms(); dropping = false; drawSend(); history.pushState('send', ''); show('send', true); }));
$('send-edit').addEventListener('click', () => { dropping = !dropping; drawSend(); });
$('send-copy').addEventListener('click', () => run($('send-copy'), async () => { await navigator.clipboard.writeText(kits.filter((k) => k.postcode).map((k) => [k.name, post(k), 'T-shirt: ' + shirt(k)].join('\n')).join('\n\n')); $('send-copy').textContent = 'Copied'; }));
$('send-share').addEventListener('click', async () => {   // the phone's share sheet or, where there is none, a copy of the link
  const url = location.origin + '/uniform', words = (t) => { $('send-share').textContent = t; };
  try { if (navigator.share) return await navigator.share({ url }); } catch (e) { if (e.name === 'AbortError') return; }   // they closed it
  try { await navigator.clipboard.writeText(url); words('Link copied'); } catch (e) { words(url); }
  setTimeout(words, 3000, 'Share the form');
});

// ---------- volunteering ----------
// A session is kept as '2027-01-06|bletchley' (its date, and its name in sessions.js).
const long = (d) => MKC.DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MKC.MONTHS[d.getMonth()] + (d.getFullYear() === new Date().getFullYear() ? '' : ' ' + d.getFullYear());
function sessionName(k) { const [day, which] = k.split('|'), s = MKC.SESSIONS[which]; return long(new Date(day + 'T12:00')) + (s ? ', ' + s.place : ''); }
let helped = [];
$('help-open').addEventListener('click', () => {
  const open = $('help-list').hidden;
  $('help-list').replaceChildren(...(helped.length ? [...helped].sort().reverse().map((k) => el('li', '', sessionName(k))) : [el('li', '', 'Your sessions will show here.')]));
  fold($('help-open'), $('help-list'), open);
});
// For session staff: tick who helped at a session.
let team = [], removing = false;
function drawTeam() {
  const at = $('team-session').value;
  $('team-list').hidden = !team.length; $('team-edit').hidden = !team.length;
  $('team-edit').textContent = removing ? 'Done' : 'Remove someone';
  $('team-list').replaceChildren(...team.map((v) => {
    const li = el('li'), row = el(removing ? 'div' : 'label', 'mka-row mka-plain'), name = el('span', '', v.name), side = el('b');
    name.append(el('small', '', sessionsText(v.sessions.length)));
    if (removing) {
      const b = el('button', 'mka-remove', 'Remove'); b.type = 'button'; b.setAttribute('aria-label', 'Remove ' + v.name); side.append(b);
      b.addEventListener('click', () => { if (confirm('Remove ' + v.name + ' and their history?')) run(b, async () => { await backend.dropVolunteer(v.email); team = team.filter((x) => x !== v); if (!team.length) removing = false; drawTeam(); }); });
    } else {
      const box = el('input'); box.type = 'checkbox'; box.checked = v.sessions.includes(at); side.append(box);
      box.addEventListener('change', async () => {
        const on = box.checked; box.disabled = true;
        try { await backend.helped(v.email, at, on); v.sessions = on ? [...v.sessions, at] : v.sessions.filter((k) => k !== at); name.lastChild.textContent = sessionsText(v.sessions.length); say(''); }
        catch (e) { box.checked = !on; say(MESSAGES[e.code] || 'That didn’t save. Try again.', true, $('team-list')); }
        box.disabled = false;
      });
    }
    row.append(name, side); li.append(row); return li;
  }));
}
$('team-open').addEventListener('click', () => run($('team-open'), async () => {
  team = (await backend.volunteers()).sort((a, b) => a.name.localeCompare(b.name)); removing = false;
  $('team-session').replaceChildren(...MKC.past(12).map((o) => { const k = MKC.dateKey(o.date) + '|' + o.key, n = el('option', '', sessionName(k)); n.value = k; return n; }));
  drawTeam(); history.pushState('team', ''); show('team', true);
}));
$('team-session').addEventListener('change', drawTeam);
$('team-edit').addEventListener('click', () => { removing = !removing; drawTeam(); });
$('team-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const button = $('team-form').querySelector('button'), name = tidy($('t-name').value), address = $('t-email').value.trim().toLowerCase();
  if (!name) { $('t-name').focus(); return say('Add their name.', true, button); }
  if (!/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(address)) { $('t-email').focus(); return say('Check their email address.', true, button); }
  if (team.some((v) => v.email === address)) { $('t-email').focus(); return say('They’re already on the list.', true, button); }
  if (await run(button, () => backend.addVolunteer(address, name))) { team.push({ email: address, name, sessions: [] }); team.sort((a, b) => a.name.localeCompare(b.name)); $('team-form').reset(); drawTeam(); say(name + ' is added.', false, button); }
});

// ---------- signing out, deleting ----------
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
if (came === 'uniform' && !linked()) history.replaceState(null, '', '#uniform');
if (link) show('new');
else if (came) { if (came === 'delete') $('wait').querySelector('h1').textContent = 'Deleting your account…'; show('wait'); }
else if (last) {
  me = { who: last, city: seen.city || HOME, ...(seen.schools ? { schools: seen.schools } : {}) };
  if (seen.email) user = { email: seen.email, password: seen.password, confirm: seen.confirm };
  if (!linked()) show('you'); draw();
} else if (!seen.email) show('in');
if (!link && !came && linked() && (last || seen.email)) show('uniform');   // its heading, until what they saved has arrived
// These can arrive after the page is up. One that is no longer true goes.
function extras() {
  const u = user, add = (k, job) => job.then((v) => { if (user && user.email === u.email) { store.keep({ [k]: v || undefined }); if (me) draw(); } }, () => {});
  if (me && hasChildren(me)) add('contact', backend.contact().then((c) => !!c));
  const chosen = backend.reminded();
  for (const [which, name] of Object.entries(SWITCHES)) add(name, chosen.then((v) => (pressed[which] ? store.me()[name] : v[which])));
  const role = backend.role();
  add('staff', role.then(Boolean)); add('owner', role.then((r) => r === 'owner')); add('accounts', role.then((r) => (r === 'owner' ? backend.howMany() : 0)));
  add('toSend', role.then((r) => (r === 'owner' ? backend.toSend() : 0)));
  add('uniform', backend.uniform().then((k) => k && (k.postcode ? shirt(k) : 'Sent')));
  add('plan', backend.plan());
  backend.volunteer().then((v) => { if (user && user.email === u.email) { helped = v ? v.sessions : []; store.keep({ helped: v ? helped.length : undefined }); if (me) draw(); } }, () => {});
}
async function onUser(u, why) {
  user = u;
  if (why) note = [MESSAGES[why], true];
  if (link) { if (!checked) { checked = true; backend.resetFor(link).then((address) => { $('new-email').value = address; }, (e) => { if (e.code === codes.expired) oldLink(); }); } return; }
  if (!u) { me = null; store.keep(null); password.value = ''; fold($('contact-open'), contactForm, false); contactForm.reset(); openSchool(false); kitForm.reset(); kit = null; called = ''; helped = []; pressed = {}; fold($('help-open'), $('help-list'), false); $('help-list').replaceChildren(); forget(); show('in'); if (note) { say(...note, $('google')); note = null; } return; }
  store.keep({ email: u.email, password: u.password, confirm: u.confirm || undefined, letter: undefined, photo: undefined, from: undefined });   // the last three: from when the header showed a photo
  try { me = await backend.load(); }
  catch (e) { if (linked()) { show('uniform'); openKit(); return; } if (me) { draw(); return; } show('who'); say('Couldn’t load your details. Check your connection and reload.', true, document.querySelector('.mka-choices')); return; }
  extras();
  if (!me) { store.keep({ who: '', city: '', schools: undefined }); if (!linked()) { show('who', true); return; } }
  else remember();
  if (linked()) { if (me) draw(); if (at !== 'uniform') show('uniform', true); await openKit(); if (note) { say(...note, $('uniform-note')); note = null; } return; }
  if ($('who').hidden || !last) show('you');
  draw();
  if (note) { say(...note, $('list')); note = null; }
}
(async () => {
  if (came) {
    const slow = setTimeout(() => { show('in'); say('Something went wrong. Try again.', true, $('google')); }, 20000);
    try {
      const back = await backend.returned();
      if (back && came !== 'delete') track(back.isNew ? 'sign_up' : 'login', 'Google');
      if (back && back.confirmed && came === 'delete') { await backend.removeNow(); note = ['Your account is deleted.', false]; }
    } catch (e) { if (e.code !== codes.closed) note = [MESSAGES[e.code] || 'Something went wrong. Try again.', true]; }
    clearTimeout(slow);
  }
  if (proof) {
    try { await backend.confirm(proof); note = ['Email confirmed.', false]; }
    catch (e) { note = [e.code === codes.expired ? 'That link has expired.' : 'Something went wrong. Try again.', true]; }
  }
  if (undo) {
    try {
      email.value = await backend.undo(undo); $('pass').hidden = false; $('forgot').hidden = false;
      note = ['Your email is ' + email.value + ' again. If you didn’t change it, press “Forgot password?” to choose a new password.', false];
    } catch (e) { note = [e.code === codes.expired ? 'That link has expired.' : 'Something went wrong. Try again.', true]; }
  }
  backend.onUser(onUser);
})();
