/* MK Chess fast-loader. Runs first in <head>. Plain ES5 so it works even where the site script does not.
   Placeholders (__X__) are filled in by tools/build.mjs. */
(function (w, d) {
  var m = (w.mkFast = { S: {}, q: {} });
  var SECTIONS = __SECTIONS__, POINTS = __POINTS__, CSS = __CSS__;

  /* ---- which section opens first (mirrors the site script's own rules) ---- */
  function resolve(h) {
    h = h || '';
    if (h.charAt(0) === '#') h = h.substring(1);
    if (h.indexOf('?') > -1) h = h.split('?')[0];
    if (h.length > 0 && !/^[a-zA-Z]/.test(h)) h = 'x' + h;
    h = h.toLowerCase();
    if (h && !/^[a-z0-9\-]+$/.test(h)) return 'home';
    if (h && POINTS[h]) return POINTS[h];
    if (h && SECTIONS.indexOf(h) > -1) return h;
    return 'home';
  }
  m.resolve = resolve;
  var first = resolve(location.hash);
  m.deep = first !== 'home';

  /* Hide every other section from the very first paint; the site script takes over when it runs.
     Until then the page also builds from the top down (the site's layout is bottom-anchored, so a half-arrived
     page would otherwise show its header at the foot of the screen and then jump). */
  var hide = d.createElement('style');
  hide.textContent = '.site-main>.inner>section:not(#' + first + '-section){display:none!important}.site-wrapper{justify-content:flex-start!important}';
  d.head.appendChild(hide);

  /* ---- AVIF support: probe once, and fall back to WebP if an image fails to decode ---- */
  var probe = new Image();
  probe.onload = function () { m.avif = probe.width > 0; };
  probe.onerror = function () { m.avif = false; };
  probe.src = 'data:image/avif;base64,__AVIF__';
  d.addEventListener('error', function (e) {
    var i = e.target;
    if (!i || i.tagName !== 'IMG' || i.mkFb) return;
    var ss = i.getAttribute('srcset'), s = i.getAttribute('src') || '', x = /-(\d+)\.webp$/.exec(s);
    if (!ss || ss.indexOf('.avif') < 0 || !x) return;
    i.mkFb = 1;
    i.setAttribute('srcset', s + ' ' + x[1] + 'w');
  }, true);

  /* ---- the rest of the stylesheet (only the first section's rules are inline) ---- */
  var cssState = m.deep ? 2 : 0, cssQ = [];
  m.css = function (cb) {
    if (cssState === 2) { if (cb) cb(); return; }
    if (cb) cssQ.push(cb);
    if (cssState === 1) return;
    cssState = 1;
    var l = d.createElement('link'), done = function () {
      if (cssState === 2) return;
      cssState = 2;
      var a = cssQ; cssQ = [];
      for (var i = 0; i < a.length; i++) a[i]();
    };
    l.rel = 'stylesheet'; l.href = CSS; l.onload = done; l.onerror = done;
    var c = d.getElementById('mk-c');
    c.parentNode.insertBefore(l, c.nextSibling);
  };
  /* If someone navigates before that stylesheet is in, hold the navigation until it is. */
  w.addEventListener('hashchange', function (e) {
    if (cssState === 2) return;
    if (resolve(location.hash) === 'home') return;
    e.stopImmediatePropagation();
    m.css(function () {
      var ev;
      try { ev = new HashChangeEvent('hashchange'); } catch (x) { ev = d.createEvent('Event'); ev.initEvent('hashchange', false, false); }
      w.dispatchEvent(ev);
    });
  }, true);

  /* ---- warm a section up just before / as it opens ---- */
  m.prime = function (name, opening) {
    var s = d.getElementById(name + '-section'), a, i, q;
    if (!s || s.mkP) return;
    s.mkP = 1;
    if (!opening) {
      /* a section about to be opened: get its styles and its first photos coming now.
         (the section the page opens on already has its styles, and its photos load as they come into view) */
      m.css();
      a = s.querySelectorAll('img[loading="lazy"]');
      for (i = 0; i < a.length && i < 4; i++) a[i].loading = 'eager';
    }
    a = s.querySelectorAll('video[data-poster]');
    for (i = 0; i < a.length; i++) { a[i].poster = a[i].getAttribute('data-poster'); a[i].removeAttribute('data-poster'); }
    q = m.q[name];
    if (q) { m.q[name] = null; for (i = 0; i < q.length; i++) q[i](); }
  };
  /* Run fn now if its element is on show, otherwise when its section is first warmed up. */
  m.when = function (el, fn) {
    var s = el;
    while (s && !(s.tagName === 'SECTION' && s.parentNode && s.parentNode.className === 'inner')) s = s.parentNode;
    if (!s || s.nodeType !== 1 || s.mkP || !/\binactive\b/.test(s.className)) return fn();
    var n = s.id.replace(/-section$/, '');
    (m.q[n] = m.q[n] || []).push(fn);
  };
  function frames(p) {
    var a = p.querySelectorAll('iframe[data-mk-src]'), i;
    for (i = 0; i < a.length; i++) { a[i].src = a[i].getAttribute('data-mk-src'); a[i].removeAttribute('data-mk-src'); }
  }
  d.addEventListener('startComponents', function (e) {
    var p = e.detail && e.detail.parent, a, i;
    if (!p || p.tagName !== 'SECTION') return;
    if (d.readyState === 'complete') frames(p); else w.addEventListener('load', function () { setTimeout(function () { frames(p); }, 30); });
    i = p.id.replace(/-section$/, '');
    m.prime(i, i === first && d.readyState !== 'complete');
    a = p.querySelectorAll('video[controls][preload="none"]');
    for (i = 0; i < a.length; i++) a[i].preload = 'metadata';
  }, true);
  function intent(e) {
    var t = e.target, n;
    while (t && t.tagName !== 'A') t = t.parentNode;
    if (!t || !t.getAttribute) return;
    n = t.getAttribute('href');
    if (!n || n.charAt(0) !== '#') return;
    n = resolve(n);
    if (n !== 'home') m.prime(n);
  }
  var passive = { capture: true, passive: true };
  d.addEventListener('pointerdown', intent, passive);
  d.addEventListener('touchstart', intent, passive);
  d.addEventListener('mouseover', intent, passive);

  /* ---- slideshow images: pick the right file for this screen ---- */
  m.bg = function (id, k) {
    var s = m.S[id], im = s.i[k], vw = w.innerWidth, b = s.b, j = 0, bw, bh, eff, need, ws = im[2], n;
    while (j < b.length - 1 && vw > b[j][0]) j++;
    bw = b[j][1]; bh = b[j][2];
    eff = s.c ? Math.min(bw, bh * im[1]) : Math.max(bw, bh * im[1]);
    need = eff * Math.min(w.devicePixelRatio || 1, vw <= 480 ? 2.5 : 2) * 0.97;
    n = ws[ws.length - 1];
    for (j = 0; j < ws.length; j++) if (ws[j] >= need) { n = ws[j]; break; }
    return m.avif === true ? 'assets/i/' + im[0] + '-' + n + '.avif' : 'assets/i/' + im[0] + '-' + im[3] + '.webp';
  };

  /* ---- analytics and the sign-up form script ----
     Together they are 1.6 MB of code, which keeps a phone busy for a second or two. They used to start on the first tap, so whatever had been
     tapped had to wait for them (search took up to three quarters of a second to open). Now analytics starts a second after the first tap,
     scroll or key press, or 4 seconds after the page has loaded. The form script, twice the size, starts when the form is less than a screen
     away, so never while a phone is at the top of the page, where search and the menu are. */
  var held = {}, watched = 0;
  m.tp = function (which) {                    // fetch the held scripts: all of them, or those with this in their address
    // The switch on the privacy page: this visitor has turned analytics and the sign-up form script off.
    try { if (localStorage.getItem('mk-analytics-off') === '1') return; } catch (e) {}
    var a = d.querySelectorAll('script[data-mk-src]'), i, u, s;
    for (i = 0; i < a.length; i++) {
      u = a[i].getAttribute('data-mk-src');
      if (held[u] || (which && u.indexOf(which) < 0)) continue;
      held[u] = 1;
      s = d.createElement('script'); s.async = true; s.src = u;
      d.head.appendChild(s);
    }
  };
  function stats() { m.tp('gtag'); }
  function form() {
    var f = d.querySelector('[class^="klaviyo-form"]'), io;
    if (watched || !f) return;
    watched = 1;
    if (!w.IntersectionObserver) return m.tp();
    io = new IntersectionObserver(function (es) { if (es[es.length - 1].isIntersecting) { io.disconnect(); m.tp(); } }, { rootMargin: '0px 0px 800px 0px' });
    io.observe(f);
  }
  var evs = ['scroll', 'pointerdown', 'touchstart', 'keydown', 'mousemove'];
  function act() {
    for (var i = 0; i < evs.length; i++) w.removeEventListener(evs[i], act, passive);
    setTimeout(stats, 1000);
    m.css();
  }
  for (var i = 0; i < evs.length; i++) w.addEventListener(evs[i], act, passive);
  w.addEventListener('scroll', form, passive);
  w.addEventListener('load', function () {
    setTimeout(function () { m.css(); }, 60);
    setTimeout(function () { stats(); form(); }, __TP_DELAY__);
  });

  /* Called by the site script once it has set everything up. */
  m.ready = function () {
    if (hide.parentNode) hide.parentNode.removeChild(hide);
    /* Images that fade in on scroll: fetch the file a little before it is needed, so the fade starts at once. */
    if (w.IntersectionObserver) {
      var io = new IntersectionObserver(function (es) {
        for (var i = 0; i < es.length; i++) {
          var t = es[i].target, pre;
          if (!es[i].isIntersecting) continue;
          io.unobserve(t);
          if (t.getAttribute('data-src') === 'done') continue;
          pre = new Image();
          pre.sizes = t.getAttribute('data-sizes');
          pre.srcset = t.getAttribute('data-srcset');
        }
      }, { rootMargin: '0px 0px 1400px 0px' });
      var a = d.querySelectorAll('img[data-srcset]');
      for (var i = 0; i < a.length; i++) io.observe(a[i]);
    }
    var ev;
    try { ev = new Event('resize'); } catch (x) { ev = d.createEvent('Event'); ev.initEvent('resize', false, false); }
    w.dispatchEvent(ev);
  };

  /* Start the main photo early when the home section is the one opening. */
  if (!m.deep && __LCP__) {
    var p = d.createElement('link');
    p.rel = 'preload'; p.as = 'image';
    p.setAttribute('imagesrcset', __LCP__[0]);
    p.setAttribute('imagesizes', __LCP__[1]);
    p.setAttribute('fetchpriority', 'high');
    d.head.appendChild(p);
  }
})(window, document);
