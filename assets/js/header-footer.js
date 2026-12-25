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
  function show(id, open) { var m = d.getElementById(id); if (m) m.classList.toggle('is-open', open); }   // (the version not in use is not in the page)
  function close() { show('sidebar', false); show('sidebar2', false); }
  menus.forEach(function (m) {
    m.addEventListener('click', function (e) { if (e.target === m) m.classList.remove('is-open'); });      // a tap on the dimmed page (iPhones only report it to the box itself)
    m.addEventListener('touchstart', function () {}, { passive: true });                                   // so that iPhones show a pressed link
  });

  d.addEventListener('click', function (e) {
    var t = e.target, a = t && t.closest ? t.closest('a') : null;
    function is(sel) { return !!a && a.matches(sel); }
    if (is('#opensidebardesktop > li:nth-child(1) > a')) { e.preventDefault(); show('sidebar', true); return; }
    if (is('#opensidebarmobile > li:nth-child(1) > a')) { e.preventDefault(); show('sidebar2', true); return; }
    if (is('#icons06 > li:nth-child(1) > a')) { e.preventDefault(); show('sidebar', false); return; }      // the menu's own button
    if (is('#burgermenu > li:nth-child(1) > a')) { e.preventDefault(); show('sidebar2', false); return; }
    var panel = t && t.closest ? t.closest('#sidebar > .wrapper, #sidebar2 > .wrapper') : null;
    if (!panel) { close(); return; }                                                                    // a tap anywhere else
    if (a && !/^mailto:/i.test(a.getAttribute('href') || '')) close();                                   // one of its links
  });
})();
