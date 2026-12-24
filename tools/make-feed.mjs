// Writes calendar.ics: the feed people add to their own calendar ("Add to calendar" in the calendar).
//
// It holds every session for the next two years, worked out from the one schedule in
// assets/js/sessions.js, so it can never disagree with the site. A cancelled session stays in
// the feed, retitled "Cancelled: ...", so anyone who had it in their calendar sees that it is off.
//
//   node tools/make-feed.mjs           rewrite calendar.ics   (do this after every change to sessions.js)
//   node tools/make-feed.mjs --check   change nothing; exit 1 if calendar.ics no longer matches the schedule
//
// Calendar apps re-read the file about once a day, so a change shows up in people's calendars
// within a day or so of being published.
process.env.TZ = 'Europe/London';   // "today" and every date below are London dates
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'calendar.ics');
const SITE = 'https://mkchess.co.uk/';
const MONTHS_AHEAD = 24;

// For testing only: MK_NOW=2027-06-01 pretends it is that day.
const NOW = process.env.MK_NOW ? new Date(process.env.MK_NOW).getTime() : null;
class Clock extends Date { constructor(...a) { if (a.length || NOW === null) super(...a); else super(NOW); } static now() { return NOW === null ? Date.now() : NOW; } }

// Run the schedule exactly as a browser would, and take its MKC object.
const sandbox = { window: {}, Date: Clock };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'assets/js/sessions.js'), 'utf8'), sandbox);
const M = sandbox.window.MKC;

const esc = (t) => String(t).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
// A line may be at most 75 bytes; longer ones continue on the next line after a space.
function fold(line) {
  const out = []; let cur = '', bytes = 0;
  for (const ch of line) {
    const n = Buffer.byteLength(ch);
    if (bytes + n > (out.length ? 74 : 75)) { out.push(cur); cur = ''; bytes = 0; }
    cur += ch; bytes += n;
  }
  out.push(cur);
  return out.join('\r\n ');
}
const stampNow = new Clock().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');

const sessions = M.upcoming({ count: 100000, months: MONTHS_AHEAD, includeCancelled: true });
const lines = [
  'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MK Chess//Sessions//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
  'X-WR-CALNAME:MK Chess', 'NAME:MK Chess',
  'X-WR-CALDESC:' + esc('Chess sessions in Milton Keynes. ' + SITE), 'DESCRIPTION:' + esc('Chess sessions in Milton Keynes. ' + SITE),
  'X-WR-TIMEZONE:Europe/London', 'REFRESH-INTERVAL;VALUE=DURATION:PT12H', 'X-PUBLISHED-TTL:PT12H'
];
for (const o of sessions) {
  const s = o.session, url = SITE + s.page;
  const title = s.title + ' \u2013 ' + s.place;
  const where = [s.venue.name, s.venue.street, s.venue.locality + ' ' + s.venue.postcode].join(', ');
  const why = o.cancelled ? ('Cancelled' + (o.reason && o.reason !== 'Cancelled' ? ' \u00b7 ' + o.reason : '')) : '';
  lines.push('BEGIN:VEVENT',
    'UID:' + o.key + '-' + M.dateKey(o.date) + '@mkchess.co.uk',
    'DTSTAMP:' + stampNow,
    'DTSTART:' + M.utcStamp(o, 'start'), 'DTEND:' + M.utcStamp(o, 'end'),
    'SUMMARY:' + esc(o.cancelled ? 'Cancelled: ' + title : title),
    'LOCATION:' + esc(where),
    'DESCRIPTION:' + esc((o.cancelled ? why : s.summary) + '\n' + url),
    'URL:' + url);
  if (o.cancelled) lines.push('TRANSP:TRANSPARENT');   // a cancelled session does not block out the time
  lines.push('END:VEVENT');
}
lines.push('END:VCALENDAR');
const text = lines.map(fold).join('\r\n') + '\r\n';

// Compare two versions of the file session by session, ignoring the time-of-writing stamp.
const events = (t) => { const m = new Map(); for (const b of t.split(/(?=BEGIN:VEVENT\r?\n)/).slice(1)) { const uid = (/^UID:(.*?)\r?$/m.exec(b) || [])[1]; if (uid) m.set(uid, b.replace(/^DTSTAMP:.*\r?\n/m, '').replace(/END:VCALENDAR\r?\n?$/, '')); } return m; };
const dateOf = (uid) => (/-(\d{4}-\d{2}-\d{2})@/.exec(uid) || [])[1] || '';
const old = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
const was = events(old), now = events(text);
const first = sessions[0], last = sessions[sessions.length - 1];
const span = sessions.length + ' sessions, ' + M.dateKey(first.date) + ' to ' + M.dateKey(last.date) + ', ' + sessions.filter((o) => o.cancelled).length + ' cancelled';

if (process.argv.includes('--check')) {
  // Out of date = a session the file already covers has changed, appeared or gone.
  // Sessions that have simply gone by, and the months not yet added at the far end, do not count.
  const from = M.dateKey(first.date), to = [...was.keys()].map(dateOf).sort().pop() || '';
  const wrong = [];
  for (const [uid, ev] of now) if (dateOf(uid) <= to && was.get(uid) !== ev) wrong.push(uid);
  for (const uid of was.keys()) if (dateOf(uid) >= from && !now.has(uid)) wrong.push(uid);
  const monthsLeft = to ? Math.round((new Date(to) - new Date(from)) / 2629800000) : 0;
  if (!was.size || wrong.length) { console.log('calendar.ics is OUT OF DATE (' + (wrong.slice(0, 5).join(', ') || 'missing') + '): run  node tools/make-feed.mjs'); process.exit(1); }
  console.log('calendar.ics matches the schedule and runs to ' + to + ' (' + monthsLeft + ' months ahead)' + (monthsLeft < 12 ? '. Under a year left: run  node tools/make-feed.mjs' : ''));
  process.exit(monthsLeft < 12 ? 1 : 0);
}
const same = was.size === now.size && [...now].every(([uid, ev]) => was.get(uid) === ev);
if (same) console.log('calendar.ics already up to date: ' + span);
else { fs.writeFileSync(OUT, text); console.log('calendar.ics written: ' + span + ', ' + Buffer.byteLength(text) + ' bytes'); }
