/*
  MK Chess home page (index.html): the next date for each session, and cancellations.

  Dates and cancellations come from sessions.js, the one schedule for the whole site.
  To cancel a date, add it to EXTRA_CANCELLED there. Nothing here needs editing, and a
  notice clears itself once its date has passed.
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
  // Session pages: the date line at the top. A weekly session has no date line,
  // so its notice (only shown when the next one is cancelled) goes after `after`.
  var PAGES = [
    { key: 'learn', date: 'last-friday-date' },
    { key: 'bletchley', date: 'first-wednesday-date1', left: true },     // this page's text is left-aligned
    { key: 'badminton', date: 'second-thursday-date2' },
    { key: 'lionsun', after: 'text242' }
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
  function infoButton(cls, reason, label) {
    var b = d.createElement('button');
    b.type = 'button'; b.className = cls; if (label) b.textContent = label;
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
    var o = MKC.next(c.key), dateEl = d.getElementById(c.date), timeP = d.getElementById(c.time);
    if (!o || !dateEl || !timeP) return;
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

  // ---------- session pages ----------
  function page(p) {
    var o = MKC.next(p.key), line = p.date ? d.getElementById(p.date) : null, anchor = line || d.getElementById(p.after);
    if (!anchor) return;
    var st = stateOf(o);
    if (p.state === st) return;
    p.state = st;
    if (p.block && p.block.parentNode) p.block.parentNode.removeChild(p.block);
    p.block = null;
    if (line) { line.style.display = ''; line.textContent = o && !o.cancelled ? longDate(o.date, true) : ''; }
    if (!o || !o.cancelled) return;

    // Cancelled: the date struck through, CANCELLED with its reason, then the next date that is on.
    var nx = MKC.next(p.key, false), r = why(o.reason), b = d.createElement('div'), old = d.createElement('div'),
      mid = d.createElement('div'), row = d.createElement('div'), word = d.createElement('span');
    b.className = 'mk-cancel-block' + (p.left ? ' mk-left' : '');
    old.className = 'mk-old-date'; old.textContent = longDate(o.date, false);
    row.className = 'mk-cancel-row'; word.textContent = 'CANCELLED'; row.appendChild(word);
    if (r) row.appendChild(infoButton('mk-cancel-info', r, 'i'));
    mid.appendChild(row); b.appendChild(old); b.appendChild(mid);
    if (nx) { var nd = d.createElement('div'); nd.className = 'mk-next-date'; nd.textContent = longDate(nx.date, true); b.appendChild(nd); }
    if (line) line.style.display = 'none';
    anchor.parentNode.insertBefore(b, anchor.nextSibling);
    p.block = b;
  }

  function apply() {
    try { CARDS.forEach(card); PAGES.forEach(page); } catch (e) { /* leave the page as written */ }
    ready();
  }
  apply();
  setInterval(apply, 60000);     // a page left open moves on when a session ends or the date changes
  d.addEventListener('visibilitychange', function () { if (!d.hidden) apply(); });
})();
