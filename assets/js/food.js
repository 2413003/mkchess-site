/*
  Food: order a meal for the MK Chess sessions you're coming to. Used by the Food page only. How it fits together: tools/README.md.

  To change
    AT      the sessions food can be ordered for (keys from sessions.js). Only hosted ones: somebody has to heat it.
    LEAD    how many days ahead ordering closes: 1 = until midnight the night before. The page's Questions say so too: change both together.
    DISHES  the food. Ingredients and allergens are word for word from mkfood.co.uk: change both together.
    PRICE   a small or regular meal, in pounds. LINKS must have a checkout for every total up to MOST.
    PHOTOS  in each dish: the file in assets/food (webp) and what it shows, the plate first. A name ending in -close fills the frame.
  LINKS   the Stripe checkouts (Payment Links, MK Food account), one for each order total: buy.stripe.com/<this>.
  The order itself goes to Stripe as the checkout's client_reference_id, for example
    food_20270106bletchley_20270114badminton_2ChilliRcs_1BologS
  = for each of those two sessions: 2 regular chillies with Cheddar and soured cream, and 1 small bolognese.
  "MK Food orders" reads it from there. Stripe takes 200 characters at most: the longest possible order is 165.
*/
(function () {
  'use strict';
  var AT = ['learn', 'bletchley', 'badminton'], LEAD = 1, SHOWN = 3, MOST = 48, PRICE = { S: 3, R: 6 };
  var SIZES = { S: 'Small', R: 'Regular' };
  var EXTRAS = { c: 'Cheddar', s: 'Soured cream', f: 'Chilli flakes' }, MILK = 'cs';   // the extras that contain milk
  var DISHES = {
    chilli: {
      code: 'Chilli', name: 'Beef Chilli & Rice', about: 'Beef mince, kidney beans and peppers in a spiced tomato sauce, with rice.',
      grams: { S: 250, R: 500 }, kcal: { S: 255, R: 509 }, protein: { S: 21, R: 42 }, extras: 'csf', contains: [],
      photos: [['chilli-720', 'The chilli and rice on a plate'], ['chilli-front-close', 'Close-up of the chilli on white rice'], ['chilli-above-close', 'The chilli and rice from above'], ['chilli-tubs-close', 'The rice and the chilli in their tubs']],
      made: 'Cooked rice (28%) [water, rice], chopped tomatoes [tomatoes, tomato juice, acidity regulator (citric acid)], beef mince (25%), kidney beans (16%), onion, red pepper, green pepper, tomato purée, garlic, rapeseed oil, salt, chilli powder, cumin, paprika, oregano, black pepper.'
    },
    bolognese: {
      code: 'Bolog', name: 'Beef Bolognese', about: 'Beef mince, carrot and celery in a tomato and herb sauce, with penne and Cheddar.',
      grams: { S: 230, R: 460 }, kcal: { S: 259, R: 517 }, protein: { S: 21, R: 43 }, extras: 'cf', more: 'c', contains: ['celery', 'milk', 'wheat'],
      photos: [['bolognese-720', 'The bolognese on a plate'], ['bolognese-fork-close', 'Penne and beef sauce, stirred together in the tub'], ['bolognese-melted-close', 'The bolognese from above, with Cheddar melted on top'], ['bolognese-tub-close', 'The bolognese in its tub: penne, sauce and melted Cheddar']],
      made: 'Cooked penne (30%) [water, durum <b>wheat</b> semolina], chopped tomatoes [tomatoes, tomato juice, acidity regulator (citric acid)], beef mince (27%), onion, carrot, <b>celery</b>, Cheddar cheese (<b>milk</b>), tomato purée, garlic, rapeseed oil, salt, oregano, basil, black pepper.'
    }
  };
  var TRACES = ['celery', 'egg', 'milk', 'mustard', 'soya', 'wheat'];
  var LINKS = {
    3: '8x2dR98NG6Huafrd7d4800h', 6: 'aFa5kD1le5Dq73f7MT4800i', 9: '7sYfZhe802re73f0kr4800j', 12: '7sY9AT9RKe9W5ZbaZ54800k',
    15: '14A00jbZS2refzL3wD4800l', 18: 'bJe8wP8NG1nacnz0kr4800m', 21: '8x2fZh7JCfe05Zb9V14800n', 24: '28E8wPgg8e9WfzLd7d4800o',
    27: '9B614nbZSgi40ER5EL4800p', 30: '9B6bJ1gg81naafrebh4800q', 33: 'bJe28r3tm6Hu87j4AH4800r', 36: 'fZu8wP4xqe9W1IV9V14800s',
    39: '3cI00je804zm1IV3wD4800t', 42: 'dRmeVd9RKc1Ocnz2sz4800u', 45: '28EdR98NG9TGbjvebh4800v', 48: '3cI8wP7JCfe00ERc394800w'
  };

  var M = window.MKC, $ = function (id) { return document.getElementById(id); }, root = document.documentElement;
  var BASKET = 'mk-food', HAD = 'mk-food-had';   // kept on their own device: the order being made, and the sessions ordered for

  // ---------- the order: at = sessions ('2027-01-06|bletchley'), lines = meals for each of them {d: dish, s: size, x: extras, n: how many} ----------
  var order = { at: [], lines: [] }, had = [], all = false, list = [];
  function read(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function keep(k, v) { try { if (v) localStorage.setItem(k, JSON.stringify(v)); else localStorage.removeItem(k); } catch (e) { /* private browsing */ } }
  function sound(o) {   // is a saved order one this page could have made?
    return !!o && Array.isArray(o.at) && Array.isArray(o.lines) && o.at.every(function (id) { return /^\d{4}-\d\d-\d\d\|[a-z]+$/.test(id) && AT.indexOf(id.slice(11)) >= 0; }) && o.lines.every(function (l) {
      return l && DISHES.hasOwnProperty(l.d) && PRICE.hasOwnProperty(l.s) && l.n > 0 && l.n % 1 === 0 && typeof l.x === 'string' && l.x.split('').every(function (c) { return DISHES[l.d].extras.indexOf(c) >= 0; });
    });
  }
  function meals() { return order.lines.reduce(function (a, l) { return a + l.n; }, 0); }
  function each() { return order.lines.reduce(function (a, l) { return a + l.n * PRICE[l.s]; }, 0); }
  function total() { return each() * Math.max(1, order.at.length); }
  function extras(l) { return l.x.split('').map(function (c, i) { var w = (DISHES[l.d].more || '').indexOf(c) >= 0 ? 'Extra ' + EXTRAS[c] : EXTRAS[c]; return w; }); }
  function words(l) { return [SIZES[l.s]].concat(extras(l)).join(', ').replace(/, S/g, ', s').replace(/, Ch(?=illi)/g, ', ch').replace(/, E/g, ', e'); }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function reference() {
    return ['food'].concat(order.at.map(function (id) { return id.replace(/[-|]/g, ''); }), order.lines.map(function (l) { return l.n + DISHES[l.d].code + l.s + l.x; })).join('_');
  }

  // ---------- sessions ----------
  // Today in Milton Keynes, whatever the visitor's own clock says, plus n days: '2027-01-06'.
  function day(n) {
    var p = {};
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    return new Date(Date.UTC(+p.year, p.month - 1, +p.day + n)).toISOString().slice(0, 10);
  }
  function id(o) { return M.dateKey(o.date) + '|' + o.key; }
  function open() { var first = day(LEAD); return M.upcoming({ keys: AT, count: 9, includeCancelled: false }).filter(function (o) { return M.dateKey(o.date) >= first; }); }
  function of(sid) { var p = sid.split('|'), d = p[0].split('-'); return { key: p[1], session: M.SESSIONS[p[1]], date: new Date(+d[0], d[1] - 1, +d[2]) }; }
  function hour(s) { return M.clock(s.start).replace(':00', ''); }
  function say(o, long) { return (long ? M.DAYS_LONG : M.DAYS)[o.date.getDay()] + ' ' + o.date.getDate() + ' ' + (long ? M.MONTHS[o.date.getMonth()] : M.MONTHS[o.date.getMonth()].slice(0, 3)); }

  // ---------- drawing ----------
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function drawSessions() {
    list = open();
    var ids = list.map(id), box = $('mkf-sessions'), last = day(LEAD);
    order.at = order.at.filter(function (x) { return ids.indexOf(x) >= 0; }).sort();   // one that has closed since drops out
    box.textContent = '';
    list.forEach(function (o, i) {
      var sid = ids[i], on = order.at.indexOf(sid) >= 0;
      if (!all && i >= SHOWN && !on) return;
      var li = el('li'), row = el('label', 'mkf-session'), tick = el('input'), date = el('span', 'mkc-date'), main = el('span', 'mkc-main'), title = el('span', 'mkc-title', o.session.place);
      date.appendChild(el('span', 'w', M.DAYS[o.date.getDay()])); date.appendChild(el('span', 'd', o.date.getDate()));
      if (had.indexOf(sid) >= 0) title.appendChild(el('span', 'mkc-badge is-now', 'Ordered'));
      main.appendChild(title); main.appendChild(el('span', 'mkc-meta', o.date.getDate() + ' ' + M.MONTHS[o.date.getMonth()] + ', ' + hour(o.session)));
      if (M.dateKey(o.date) === last) main.appendChild(el('span', 'mkf-last', 'Order by midnight'));
      tick.type = 'checkbox'; tick.value = sid; tick.checked = on;
      row.appendChild(date); row.appendChild(main); row.appendChild(tick); li.appendChild(row); box.appendChild(li);
    });
    $('mkf-more').hidden = all || list.length <= box.children.length;
    $('mkf-none').hidden = !!list.length;
  }
  function step(n, less, more) {   // − 2 +
    var s = el('span', 'mkf-step'), a = el('button', 'less'), o = el('output', '', n), b = el('button', 'add');
    a.type = b.type = 'button'; a.setAttribute('aria-label', less); b.setAttribute('aria-label', more);
    s.appendChild(a); s.appendChild(o); s.appendChild(b); return s;
  }
  function drawOrder() {
    var n = meals(), t = total(), k = order.at.length, ul = $('mkf-lines'), when = $('mkf-for');
    $('mkf-order').hidden = !n;
    ul.textContent = '';
    order.lines.forEach(function (l, i) {
      var d = DISHES[l.d], li = el('li'), b = el('button', 'mkf-line'), s = step(l.n, 'One less ' + d.name, 'One more ' + d.name);
      b.type = 'button'; b.appendChild(el('b', '', d.name)); b.appendChild(el('span', '', words(l)));
      b.addEventListener('click', function () { show(l.d, i); });
      s.firstChild.addEventListener('click', function () { if (!--l.n) order.lines.splice(i, 1); changed(); });
      s.lastChild.addEventListener('click', function () { l.n++; changed(); });
      li.appendChild(b); li.appendChild(s); li.appendChild(el('strong', '', '£' + l.n * PRICE[l.s])); ul.appendChild(li);
    });
    when.textContent = '';
    order.at.forEach(function (sid) {
      var o = of(sid), li = el('li'); li.appendChild(el('span', '', say(o) + ', ' + o.session.place)); if (k > 1) li.appendChild(el('strong', '', '£' + each())); when.appendChild(li);
    });
    when.hidden = !k;
    $('mkf-total').textContent = '£' + t;
    // The button, here and in the bar: it asks for a session until there is one, then goes to the checkout.
    var link = LINKS[t], over = t > MOST, text = !k ? 'Choose a session' : over ? '£' + MOST + ' is the most per order' : link ? 'Pay £' + t : 'Not available right now';
    [$('mkf-pay'), $('mkf-bar-pay')].forEach(function (a) {
      a.classList.toggle('is-off', !!k && (over || !link));
      a.textContent = a.id === 'mkf-bar-pay' ? (k && !over && link ? 'Pay' : k ? 'Edit' : 'Choose a session') : text;
      if (k && !over && link) a.href = 'https://buy.stripe.com/' + link + '?client_reference_id=' + reference(); else a.href = k ? '#mkf-order' : '#mkf-sessions-h';
    });
    $('mkf-bar-what').textContent = plural(n, 'meal') + (k > 1 ? ' × ' + plural(k, 'session') : '') + ', £' + t;
    $('mkf-bar-when').textContent = k ? order.at.map(function (sid) { return say(of(sid)); }).join(', ') : '';
    $('mkf-bar').hidden = !n; root.classList.toggle('mkf-has', !!n);
    Object.keys(DISHES).forEach(function (d) {
      var c = order.lines.reduce(function (a, l) { return a + (l.d === d ? l.n : 0); }, 0), tag = $('mkf-n-' + d);
      tag.hidden = !c; tag.textContent = c;
    });
  }
  function changed() { keep(BASKET, order.lines.length || order.at.length ? order : null); drawOrder(); }

  // ---------- one dish: size, extras, how many ----------
  var sheet = $('mkf-sheet'), now = null, editing = -1;
  function show(d, i) {
    var dish = DISHES[d], from = i >= 0 ? order.lines[i] : { d: d, s: 'R', x: '', n: 1 }, x = $('mkf-extras');
    editing = i >= 0 ? i : -1; now = { d: d, s: from.s, x: from.x, n: from.n };
    $('mkf-s-name').textContent = dish.name; $('mkf-s-about').textContent = dish.about;
    drawPhotos(dish.photos);
    Object.keys(SIZES).forEach(function (s) {
      $('mkf-size-' + s).checked = s === now.s;
      $('mkf-info-' + s).textContent = dish.grams[s] + 'g, ' + dish.kcal[s] + ' kcal'; $('mkf-price-' + s).textContent = '£' + PRICE[s];
    });
    x.textContent = '';
    dish.extras.split('').forEach(function (c) {
      var row = el('label', 'mkf-extra'), t = el('input'); t.type = 'checkbox'; t.value = c; t.checked = now.x.indexOf(c) >= 0;
      row.appendChild(el('span', '', extras({ d: d, x: c })[0])); row.appendChild(t); x.appendChild(row);
    });
    $('mkf-made').innerHTML = dish.made; $('mkf-s-more').open = false;
    drawSheet();
    if (!sheet.open) { sheet.showModal(); $('mkf-s-body').scrollTop = 0; } $('mkf-photos').scrollLeft = 0;
  }
  // Its photos: swipe, or press a dot.
  function drawPhotos(photos) {
    var ul = $('mkf-photos'), dots = $('mkf-dots'), dir = ul.getAttribute('data-dir');
    ul.textContent = dots.textContent = '';
    photos.forEach(function (p, i) {
      var li = el('li', /-close$/.test(p[0]) ? 'is-close' : ''), img = el('img'), dot = el('button');
      img.alt = p[1]; img.src = dir + p[0] + '.webp'; li.appendChild(img); ul.appendChild(li);
      dot.type = 'button'; dot.setAttribute('aria-label', 'Photo ' + (i + 1) + ' of ' + photos.length); if (!i) dot.setAttribute('aria-current', 'true');
      dot.addEventListener('click', function () { ul.scrollTo({ left: i * ul.clientWidth, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); }); dots.appendChild(dot);
    });
  }
  $('mkf-photos').addEventListener('scroll', function () {
    var at = Math.round(this.scrollLeft / (this.clientWidth || 1));
    [].forEach.call($('mkf-dots').children, function (b, i) { if (i === at) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
  }, { passive: true });
  function drawSheet() {
    var dish = DISHES[now.d], milk = now.x.split('').some(function (c) { return MILK.indexOf(c) >= 0; });
    var has = dish.contains.concat(milk && dish.contains.indexOf('milk') < 0 ? ['milk'] : []).sort();
    var may = TRACES.filter(function (a) { return has.indexOf(a) < 0; });
    $('mkf-has').textContent = has.length ? 'Contains ' + has.join(', ').replace(/, (\w+)$/, ' and $1') + '.' : 'None of the 14 main allergens.';
    $('mkf-may').textContent = 'May contain traces of ' + may.join(', ').replace(/, (\w+)$/, ' or $1') + '.';
    $('mkf-s-n').textContent = now.n; $('mkf-s-less').disabled = now.n < 2; $('mkf-s-more1').disabled = (now.n + 1) * PRICE[now.s] > MOST;
    $('mkf-s-add').textContent = (editing >= 0 ? 'Update' : 'Add') + ' £' + now.n * PRICE[now.s];
  }
  function add() {
    if (editing >= 0) order.lines.splice(editing, 1);
    var same = order.lines.filter(function (l) { return l.d === now.d && l.s === now.s && l.x === now.x; })[0];
    if (same) same.n += now.n; else order.lines.splice(editing >= 0 ? editing : order.lines.length, 0, now);
    sheet.close(); changed();
  }
  sheet.addEventListener('change', function (e) {
    var t = e.target;
    if (t.name === 'mkf-size') { now.s = t.value; now.n = Math.min(now.n, MOST / PRICE[now.s]); }
    else now.x = DISHES[now.d].extras.split('').filter(function (c) { return sheet.querySelector('#mkf-extras input[value="' + c + '"]').checked; }).join('');
    drawSheet();
  });
  sheet.addEventListener('click', function (e) { if (e.target === sheet) sheet.close(); });   // a tap outside it
  $('mkf-s-close').addEventListener('click', function () { sheet.close(); });
  $('mkf-s-less').addEventListener('click', function () { now.n--; drawSheet(); });
  $('mkf-s-more1').addEventListener('click', function () { now.n++; drawSheet(); });
  $('mkf-s-add').addEventListener('click', add);

  // ---------- the page ----------
  ['pointerdown', 'keydown'].forEach(function (t) { document.addEventListener(t, function () { root.classList.toggle('mkf-tap', t === 'pointerdown'); }, true); });   // (why: food.css)
  document.addEventListener('touchstart', function () {}, { passive: true });   // without this, iPhones never show a button as pressed
  document.querySelectorAll('[data-dish]').forEach(function (b) { b.addEventListener('click', function () { show(b.getAttribute('data-dish')); }); });
  $('mkf-sessions').addEventListener('change', function (e) {
    var sid = e.target.value; order.at = order.at.filter(function (x) { return x !== sid; }); if (e.target.checked) order.at.push(sid);
    order.at.sort(); changed();
  });
  $('mkf-more').addEventListener('click', function () { var n = $('mkf-sessions').children.length; all = true; drawSessions(); var next = $('mkf-sessions').children[n]; if (next) next.querySelector('input').focus(); });
  function pay(e) {
    var a = e.currentTarget;
    if (/^#/.test(a.getAttribute('href'))) { e.preventDefault(); $(a.getAttribute('href').slice(1)).scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); return; }
    var was = order.at.join(); drawSessions();   // a session may have closed while the page was open
    if (order.at.join() !== was) { e.preventDefault(); changed(); return; }
    order.on = Date.now(); keep(BASKET, order);
  }
  $('mkf-pay').addEventListener('click', pay); $('mkf-bar-pay').addEventListener('click', pay);
  if ('IntersectionObserver' in window) new IntersectionObserver(function (es) {   // the bar steps aside while the real button is on the screen
    var here = es[es.length - 1].isIntersecting; $('mkf-bar').classList.toggle('is-away', here); $('mkf-bar').inert = here;
  }).observe($('mkf-pay'));

  function start() {
    var o = read(BASKET), h = read(HAD), first = day(0);
    had = Array.isArray(h) ? h.filter(function (x) { return typeof x === 'string' && x.slice(0, 10) >= first; }) : [];
    // Back from paying on Stripe: ?order=<checkout id>. Show the order; the address is then tidied, so a reload shows the page.
    if (/[?&]order=cs_(live|test)_\w+/.test(location.search)) {
      root.classList.add('mkf-paid');
      if (sound(o) && o.at.length && o.lines.length) {
        o.at.forEach(function (sid) {
          var s = of(sid), li = el('li'); li.appendChild(el('b', '', say(s, true) + ', ' + hour(s.session))); li.appendChild(el('span', '', s.session.place)); $('mkf-done-at').appendChild(li);
          if (had.indexOf(sid) < 0) had.push(sid);
        });
        o.lines.forEach(function (l) { var li = el('li'); li.appendChild(el('b', '', l.n + ' × ' + DISHES[l.d].name)); li.appendChild(el('span', '', words(l))); $('mkf-done-what').appendChild(li); });
        $('mkf-done-list').hidden = false; keep(HAD, had);
      }
      keep(BASKET, null); document.title = 'Order placed | MK Chess';
      try { history.replaceState(null, '', location.pathname); } catch (e) { /* the address stays as it is */ }
      return;
    }
    if (sound(o)) order = { at: o.at, lines: o.lines };
    drawSessions(); drawOrder();
  }
  start();
  addEventListener('pageshow', function (e) { if (e.persisted) { drawSessions(); drawOrder(); } });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && !root.classList.contains('mkf-paid')) { drawSessions(); drawOrder(); } });
})();
