/*
  The site's header and menu on every page except the home page.

  Those pages carry a copy of the home page's header and footer (tools/make-header-footer.mjs keeps the
  copies exact). The home page works them with its own script; this does the same two jobs here:

  1. Phone or desktop. The header and the menu each come in two versions. As on the home page, only the
     one that fits the screen is left in the page (phone up to 736px wide, desktop from 737px), and they
     swap if the window is resized across that width.
  2. The menu. The menu button slides it in over the dimmed page. Its own button, any of its links, or a
     tap anywhere else slides it away again. How it looks is the home page's <style id="mk-menu">.

  Nothing here needs editing when the menu's links change: they are part of the copy.
*/
(function () {
  'use strict';
  var d = document, w = window;
  var menus = Array.prototype.slice.call(d.querySelectorAll('#sidebar, #sidebar2'));   // both, before one is taken out below

  // ---------- 1. phone or desktop ----------
  Array.prototype.forEach.call(d.querySelectorAll('.mkhf [data-visibility]'), function (el) {
    var kind = el.getAttribute('data-visibility');
    var query = kind === 'mobile' ? '(min-width: 737px)' : kind === 'desktop' ? '(max-width: 736px)' : null;   // when this version is NOT wanted
    if (!query) return;
    var parent = el.parentNode, out = false, next;
    for (next = el.nextSibling; next; next = next.nextSibling) {          // where to put it back: before the next part that is always there
      if (next.nodeType !== 1) continue;
      if (!next.getAttribute('data-visibility')) break;
    }
    function fit() {
      if (w.matchMedia(query).matches) { if (!out) { out = true; parent.removeChild(el); } }
      else if (out) { out = false; parent.insertBefore(el, next); }
    }
    ['resize', 'orientationchange', 'load', 'fullscreenchange'].forEach(function (ev) { w.addEventListener(ev, fit); });
    fit();
  });

  // ---------- 2. the menu ----------
  // #sidebar is the desktop menu and #sidebar2 the phone one. Each covers the screen, dimming the page, and holds the
  // white panel (.wrapper) that slides in. Both stay hidden until they are given the class "is-open", as on the home page.
  // The menu's own button is drawn exactly on top of the page's menu button and turns from three lines into a cross.
  // So on opening the menu is told where the page's button is (--mk-x, --mk-y, --mk-s) and where its own rests while
  // open (--mk-top: the same place, or 4px inside the screen if the page's button is partly above the top, and then
  // --mk-lift is the move that takes it there).
  // On closing, "is-away" makes its own button fade out instead of turning back: when a link in the menu was chosen
  // (away = true), or when the page's button is no longer there (the page has moved). The styles do the rest.
  function button(id) {
    var b = d.querySelector(id === 'sidebar' ? '#opensidebardesktop a' : '#opensidebarmobile a'), r = b && b.getBoundingClientRect();
    return r && r.width ? r : null;
  }
  function show(id, open, away) {
    var m = d.getElementById(id); if (!m) return;                                                         // (the version not in use is not in the page)
    var r = button(id), s = m.style, c = m.classList;
    if (open) {
      c.remove('is-away');
      if (r) { s.setProperty('--mk-x', r.left + 'px'); s.setProperty('--mk-y', r.top + 'px'); s.setProperty('--mk-s', r.width + 'px'); s.setProperty('--mk-top', Math.max(4, r.top) + 'px'); s.setProperty('--mk-lift', r.top < 4 ? 'translateY(' + (4 - r.top) + 'px)' : 'none'); }
    } else if (c.contains('is-open')) {
      c.toggle('is-away', !!away || !r || Math.abs(r.left - parseFloat(s.getPropertyValue('--mk-x'))) > 0.5 || Math.abs(r.top - parseFloat(s.getPropertyValue('--mk-y'))) > 0.5);
    }
    c.toggle('is-open', open);
  }
  function isOpen(id) { var m = d.getElementById(id); return !!m && m.classList.contains('is-open'); }
  function close(away) { show('sidebar', false, away); show('sidebar2', false, away); }
  menus.forEach(function (m) {
    m.addEventListener('click', function (e) { if (e.target === m) show(m.id, false); });                  // a tap on the dimmed page (iPhones only report it to the box itself)
    m.addEventListener('touchstart', function () {}, { passive: true });                                   // so that iPhones show a pressed link
    m.addEventListener('wheel', function (e) {                                                             // the page behind stays put
      var s = m.querySelector('.inner'); if (!s.contains(e.target) || s.scrollHeight <= s.clientHeight) e.preventDefault();
    }, { passive: false });
  });
  w.addEventListener('resize', function () { ['sidebar', 'sidebar2'].forEach(function (id) { if (isOpen(id)) show(id, true); }); });

  d.addEventListener('click', function (e) {
    var t = e.target, a = t && t.closest ? t.closest('a') : null;
    function is(sel) { return !!a && a.matches(sel); }
    // the page's menu button: pressed again while the menu is open (only the keyboard can reach it then), it closes the menu
    if (is('#opensidebardesktop > li:nth-child(1) > a')) { e.preventDefault(); show('sidebar', !isOpen('sidebar')); return; }
    if (is('#opensidebarmobile > li:nth-child(1) > a')) { e.preventDefault(); show('sidebar2', !isOpen('sidebar2')); return; }
    if (is('#icons06 > li:nth-child(1) > a')) { e.preventDefault(); show('sidebar', false); return; }      // the menu's own button
    if (is('#burgermenu > li:nth-child(1) > a')) { e.preventDefault(); show('sidebar2', false); return; }
    var panel = t && t.closest ? t.closest('#sidebar > .wrapper, #sidebar2 > .wrapper') : null;
    if (!panel) { close(); return; }                                                                    // a tap anywhere else
    if (a && !/^mailto:/i.test(a.getAttribute('href') || '')) close(true);                               // one of its links: the page is about to change
  });
})();
