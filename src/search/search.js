/*
  MK Chess search: finds pages and answers as people type, and fills the results page (search/).

  This is the source. The site loads assets/js/search.js, written from it by  node tools/make-search.mjs  (see there), and
  only once the page is in, so no page is slower for having it. The box itself, and opening and closing it, are in
  every page's header: "Search" in the script at the top of <body>, which leaves what this file needs in window.mkFind.
*/
(function () {
  'use strict';
  var F = window.mkFind, d = document, DATA = __DATA__;
  if (!F || F.show) return;
  var MKC = window.MKC, list = F.list, box = F.box, page = d.getElementById('mk-results');
  var MOST = 6;          // suggestions at once: as many as fit above a phone's keyboard

  // ---------- words ----------
  function words(s) {
    return (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'\u2019\u2018`]/g, '').replace(/\bwi-fi\b/g, 'wifi').replace(/\bnew year\w*/g, 'newyear').match(/[a-z0-9]+(?:\.\d+)?/g) || [];
  }
  function stem(w) { return w.length > 3 ? w.replace(/ies$/, 'y').replace(/([^s])s$/, '$1') : w; }
  var PLAIN = {}; words(DATA.plain).forEach(function (w) { PLAIN[w] = 1; });

  // How well the typed word t fits the word w: the word itself, or its start, as the last word may not be finished.
  // A start counts for less when what was typed is a word of its own: "train" is a train before it is training.
  var known = {};        // every word search knows, and where the best place it is found is: 3 a name, 2 a word for it, 1 a fact
  function fit(t, w, last) {
    if (t === w || stem(t) === stem(w)) return 1;
    return (last || t.length > 2) && w.indexOf(t) === 0 ? known[t] ? 0.3 : 0.7 : 0;
  }
  function best(t, ws, last) { var b = 0; for (var i = 0; i < ws.length && b < 1; i++) b = Math.max(b, fit(t, ws[i], last)); return b; }

  // ---------- what can be found ----------
  function learn(ws, n) { ws = ws.filter(function (w) { return !PLAIN[w]; }); ws.forEach(function (w) { known[w] = Math.max(known[w] || 0, n); }); return ws; }
  function alike(ws) { var out = []; ws.forEach(function (w) { if (DATA.same[w]) out = out.concat(words(DATA.same[w])); }); return out; }
  var ALL = DATA.pages.map(function (p, i) {
    var s = p.s && MKC && MKC.SESSIONS[p.s];
    return {
      p: p, s: s, i: i, title: p.t, T: learn(words(p.t), 3), K: learn(words(p.k), 2),
      facts: (p.f || []).map(function (f) {   // [answer, question, other words for it, 1 if it is the rule for every session]
        var A = words(f[0]), Q = words(f[1]).concat(words(f[2]));
        return { a: f[1] && /^(yes|no)\b.{0,14}$/i.test(f[0]) ? f[1] + ' ' + f[0] : f[0], A: learn(A.concat(alike(A)), 1), Q: learn(Q.concat(alike(Q)), 1), up: f[3] ? 1.1 : 1 };
      })
    };
  });

  // ---------- dates ----------
  function day(o) {      // "Wed 6 January", "Tomorrow"
    var n = new Date(), gap = Math.round((o.date - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5);
    return gap === 0 ? 'Today' : gap === 1 ? 'Tomorrow' : MKC.DAYS[o.date.getDay()] + ' ' + o.date.getDate() + ' ' + MKC.MONTHS[o.date.getMonth()];
  }
  function when(o) {     // "Wed 6 January, 6:00–7:30pm"
    if (o.cancelled) return day(o) + ', cancelled' + (/^cancelled$/i.test(o.reason) ? '' : ' \u00b7 ' + o.reason);
    var c = MKC.countdown(o);
    return c.state === 'now' ? 'On now, until ' + c.until : day(o) + ', ' + MKC.timeRange(o.session).replace('\u2013', '\u2060\u2013\u2060');   // kept on one line
  }
  function nextOn(e) { return e.next || (e.next = MKC.next(e.p.s, false) || {}); }
  function line(e) {
    if (e.s) return nextOn(e).date ? when(e.next) : 'Paused until further notice';
    if (e.p.u === 'account/' && d.documentElement.style.getPropertyValue('--mk-in')) return 'Your sessions and details';
    return e.p.l;
  }
  function order(a, b) { // sessions soonest first, a paused one last, then as listed
    var x = a.s && nextOn(a).date, y = b.s && nextOn(b).date;
    if (a.s && b.s) return (x ? +x : Infinity) - (y ? +y : Infinity) || a.i - b.i;
    return (a.s && !x ? 99 : a.i) - (b.s && !y ? 99 : b.i);
  }
  var MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  function month(w) { var i = w.length > 2 ? MON.indexOf(w.slice(0, 3)) : -1; return i >= 0 && MKC.MONTHS[i].toLowerCase().indexOf(w === 'sept' ? 'sep' : w) === 0 ? i : -1; }
  // "february", "14 jan", "tomorrow": the sessions on then. Takes those words out of ws.
  function dated(ws) {
    var m = -1, n = 0, rest = [], t = new Date(), at = null;
    ws.forEach(function (w) {
      var x = month(w), y = /^(\d\d?)(st|nd|rd|th)?$/.exec(w);
      if (x >= 0 && (w !== 'may' || ws.length < 3)) m = x; else if (y && +y[1] > 0 && +y[1] < 32) n = +y[1]; else if (/^(today|tonight|tomorrow)$/.test(w)) { at = new Date(t.getFullYear(), t.getMonth(), t.getDate() + (w === 'tomorrow' ? 1 : 0)); } else rest.push(w);
    });
    if (m < 0 && !at) return null;
    var got = [];
    ALL.forEach(function (e) {
      if (!e.s) return;
      var on = MKC.upcoming({ keys: [e.p.s], count: 80 }).filter(function (o) { return at ? +o.date === +at : o.date.getMonth() === m && (!n || o.date.getDate() === n); });
      if (on[0]) got.push({ e: e, o: on[0] });
    });
    if (!got.length && n && m >= 0) return dated(ws.filter(function (w) { return !/^\d/.test(w); }));   // nothing on that day: the month
    got.sort(function (a, b) { return a.o.date - b.o.date || a.e.i - b.e.i; });
    return got.length ? { rest: rest, got: got } : null;
  }

  // ---------- spelling ----------
  function apart(a, b, max) {      // letters to change, add, drop or swap to turn a into b
    var i, j, p, q = [], r = [], low; if (Math.abs(a.length - b.length) > max) return 9;
    for (j = 0; j <= b.length; j++) r[j] = j;
    for (i = 1; i <= a.length; i++) {
      p = q; q = r; r = [i]; low = i;
      for (j = 1; j <= b.length; j++) {
        r[j] = Math.min(q[j] + 1, r[j - 1] + 1, q[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) r[j] = Math.min(r[j], p[j - 2] + 1);
        low = Math.min(low, r[j]);
      }
      if (low > max) return 9;
    }
    return r[b.length];
  }
  function meant(t, last) {        // the word that was meant, or ''
    var max = t.length < 4 ? 0 : t.length < 7 ? 1 : 2, top = 9, out = '';
    if (max) Object.keys(known).forEach(function (w) {
      if (w[0] !== t[0] || w.length < 4) return;
      var n = apart(t, w, max); if (last && n > 1 && w.length > t.length) n = Math.min(n, apart(t, w.slice(0, t.length), 1) + 0.5);
      if (n <= max) { n -= known[w] / 10; if (n < top) { top = n; out = w; } }
    });
    return out;
  }

  // ---------- searching ----------
  function score(e, ws) {
    var n = ws.length, sum = 0, hits = 0, need = [], top = null, topS = 0;
    var own = ws.map(function (t, k) { var last = k === n - 1; return Math.max(10 * best(t, e.T, last), 8 * best(t, e.K, last)); });
    var any = own.slice();
    e.facts.forEach(function (f) {
      var s = 0;
      ws.forEach(function (t, k) {
        var last = k === n - 1, x = f.up * Math.max(3 * best(t, f.A, last), 4 * best(t, f.Q, last));
        if (own[k]) s += x / 50; else { s += x; any[k] = Math.max(any[k], x); }
      });
      if (s > topS + 0.001) { topS = s; top = f; }
    });
    any.forEach(function (x, k) { if (x) hits++; sum += x; if (!own[k] && x) need.push(k); });
    return { e: e, hits: hits, s: sum / n, fact: need.length ? top : null };
  }
  function start() {               // before anything is typed: what's on next, then how to join in
    var who = MKC && MKC.who();
    var on = ALL.filter(function (e) { return e.s && nextOn(e).date && MKC.suits(e.p.s, who); }).sort(order);
    return on.concat(ALL.filter(function (e) { return /^#(membership|calendar)$/.test(e.p.u); }));
  }
  function find(q, all) {
    var ws = words(q), fixed = false, hot, on = MKC && dated(ws), rows;
    if (on) {
      hot = on.rest.filter(function (w) { return !PLAIN[w]; });
      rows = on.got.filter(function (g) { return !hot.length || score(g.e, hot).hits === hot.length; });
      if (rows.length) return { rows: rows.map(function (g) { return { e: g.e, line: when(g.o) }; }) };
    }
    hot = ws.filter(function (w) { return !PLAIN[w]; });
    if (!hot.length) return { rows: start().map(function (e) { return { e: e, line: line(e) }; }), start: true };
    hot = hot.map(function (t, k) {
      var last = k === hot.length - 1;
      if (ALL.some(function (e) { return best(t, e.T, last) || best(t, e.K, last) || e.facts.some(function (f) { return best(t, f.A, last) || best(t, f.Q, last); }); })) return t;
      var w = meant(t, last); if (w) fixed = true; return w || t;
    });
    rows = ALL.map(function (e) { return score(e, hot); });
    var most = Math.max.apply(null, rows.map(function (r) { return r.hits; }));
    if (!most || most < hot.length / 2) return { rows: [], hot: hot };
    rows = rows.filter(function (r) { return r.hits === most; }).sort(function (a, b) { return Math.abs(b.s - a.s) > 0.01 ? b.s - a.s : order(a.e, b.e); });
    rows = rows.filter(function (r) { return r.s >= rows[0].s * (all ? 0.25 : 0.4); });
    return { rows: rows.map(function (r) { return { e: r.e, line: r.fact ? r.fact.a : line(r.e) }; }), hot: hot, fixed: fixed && hot.join(' ') };
  }

  // ---------- drawing ----------
  function el(tag, cls, text) { var n = d.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; }
  // The parts of a text that were searched for go in <i>. In a suggestion that is just what was typed, so the rest can stand out.
  function marked(n, text, hot, whole) {
    n.textContent = '';
    text.split(/([A-Za-z0-9\u00c0-\u024f'\u2019]+)/).forEach(function (part, k) {
      var w = k % 2 && words(part)[0], len = 0;
      if (w) (hot || []).forEach(function (t, j) { if (fit(t, w, !whole && j === hot.length - 1)) len = Math.max(len, whole || t.length > w.length ? part.length : t.length); });
      if (!len) return n.appendChild(d.createTextNode(part));
      n.appendChild(el('i', '', part.slice(0, len))); if (len < part.length) n.appendChild(d.createTextNode(part.slice(len)));
    });
  }
  function icon(name) {
    var ns = 'http://www.w3.org/2000/svg', s = d.createElementNS(ns, 'svg'), drawn = DATA.icons[name];
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    if (drawn) { s.setAttribute('class', 'mk-f-o'); s.innerHTML = drawn; } else {
      var u = d.createElementNS(ns, 'use'); u.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', '#' + (/^icon-/.test(name) ? name : 'icon-mk-' + name));
      s.removeAttribute('viewBox'); s.appendChild(u);
    }
    return s;
  }
  function make(e, i) {
    var r = el('div', 'mk-f'), a = el('a'), pic = el('span', 'mk-f-p'), x = el('span', 'mk-f-x');
    a.href = /^(https?|mailto):/.test(e.p.u) ? e.p.u : F.root + e.p.u;
    if (e.s) { var im = el('img'); im.alt = ''; im.width = im.height = 240; im.src = F.root + 'assets/images/search/' + e.p.u.replace(/\/$/, '') + '.webp'; pic.appendChild(im); } else pic.appendChild(icon(e.p.i));
    a.appendChild(pic); a.appendChild(x); r.appendChild(a);
    r.t = x.appendChild(el('span', 'mk-f-t')); r.l = x.appendChild(el('span', 'mk-f-l')); r.a = a;
    return r;
  }
  var rows = [], at = -1, made = {}, said = F.said, quiet;
  function choose(i) {
    if (rows[at]) { rows[at].classList.remove('is-on'); rows[at].a.setAttribute('aria-selected', 'false'); }
    at = i; var r = rows[i];
    if (r) { r.classList.add('is-on'); r.a.setAttribute('aria-selected', 'true'); r.scrollIntoView({ block: 'nearest' }); box.setAttribute('aria-activedescendant', r.a.id); } else box.removeAttribute('aria-activedescendant');
  }
  function contact() { return ALL.filter(function (e) { return e.p.t === 'Contact'; }).map(function (e) { return { e: e, line: line(e) }; }); }
  function log(name, q) { if (q && window.gtag) window.gtag('event', name, { search_term: q.slice(0, 100) }); }
  // What people look for and we don't have is worth knowing, once they have stopped typing
  function missed(q) { clearTimeout(quiet); if (q) quiet = setTimeout(function () { log('search_no_results', q); }, 1500); }

  // The suggestions under the box. Only what is different from what is already there is touched: any change to a page makes a
  // phone work out its styles again, which would hold up the box as it opens, or the next letter.
  function show() {
    var q = box.value.trim(), r = find(q), out = r.rows.slice(0, MOST), none = !out.length, hot = (r.hot || []).join(' '), kids;
    ALL.forEach(function (e) { e.next = null; });
    choose(-1);
    if (none) out = contact();
    rows = out.map(function (x, i) {
      var n = made[x.e.i];
      if (!n) { n = made[x.e.i] = make(x.e); n.setAttribute('role', 'presentation'); n.a.tabIndex = -1; n.a.setAttribute('role', 'option'); n.a.setAttribute('aria-selected', 'false'); }
      if (n.a.id !== 'mk-f' + i) n.a.id = 'mk-f' + i;
      if (n.hot !== hot) { n.hot = hot; marked(n.t, x.e.title, r.hot); }
      if (n.l.textContent !== x.line) n.l.textContent = x.line;
      return n;
    });
    kids = list.children;
    if (none || kids.length !== rows.length || rows.some(function (n, i) { return kids[i] !== n; })) {
      list.textContent = '';
      if (none) { var n = list.appendChild(el('p', 'mk-f-n', 'No results for \u201c' + q + '\u201d')); n.setAttribute('role', 'option'); n.setAttribute('aria-disabled', 'true'); n.setAttribute('aria-selected', 'false'); }
      rows.forEach(function (n) { list.appendChild(n); });
    }
    said.textContent = none ? 'No results' : q ? rows.length + (rows.length === 1 ? ' result' : ' results') : '';
  }
  F.show = show;
  F.find = find;                   // for tools/search-test.mjs

  // ---------- style (only for what this file draws; the box is styled in each page) ----------
  var css = el('style');
  css.textContent = __CSS__;
  d.head.appendChild(css);

  // ---------- using it ----------
  box.addEventListener('input', function () { show(); missed(!rows.length || list.querySelector('.mk-f-n') ? box.value.trim() : ''); });
  box.addEventListener('keydown', function (e) {
    if (e.isComposing) return;
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && rows.length) {
      e.preventDefault(); F.open();
      choose(e.key === 'ArrowDown' ? (at + 1 < rows.length ? at + 1 : -1) : at < 0 ? rows.length - 1 : at - 1);
    } else if (e.key === 'Enter' && rows[at]) { e.preventDefault(); rows[at].a.click(); }
  });
  list.addEventListener('mousemove', function (e) { if (at >= 0 && (e.movementX || e.movementY)) choose(-1); });   // the mouse takes over from the arrow keys
  list.addEventListener('touchmove', function () { box.blur(); }, { passive: true });   // scrolling puts the keyboard away
  list.addEventListener('click', function (e) {
    var a = e.target.closest('a'); if (!a) return;
    log('search', box.value.trim());
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    F.go(a.href, e);
  });
  // The list ends where a phone's or tablet's keyboard starts
  var vv = window.visualViewport;
  function room() { list.style.maxHeight = vv && F.form.classList.contains('is-up') ? Math.max(120, Math.floor(vv.height + vv.offsetTop - list.getBoundingClientRect().top - (F.phone.matches ? 0 : 16))) + 'px' : ''; }
  if (vv) { vv.addEventListener('resize', room); box.addEventListener('focus', room); }

  // ---------- the results page ----------
  if (page) (function () {
    var q = F.asked, r = find(q, true), none = !r.rows.length, h = el('h1', 'mk-r-h', q ? 'Results for \u201c' + q + '\u201d' : 'Search');
    if (q) d.title = q + ' | MK Chess';
    page.appendChild(h);
    if (none) { page.appendChild(el('p', 'mk-r-n', 'No results for \u201c' + q + '\u201d')); r.rows = contact(); } else if (r.fixed) {
      var p = el('p', 'mk-r-n', 'Showing results for '); p.appendChild(el('b', '', r.fixed)); page.appendChild(p);
    }
    r.rows.forEach(function (x) {
      var n = make(x.e); n.t.textContent = x.e.title; marked(n.l, x.line, r.start ? null : r.hot, true); page.appendChild(n);
    });
    log(none ? 'search_no_results' : 'search', q);
  })();

  show(); room();
  if (F.phone.matches && F.form.classList.contains('is-up') && list.animate) list.animate({ opacity: [0, 1] }, 150);   // opened before this file had come: fade in, don't pop in
})();
