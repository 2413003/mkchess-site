/* MK Chess lessons: parents can book even while the Stripe checkout links are still being set up.
   A Book button whose link is still a placeholder opens a short booking form instead of going nowhere.
   The form writes the request out as an email from the parent's own email app, as the schools page does:
   nothing is posted anywhere. Once a real Stripe link is pasted into the lessons script, that button goes
   straight to checkout and this form is no longer used for it. */
(function () {
  'use strict';
  var root = document.getElementById('mkc');
  if (!root) return;

  var DAYS = ['Weekdays after school', 'Weekday evenings', 'Saturdays', 'Sundays'];
  var ENC = '6456505557545457240611070f0d0a030c05094a05074a110f'; // the site's contact address, encoded as elsewhere
  var buy = document.getElementById('buyBtn');

  function decode(h) {
    var k = parseInt(h.substr(0, 2), 16), s = '';
    for (var i = 2; i < h.length; i += 2) s += String.fromCharCode(parseInt(h.substr(i, 2), 16) ^ k);
    return s;
  }
  var src = document.querySelector('[data-mail]');
  var address = decode((src && src.getAttribute('data-mail')) || ENC);

  function placeholder(a) {
    var h = (a && a.getAttribute('href')) || '';
    return !/^https:\/\//.test(h) || h.indexOf('REPLACE') !== -1;
  }
  function track(name, params) {
    try { if (typeof window.gtag === 'function') window.gtag('event', name, params || {}); } catch (e) {}
  }
  function picked(key) {
    var b = root.querySelector('.pills[data-key="' + key + '"] [aria-checked="true"]');
    return b ? b.textContent.replace(/\s+/g, ' ').trim() : '';
  }
  function pounds(t) {
    var m = /£\s?(\d+(?:\.\d{2})?)/.exec(t || '');
    return m ? m[1] : '';
  }
  // Which post or email brought the visitor here, if the link said (utm_source).
  function ref() {
    var m = /[?&]utm_source=([^&#]*)/.exec(location.search);
    if (!m) return '';
    try { return decodeURIComponent(m[1].replace(/\+/g, ' ')).replace(/[^\w .-]/g, '').slice(0, 40); } catch (e) { return ''; }
  }

  // What the parent chose: the taster (hero button or the line under the prices), or the lessons set with the pills.
  function choice(isTaster) {
    if (isTaster) {
      var t = document.getElementById('trialBtn'), l = document.getElementById('trialLink');
      return { taster: true, title: '30-minute taster', price: pounds(t && t.textContent) || pounds(l && l.textContent), where: picked('where') };
    }
    var where = picked('where');
    return {
      taster: false,
      title: picked('qty') + ', ' + picked('level') + ', ' + where.toLowerCase(),
      price: pounds((document.getElementById('total') || {}).textContent),
      where: where
    };
  }

  // Under the Book button: say what happens, so nobody expects a card form that isn't there yet.
  var fine = buy && buy.parentNode ? buy.parentNode.querySelector('.fine') : null;
  var fineStripe = fine ? fine.textContent : '';
  function syncFine() {
    if (fine) fine.textContent = placeholder(buy) ? '60 minutes each. Nothing to pay until your coach and time are confirmed.' : fineStripe;
  }
  if (buy && window.MutationObserver) new MutationObserver(syncFine).observe(buy, { attributes: true, attributeFilter: ['href'] });
  syncFine();

  var dlg, form, els = {}, cur = null, opener = null, last = '';

  function chips(name, type, values) {
    return values.map(function (v) {
      return '<label class="mkl-chip"><input type="' + type + '" name="' + name + '" value="' + v + '">' + v + '</label>';
    }).join('');
  }

  function build() {
    dlg = document.createElement('dialog');
    dlg.className = 'mkl';
    dlg.setAttribute('aria-labelledby', 'mkl-h');
    dlg.innerHTML =
      '<form class="mkl-in" novalidate>' +
        '<button class="mkl-x" type="button" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button>' +
        '<p class="mkl-eyebrow">Book lessons</p>' +
        '<h2 class="mkl-h" id="mkl-h"></h2>' +
        '<p class="mkl-price" id="mkl-price"></p>' +
        '<fieldset class="mkl-f" id="mkl-where"><legend>In person or online?</legend><div class="mkl-opts">' + chips('mkl-where', 'radio', ['In person', 'Online']) + '</div></fieldset>' +
        '<div class="mkl-f"><label for="mkl-name">Player’s first name</label><input id="mkl-name" type="text" autocomplete="off" autocapitalize="words" maxlength="40"></div>' +
        '<div class="mkl-f"><label for="mkl-age">Age</label><input id="mkl-age" type="text" inputmode="numeric" autocomplete="off" maxlength="2"></div>' +
        '<fieldset class="mkl-f" id="mkl-days"><legend>When suits you? <span>Pick any</span></legend><div class="mkl-opts">' + chips('mkl-day', 'checkbox', DAYS) + '</div></fieldset>' +
        '<div class="mkl-f"><label for="mkl-phone">Your phone <span>(optional)</span></label><input id="mkl-phone" type="tel" autocomplete="tel" maxlength="20"></div>' +
        '<p class="mkl-err" id="mkl-err" role="alert" hidden></p>' +
        '<button class="mkl-send" type="submit">Send booking request</button>' +
        '<p class="mkl-note">Opens your email app with your request written out, ready to send. Nothing to pay yet: we reply within 2 working days with your coach and first lesson.</p>' +
        '<div class="mkl-after" id="mkl-after" hidden><p>Email app not opening? Copy your request and send it to <b class="mkl-addr"></b>.</p>' +
          '<button class="mkl-copy" type="button">Copy request</button><textarea rows="7" readonly hidden aria-label="Your booking request"></textarea></div>' +
      '</form>';
    document.body.appendChild(dlg);
    form = dlg.querySelector('form');
    els.h = dlg.querySelector('#mkl-h');
    els.price = dlg.querySelector('#mkl-price');
    els.where = dlg.querySelector('#mkl-where');
    els.name = dlg.querySelector('#mkl-name');
    els.age = dlg.querySelector('#mkl-age');
    els.days = dlg.querySelector('#mkl-days');
    els.phone = dlg.querySelector('#mkl-phone');
    els.err = dlg.querySelector('#mkl-err');
    els.after = dlg.querySelector('#mkl-after');
    els.copy = dlg.querySelector('.mkl-copy');
    els.text = dlg.querySelector('.mkl-after textarea');
    dlg.querySelector('.mkl-addr').textContent = address;

    dlg.querySelector('.mkl-x').addEventListener('click', close);
    dlg.addEventListener('click', function (e) { if (e.target === dlg) close(); }); // a tap on the dimmed page closes it
    dlg.addEventListener('close', done);
    form.addEventListener('input', function (e) {
      e.target.removeAttribute('aria-invalid');
      var f = e.target.closest('fieldset');
      if (f) f.removeAttribute('aria-invalid');
    });
    form.addEventListener('submit', send);
    els.copy.addEventListener('click', copy);
  }

  function values(name) {
    var on = form.querySelectorAll('input[name="' + name + '"]:checked'), out = [];
    for (var i = 0; i !== on.length; i++) out.push(on[i].value);
    return out;
  }

  function open(c, from) {
    if (!dlg) build();
    cur = c; opener = from;
    els.h.textContent = c.taster ? '30-minute taster' : c.title.charAt(0).toUpperCase() + c.title.slice(1);
    els.price.textContent = (c.price ? '£' + c.price + ' · ' : '') + (c.taster ? '1:1 with a coach' : '60 minutes each');
    els.where.hidden = !c.taster;
    var w = form.querySelectorAll('input[name="mkl-where"]');
    for (var i = 0; i !== w.length; i++) w[i].checked = w[i].value === c.where;
    els.err.hidden = true;
    els.after.hidden = true;
    els.text.hidden = true;
    var bad = form.querySelectorAll('[aria-invalid]');
    for (var j = 0; j !== bad.length; j++) bad[j].removeAttribute('aria-invalid');
    if (typeof dlg.showModal === 'function') dlg.showModal(); else { dlg.setAttribute('open', ''); dlg.classList.add('mkl-fb'); }
    document.documentElement.classList.add('mkl-lock');
    track('lesson_booking_open', { lesson: c.title, value: +c.price || 0, currency: 'GBP' });
  }

  function close() {
    if (typeof dlg.close === 'function' && dlg.open) dlg.close(); else { dlg.removeAttribute('open'); done(); }
  }
  function done() {
    document.documentElement.classList.remove('mkl-lock');
    if (opener && opener.focus) opener.focus();
  }

  function send(e) {
    e.preventDefault();
    var name = els.name.value.replace(/\s+/g, ' ').trim();
    var age = els.age.value.replace(/\D+/g, '');
    var where = cur.taster ? values('mkl-where')[0] || '' : '';
    var days = values('mkl-day');
    var phone = els.phone.value.replace(/\s+/g, ' ').trim();
    var miss = !name ? [els.name, els.name, 'Add the player’s first name.']
      : !age ? [els.age, els.age, 'Add the player’s age.']
      : cur.taster && !where ? [els.where.querySelector('input'), els.where, 'Choose in person or online.']
      : !days.length ? [els.days.querySelector('input'), els.days, 'Pick at least one time that suits.']
      : null;
    if (miss) {
      miss[1].setAttribute('aria-invalid', 'true');
      els.err.textContent = miss[2];
      els.err.hidden = false;
      miss[0].focus();
      return;
    }
    els.err.hidden = true;
    var lesson = cur.taster ? '30-minute taster, ' + where.toLowerCase() : cur.title;
    var cost = cur.price ? ' (£' + cur.price + ')' : '';
    var lines = ['Hi MK Chess,', '', 'I’d like to book chess lessons.', '',
      'Lessons: ' + lesson + cost,
      'Player’s first name: ' + name,
      'Age: ' + age,
      'When suits: ' + days.join(', ')];
    if (phone) lines.push('Phone: ' + phone);
    var r = ref();
    if (r) lines.push('Ref: ' + r);
    lines.push('', 'Thanks');
    last = lines.join('\r\n');
    els.text.value = last;
    els.copy.textContent = 'Copy request';
    els.after.hidden = false;
    track('generate_lead', { lesson: lesson, value: +cur.price || 0, currency: 'GBP' });
    location.href = 'mailto:' + address + '?subject=' + encodeURIComponent('Lesson booking: ' + lesson + cost) + '&body=' + encodeURIComponent(last);
  }

  function copy() {
    var b = els.copy, x = els.text, ok = function () { b.textContent = 'Copied'; };
    function manual() {
      x.hidden = false; x.focus(); x.select();
      try { if (document.execCommand('copy')) ok(); } catch (e) {}
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(last).then(ok, manual); else manual();
  }

  // Runs before the site's own link handling, so a placeholder link never opens a blank tab or jumps home.
  window.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('#buyBtn, #trialBtn, #trialLink') : null;
    if (!a || !root.contains(a)) return;
    if (!placeholder(a)) { track('begin_checkout', { lesson: a.id === 'buyBtn' ? choice(false).title : '30-minute taster', currency: 'GBP' }); return; }
    e.preventDefault();
    e.stopImmediatePropagation();
    open(choice(a.id !== 'buyBtn'), a);
  }, true);
})();
