/* MK Chess site header: open and close the menu, keep the header in reach while scrolling, mark where you are. */
(function () {
  var host = document.querySelector('.mkh-host');
  if (!host) return;
  var btn = host.querySelector('[data-mkh-toggle]'), panel = document.getElementById('mkh-menu');
  var label = btn.querySelector('.mkh-label'), scrim = host.querySelector('.mkh-scrim');
  var phone = window.matchMedia('(max-width: 759px)'), sheet = window.matchMedia('(max-width: 899px)');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var open = false, timer = null;

  function lock() { document.documentElement.classList.toggle('mkh-lock', open && sheet.matches); }

  function setOpen(v, returnFocus) {
    if (v === open) return;
    open = v;
    btn.setAttribute('aria-expanded', v ? 'true' : 'false');
    label.textContent = v ? 'Close' : 'Menu';
    host.classList.toggle('mkh-open', v);
    lock();
    clearTimeout(timer);
    if (v) {
      host.classList.remove('mkh-up');
      panel.hidden = false;
      panel.scrollTop = 0;
      requestAnimationFrame(function () { requestAnimationFrame(function () { if (open) panel.classList.add('is-open'); }); });
    } else {
      panel.classList.remove('is-open');
      timer = setTimeout(function () { if (!open) panel.hidden = true; }, reduce.matches ? 0 : 200);
      if (returnFocus) btn.focus();
    }
  }

  btn.addEventListener('click', function () { setOpen(!open, false); });
  if (scrim) scrim.addEventListener('click', function () { setOpen(false, false); });
  panel.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('a')) setOpen(false, false); });
  document.addEventListener('click', function (e) { if (open && !host.contains(e.target)) setOpen(false, false); });
  document.addEventListener('keydown', function (e) {
    if (!open) return;
    if (e.key === 'Escape') { e.preventDefault(); setOpen(false, true); return; }
    if (e.key === 'Tab' && !e.shiftKey) {            // keep keyboard focus inside the open menu
      var links = panel.querySelectorAll('a');
      if (document.activeElement === links[links.length - 1]) { e.preventDefault(); btn.focus(); }
    }
  });
  if (sheet.addEventListener) sheet.addEventListener('change', lock);

  // Phones: slide away while scrolling down, come back on any scroll up. Larger screens: always there.
  var lastY = window.scrollY || 0, ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      var y = Math.max(0, window.scrollY || 0);
      host.classList.toggle('mkh-scrolled', y > 2);
      if (!open) {
        if (phone.matches && y > 160 && y > lastY + 4) host.classList.add('mkh-up');
        else if (!phone.matches || y <= 160 || y < lastY - 4) host.classList.remove('mkh-up');
      }
      lastY = y;
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  host.addEventListener('focusin', function () { host.classList.remove('mkh-up'); });
  onScroll();

  // Underline the section you're in (homepage sections are #hash pages; session pages mark "Sessions" themselves).
  var SECTION = { coaching: 'coaching', membership: 'membership', volunteer: 'volunteer', 'volunteer-welcome': 'volunteer',
    'volunteer-application': 'volunteer', about: 'about', history: 'about' };
  function mark() {
    if (!document.querySelector('.site-wrapper')) return;
    var cur = SECTION[(location.hash || '').slice(1).toLowerCase()] || '';
    var links = host.querySelectorAll('.mkh-nav a[data-nav]');
    for (var i = 0; i < links.length; i++) {
      if (links[i].getAttribute('data-nav') === cur) links[i].setAttribute('aria-current', 'page');
      else links[i].removeAttribute('aria-current');
    }
  }
  window.addEventListener('hashchange', function () { setOpen(false, false); mark(); });
  mark();

  // Contact: the address is only assembled in the browser, as on the rest of the site.
  function decode(h) {
    var k = parseInt(h.substr(0, 2), 16), s = '';
    for (var i = 2; i < h.length; i += 2) s += String.fromCharCode(parseInt(h.substr(i, 2), 16) ^ k);
    return s;
  }
  var mails = host.querySelectorAll('a[data-mail]');
  for (var j = 0; j < mails.length; j++) mails[j].setAttribute('href', 'mailto:' + decode(mails[j].getAttribute('data-mail')));
})();
