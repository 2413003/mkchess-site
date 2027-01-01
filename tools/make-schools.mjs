// Writes assets/data/schools.json: every school people can choose on the account page, nearest to Milton Keynes first.
//
// It is made from the government's own register of schools, updated every day ("Get Information about Schools", Department for
// Education). Every school and college that is open and within 30 miles of the middle of Milton Keynes goes in. Universities,
// prisons and language schools for adults, which the register also has, don't.
//
//   node tools/make-schools.mjs                 fetch the latest register (60 MB, not kept) and rewrite the list
//   node tools/make-schools.mjs register.csv    the same, from a copy already downloaded ("Establishment fields CSV" at
//                                               get-information-schools.service.gov.uk/Downloads)
//
// Do it each September, when new schools open (a scheduled task does, on the 15th), and push. The list is the only file that changes, and
// nothing needs building: the page fetches it by name. It says what is new, gone and renamed. What people have already chosen is kept as
// words, so nothing of theirs changes. If anything looks wrong it stops and leaves the list as it was. From one September to the next, in the
// ten years to 2026, at most 15 schools were new, 21 went and 23 changed name, so over 50 of any is wrong too. If it is really right (after
// changing MILES, say), add --sure.
import fs from 'node:fs'; import path from 'node:path'; import { ROOT } from './lib/paths.mjs'; import { finder } from '../src/account/schools.js';

const OUT = path.join(ROOT, 'assets/data/schools.json');
const MILES = 30, MIDDLE = [485200, 238900];   // Central Milton Keynes, on the Ordnance Survey's grid, in metres
const NOT_SCHOOLS = ['Higher education institutions', 'Secure units', 'Miscellaneous', 'Welsh establishment', 'Offshore schools', 'British schools overseas', 'Children’s centre', 'Children’s centre linked site', 'Online provider'];

// ---------- the register ----------
async function register() {
  const file = process.argv.slice(2).find((a) => a !== '--sure');
  if (file) return [fs.readFileSync(file), (/(\d{4})-?(\d\d)-?(\d\d)/.exec(path.basename(file)) || ['']).slice(1).join('-') || path.basename(file)];
  for (let back = 0; back < 14; back++) {   // some days have none
    const day = new Date(Date.now() - back * 864e5).toISOString().slice(0, 10);
    const r = await fetch('https://ea-edubase-api-prod.azurewebsites.net/edubase/downloads/public/edubasealldata' + day.replaceAll('-', '') + '.csv');
    if (r.ok) return [Buffer.from(await r.arrayBuffer()), day];
  }
  throw new Error('No register found for the last two weeks. Download it by hand (see the top of this file).');
}
function* lines(text) {   // one list of values per line; a value in quotes can hold commas, line breaks and ""
  let row = [], i = 0;
  while (i < text.length) {
    let v;
    if (text[i] === '"') { let j = i + 1; for (;;) { j = text.indexOf('"', j); if (j < 0) throw new Error('The register stops half way.'); if (text[j + 1] !== '"') break; j += 2; } v = text.slice(i + 1, j).replaceAll('""', '"'); i = j + 1; }
    else { let j = i; while (j < text.length && text[j] !== ',' && text[j] !== '\n' && text[j] !== '\r') j++; v = text.slice(i, j); i = j; }
    row.push(v);
    if (text[i] === ',') i++; else { if (text[i] === '\r') i++; i++; yield row; row = []; }
  }
  if (row.length) yield row;
}

// ---------- tidying ----------
const small = new Set(['and', 'of', 'the', 'on', 'in', 'at', 'for', 'with', 'by', 'le', 'upon', 'under']);
const title = (s) => s.toLowerCase().replace(/[a-z’']+/g, (w, i) => (i && small.has(w) ? w : w[0].toUpperCase() + w.slice(1)));
const tidy = (s) => { s = s.replace(/['\u2018`]/g, '\u2019').replace(/\s+/g, ' ').replace(/\s+,/g, ',').replace(/^[\s,.]+|[\s,.]+$/g, '').replace(/\bSt\. ?(?=[A-Z])/g, 'St '); return s && (s === s.toUpperCase() || s === s.toLowerCase()) && /[a-z]{2}/i.test(s) ? title(s) : s; };
// The register's address lines hold anything: the area, but also streets, buildings, counties and the school's own name. Only an area is of use.
const COUNTIES = /^(north |west |central )?(beds|bedfordshire|bucks|buckinghamshire|herts|hertfordshire|northants|northamptonshire|oxon|oxfordshire|cambs|cambridgeshire|warks|warwickshire|leics|leicestershire|england|uk)$/i;
const NOT_A_PLACE = /\d|\b(road|rd|street|lane(?! end)|ln|drive|way|avenue|ave|close|crescent|boulevard|terrace|walk|mews|groveway|parade|approach|highway|row|campus|school|schools|college|academy|nursery|centre|house|building|buildings|block|unit|site|floor|suite|office|offices|hospital|church(?! end)|convent|mansion|off|opposite|behind|c\/o|department|education|trust|business|industrial|trading|technology|innovation)\b/i;

const [bytes, from] = await register();
const all = lines(new TextDecoder('windows-1252').decode(bytes)), heads = (all.next().value || []).map((h) => h.replace(/^\uFEFF/, ''));
const wanted = { name: 'EstablishmentName', type: 'TypeOfEstablishment (name)', status: 'EstablishmentStatus (name)', a: 'Locality', b: 'Address3', town: 'Town', postcode: 'Postcode', council: 'LA (name)', east: 'Easting', north: 'Northing' };
const at = Object.fromEntries(Object.entries(wanted).map(([k, h]) => { const i = heads.indexOf(h); if (i < 0) throw new Error('The register has no column called ' + h + ' any more.'); return [k, i]; }));
const open = [...all].filter((row) => /^Open/.test(row[at.status]) && !NOT_SCHOOLS.includes(tidy(row[at.type])));
// The newest schools have no position in the register yet, so theirs comes from their postcode.
const unplaced = open.filter((row) => !row[at.east] && row[at.postcode]);
for (let i = 0; i < unplaced.length; i += 100) {
  const some = unplaced.slice(i, i + 100), r = await fetch('https://api.postcodes.io/postcodes?filter=eastings,northings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ postcodes: some.map((row) => row[at.postcode]) }) });
  (await r.json()).result.forEach((x, n) => { if (x.result) { some[n][at.east] = x.result.eastings; some[n][at.north] = x.result.northings; } });
}
const near = [];
for (const row of open) {
  const miles = row[at.east] ? Math.hypot(row[at.east] - MIDDLE[0], row[at.north] - MIDDLE[1]) / 1609.344 : Infinity;
  if (miles <= MILES) near.push({ miles, ...Object.fromEntries(Object.entries(at).map(([k, i]) => [k, k === 'postcode' ? row[i].toUpperCase().trim() : tidy(String(row[i]))])) });
}
near.sort((x, y) => x.miles - y.miles || x.name.localeCompare(y.name));

const plain = (s) => s.toLowerCase().replace(/[^a-z]+/g, '');
const noNear = (s) => s.replace(/^(nr|near)\.? /i, ''), without = (s, t) => (t && s.endsWith(', ' + t) ? s.slice(0, -t.length - 2) : s);
const towns = new Set(near.map((s) => noNear(s.town)).filter((t) => t && !COUNTIES.test(t)));
const same = (t) => ({ Letchworth: 'Letchworth Garden City' })[t] || t;
for (const s of near) {
  s.at = same([s.town, s.b, s.a].map(noNear).find((t) => towns.has(t)) || '');
  s.place = [s.a, s.b].map((p) => without(noNear(p), s.at)).find((p) => p && p !== s.at && !COUNTIES.test(p) && !NOT_A_PLACE.test(p) && plain(p) !== plain(s.name)) || '';
  if (s.at === 'Bletchley') s.place = s.at, s.at = 'Milton Keynes';   // part of it, whatever the address says
  if (!s.at) s.at = s.place || s.council, s.place = '';
  s.name = without(without(s.name, s.at), s.place);   // said once is enough
}

// ---------- writing it ----------
// Each is [name, area, town, postcode]. A person's choice is kept as "name, town", so that has to belong to one school alone. When two share
// it, their area tells them apart, or else their postcode. (At one postcode too it is one school, which the register has twice for a while
// as it becomes an academy.)
const called = (x) => x[0] + ', ' + x[2];
const list = near.map((s) => [s.name, s.place, s.at, s.postcode]).filter((x, i, all) => all.findIndex((y) => called(y) === called(x) && y[3] === x[3]) === i);
for (const c of new Set(list.map(called).filter((c, i, all) => all.indexOf(c) !== i))) {
  const same = list.filter((x) => called(x) === c), areas = new Set(same.map((x) => x[1]).filter(Boolean)).size === same.length;
  for (const x of same) x[0] += ' (' + (areas ? x[1] : x[3]) + ')';
}
const here = list.filter((x) => x[2] === 'Milton Keynes').length;
if (list.length < 1200 || list.length > 2000 || here < 90) throw new Error(list.length + ' schools, ' + here + ' of them in Milton Keynes: that can’t be right, so nothing was changed.');
const find = finder(list), lost = list.filter((x) => !find(x[0] + ' ' + x[2]).rows.some((r) => r.school.name === x[0] && r.school.town === x[2]));
if (lost.length) throw new Error('These don’t come up when their own name is typed, so nothing was changed: ' + lost.map(called).join('; '));
const old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')).schools : [], was = new Set(old.map(called)), is = new Set(list.map(called));
const gone = old.filter((x) => !is.has(called(x))), fresh = list.filter((x) => old.length && !was.has(called(x)));
// One gone and one new at the same postcode is the same school with a new name.
const there = (all, x) => all.filter((y) => y[3] === x[3]), renamed = gone.filter((x) => there(gone, x).length === 1 && there(fresh, x).length === 1).map((x) => [x, there(fresh, x)[0]]);
const New = fresh.filter((x) => !renamed.some((r) => r[1] === x)), Gone = gone.filter((x) => !renamed.some((r) => r[0] === x));
if (Math.max(New.length, Gone.length, renamed.length) > 50 && !process.argv.includes('--sure')) throw new Error(`${New.length} new, ${Gone.length} gone and ${renamed.length} renamed: far more than in a normal year, so nothing was changed.`);
const say = (what, rows) => (rows.length ? '\n' + what + ' (' + rows.length + '):\n  ' + rows.join('\n  ') : '');

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, '{"from":' + JSON.stringify('Get Information about Schools, Department for Education, ' + from) + ',\n"licence":"Contains public sector information licensed under the Open Government Licence v3.0: https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/",\n"schools":[\n' + list.map((x) => JSON.stringify(x)).join(',\n') + '\n]}\n');
console.log(list.length + ' schools within ' + MILES + ' miles, from the register of ' + from + '. Nearest first:'
  + (say('New', New.map(called)) + say('Gone', Gone.map(called)) + say('New name', renamed.map(([a, b]) => called(a) + ' is now ' + called(b))) || '\nNothing new, gone or renamed.'));
