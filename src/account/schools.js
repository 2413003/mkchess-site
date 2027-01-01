// Finds a school as people type: by name, area or postcode, however they spell it. It all happens on their own device.
// The list is assets/data/schools.json (tools/make-schools.mjs): [name, area, town, postcode], nearest to Milton Keynes first.
//   const find = finder(list);  find('st marys bed', 'Bedford')  gives { rows: [{ school, hit }], more, sure }, best first:
// hit says which words of the name to mark as typed, more is true when there were too many to give, and sure is true when what was typed is
// a postcode, or how a name or a place starts (when it isn't, theirs may not be on the list).
const MOST = 30;
const HOME = ['Home educated', '', '', ''];   // found like a school

const words = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'\u2018\u2019`]/g, '').match(/[a-z0-9]+/g) || [];
// Words that people add, leave out or swap ("Loughton Primary" is Loughton School): they help to put the results in order, and never rule one out.
const LOOSE = new Set(words('a and at for in of on the school schools primary secondary junior juniors infant infants first middle lower upper combined high college academy nursery pre preschool prep preparatory independent comprehensive community foundation campus sixth form church england cofe ce ceva c e va vc cp catholic roman rc voluntary aided controlled special centre mixed'));
const loose = (t, last) => LOOSE.has(t) || (last && [...LOOSE].some((w) => w.startsWith(t)));
const SAME = new Map([['mk', ['milton', 'keynes']], ['saint', ['st']], ['2', ['two']]]);   // what was typed, and what the list calls it

function apart(a, b, max) {   // letters to change, add, drop or swap to turn a into b
  if (Math.abs(a.length - b.length) > max) return 9;
  let p = [], q = [], r = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    p = q; q = r; r = [i]; let low = i;
    for (let j = 1; j <= b.length; j++) {
      r[j] = Math.min(q[j] + 1, r[j - 1] + 1, q[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) r[j] = Math.min(r[j], p[j - 2] + 1);
      low = Math.min(low, r[j]);
    }
    if (low > max) return 9;
  }
  return r[b.length];
}

export function finder(list) {
  const known = new Set();
  const all = [...list, HOME].map(([name, area, town, postcode], i) => {
    const N = words(name), P = words(area + ' ' + town), also = name === HOME[0] ? words('education ed schooled schooling homeschool homeschooled homeschooling ehe elective') : [];
    if (N.includes('st')) also.push('saint'); if (N.includes('saint')) also.push('st');
    if (N.some((w) => w === 'cofe' || w === 'ce' || w === 'ceva') || /church of england|c of e/i.test(name)) also.push('church', 'of', 'england', 'cofe', 'ce');
    for (const w of [...N, ...P]) known.add(w);
    const own = N.filter((w) => !LOOSE.has(w)), plain = N.filter((w, k) => k || w !== 'the');
    return { school: { name, area, town }, i, N, P, also, own: own.length || 1, first: plain[0], said: plain.join(' '), runs: [plain, P].flatMap((ws) => ws.map((_, k) => ws.slice(k).join(''))), short: plain.map((w) => w[0]).join(''), postcode: postcode.toLowerCase(), places: [area.toLowerCase(), town.toLowerCase()] };
  });

  const fit = (t, w) => (t === w ? 1 : w.startsWith(t) ? 0.7 : 0);
  const best = (t, ws) => ws.reduce((b, w) => Math.max(b, ...t.map((x) => fit(x, w))), 0);   // t: the word typed or, if nothing is called that, the ones it is nearest to
  const isKnown = (t) => { for (const w of known) if (w.startsWith(t)) return true; return t.length > 2 && all.some((s) => s.also.some((w) => w.startsWith(t))); };
  // The words that may have been meant by t: those nearest in spelling or, if loosely, any that are near.
  function near(t, last, loosely) {
    const max = t.length < 4 ? 0 : t.length < 7 ? 1 : 2; let top = max + 0.5, out = [];
    if (max) for (const w of known) {
      if (w.length < 4) continue;
      let n = apart(t, w, max); if (last && w.length > t.length) n = Math.min(n, apart(t, w.slice(0, t.length), max) + 0.4);
      if (w[0] !== t[0]) n += 0.5;
      if (n < top && !loosely) { top = n; out = []; }
      if (n <= top) out.push(w);
    }
    return out;
  }
  // For a word that is in no name or place: the nearest, or else what it starts with ("denby": Denbigh).
  function meant(t, last) {
    const out = near(t, last); if (out.length) return out;
    for (let n = t.length - 1; n >= Math.max(3, Math.ceil(t.length * 0.6)); n--) if (isKnown(t.slice(0, n))) return [t.slice(0, n)];
    return [t];
  }

  // Those that have the most of the words that matter, in order: how well the name fits, then the person's own town, then the nearest.
  function match(ts, q, city) {
    const firm = ts.map((t, k) => !loose(t[0], k === ts.length - 1)), any = firm.some(Boolean), need = any ? firm.filter(Boolean).length : ts.length; let most = 0;
    const rows = all.map((s) => {
      let hits = 0, score = 0, named = 0;
      ts.forEach((t, k) => {
        const n = Math.max(best(t, s.N), 0.9 * best(t, s.also)), p = best(t, s.P), must = firm[k] || !any;
        const v = Math.max(10 * n + (n && best(t, [s.first]) ? 3 : 0), 5 * p);
        if (must && v) { hits++; if (n) named++; }
        score += must ? v : v / 20;
      });
      if (hits > most) most = hits;
      score += 2 * Math.min(1, named / s.own);
      if (q && s.said.startsWith(q)) score += s.said === q ? 12 : 6;
      if (city && s.places.includes(city)) score += 2;
      return { s, hits, score };
    });
    return { most, need, rows: rows.filter((r) => r.hits && r.hits === most).sort((a, b) => b.score - a.score || a.s.i - b.s.i).map((r) => r.s) };
  }
  // A postcode, or the start of one: those that share the most of it. Someone typing their own gets the schools around them.
  function byPostcode(q) {
    const m = /^([a-z]{1,2}\d[a-z\d]?) +(\d[a-z]{0,2})$/.exec(q) || /^([a-z]{1,2}\d[a-z\d]?)(\d[a-z]{2})$/.exec(q);
    if (!m) return /^[a-z]{1,2}\d[a-z\d]?\d?$/.test(q) ? all.filter((s) => s.postcode.replace(' ', '').startsWith(q)) : [];
    const shared = (s) => { const own = s.postcode.split(' ')[1] || ''; let n = 0; while (n < m[2].length && own[n] === m[2][n]) n++; return n; };
    return all.filter((s) => s.postcode.split(' ')[0] === m[1]).map((s) => [shared(s), s]).sort((a, b) => b[0] - a[0] || a[1].i - b[1].i).map((x) => x[1]);
  }

  return (typed, town = '') => {
    const q = typed.toLowerCase().trim().replace(/\s+/g, ' '), city = town.toLowerCase(), ts = words(q).flatMap((w) => SAME.get(w) || [w]).map((w) => [w]), run = ts.join('');
    const starts = (s) => s.runs.some((x) => x.startsWith(run)), post = byPostcode(q), sure = /^[a-z]{1,2}\d[a-z\d]? ?(\d[a-z]{0,2})?$/.test(q) || all.some(starts);
    const give = (rows, ts) => ({ sure, more: rows.length > MOST, rows: rows.slice(0, MOST).map((s) => ({ school: s.school, hit: ts.flat() })) });
    if (!run || post.length) return give(post, []);
    const ends = (k) => k === ts.length - 1, r = match(ts, ts.filter((t, k) => k || t[0] !== 'the').join(' '), city);
    const got = new Set(r.most === r.need ? r.rows : []);
    if (run.length > 4) for (const s of all) if (starts(s)) got.add(s);   // "jubileewood", "green leys"
    if (!got.size && /^[a-z]{3,5}$/.test(q)) for (const s of all) if (s.short.startsWith(q)) got.add(s);   // "sbe"
    if (got.size) return give([...got], ts);
    // Nothing has all of it as typed: try what the unknown words may have meant, then what any of them may have, then whatever has most of it.
    const fixed = ts.map((t, k) => (isKnown(t[0]) ? t : meant(t[0], ends(k)))), x = match(fixed, '', city); if (x.most === x.need) return give(x.rows, fixed);
    const any = fixed.map((t, k) => [...t, ...near(t[0], ends(k), true)]), y = match(any, '', city); if (y.most === y.need) return give(y.rows, any);
    return give(x.most >= x.need / 2 ? x.rows : [], fixed);
  };
}
// How many letters of a word of a school's name were typed, to mark them.
export const letters = (word, hit) => { const w = words(word)[0] || ''; return hit.reduce((n, t) => (w.startsWith(t) && t.length > n ? t.length : n), 0); };
