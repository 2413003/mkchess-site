/*
  The site's header and menu on every page except the home page.

  Those pages carry a copy of the home page's header and footer (tools/make-header-footer.mjs keeps the
  copies exact). The home page works them with its own script; this does the same two jobs here:

  1. Phone or desktop. The header and the menu each come in two versions. As on the home page, only the
     one that fits the screen is left in the page (phone up to 736px wide, desktop from 737px), and they
     swap if the window is resized across that width.
  2. The menu. The menu button slides it in. Its own button, any of its links, or a tap anywhere else
     slides it away again.

  Nothing here needs editing when the menu's links change: they are part of the copy.
*/
(function () {
  'use strict';
  var d = document, w = window;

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
  // #sidebar is the desktop menu and #sidebar2 the phone one; both sit at the left edge with no width until opened.
  var OPEN = '30rem';                        // as on the home page (these pages share its base text size)
  function set(id, width) { var m = d.getElementById(id); if (m) m.style.width = width; }   // (the version not in use is not in the page)
  function close() { set('sidebar', '0'); set('sidebar2', '0'); }

  d.addEventListener('click', function (e) {
    var t = e.target, a = t && t.closest ? t.closest('a') : null;
    function is(sel) { return !!a && a.matches(sel); }
    if (is('#opensidebardesktop > li:nth-child(1) > a')) { e.preventDefault(); set('sidebar', OPEN); return; }
    if (is('#opensidebarmobile > li:nth-child(1) > a')) { e.preventDefault(); set('sidebar2', OPEN); return; }
    if (is('#icons06 > li:nth-child(1) > a')) { e.preventDefault(); set('sidebar', '0'); return; }        // the menu's own button
    if (is('#burgermenu > li:nth-child(1) > a')) { e.preventDefault(); set('sidebar2', '0'); return; }
    var inMenu = t && t.closest ? t.closest('#sidebar, #sidebar2') : null;
    if (!inMenu) { close(); return; }                                                                   // a tap anywhere else
    if (a && !/^mailto:/i.test(a.getAttribute('href') || '')) set(inMenu.id, '0');                       // one of its links
  });
})();
