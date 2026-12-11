/* Session pages: next date with a live countdown, upcoming dates, add-to-calendar (with a little celebration),
   and Google event data, all from sessions.js. */
(function () {
  'use strict';
  var M = window.MKC, key = document.body.getAttribute('data-session');
  if (!M || !M.SESSIONS[key]) return;
  var s = M.SESSIONS[key], SITE = 'https://mkchess.co.uk/', url = SITE + s.page;
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function longDate(d) { return M.DAYS_LONG[d.getDay()] + ' ' + d.getDate() + ' ' + M.MONTHS[d.getMonth()] + (d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : ''); }
  var address = [s.venue.name, s.venue.street, s.venue.locality + ' ' + s.venue.postcode].join(', ');
  var paused = s.rule.type === 'paused';
  var nextAny, nextOn;

  function compute() {
    nextAny = paused ? null : M.next(key, true);
    nextOn = paused ? null : M.next(key, false);
  }

  // Next session card
  function renderNext() {
    if (!nextOn || !$('mkp-next-date')) return;
    var cancelled = nextAny && nextAny.cancelled;
    $('mkp-status').hidden = !cancelled;
    $('mkp-after').hidden = !cancelled;
    $('mkp-next-date').style.textDecoration = cancelled ? 'line-through' : '';
    if (cancelled) {
      $('mkp-status').textContent = 'Cancelled: ' + nextAny.reason;
      $('mkp-next-date').textContent = longDate(nextAny.date);
      $('mkp-after').textContent = 'Next session: ' + longDate(nextOn.date) + ', ' + M.timeRange(s);
    } else {
      $('mkp-next-date').textContent = longDate(nextOn.date);
    }
    $('mkp-next-time').textContent = M.timeRange(s);
  }

  // Live countdown to the next session that is going ahead. Returns true once that session has finished.
  function countdown() {
    var w = $('mkp-countdown');
    if (!w || !nextOn) return false;
    var cd = M.countdown(nextOn);
    if (cd.state === 'ended') return true;
    w.hidden = false;
    w.textContent = cd.state === 'now' ? 'On now: the boards are out until ' + cd.until : cd.text;
    w.className = 'mkc-when mkp-countdown' + (cd.state === 'now' ? ' is-now' : '');
    return false;
  }

  // Upcoming dates
  function renderDates() {
    var ol = $('mkp-dates');
    if (!ol || paused) return;
    ol.textContent = '';
    M.upcoming({ keys: [key], count: 6 }).forEach(function (o) {
      var li = el('li', 'mkc-row' + (o.cancelled ? ' is-cancelled' : '')), a = el('div', 'mkc-rowin');
      var date = el('span', 'mkc-date'); date.appendChild(el('span', 'w', M.DAYS[o.date.getDay()])); date.appendChild(el('span', 'd', String(o.date.getDate())));
      var main = el('span', 'mkc-main');
      main.appendChild(el('span', 'mkc-title', M.DAYS_LONG[o.date.getDay()] + ' ' + o.date.getDate() + ' ' + M.MONTHS[o.date.getMonth()]));
      var meta = el('span', 'mkc-meta');
      if (o.cancelled) { meta.appendChild(el('span', 'mkc-cancel', 'Cancelled')); meta.appendChild(document.createTextNode(' \u00b7 ' + o.reason)); }
      else meta.textContent = M.timeRange(s);
      main.appendChild(meta); a.appendChild(date); a.appendChild(main); li.appendChild(a); ol.appendChild(li);
    });
  }

  // Add to calendar (next session that is going ahead), then a little celebration
  var title = s.title + ' \u2013 ' + s.place + ' (MK Chess)';
  function calendarLink() {
    if (!nextOn || !$('mkp-gcal')) return;
    $('mkp-gcal').href = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(title) +
      '&dates=' + M.utcStamp(nextOn, 'start') + '/' + M.utcStamp(nextOn, 'end') +
      '&details=' + encodeURIComponent(s.summary + '\n' + url) + '&location=' + encodeURIComponent(address);
  }
  function seeYou(o) {
    var t = new Date(), today = new Date(t.getFullYear(), t.getMonth(), t.getDate());
    var days = Math.round((o.date - today) / 864e5);
    if (days <= 0) return 'See you tonight!';
    if (days === 1) return 'See you tomorrow!';
    if (days < 7) return 'See you ' + M.DAYS_LONG[o.date.getDay()] + '!';
    return 'See you on ' + M.DAYS[o.date.getDay()] + ' ' + o.date.getDate() + ' ' + M.MONTHS[o.date.getMonth()] + '!';
  }
  function celebrate(later) {
    var menu = document.querySelector('details.mkp-cal[open]');
    if (menu) menu.removeAttribute('open');
    var msg = { title: seeYou(nextOn), text: s.place + ' \u00b7 ' + M.timeRange(s) };
    if (later && window.MKCelebrateWhenVisible) window.MKCelebrateWhenVisible(msg);
    else if (window.MKCelebrate) window.MKCelebrate(msg);
  }

  compute(); renderNext(); countdown(); renderDates(); calendarLink();
  setInterval(function () {
    if (countdown()) { compute(); renderNext(); renderDates(); calendarLink(); countdown(); }
  }, 30000);

  if (nextOn) {
    if ($('mkp-gcal')) $('mkp-gcal').addEventListener('click', function () { celebrate(true); });
    var ics = $('mkp-ics');
    if (ics) ics.addEventListener('click', function (e) {
      e.preventDefault();
      function esc(t) { return String(t).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n'); }
      var now = new Date(), stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
      var body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MK Chess//Sessions//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
        'UID:' + key + '-' + M.dateKey(nextOn.date) + '@mkchess.co.uk', 'DTSTAMP:' + stamp,
        'DTSTART:' + M.utcStamp(nextOn, 'start'), 'DTEND:' + M.utcStamp(nextOn, 'end'),
        'SUMMARY:' + esc(title), 'LOCATION:' + esc(address), 'DESCRIPTION:' + esc(s.summary + '\n' + url), 'URL:' + url,
        'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
      var blob = new Blob([body], { type: 'text/calendar;charset=utf-8' }), a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'mk-chess-' + key + '-' + M.dateKey(nextOn.date) + '.ics';
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      celebrate(false);
    });
  }
  document.addEventListener('click', function (e) {   // close the calendar menu when tapping elsewhere
    document.querySelectorAll('details.mkp-cal[open]').forEach(function (d) { if (!d.contains(e.target)) d.removeAttribute('open'); });
  });

  // Google event data: one Event for the next session that is going ahead (Google renders this script).
  if (nextOn) {
    var hero = document.querySelector('meta[property="og:image"]');
    var data = {
      '@context': 'https://schema.org', '@type': 'Event',
      name: s.title + ' \u2013 ' + s.place,
      description: s.summary,
      startDate: M.iso(nextOn, 'start'), endDate: M.iso(nextOn, 'end'),
      eventStatus: 'https://schema.org/EventScheduled',
      eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
      location: { '@type': 'Place', name: s.venue.name,
        address: { '@type': 'PostalAddress', streetAddress: s.venue.street, addressLocality: s.venue.locality, postalCode: s.venue.postcode, addressCountry: 'GB' },
        geo: { '@type': 'GeoCoordinates', latitude: s.venue.lat, longitude: s.venue.lng } },
      image: hero ? [hero.getAttribute('content')] : undefined,
      organizer: { '@type': 'Organization', name: 'MK Chess', url: SITE },
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'GBP', availability: 'https://schema.org/InStock', url: url },
      isAccessibleForFree: true,
      url: url
    };
    var tag = document.createElement('script'); tag.type = 'application/ld+json'; tag.text = JSON.stringify(data);
    document.head.appendChild(tag);
  }
})();
