/*
  MK Chess home page (index.html): the Share button on the session pages, and the clips
  on the Membership page.

  Share   <button class="mk-share" data-mk-share> opens the phone's share sheet with a link
          to the page it is on. Where there is no share sheet it copies the link and says so.

  Clips   <video data-mk-inview> plays, muted, while it is on screen and stops when it is
          not. Nothing is downloaded until it is first shown. A small button pauses it. It
          never starts by itself for someone whose device asks for less motion or less data.

  Nothing here needs editing to add a button or a clip: use the same markup.
*/
(function () {
  'use strict';
  var d = document, w = window, n = navigator;

  // ---------- Share ----------
  function pageLink() {   // this page, without any ?tags that came with the visit
    try { var u = new URL(location.href); u.search = ''; return u.href; } catch (e) { return location.href; }
  }
  function say(btn, text) {
    var t = btn.querySelector('.mk-share-t');
    if (!t) return;
    t.textContent = text;
    clearTimeout(btn.mkT);
    btn.mkT = setTimeout(function () { t.textContent = 'Share'; }, 2200);
  }
  function oldCopy(text) {   // for browsers that give pages no clipboard (some in-app browsers)
    var ta = d.createElement('textarea'), ok = false;
    ta.value = text; ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    d.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
    try { ok = d.execCommand('copy'); } catch (e) {}
    d.body.removeChild(ta);
    return ok;
  }
  function copy(btn, url) {
    function done() { say(btn, 'Link copied'); }
    function fallback() { if (oldCopy(url)) done(); else w.prompt('Copy this link', url); }
    if (n.clipboard && n.clipboard.writeText) n.clipboard.writeText(url).then(done, fallback);
    else fallback();
  }
  d.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('[data-mk-share]') : null;
    if (!btn) return;
    var data = { title: d.title, url: pageLink() };
    if (n.share && (!n.canShare || n.canShare(data))) {
      n.share(data).catch(function (err) {
        if (!err || err.name !== 'AbortError') copy(btn, data.url);   // AbortError = they closed the sheet
      });
    } else copy(btn, data.url);
  });

  // ---------- Clips that play while on screen ----------
  var clips = d.querySelectorAll('video[data-mk-inview]');
  if (!clips.length) return;
  var calm = !!((w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches) || (n.connection && n.connection.saveData));
  var ICON = {
    pause: '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>',
    play: '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M8 4v16l12-8z"/></svg>'
  };
  function start(v) {
    v.muted = true;
    var p = v.play();
    if (p && p.catch) p.catch(function () {});   // blocked (e.g. Low Power Mode): the button still plays it
  }
  var io = ('IntersectionObserver' in w) ? new IntersectionObserver(function (list) {
    list.forEach(function (en) {
      var v = en.target;
      if (en.intersectionRatio >= 0.5) { if (!v.mkHold && v.paused) start(v); }
      else if (en.intersectionRatio < 0.1 && !v.paused) v.pause();
    });
  }, { threshold: [0, 0.1, 0.5, 1] }) : null;

  Array.prototype.forEach.call(clips, function (v) {
    var frame = v.parentNode, b = d.createElement('button');
    b.type = 'button'; b.className = 'mk-clip-btn';
    function show() {
      var on = !v.paused;
      b.innerHTML = on ? ICON.pause : ICON.play;
      b.setAttribute('aria-label', on ? 'Pause clip' : 'Play clip');
    }
    b.addEventListener('click', function () {
      if (v.paused) { v.mkHold = 0; start(v); } else { v.mkHold = 1; v.pause(); }   // a pause by hand stays paused
    });
    v.addEventListener('play', show); v.addEventListener('pause', show);
    v.mkHold = calm ? 1 : 0;
    frame.classList.add('mk-clip'); frame.appendChild(b); show();
    if (io) io.observe(v);
  });
})();
