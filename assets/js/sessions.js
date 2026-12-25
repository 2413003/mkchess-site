/*
  MK Chess sessions: the one place that defines when sessions happen.
  Used by the homepage cards, the "Upcoming sessions" list, each session page
  and the Google event data on those pages.

  To cancel one date, add a line to EXTRA_CANCELLED below, e.g.
    '2027-02-11|badminton': 'Venue closed',
  Session keys: learn, bletchley, badminton, lionsun, sunday.
  (Rules match the MK Chess calendar app.)

  After any change here, run  node tools/make-feed.mjs  and publish calendar.ics with it.
  That file is the feed people add to their own calendar, and it is written from this one.
*/
(function () {
  'use strict';

  var SESSIONS = {
    learn: {
      key: 'learn', title: 'Learn Chess', place: 'Unity Place', page: 'unity-place/',
      start: '18:00', end: '19:30', rule: { type: 'lastWeekday', weekday: 5 },
      ruleText: 'Last Friday of every month',
      tags: ['All ages', 'Coaching'], under16: true,
      summary: 'Beginner-friendly coaching in small groups and one to one, plus games.',
      venue: { name: 'Urban Food Market, Unity Place', street: '200 Grafton Gate', locality: 'Milton Keynes', postcode: 'MK9 1UP', lat: 52.0363588, lng: -0.7722635 }
    },
    bletchley: {
      key: 'bletchley', title: 'Play Chess', place: 'Bletchley', page: 'bletchley/',
      start: '18:00', end: '19:30', rule: { type: 'nthWeekday', n: 1, weekday: 3 },
      ruleText: 'First Wednesday of every month',
      tags: ['All ages'], under16: true,
      summary: 'Casual chess for all ages and abilities. Play, meet people and pick up tips.',
      venue: { name: 'South Central Institute of Technology', street: 'Selwyn Grove, Bletchley', locality: 'Milton Keynes', postcode: 'MK3 6DR', lat: 51.9950372, lng: -0.738573 }
    },
    badminton: {
      key: 'badminton', title: 'Play Chess', place: 'National Badminton Centre', page: 'national-badminton-centre/',
      start: '18:00', end: '19:30', rule: { type: 'nthWeekday', n: 2, weekday: 4 },
      ruleText: 'Second Thursday of every month',
      tags: ['All ages'], under16: true,
      summary: 'Casual chess for all ages in the Courtside Lounge. Find new opponents and meet people.',
      venue: { name: 'National Badminton Centre (Courtside Lounge, upstairs)', street: 'Bradwell Road, Loughton Lodge, Great Holm', locality: 'Milton Keynes', postcode: 'MK8 9LA', lat: 52.0378731, lng: -0.7848841 }
    },
    lionsun: {
      key: 'lionsun', title: "Adults' Chess", place: 'Lion & Sun Tavern', page: 'lion-and-sun/',
      start: '18:00', end: '20:00', rule: { type: 'weekly', weekday: 4, from: [2026, 7, 6] },
      ruleText: 'Every Thursday',
      tags: ['Adults 18+', 'Unhosted'], under16: false,
      summary: 'A relaxed weekly game for adults at a local pub. Social, unhosted and easy-going.',
      venue: { name: 'Lion & Sun Tavern', street: '17 Twizel Close, Stonebridge, Wolverton', locality: 'Milton Keynes', postcode: 'MK13 0DX', lat: 52.0607648, lng: -0.8010699 }
    },
    sunday: {
      key: 'sunday', title: "Adults' Chess", place: 'Willen Lake', page: 'willen-lake/',
      start: '10:00', end: '11:30', rule: { type: 'paused' },
      ruleText: 'Sundays (paused until further notice)',
      tags: ['Adults', 'Unsupervised'], under16: false,
      summary: 'A quiet adults session overlooking the lake. Currently paused.',
      venue: { name: 'Willen Lake Café (upstairs), Watersports Centre', street: 'Willen Lake', locality: 'Milton Keynes', postcode: 'MK15 0DS', lat: 52.0517737, lng: -0.7209626 }
    }
  };

  // One-off cancellations: 'YYYY-MM-DD|sessionKey': 'Reason shown to visitors'
  var EXTRA_CANCELLED = {
    '2026-06-26|learn': 'Cancelled',
    '2026-07-09|badminton': 'Due to heat',
    '2026-08-13|badminton': 'Due to heat (health & safety)'
  };

  // Every session is cancelled on these dates each year ('MM-DD'), and on Easter and every bank
  // holiday (worked out below). The calendar (mkchess-calendar) has the same list: change both.
  var FIXED_CLOSURES = {
    '01-01': "New Year's Day",
    '02-14': "Valentine's Day",
    '10-31': 'Halloween',
    '11-05': 'Bonfire Night',
    '12-24': 'Christmas Eve',
    '12-25': 'Christmas Day',
    '12-26': 'Boxing Day',
    '12-31': "New Year's Eve"
  };

  // ---------- dates ----------
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function key(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function addDays(d, n) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; }
  function nthWeekday(y, m, n, wd) { var d = new Date(y, m, 1); while (d.getDay() !== wd) d.setDate(d.getDate() + 1); d.setDate(d.getDate() + 7 * (n - 1)); return d.getMonth() === m ? d : null; }
  function lastWeekday(y, m, wd) { var d = new Date(y, m + 1, 0); while (d.getDay() !== wd) d.setDate(d.getDate() - 1); return d; }
  function lastWeekdayOf(y, m, wd) { return lastWeekday(y, m, wd); }

  function easterSunday(y) {
    var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4,
      f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30,
      i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, mo = Math.floor((a + 11 * h + 22 * l) / 451),
      month = Math.floor((h + l - 7 * mo + 114) / 31) - 1, day = ((h + l - 7 * mo + 114) % 31) + 1;
    return new Date(y, month, day);
  }
  var bhCache = {};
  function bankHolidays(y) {   // England & Wales, and Easter Sunday
    if (bhCache[y]) return bhCache[y];
    var c = {}, es = easterSunday(y);
    c[key(addDays(es, -2))] = 'Good Friday';
    c[key(es)] = 'Easter Sunday';
    c[key(addDays(es, 1))] = 'Easter Monday';
    c[key(nthWeekday(y, 4, 1, 1))] = 'Early May bank holiday';
    c[key(lastWeekday(y, 4, 1))] = 'Spring bank holiday';
    c[key(lastWeekday(y, 7, 1))] = 'Summer bank holiday';
    var ny = new Date(y, 0, 1).getDay();
    if (ny === 6) c[key(new Date(y, 0, 3))] = "New Year's Day (substitute day)";
    if (ny === 0) c[key(new Date(y, 0, 2))] = "New Year's Day (substitute day)";
    var xm = new Date(y, 11, 25).getDay(), bx = new Date(y, 11, 26).getDay();
    if (xm === 6 || xm === 0) c[key(new Date(y, 11, 27))] = 'Christmas Day (substitute day)';
    if (bx === 6 || bx === 0) c[key(new Date(y, 11, 28))] = 'Boxing Day (substitute day)';
    return (bhCache[y] = c);
  }
  function cancellation(date, sk) {
    var k = key(date);
    return EXTRA_CANCELLED[k + '|' + sk] || FIXED_CLOSURES[k.slice(5)] || bankHolidays(date.getFullYear())[k] || null;
  }

  function datesInMonth(s, y, m) {
    var r = s.rule, out = [];
    if (r.type === 'nthWeekday') { var d = nthWeekday(y, m, r.n, r.weekday); if (d) out.push(d); }
    else if (r.type === 'lastWeekday') out.push(lastWeekdayOf(y, m, r.weekday));
    else if (r.type === 'weekly') {
      var from = r.from ? new Date(r.from[0], r.from[1], r.from[2]) : null, x = new Date(y, m, 1);
      while (x.getMonth() === m) { if (x.getDay() === r.weekday && (!from || x >= from)) out.push(new Date(x)); x.setDate(x.getDate() + 1); }
    }
    return out;
  }

  function occurrence(s, date) {
    var reason = cancellation(date, s.key);
    return { key: s.key, session: s, date: date, cancelled: !!reason, reason: reason || '' };
  }

  function today() { var n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); }

  // Upcoming occurrences (today onwards), soonest first. opts: {keys, count, months, includeCancelled}
  function upcoming(opts) {
    opts = opts || {};
    var keys = opts.keys || Object.keys(SESSIONS), count = opts.count || 8, months = opts.months || 12;
    var t0 = today(), out = [];
    for (var i = 0; i < months; i++) {
      var y = t0.getFullYear(), m = t0.getMonth() + i; y += Math.floor(m / 12); m = m % 12;
      keys.forEach(function (k) {
        datesInMonth(SESSIONS[k], y, m).forEach(function (d) { if (d >= t0) out.push(occurrence(SESSIONS[k], d)); });
      });
    }
    out.sort(function (a, b) { return a.date - b.date || a.session.start.localeCompare(b.session.start); });
    var now = Date.now();   // a session that finished earlier today is no longer upcoming
    out = out.filter(function (o) { return o.date > t0 || times(o).end.getTime() > now; });
    if (opts.includeCancelled === false) out = out.filter(function (o) { return !o.cancelled; });
    return out.slice(0, count);
  }
  function next(k, includeCancelled) {
    var list = upcoming({ keys: [k], count: 1, includeCancelled: includeCancelled !== false });
    return list[0] || null;
  }

  // ---------- times (Europe/London) ----------
  function londonOffset(date) {   // BST: last Sunday of March to last Sunday of October
    var y = date.getFullYear(), start = lastWeekday(y, 2, 0), end = lastWeekday(y, 9, 0);
    return (date >= start && date < end) ? '+01:00' : '+00:00';
  }
  function iso(o, which) {
    var t = o.session[which === 'end' ? 'end' : 'start'];
    return key(o.date) + 'T' + t + ':00' + londonOffset(o.date);
  }
  function utcStamp(o, which) {   // for calendar files: 20270106T180000Z
    var t = o.session[which === 'end' ? 'end' : 'start'].split(':'), off = londonOffset(o.date) === '+01:00' ? 1 : 0;
    var d = new Date(Date.UTC(o.date.getFullYear(), o.date.getMonth(), o.date.getDate(), +t[0] - off, +t[1]));
    return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + 'T' + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + '00Z';
  }

  function times(o) { return { start: new Date(iso(o, 'start')), end: new Date(iso(o, 'end')) }; }

  // Live countdown: {state: 'later'|'soon'|'now'|'ended', text}. "Starts in 2 days 4 hours", "On now", ...
  function countdown(o, now) {
    now = now || new Date();
    var t = times(o);
    if (now >= t.end) return { state: 'ended', text: '' };
    if (now >= t.start) return { state: 'now', text: 'On now', until: clock(o.session.end) };
    var mins = Math.ceil((t.start - now) / 60000), hours = Math.floor(mins / 60), days = Math.floor(hours / 24);
    function n(x, w) { return x + ' ' + w + (x === 1 ? '' : 's'); }
    var text = days >= 7 ? n(days, 'day')
      : days >= 1 ? n(days, 'day') + (hours % 24 ? ' ' + n(hours % 24, 'hour') : '')
      : hours >= 1 ? n(hours, 'hour') + (mins % 60 ? ' ' + n(mins % 60, 'min') : '')
      : n(mins, 'minute');
    return { state: days >= 1 ? 'later' : 'soon', text: 'Starts in ' + text };
  }

  // ---------- formatting ----------
  var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function clock(t) { var p = t.split(':'), h = +p[0], m = p[1]; return (h % 12 || 12) + ':' + m + (h < 12 ? 'am' : 'pm'); }
  function timeRange(s) {   // "6:00–7:30pm"
    var a = clock(s.start), b = clock(s.end);
    if (a.slice(-2) === b.slice(-2)) a = a.slice(0, -2);
    return a + '–' + b;
  }

  window.MKC = {
    SESSIONS: SESSIONS, upcoming: upcoming, next: next, iso: iso, utcStamp: utcStamp,
    DAYS: DAYS, DAYS_LONG: DAYS_LONG, MONTHS: MONTHS, timeRange: timeRange, dateKey: key,
    times: times, countdown: countdown, clock: clock
  };
})();
