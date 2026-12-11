/* MK Chess celebrations: a burst of confetti and a little hopping knight for the big moments
   (puzzle solved, session added to your calendar, membership confirmed).
   Usage: MKCelebrate({ title: 'See you Wednesday!', text: 'Bletchley · 6–7:30pm', x, y, big })
   Respects "reduce motion": then it's just the message, no confetti or hopping. */
(function () {
  'use strict';
  // Knight icon: Tabler Icons, MIT License, Copyright (c) 2020-2026 Paweł Kuna
  var KNIGHT = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M8.959 1.99l-.147 .028l-.115 .029a1 1 0 0 0 -.646 1.27l.749 2.245l-2.815 1.735a2 2 0 0 0 -.655 2.751l.089 .133a2 2 0 0 0 1.614 .819l1.563 -.001l-1.614 4.674a1 1 0 0 0 .945 1.327h7.961a1 1 0 0 0 1 -.978l.112 -5c0 -3.827 -1.555 -6.878 -4.67 -7.966l-2.399 -.83l-.375 -.121l-.258 -.074l-.135 -.031l-.101 -.013l-.055 -.001l-.048 .003z"/><path fill="currentColor" d="M18 18h-12a1 1 0 0 0 -1 1a2 2 0 0 0 2 2h10a2 2 0 0 0 1.987 -1.768l.011 -.174a1 1 0 0 0 -.998 -1.058z"/></svg>';
  var COLOURS = ['#1ed760', '#08702f', '#1d1d1f', '#f4c430', '#779556', '#ebecd0', '#ffffff'];
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
  var live, toast, hideTimer;

  function ensureToast() {
    if (toast) return;
    live = document.createElement('div');
    live.className = 'mkt-live';
    live.setAttribute('role', 'status');
    live.setAttribute('aria-live', 'polite');
    document.body.appendChild(live);
    toast = document.createElement('div');
    toast.className = 'mkt';
    toast.innerHTML = '<span class="mkt-knight">' + KNIGHT + '</span><span class="mkt-body"><span class="mkt-title"></span><span class="mkt-text"></span></span>';
    toast.addEventListener('click', hide);
    document.body.appendChild(toast);
  }
  function hide() { if (toast) toast.classList.remove('is-on'); }

  function show(title, text, big) {
    ensureToast();
    toast.querySelector('.mkt-title').textContent = title || '';
    var t = toast.querySelector('.mkt-text');
    t.textContent = text || '';
    t.hidden = !text;
    toast.classList.toggle('is-big', !!big);
    toast.classList.remove('is-on');
    void toast.offsetWidth;                     // restart the hop animation
    toast.classList.add('is-on');
    live.textContent = '';
    setTimeout(function () { live.textContent = (title || '') + (text ? ' ' + text : ''); }, 50);
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hide, big ? 6000 : 4500);
  }

  function confetti(x, y, big) {
    var w = window.innerWidth, h = window.innerHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
    var c = document.createElement('canvas');
    c.className = 'mkt-confetti';
    c.width = w * dpr; c.height = h * dpr;
    c.setAttribute('aria-hidden', 'true');
    document.body.appendChild(c);
    var g = c.getContext('2d');
    if (!g) { c.remove(); return; }
    g.scale(dpr, dpr);
    x = x == null ? w / 2 : x;
    y = y == null ? h * 0.6 : y;
    var n = (w < 600 ? 90 : 140) * (big ? 1.6 : 1), parts = [];
    for (var i = 0; i < n; i++) {
      var a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 0.9, v = 7 + Math.random() * (big ? 11 : 8);
      parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.35,
        s: 5 + Math.random() * 6, c: COLOURS[i % COLOURS.length], round: Math.random() < 0.3, wob: Math.random() * 10 });
    }
    var start = performance.now(), life = big ? 2600 : 2100;
    (function frame(now) {
      var t = now - start, fade = Math.max(0, 1 - Math.max(0, t - life * 0.6) / (life * 0.4));
      g.clearRect(0, 0, w, h);
      for (var j = 0; j < parts.length; j++) {
        var p = parts[j];
        p.vy += 0.32; p.vx *= 0.985; p.vy *= 0.985;
        p.x += p.vx + Math.sin((t / 140) + p.wob) * 0.6; p.y += p.vy; p.r += p.vr;
        g.save(); g.globalAlpha = fade; g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c;
        if (p.c === '#ffffff') { g.strokeStyle = 'rgba(0,0,0,.15)'; g.lineWidth = 1; }
        if (p.round) { g.beginPath(); g.arc(0, 0, p.s / 2.4, 0, Math.PI * 2); g.fill(); }
        else { g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); if (p.c === '#ffffff') g.strokeRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); }
        g.restore();
      }
      if (t < life) requestAnimationFrame(frame); else c.remove();
    })(start);
  }

  window.MKCelebrate = function (o) {
    o = o || {};
    if (!(reduce && reduce.matches)) confetti(o.x, o.y, o.big);
    show(o.title, o.text, o.big);
  };

  // Run a celebration when the visitor can see it (e.g. after coming back from Google Calendar in another tab).
  window.MKCelebrateWhenVisible = function (o) {
    setTimeout(function () {
      if (!document.hidden) return window.MKCelebrate(o);
      var on = function () { if (!document.hidden) { document.removeEventListener('visibilitychange', on); setTimeout(function () { window.MKCelebrate(o); }, 250); } };
      document.addEventListener('visibilitychange', on);
    }, 400);
  };
})();
