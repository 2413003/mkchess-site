/* Homepage: fill the three session cards and the "Upcoming sessions" list from assets/js/sessions.js,
   keep their countdowns live, load the puzzle of the day when it's scrolled to, and celebrate new members. */
(function () {
  'use strict';
  var CARDS = [
    { key: 'learn', img: 'image80', date: 'mkc-date-learn', when: 'mkc-when-learn', time: 'text105' },
    { key: 'bletchley', img: 'image78', date: 'mkc-date-bletchley', when: 'mkc-when-bletchley', time: 'text116' },
    { key: 'badminton', img: 'image79', date: 'mkc-date-badminton', when: 'mkc-when-badminton', time: 'text132' }
  ];
  var LIST_COUNT = 8, filter = 'all', shown = [];
  var SCRIPT = document.currentScript && document.currentScript.src;

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function sameDay(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }

  // ---------- the three cards ----------
  function cards(M) {
    CARDS.forEach(function (c) {
      var o = M.next(c.key); if (!o) return;
      var d = document.getElementById(c.date);
      if (d) d.textContent = M.DAYS[o.date.getDay()] + ' ' + o.date.getDate() + ' ' + M.MONTHS[o.date.getMonth()];
      var img = document.getElementById(c.img);
      if (img) img.classList.toggle('mkc-card-cancelled', o.cancelled);
      var t = document.getElementById(c.time), a = t && t.querySelector('a');
      if (a && a.getAttribute('data-orig') == null) a.setAttribute('data-orig', a.innerHTML);
      if (a && !o.cancelled) { a.innerHTML = a.getAttribute('data-orig'); a.removeAttribute('aria-label'); }
      if (a && o.cancelled) {
        a.textContent = '';
        a.appendChild(el('span', 'mkc-cancel-text', 'Cancelled'));
        a.appendChild(document.createTextNode(' · '));
        a.appendChild(el('span', 'mkc-cancel-reason', o.reason));
        a.setAttribute('aria-label', 'Cancelled: ' + o.reason);
      }
      c.o = o;
    });
  }

  // "Starts in 2 days 4 hours" / "On now" under each card's date
  function countdowns(M) {
    var now = new Date(), stale = false;
    CARDS.forEach(function (c) {
      var w = document.getElementById(c.when); if (!w || !c.o) return;
      var cd = M.countdown(c.o, now);
      if (cd.state === 'ended') stale = true;
      if (c.o.cancelled || cd.state === 'ended') { w.hidden = true; return; }
      w.hidden = false;
      w.textContent = cd.state === 'now' ? 'On now, until ' + cd.until : cd.text;
      w.className = 'mkc-when' + (cd.state === 'now' ? ' is-now' : '');
    });
    shown.forEach(function (x) {
      var cd = M.countdown(x.o, now);
      if (cd.state === 'ended') stale = true;
      else if (x.badge) badge(x.badge, x.o, cd, now);
    });
    return stale;
  }

  function badge(b, o, cd, now) {
    var tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    var text = o.cancelled ? '' : cd.state === 'now' ? 'On now' : sameDay(o.date, now) ? 'Today' : sameDay(o.date, tomorrow) ? 'Tomorrow' : '';
    b.textContent = text;
    b.hidden = !text;
    b.className = 'mkc-badge' + (cd.state === 'now' ? ' is-now' : '');
  }

  // ---------- upcoming list ----------
  function chevron() {
    var ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
    s.setAttribute('viewBox', '0 0 10 16'); s.setAttribute('class', 'mkc-chev'); s.setAttribute('aria-hidden', 'true');
    p.setAttribute('d', 'M2 2l6 6-6 6'); p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', '2'); p.setAttribute('stroke-linecap', 'round');
    s.appendChild(p); return s;
  }

  function list(M) {
    var ol = document.getElementById('mkc-upcoming'); if (!ol) return;
    var keys = Object.keys(M.SESSIONS).filter(function (k) { return filter === 'all' || M.SESSIONS[k].under16; });
    var occ = M.upcoming({ keys: keys, count: LIST_COUNT });
    ol.textContent = '';
    shown = [];
    if (!occ.length) { ol.appendChild(el('li', 'mkc-empty', 'No games on the board right now. Check back soon.')); return; }
    var now = new Date(), thisYear = now.getFullYear(), lastMonth = -1;
    occ.forEach(function (o) {
      var m = o.date.getFullYear() * 12 + o.date.getMonth();
      if (m !== lastMonth) {
        lastMonth = m;
        var h = el('li', 'mkc-month', M.MONTHS[o.date.getMonth()] + (o.date.getFullYear() !== thisYear ? ' ' + o.date.getFullYear() : ''));
        h.setAttribute('role', 'presentation'); ol.appendChild(h);
      }
      var s = o.session, li = el('li', 'mkc-row' + (o.cancelled ? ' is-cancelled' : '')), a = el('a');
      a.href = s.page;
      var date = el('span', 'mkc-date'); date.appendChild(el('span', 'w', M.DAYS[o.date.getDay()])); date.appendChild(el('span', 'd', String(o.date.getDate())));
      var main = el('span', 'mkc-main');
      var title = el('span', 'mkc-title', s.title + ' · ' + s.place), b = el('span', 'mkc-badge');
      b.hidden = true; title.appendChild(b);
      main.appendChild(title);
      var meta = el('span', 'mkc-meta');
      if (o.cancelled) { meta.appendChild(el('span', 'mkc-cancel', 'Cancelled')); meta.appendChild(document.createTextNode(' · ' + o.reason)); }
      else meta.textContent = M.timeRange(s) + ' · ' + s.tags.join(' · ');
      main.appendChild(meta);
      a.appendChild(date); a.appendChild(main); a.appendChild(chevron());
      a.setAttribute('aria-label', s.title + ', ' + s.place + ', ' + M.DAYS_LONG[o.date.getDay()] + ' ' + o.date.getDate() + ' ' + M.MONTHS[o.date.getMonth()] +
        (o.cancelled ? ', cancelled: ' + o.reason : ', ' + M.timeRange(s)));
      li.appendChild(a); ol.appendChild(li);
      shown.push({ o: o, badge: b });
    });
  }

  function chips(M) {
    document.querySelectorAll('.mkc-chip').forEach(function (b) {
      b.addEventListener('click', function () {
        filter = b.getAttribute('data-filter');
        document.querySelectorAll('.mkc-chip').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        list(M); countdowns(M);
      });
    });
  }

  // ---------- puzzle of the day: load the board only when it's about to be seen ----------
  function puzzle() {
    var box = document.getElementById('mkz'); if (!box || !SCRIPT) return;
    var started = false;
    function load() {
      if (started) return; started = true;
      var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = new URL('../css/puzzle.css', SCRIPT).href;
      document.head.appendChild(css);
      var js = document.createElement('script'); js.src = new URL('puzzle.js', SCRIPT).href; js.async = true;
      document.head.appendChild(js);
    }
    if (!('IntersectionObserver' in window)) return load();
    var io = new IntersectionObserver(function (es) {
      if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); load(); }
    }, { rootMargin: '600px 0px' });
    io.observe(box);
  }

  // ---------- new members: the checkout returns to these pages ----------
  var welcomed = false;
  function welcome() {
    var h = (location.hash || '').toLowerCase();
    if (welcomed || (h !== '#thankyoumembership' && h !== '#thankyoupro') || !window.MKCelebrate) return;
    welcomed = true;
    setTimeout(function () {
      window.MKCelebrate({ title: 'Welcome to the club!', text: h === '#thankyoupro' ? 'You’re now an MK Chess Pro member. Your move!' : 'You’re now an MK Chess member. Your move!', big: true });
    }, 500);
  }

  function init() {
    var M = window.MKC; if (!M) return;
    cards(M); list(M); chips(M); countdowns(M);
    setInterval(function () { if (countdowns(M)) { cards(M); list(M); countdowns(M); } }, 30000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden && countdowns(M)) { cards(M); list(M); countdowns(M); } });
    puzzle();
    welcome();
    window.addEventListener('hashchange', welcome);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
