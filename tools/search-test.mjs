#!/usr/bin/env node
/*
  Checks what search finds: things people really type, and what should come up first (or be in the list). Then how it opens on a
  phone: the box must start exactly where the magnifying glass is, end where it should, and leave nothing behind when it closes.

    CHROME_PATH=/usr/bin/google-chrome node tools/search-test.mjs            check them all
    CHROME_PATH=/usr/bin/google-chrome node tools/search-test.mjs "chess for kids"     show what one search finds

  Run it after changing anything in src/search. When Google Analytics shows people searching for something that finds the
  wrong thing or nothing (events "search" and "search_no_results"), add the words in src/search/pages.mjs and a line here.
  The date is fixed at Wednesday 30 December 2026, so the answers don't change with the calendar.
*/
import { launch } from './lib/browser.mjs';
import { serve } from './lib/serve.mjs';
import { ROOT } from './lib/paths.mjs';

const B = "Play Chess · Bletchley", N = 'Play Chess · National Badminton Centre', U = 'Learn Chess · Unity Place', L = "Adults' Chess · Lion & Sun", W = "Adults' Chess · Willen Lake";
const M = 'Membership', MM = 'Manage membership', C = 'Calendar', V = 'Volunteer', S = 'School chess clubs', A = 'Account', J = 'Careers', ASK = 'Contact';
// [typed, first result, others that must be there, words the first result's line must have]
const WANT = [
  ['', B, [L, N, U, M, C]], ['chess', B, [L, N, U]], ['chess club', B, [L, N, U]], ['mk chess', B], ['chess club milton keynes', B, [L, N, U]], ['sessions', B], ['events', B], ['when is it', B],
  ['next session', B, [L, N, U]], ['what time', B, [U]], ['tonight', B], ['today', B],
  // places
  ['b', B], ['ble', B], ['bletchley', B, [], 'Wed 6 January, 6:00–7:30pm'], ['play chess bletchley', B], ['unity', U, [], 'Fri 29 January'], ['unity place', U], ['central', U], ['city centre', U], ['badminton', N, [], 'Thu 14 January'], ['nbc', N], ['courtside lounge', N], ['lion', L, [], 'Thu 7 January, 6:00–8:00pm'],
  ['lion and sun', L], ['lion & sun', L], ['pub', L], ['wolverton', L], ['willen', W, [], 'Paused'], ['lake', W], ['mk3', B], ['MK9 1UP', U], ['mk8 9la', N], ['grafton gate', U],
  // what and who for
  ['learn', U], ['play', B, [N]], ['lessons', U], ['chess lessons', U], ['coaching', U], ['coach', U], ['beginner', U], ['beginners', U], ['improve', U], ['teacher', U], ['gary kenworthy', U], ['adults', L, [W]], ["adults'", L], ['adult chess', L], ['over 18', L],
  ['kids', B, [N, U]], ['chess for kids', B, [N, U]], ['children', B, [N, U]], ['junior chess club', B, [N, U]], ['kids lessons', U], ['teenagers', B], ['family', B], ['casual game', B],
  // days and dates
  ['wednesday', B], ['weds', B], ['thursday', L, [N]], ['friday', U], ['sunday', W], ['january', B, [L, N, U]], ['february', B, [L, N, U], 'Wed 3 February'], ['14 january', N, [L], 'Thu 14 January'], ['jan 29', U, [], 'Fri 29 January'], ['31 december', L, [], 'cancelled'], ['tomorrow', L, [], "Tomorrow, cancelled · New Year's Eve"],
  // questions the pages answer
  ['parking', B, [L, N, U, W], 'Free parking'], ['bletchley parking', B, [], 'Free parking'], ['is there parking at unity place', U, [], 'Free parking'], ['train', B, [U], 'station'], ['station', B, [U], 'station'], ['what do i need to bring', B, [N, U], 'We provide everything'], ['chess set', B, [], 'chess sets'],
  ['drop off', 'Safety', [B, U], 'except Bletchley'], ['under 16', 'Safety', [B, U], 'except Bletchley'], ['drop off badminton', 'Safety', [], 'except Bletchley'], ['drop off bletchley', B, ['Safety'], 'No. A parent'], ['drop off unity place', U, [], 'Yes'], ['can i leave my child', B, [U, 'Safety'], 'parent'], ['parents', 'Safety', [B, M], 'except Bletchley'], ['do parents have to stay', 'Safety', [B], 'except Bletchley'], ['must kids be accompanied', B, ['Safety'], 'parent'], ['are under 16s allowed', 'Safety', [B, U]], ['do parents need membership', M, [], 'Do parents need an additional membership? No, only players'], ['do i need to book', B, [U, N], 'just turn up'], ['toilets', N, [], 'toilets'], ['wifi', N, [], 'WiFi'], ['food', B, [L], 'Food and drink'], ['food order', B, [], 'Food and drink'], ['new year', C], ["new year's eve", C], ['central station', U, [], 'station'], ['meet people', B, [N], 'meet'], ['new to chess', B, [N], 'teach'], ['address', B, [L, N, U]], ['how many people', L, [], '2 to 8 people'],
  ['chess robots', M, [], 'robots'], ['robot', M, [], 'robots'], ['chess clock', M, [], 'clocks'], ['wheelchair', 'For all', [], 'wheelchair accessible'], ['autism', 'For all', [], 'neurodiverse'], ['sen', 'For all'], ['minimum age', B], ['photos', 'Instagram'], ['dbs', 'Safety'], ['dbs checked', 'Safety'], ['first aid', 'Safety', [], 'first-aid'],
  ['what day is it on', B, [L, N, U]], ['which day is bletchley', B], ['what time does it start', B, [L, N, U], '6:00'], ['directions to unity place', U, [], 'directions'], ['what age', B, [], 'ges'], ['6 year old', 'For all', [], 'from age 6'], ['chess club for 5 year old', 'For all', [], 'from age 6'], ['special needs', 'For all'], ['can adults play', L], ['advanced', 'For all'],
  ['next wednesday', B], ['this week', B], ['7 january', L, [], 'Thu 7 January'], ['friday 29th', U], ['is it cancelled', C], ['bank holiday', C], ['training', U], ['car park', B, [U, N], 'parking'],
  // joining and paying
  ['membership', M, [MM], '£2.99'], ['member', M], ['price', M], ['cost', M, [B]], ['how much does it cost', M, [B]], ['is it free', M, [B]], ['free', M, [B]], ['join', M, [A]], ['pro', M], ['2.99', M], ['£9.99', M], ['subscription', M],
  ['cancel', MM], ['cancel membership', MM], ['cancel my subscription', MM, [M]], ['manage membership', MM], ['change card', MM], ['refund', ASK],
  ['login', A], ['log in', A], ['sign in', A], ['password', A], ['delete account', A], ['my account', A], ['emergency contact', A], ['notifications', A], ['newsletter', A], ['unsubscribe', A],
  // the rest
  ['calendar', C], ['calender', C], ['dates', C], ['schedule', C], ['timetable', C], ['opening times', B, [C]], ['christmas', C], ['cancelled', C], ['map', C],
  ['volunteer', V], ['volunteering', V], ['how to volunteer', V], ['duke of edinburgh', V, [], 'Yes'], ['dofe', V, [], 'Yes'], ['help', V, [ASK]],
  ['jobs', J, ['Session Leader', 'Cook']], ['careers', J], ['work', J], ['vacancies', J], ['session leader', 'Session Leader'], ['cook', 'Cook'], ['salary', 'Session Leader', ['Cook']],
  ['school', S], ['schools', S], ['school club', S], ['after school club', S], ['primary school', S], ['ks2', S], ['teachers', U, [S]], ['insurance', S],
  ['safety', 'Safety'], ['safeguarding', 'Safety'], ['about', 'About MK Chess'], ['about mk chess', 'About MK Chess'], ['who runs mk chess', 'Our story'], ['galen', 'Our story'], ['history', 'Our story'], ['charity', 'About MK Chess'],
  ['contact', ASK], ['email', ASK], ['phone number', ASK], ['privacy', 'Privacy'], ['cookies', 'Privacy'], ['instagram', 'Instagram'], ['facebook', 'Facebook'], ['meetup', 'Meetup'], ['social media', 'Instagram'],
  // near misses
  ['bletchly', B], ['blechley', B], ['badmington', N], ['wensday', B], ['thursdy', L], ['membrship', M], ['volenteer', V], ['volunter', V], ['adresss', B], ['shcool', S], ['skool', S], ['safegaurding', 'Safety'], ['carreers', J], ['jobz', J], ['calander', C], ['begginer', U], ['loin and sun', L], ['willem lake', W], ['acount', A], ['wolverten', L], ['parkin', B],
  // things MK Chess doesn't have, or doesn't want found yet: nothing, not something wrong
  ...['tournament', 'tennis', 'scrabble', 'poker', 'swimming', 'xqzv', 'puzzle', 'openings theory', 'chilli con carne', 'online'].map((q) => [q, null]),
];

const s = await serve(ROOT), b = await launch();
const c = await b.newContext({ timezoneId: 'Europe/London', viewport: { width: 1280, height: 800 } }), p = await c.newPage();
await p.clock.setFixedTime(new Date('2026-12-30T20:00:00Z'));
await p.goto(s.url + 'search/'); await p.waitForFunction(() => window.mkFind && window.mkFind.find);
const ask = (q) => p.evaluate((x) => { const r = window.mkFind.find(x); return { rows: r.rows.slice(0, 6).map((y) => [y.e.title, y.line.replace(/\u2060/g, '')]), fixed: r.fixed || '' }; }, q);
let bad = 0;
if (process.argv[2]) { const r = await ask(process.argv.slice(2).join(' ')); console.log((r.fixed ? 'Showing results for ' + r.fixed + '\n' : '') + (r.rows.map(([t, l]) => t + '\n    ' + l).join('\n') || 'No results')); } else {
  for (const [q, first, also = [], says] of WANT) {
    const { rows, fixed } = await ask(q), names = rows.map((r) => r[0]), why = [];
    if (first === null) { if (rows.length) why.push('should find nothing'); } else {
      if (names[0] !== first) why.push('first should be ' + first);
      for (const x of also) if (!names.includes(x)) why.push('should have ' + x);
      if (says && !(rows[0]?.[1] || '').includes(says)) why.push('should say "' + says + '"');
    }
    if (why.length) { bad++; console.log(`✗ ${q || '(nothing typed)'}: ${why.join('; ')}\n    found${fixed ? ' (as "' + fixed + '")' : ''}: ${rows.map((r) => r.join(' | ')).join('\n           ') || 'nothing'}`); }
  }
  console.log(`${WANT.length - bad} of ${WANT.length} searches find the right thing.`);
  let odd = 0; const say = (why) => { odd++; console.log('✗ on a phone: ' + why); };
  for (const [path, w] of [['', 320], ['', 390], ['bletchley/', 390], ['account/', 600], ['search/?q=kids', 390]]) {
    const k = await b.newContext({ viewport: { width: w, height: 800 }, isMobile: true, hasTouch: true }), g = await k.newPage();
    await g.goto(s.url + path); await g.waitForFunction(() => window.mkFind && window.mkFind.show);
    const [from, to, end] = await g.evaluate(async () => {
      const f = document.getElementById('mk-find'), page = f.classList.contains('is-page'), mid = (e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width].map(Math.round).join(); };
      const start = page ? f.querySelector('.mk-find-box') : document.querySelector('.mk-lens svg'), box = page ? start : f.querySelector('.mk-find-go svg'), a = mid(start);
      if (page) f.q.focus(); else document.querySelector('.mk-lens').click();
      const moving = document.getAnimations().filter((x) => x.effect.target.closest('#mk-find')); moving.forEach((x) => { x.pause(); x.currentTime = Math.min(0, x.effect.getComputedTiming().delay); }); const c = mid(box); moving.forEach((x) => x.finish());
      return [a, c, document.activeElement === f.q && f.querySelectorAll('.mk-f').length > 0 && !f.classList.contains('is-off') && getComputedStyle(f.querySelector('.mk-find-go')).visibility === 'hidden'];   // no magnifying glass in the box once it is open
    });
    if (from !== to) say(`${path || 'home'} at ${w}px: the box starts at ${to}, not ${from}`); if (!end) say(`${path || 'home'} at ${w}px: not ready to type in, or still showing the magnifying glass`);
    await g.tap('.mk-find-back'); await g.waitForTimeout(500);
    const left = await g.evaluate(() => { const f = document.getElementById('mk-find'), m = document.querySelector('.mk-lens'); return f.className.replace('is-page', '') + document.documentElement.style.overflow + (m ? m.style.opacity : ''); });
    if (left) say(`${path || 'home'} at ${w}px: left behind after closing: ${left}`); await k.close();
  }
  if (!odd) console.log('On a phone it opens from the magnifying glass and closes back into it.'); bad += odd;
}
await b.close(); s.close(); process.exit(bad ? 1 : 0);
