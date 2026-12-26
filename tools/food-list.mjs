// What food to bring to today's sessions, for the notification Galen gets just after midnight (tools/README.md, "Food").
//
//   node tools/food-list.mjs                which sessions with food are today ("NONE" if there are none)
//   node tools/food-list.mjs orders.json    the list for today, from Stripe's paid checkouts
//
// orders.json is Stripe's own answer (GetCheckoutSessions, status "complete", with data.payment_intent.latest_charge expanded),
// or several of them in a list. The schedule comes from assets/js/sessions.js and the food from assets/js/food.js, so a change
// there needs none here.  For testing: MK_NOW=2027-01-06 pretends it is that day.
process.env.TZ = 'Europe/London';
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const NOW = process.env.MK_NOW ? new Date(process.env.MK_NOW + 'T00:10:00').getTime() : Date.now();
class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } }

const box = { window: {}, Date: Clock };
vm.runInNewContext(read('assets/js/sessions.js'), box);
const M = box.window.MKC, js = read('assets/js/food.js'), from = js.indexOf('var AT ='), to = js.indexOf('var TRACES =');
if (from < 0 || to < from) throw new Error('food.js has changed shape: its settings must stay between "var AT =" and "var TRACES ="');
const F = vm.runInNewContext(js.slice(from, to) + ';({ AT: AT, PRICE: PRICE, SIZES: SIZES, EXTRAS: EXTRAS, DISHES: DISHES })');

const today = M.dateKey(new Clock());
const sessions = M.upcoming({ keys: F.AT, count: 50, months: 1, includeCancelled: true }).filter((o) => M.dateKey(o.date) === today);
const off = (o) => (o.cancelled ? ' (CANCELLED' + (o.reason && o.reason !== 'Cancelled' ? ': ' + o.reason : '') + ')' : '');
const file = process.argv[2];
if (!file) {
  console.log(sessions.length ? 'TODAY: ' + sessions.map((o) => o.session.place + off(o)).join(' and ') + '\nORDERS SINCE: ' + Math.floor(NOW / 1000 - 200 * 86400) : 'NONE');
  process.exit(0);
}

const answer = JSON.parse(fs.readFileSync(file, 'utf8')), pages = Array.isArray(answer) ? answer : [answer];
if (!pages.length || pages.some((p) => !p || !Array.isArray(p.data))) throw new Error('That file is not Stripe\'s list of checkouts');
if (pages[pages.length - 1].has_more) throw new Error('Stripe has more checkouts than are in the file: read the next page too');
const byCode = Object.fromEntries(Object.values(F.DISHES).map((d) => [d.code, d])), meal = new RegExp('^(\\d+)(' + Object.keys(byCode).join('|') + ')([' + Object.keys(F.PRICE).join('') + '])([' + Object.keys(F.EXTRAS).join('') + ']*)$');
const seen = new Set(), orders = [], odd = [];
for (const s of pages.flatMap((p) => p.data)) {
  const charge = s.payment_intent && s.payment_intent.latest_charge;
  if (!s.metadata || s.metadata.type !== 'session-food' || s.payment_status !== 'paid' || (charge && charge.refunded) || seen.has(s.id)) continue;
  seen.add(s.id);
  const parts = String(s.client_reference_id || '').split('_').slice(1), name = (s.customer_details && s.customer_details.name) || 'No name';
  const at = parts.filter((p) => /^\d{8}[a-z]+$/.test(p)), meals = parts.map((p) => meal.exec(p)).filter(Boolean);
  if (!at.length || !meals.length || at.length + meals.length !== parts.length) { odd.push(name); continue; }
  const due = at.length * meals.reduce((a, m) => a + m[1] * F.PRICE[m[3]], 0);
  orders.push({ at, name, meals, wrong: due * 100 !== s.amount_total, part: !!(charge && charge.amount_refunded) });
}

const low = (w) => w[0].toLowerCase() + w.slice(1), plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's'), out = [];
for (const o of sessions) {
  const id = today.replace(/-/g, '') + o.key, mine = orders.filter((x) => x.at.includes(id)), bring = {}, extra = {};
  if (!mine.length) { out.push(o.session.place + ' today: no food orders.' + (o.cancelled ? ' The session is cancelled.' : '')); continue; }
  let n = 0;
  for (const x of mine) for (const m of x.meals) {
    const k = low(F.SIZES[m[3]]) + ' ' + byCode[m[2]].name; n += +m[1]; bring[k] = (bring[k] || 0) + +m[1];
    for (const c of m[4]) extra[F.EXTRAS[c]] = (extra[F.EXTRAS[c]] || 0) + +m[1];
  }
  const count = (t) => Object.keys(t).sort().map((k) => t[k] + ' ' + (t === extra ? low(k) : k)).join(', ').replace(/cheddar/g, 'Cheddar');
  out.push(o.cancelled ? o.session.place + ' today is CANCELLED, but ' + plural(mine.length, 'food order') + ' (' + plural(n, 'meal') + ') still ' + (mine.length === 1 ? 'needs' : 'need') + ' a refund in Stripe.'
    : o.session.place + ' today, bring ' + plural(n, 'meal') + ' and cutlery: ' + count(bring) + '.' + (Object.keys(extra).length ? ' Extras: ' + count(extra) + '.' : ''));
  out.push(...mine.map((x) => '- ' + x.name + ': ' + x.meals.map((m) => m[1] + ' ' + low(F.SIZES[m[3]]) + ' ' + byCode[m[2]].name + (m[4] ? ' with ' + [...m[4]].map((c) => low(F.EXTRAS[c]).replace('cheddar', 'Cheddar')).join(' and ') : '')).join('; ') + (x.wrong ? ' (what they paid doesn\'t match: check it in Stripe)' : '') + (x.part ? ' (partly refunded: they may have cancelled this one, so check it in Stripe)' : '')));
}
if (odd.length && sessions.length) out.push('Couldn\'t read the order from ' + odd.join(', ') + ': look it up in Stripe.');
console.log(out.length ? out.join('\n') : 'NONE');
