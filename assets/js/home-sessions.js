/*
  MK Chess home page (index.html): the next date for each session, soonest first, and cancellations.

  Dates and cancellations come from sessions.js, the one schedule for the whole site.
  To cancel a date, add it to EXTRA_CANCELLED there. Nothing here needs editing, and a
  notice clears itself once its date has passed.

  index.html runs this straight after the home cards, so they are in order with their dates
  from the moment they appear. The session pages are further down, so it runs again for them.
*/
(function () {
  'use strict';
  var d = document, root = d.documentElement, MKC = window.MKC;
  function ready() { root.classList.remove('mk-wait'); }
  if (!MKC) { ready(); return; }

  // Cards at the top of the home section: the date line, time line, photo and title of each.
  var CARDS = [
    { key: 'learn', date: 'last-friday-date-abbreviated', time: 'text105', img: 'image80', title: 'text120' },
    { key: 'bletchley', date: 'first-wednesday-date-abbreviated1', time: 'text116', img: 'image78', title: 'text80' },
    { key: 'badminton', date: 'second-thursday-date-abbreviated1', time: 'text132', img: 'image79', title: 'text114', thurs: true }
  ];
  // Someone signed in who can go to the adults' night gets a card for it too, made from the third card.
  var who = MKC.who ? MKC.who() : '';
  function adultsCard() {
    var from = d.getElementById('image79'), box = d.getElementById('upcomingsessions1');
    if (!from || !box || (who !== 'adult' && who !== 'both')) return;
    var el = from.parentNode.cloneNode(true), img = el.querySelector('img'), file = 'assets/i/image03-';
    Array.prototype.forEach.call(el.querySelectorAll('[id]'), function (n) { n.id = 'adults-' + n.id; });
    Array.prototype.forEach.call(el.querySelectorAll('a'), function (a) { a.setAttribute('href', '#lion-sun-tavern'); });
    img.removeAttribute('fetchpriority');
    img.srcset = [240, 320, 400, 480, 580, 700, 880, 1040].map(function (w) { return file + w + '.avif ' + w + 'w'; }).join(', ');
    img.src = file + '800.webp';
    img.alt = img.title = "Adults' Chess";
    el.querySelector('#adults-text114 a').textContent = "Adults' Chess";
    el.querySelector('#adults-text132 a').textContent = '6:00 - 8:00PM';
    from.parentNode.parentNode.appendChild(el);
    box.classList.add('mk-four');
    CARDS.push({ key: 'lionsun', date: 'adults-second-thursday-date-abbreviated1', time: 'adults-text132', img: 'adults-image79', title: 'adults-text114', thurs: true, on: true });   // on: weekly, so it goes straight to the next one that isn't cancelled
  }
  // The calendar opens on the sessions that suit them. It is a page of its own, so it is told in its address.
  function calendar() {
    if (who !== 'teen' && who !== 'parent') return;
    Array.prototype.forEach.call(d.querySelectorAll('iframe'), function (f) {
      ['src', 'data-mk-src'].forEach(function (a) {
        var v = f.getAttribute(a);
        if (v && /mkchess-calendar\/$/.test(v)) f.setAttribute(a, v + '?for=under18');
      });
    });
  }

  // Session pages: the date line at the top shows the next session that is on. A weekly
  // session has no date line, so its note (only there when a date is cancelled) goes after `after`.
  var PAGES = [
    { key: 'learn', date: 'last-friday-date' },
    { key: 'bletchley', date: 'first-wednesday-date1' },
    { key: 'badminton', date: 'second-thursday-date2' },
    { key: 'lionsun', after: 'text242', center: true }
  ];

  var ABBR = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function ord(n) { return n > 3 && n < 21 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] || 'th'); }
  function longDate(dt, year) {   // "Friday 29th January, 2027"
    var n = dt.getDate();
    return MKC.DAYS_LONG[dt.getDay()] + ' ' + n + ord(n) + ' ' + MKC.MONTHS[dt.getMonth()] + (year ? ', ' + dt.getFullYear() : '');
  }
  function why(reason) {          // "Christmas Day" -> "Due to Christmas Day"
    if (!reason || /^cancelled$/i.test(reason)) return '';
    return /^due to/i.test(reason) ? reason : 'Due to ' + reason;
  }
  function stateOf(o) { return o ? MKC.dateKey(o.date) + (o.cancelled ? '|x|' + o.reason : '') : '-'; }

  // ---------- the reason, shown from the small "i" ----------
  var tip = null, tipFor = null, wasOpen = false;
  function tipEl() {
    if (!tip) { tip = d.createElement('div'); tip.className = 'mk-cancel-tooltip'; tip.setAttribute('role', 'tooltip'); d.body.appendChild(tip); }
    return tip;
  }
  function place() {
    if (!tipFor) return;
    var r = tipFor.getBoundingClientRect(), t = tipEl();
    t.style.left = Math.round(r.left + r.width / 2) + 'px';
    t.style.top = Math.round(r.top - 10) + 'px';
    t.style.transform = 'translate(-50%, -100%)';
  }
  function show(b) { tipFor = b; tipEl().textContent = b.getAttribute('data-why'); place(); tip.classList.add('is-visible'); }
  function hide() { tipFor = null; if (tip) tip.classList.remove('is-visible'); }
  function infoButton(cls, reason) {
    var b = d.createElement('button');
    b.type = 'button'; b.className = cls;
    b.setAttribute('data-why', reason);
    b.setAttribute('aria-label', 'Cancellation reason: ' + reason);
    b.addEventListener('mouseenter', function () { show(b); });
    b.addEventListener('mouseleave', hide);
    b.addEventListener('focus', function () { show(b); });
    b.addEventListener('blur', hide);
    // A tap also focuses the button, so remember whether it was open before the tap began.
    b.addEventListener('pointerdown', function () { wasOpen = tipFor === b; });
    b.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      if (wasOpen) hide(); else show(b);
      wasOpen = false;
    });
    return b;
  }
  d.addEventListener('click', hide);
  window.addEventListener('scroll', place, true);
  window.addEventListener('resize', place);

  // ---------- home cards ----------
  function card(c) {
    var o = MKC.next(c.key, !c.on), dateEl = d.getElementById(c.date), timeP = d.getElementById(c.time);
    if (!o || !dateEl || !timeP) return;
    c.at = MKC.times(o).start.getTime();
    if (c.html === undefined) c.html = timeP.innerHTML;          // the time line as written in the page
    var st = stateOf(o);
    if (c.state === st) return;
    c.state = st;
    var img = d.getElementById(c.img), title = d.getElementById(c.title), r = why(o.reason);
    var day = c.thurs && o.date.getDay() === 4 ? 'Thurs' : ABBR[o.date.getDay()], month = MKC.MONTHS[o.date.getMonth()];
    dateEl.textContent = day + ' ' + o.date.getDate() + ' ' + (o.cancelled ? month.slice(0, 3) : month);
    if (img) img.classList.toggle('mk-cx-img', o.cancelled);
    if (title) title.classList.toggle('mk-cx-title', o.cancelled);
    timeP.classList.toggle('mk-cx-time', o.cancelled);
    if (o.cancelled) {
      timeP.textContent = 'CANCELLED';
      if (r) timeP.appendChild(infoButton('mk-cx-info', r));
    } else {
      timeP.innerHTML = c.html;
    }
  }

  // Soonest first, by the dates the cards show. The cards themselves are moved, so tabbing and
  // screen readers follow the same order, and they only move when the order has changed.
  function sortCards() {
    var list = CARDS.filter(function (c) { return c.at; }), box, i, el, at;
    list.sort(function (a, b) { return a.at - b.at; });
    for (i = 0; i < list.length; i++) {
      el = d.getElementById(list[i].img).parentNode;
      box = el.parentNode;
      at = box.children[i];
      if (at !== el) box.insertBefore(el, at);
    }
  }

  // ---------- session pages ----------
  // "24 and 31 December", "31 December and 7 January", "17, 24 and 31 December"
  function datesText(list) {
    var parts = list.map(function (o, i) {
      var last = i === list.length - 1 || list[i + 1].date.getMonth() !== o.date.getMonth();
      return o.date.getDate() + (last ? ' ' + MKC.MONTHS[o.date.getMonth()] : '');
    });
    return parts.length < 2 ? parts[0] : parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1];
  }
  // The date line keeps its usual look and shows the next session that is on. If dates before
  // it are cancelled, one small line under it says which: "25 December cancelled · Christmas Day".
  function page(p) {
    var list = MKC.upcoming({ keys: [p.key], count: 12 }), i = 0, off = [];
    while (i < list.length && list[i].cancelled) off.push(list[i++]);
    var nx = list[i] || null, line = p.date ? d.getElementById(p.date) : null, anchor = line || d.getElementById(p.after);
    if (!anchor) return;
    var st = stateOf(nx) + '>' + off.map(stateOf).join(',');
    if (p.state === st) return;
    p.state = st;
    if (p.note && p.note.parentNode) p.note.parentNode.removeChild(p.note);
    p.note = null;
    if (line) line.textContent = nx ? longDate(nx.date, true) : '';
    if (!off.length) return;
    var n = d.createElement('p'), r = off.length === 1 ? off[0].reason : '';
    n.className = 'mk-note' + (p.center ? ' mk-center' : '');
    n.textContent = datesText(off) + ' cancelled';
    if (r && !/^cancelled$/i.test(r)) { var why2 = d.createElement('span'); why2.textContent = ' \u00b7 ' + r; n.appendChild(why2); }
    anchor.parentNode.insertBefore(n, anchor.nextSibling);
    p.note = n;
  }

  function apply() {
    try { CARDS.forEach(card); sortCards(); PAGES.forEach(page); } catch (e) { /* leave the page as written */ }
    ready();
  }
  try { adultsCard(); } catch (e) { /* the three cards are enough */ }
  apply();
  d.addEventListener('DOMContentLoaded', apply);
  d.addEventListener('DOMContentLoaded', calendar);
  setInterval(apply, 60000);     // a page left open moves on when a session ends or the date changes
  d.addEventListener('visibilitychange', function () { if (!d.hidden) apply(); });
})();
