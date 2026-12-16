/* MK Chess schools page: turns the enquiry form into an email the visitor sends from their own email app.
   Nothing is posted anywhere. The contact address is only assembled in the browser, as on the rest of the site. */
(function () {
  'use strict';
  var form = document.getElementById('mks-form');
  if (!form) return;

  function decode(h) {
    var k = parseInt(h.substr(0, 2), 16), s = '';
    for (var i = 2; i < h.length; i += 2) s += String.fromCharCode(parseInt(h.substr(i, 2), 16) ^ k);
    return s;
  }
  var address = decode(form.getAttribute('data-mail'));
  var SUBJECT = 'School chess club enquiry';
  var err = document.getElementById('mks-err'), after = document.getElementById('mks-after');
  var afterText = document.getElementById('mks-after-text'), copy = document.getElementById('mks-copy');
  var last = '';

  // "Email us" links outside the header (the header script handles its own).
  var links = document.querySelectorAll('main a[data-mail]');
  for (var i = 0; i < links.length; i++) links[i].setAttribute('href', 'mailto:' + address + '?subject=' + encodeURIComponent(SUBJECT));

  // Which post or email brought the visitor here, if the link said (utm_source).
  function ref() {
    var m = /[?&]utm_source=([^&#]*)/.exec(location.search);
    if (!m) return '';
    try { return decodeURIComponent(m[1].replace(/\+/g, ' ')).replace(/[^\w .-]/g, '').slice(0, 40); } catch (e) { return ''; }
  }

  function rows() {
    var list = [], fields = form.querySelectorAll('[data-label]');
    for (var i = 0; i < fields.length; i++) {
      var n = fields[i], v;
      if (n.tagName === 'FIELDSET') {
        var on = n.querySelectorAll('input:checked'), picked = [];
        for (var j = 0; j < on.length; j++) picked.push(on[j].value);
        v = picked.join(', ');
      } else v = n.value.replace(/\s+/g, ' ').trim();
      if (v) list.push(n.getAttribute('data-label') + ': ' + v);
    }
    var r = ref();
    if (r) list.push('Ref: ' + r);
    return list;
  }

  function message() {
    return 'Hi MK Chess,\n\nWe’d like to find out about a chess club at our school.\n\n' + rows().join('\n') + '\n\nThanks';
  }

  function firstMissing() {
    var need = form.querySelectorAll('[data-required]'), missing = null;
    for (var i = 0; i < need.length; i++) {
      var empty = !need[i].value.trim();
      if (empty) need[i].setAttribute('aria-invalid', 'true'); else need[i].removeAttribute('aria-invalid');
      if (empty && !missing) missing = need[i];
    }
    return missing;
  }

  form.addEventListener('input', function (e) {
    if (e.target.getAttribute && e.target.getAttribute('aria-invalid') && e.target.value.trim()) e.target.removeAttribute('aria-invalid');
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var missing = firstMissing();
    err.hidden = !missing;
    if (missing) { err.textContent = missing.getAttribute('data-required'); missing.focus(); return; }
    last = message();
    var school = document.getElementById('mks-school').value.replace(/\s+/g, ' ').trim();
    afterText.textContent = 'Email app not opening? Copy your enquiry and send it to ' + address;
    copy.textContent = 'Copy enquiry';
    after.hidden = false;
    location.href = 'mailto:' + address + '?subject=' + encodeURIComponent(SUBJECT + ': ' + school) + '&body=' + encodeURIComponent(last);
  });

  copy.addEventListener('click', function () {
    var done = function () { copy.textContent = 'Copied'; };
    function manual() {
      var t = document.createElement('textarea');
      t.value = last; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(t); t.select();
      try { if (document.execCommand('copy')) done(); } catch (x) { /* leave the button as it was */ }
      document.body.removeChild(t);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(last).then(done, manual); else manual();
  });
})();
