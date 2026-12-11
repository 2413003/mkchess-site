/* Homepage: fill the three session cards and the "Upcoming sessions" list from assets/js/sessions.js. */
(function () {
  'use strict';
  var CARDS = [
    { key: 'learn', img: 'image80', date: 'mkc-date-learn', time: 'text105' },
    { key: 'bletchley', img: 'image78', date: 'mkc-date-bletchley', time: 'text116' },
    { key: 'badminton', img: 'image79', date: 'mkc-date-badminton', time: 'text132' }
  ];
  var LIST_COUNT = 8, filter = 'all';

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function cards(M) {
    CARDS.forEach(function (c) {
      var o = M.next(c.key); if (!o) return;
      var d = document.getElementById(c.date);
      if (d) d.textContent = M.DAYS[o.date.getDay()] + ' ' + o.date.getDate() + ' ' + M.MONTHS[o.date.getMonth()];
      var img = document.getElementById(c.img);
      if (img) img.classList.toggle('mkc-card-cancelled', o.cancelled);
      var t = document.getElementById(c.time), a = t && t.querySelector('a');
      if (a && o.cancelled) {
        a.textContent = '';
        a.appendChild(el('span', 'mkc-cancel-text', 'Cancelled'));
        a.appendChild(document.createTextNode(' · '));
        a.appendChild(el('span', 'mkc-cancel-reason', o.reason));
        a.setAttribute('aria-label', 'Cancelled: ' + o.reason);
      }
    });
  }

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
    if (!occ.length) { ol.appendChild(el('li', 'mkc-empty', 'No sessions scheduled yet. Check back soon.')); return; }
    var thisYear = new Date().getFullYear(), lastMonth = -1;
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
      main.appendChild(el('span', 'mkc-title', s.title + ' · ' + s.place));
      var meta = el('span', 'mkc-meta');
      if (o.cancelled) { meta.appendChild(el('span', 'mkc-cancel', 'Cancelled')); meta.appendChild(document.createTextNode(' · ' + o.reason)); }
      else meta.textContent = M.timeRange(s) + ' · ' + s.tags.join(' · ');
      main.appendChild(meta);
      a.appendChild(date); a.appendChild(main); a.appendChild(chevron());
      a.setAttribute('aria-label', s.title + ', ' + s.place + ', ' + M.DAYS_LONG[o.date.getDay()] + ' ' + o.date.getDate() + ' ' + M.MONTHS[o.date.getMonth()] +
        (o.cancelled ? ', cancelled: ' + o.reason : ', ' + M.timeRange(s)));
      li.appendChild(a); ol.appendChild(li);
    });
  }

  function chips(M) {
    document.querySelectorAll('.mkc-chip').forEach(function (b) {
      b.addEventListener('click', function () {
        filter = b.getAttribute('data-filter');
        document.querySelectorAll('.mkc-chip').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        list(M);
      });
    });
  }

  function init() { var M = window.MKC; if (!M) return; cards(M); list(M); chips(M); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
