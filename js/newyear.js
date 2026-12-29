/* Новорічний тиждень: з 31 грудня 00:00 до кінця 7 січня (за годинником відвідувача). Чотири ракети злітають, вибухають
   і складаються у «2027», потім цифри осипаються снігом. Далі за блоками й у небі снігового поля спалахують феєрверки.
   ?ny показує це будь-якого дня. */
(function () {
  'use strict';
  var FROM = new Date(2026, 11, 31).getTime(), TO = new Date(2027, 0, 8).getTime(), test = /[?&]ny\b/.test(location.search);
  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function active() { return test || Date.now() >= FROM && Date.now() < TO; }
  if (!test && Date.now() >= TO) return;
  if (!active()) { if (FROM - Date.now() < 864e5) setTimeout(begin, FROM - Date.now() + 50); return; }      // сторінка відкрита під бій годинника
  begin();

  function begin() {
    var wait = function () { if (document.getElementById('intro-logo') && document.getElementById('intro-logo').offsetWidth && performance.now() < 9000) return setTimeout(wait, 120); setTimeout(show, 500); };
    if (document.readyState === 'complete') wait(); else addEventListener('load', wait);
  }

  var COL = ['#8fe0dc', '#ffd27a', '#ff8d6e', '#ffffff', '#7fb8ff'], DEEP = ['#2f9d9a', '#d8932a', '#e0573a', '#1f5f7c', '#3a78c9'], cache = {};
  function glow(col) {                               // іскра з м'яким сяйвом, намальована один раз на колір
    if (cache[col]) return cache[col];
    var c = document.createElement('canvas'), x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16); c.width = c.height = 32;
    g.addColorStop(0, '#fff'); g.addColorStop(.16, col); g.addColorStop(.4, col + '55'); g.addColorStop(1, col + '00'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return cache[col] = c;
  }
  // Відсвіт від вибуху: м'яка кольорова пляма світла навколо. Анімується тільки прозорість, тож майже нічого не коштує
  function light(box, x, y, col, R, k, css) {
    if (!box.animate) return;
    var d = document.createElement('div'), a = function (v) { return col + ('0' + Math.round(v * 255).toString(16)).slice(-2); };
    d.setAttribute('aria-hidden', 'true');
    d.style.cssText = 'pointer-events:none;border-radius:50%;left:' + (x - R) + 'px;top:' + (y - R) + 'px;width:' + 2 * R + 'px;height:' + 2 * R + 'px;background:radial-gradient(circle closest-side,' + a(k) + ',' + a(k * .55) + ' 30%,' + a(k * .18) + ' 65%,' + a(0) + ');' + css;
    box.appendChild(d);
    d.animate([{ opacity: 0 }, { opacity: 1, offset: .08 }, { opacity: .45, offset: .4 }, { opacity: 0 }], { duration: 1500, easing: 'ease-out', fill: 'forwards' }).onfinish = function () { d.remove(); };
  }
  function pale() { return (getComputedStyle(document.documentElement).getPropertyValue('--bg') || '').trim() === '#ffffff'; }
  function canvas(z) {
    var c = document.createElement('canvas'); c.setAttribute('aria-hidden', 'true'); c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:' + z; document.body.appendChild(c);
    c.d = Math.min(2, window.devicePixelRatio || 1); c.width = innerWidth * c.d; c.height = innerHeight * c.d; c.x = c.getContext('2d'); c.x.scale(c.d, c.d); return c;
  }
  function font() { var t = document.querySelector('.profile-title'); return t ? getComputedStyle(t).fontFamily : 'sans-serif'; }
  function digits(W, H) {                            // точки кожної цифри
    var size = Math.min(W * .4, H * .46, 430), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = Math.ceil(W); c.height = Math.ceil(size * 1.2);
    x.font = '900 ' + size + 'px ' + font(); x.textBaseline = 'middle'; x.fillStyle = '#000';
    var ws = '2027'.split('').map(function (q) { return x.measureText(q).width; }), tot = ws.reduce(function (a, b) { return a + b; }, 0), left = (W - tot) / 2, step = Math.max(5.6, size / 30), out = [], top = H * .43 - c.height / 2;
    '2027'.split('').forEach(function (q, i) {
      x.clearRect(0, 0, c.width, c.height); x.fillText(q, left, c.height / 2);
      var d = x.getImageData(0, 0, c.width, c.height).data, p = [];
      for (var y = 0; y < c.height; y += step) for (var a = Math.max(0, left - 4); a < Math.min(W, left + ws[i] + 4); a += step) if (d[((y | 0) * c.width + (a | 0)) * 4 + 3] > 128) p.push([a + (Math.random() - .5) * step * .7, top + y + (Math.random() - .5) * step * .7]);
      out.push({ p: p, x: left + ws[i] / 2, y: H * .43 }); left += ws[i];
    });
    out.size = size; if (test) window.__nyPts = out.reduce(function (n, q) { return n + q.p.length; }, 0); return out;
  }

  function show() {
    if (!active()) return;
    var W = innerWidth, H = innerHeight, cv = canvas(9200), c = cv.x, dg = digits(W, H), parts = [], sparks = [], rockets = [], t0 = performance.now(), last = t0, end = 0, HOLD = 8.2, next = 2.6;
    var veil = document.createElement('div'), say = document.createElement('p');
    veil.style.cssText = 'position:fixed;inset:0;z-index:9190;background:radial-gradient(circle at 50% 42%,rgba(13,48,66,.9),rgba(4,14,22,.95));opacity:0;transition:opacity .7s ease';
    say.textContent = 'З Новим роком!'; say.setAttribute('role', 'status');
    say.style.cssText = 'position:fixed;z-index:9210;left:0;right:0;top:' + (H * .43 + dg.size * .47) + 'px;margin:0;text-align:center;color:#eefafa;font:800 ' + Math.max(26, Math.min(54, W * .072)) + 'px/1.2 ' + font() + ';opacity:0;translate:0 14px;transition:opacity .8s ease,translate .9s cubic-bezier(.16,1,.3,1);pointer-events:none';
    document.body.appendChild(veil); document.body.appendChild(say); void veil.offsetWidth; veil.style.opacity = 1;
    function finish() { if (!end) end = (performance.now() - t0) / 1000; }
    veil.addEventListener('click', finish); addEventListener('keydown', function k(e) { if (e.key === 'Escape') { finish(); removeEventListener('keydown', k); } });
    if (calm) {                                      // без руху: просто напис
      c.font = '900 ' + dg.size + 'px ' + font(); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#eefafa'; c.fillText('2027', W / 2, H * .43); say.style.opacity = 1; say.style.translate = '0 0';
      var off = function () { veil.remove(); say.remove(); cv.remove(); }; veil.addEventListener('click', off); setTimeout(off, 5000); return;
    }
    dg.forEach(function (q, i) { rockets.push({ x: q.x + (Math.random() - .5) * 60, x1: q.x, y: H + 20, y1: q.y, t: -.15 - i * .32, d: 1.05, dg: q, col: COL[[0, 1, 2, 0][i]] }); });
    function fire() { var x = W * (.08 + Math.random() * .84), y = H * (Math.random() < .5 ? .08 + Math.random() * .1 : .72 + Math.random() * .1); rockets.push({ x: x + (Math.random() - .5) * 120, x1: x, y: H + 20, y1: y, t: 0, d: .9, col: COL[Math.random() * 5 | 0] }); }
    function pop(r) {
      if (window.siteHaptics && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) window.siteHaptics.tick(r.dg ? 45 : 10);
      var i, a, v;
      if (r.dg) r.dg.p.forEach(function (q) { a = Math.random() * 6.283; v = 180 + Math.random() * 620; parts.push({ x: r.x1, y: r.y1, vx: Math.cos(a) * v, vy: Math.sin(a) * v, tx: q[0], ty: q[1], age: 0, col: Math.random() < .2 ? '#ffffff' : r.col, s: (5.5 + Math.random() * 4.5) * Math.max(1, dg.size / 260), p: Math.random() * 6.3, dl: Math.random() * .25 }); });
      light(document.body, r.x1, r.y1, r.col, Math.max(W, H) * (r.dg ? .42 : .3), r.dg ? .3 : .22, 'position:fixed;z-index:9195');
      var n = r.dg ? 18 : 40, R = r.dg ? 420 : 190 + Math.random() * 170;
      for (i = 0; i < n; i++) { a = i / n * 6.283 + Math.random() * .1; v = R * (.55 + .45 * Math.sqrt(Math.random())); sparks.push({ x: r.x1, y: r.y1, vx: Math.cos(a) * v, vy: Math.sin(a) * v, a: 1, l: .8 + Math.random() * .7, col: Math.random() < .25 ? '#ffffff' : r.col, s: 6 + Math.random() * 5 }); }
    }
    (function frame(now) {
      var dt = Math.min(.04, (now - last) / 1000), t = (now - t0) / 1000, i, q; last = now;
      if (!end && t > HOLD) end = t;
      c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, W, H); c.globalCompositeOperation = 'lighter';
      if (t > 3 && !end) { say.style.opacity = 1; say.style.translate = '0 0'; }
      if (!end && t > next && t < HOLD - 1) { fire(); next = t + .55 + Math.random() * .6; }
      if (end) { say.style.opacity = 0; if (t > end + .9) { veil.style.opacity = 0; veil.style.pointerEvents = 'none'; } }
      for (i = rockets.length - 1; i >= 0; i--) {
        q = rockets[i]; q.t += dt; if (q.t < 0) continue; var u = Math.min(1, q.t / q.d), e = 1 - Math.pow(1 - u, 2.2), x = q.x + (q.x1 - q.x) * e, y = q.y + (q.y1 - q.y) * e;
        if (u >= 1) { rockets.splice(i, 1); if (!end || !q.dg) pop(q); continue; }
        c.globalAlpha = 1; c.drawImage(glow(q.col), x - 9, y - 9, 18, 18);
        if (Math.random() < .4) sparks.push({ x: x + (Math.random() - .5) * 4, y: y + 6, vx: (Math.random() - .5) * 26, vy: 40 + Math.random() * 60, a: .8, l: .45, col: '#ffd27a', s: 5 });
      }
      for (i = sparks.length - 1; i >= 0; i--) {
        q = sparks[i]; q.a -= dt / q.l; if (q.a <= 0) { sparks.splice(i, 1); continue; }
        var k = Math.exp(-1.9 * dt); q.vx *= k; q.vy = q.vy * k + 130 * dt; q.x += q.vx * dt; q.y += q.vy * dt; var z = q.s * (.5 + q.a * .6);
        c.globalAlpha = Math.min(1, q.a * 1.3); c.drawImage(glow(q.col), q.x - z, q.y - z, z * 2, z * 2);
      }
      for (i = parts.length - 1; i >= 0; i--) {
        q = parts[i]; q.age += dt; var al = 1;
        if (end && t > end + (q.tx / W) * .5 + q.dl) {     // цифри осипаються снігом
          if (!q.fall) { q.fall = 1; q.vx = (Math.random() - .5) * 30; q.vy = -20 - Math.random() * 40; q.col = '#ffffff'; }
          q.vy = Math.min(230, q.vy + 330 * dt); q.vx += Math.sin(now / 400 + q.p) * 60 * dt; q.fa = (q.fa || 1) - dt * .55; al = Math.max(0, q.fa);
          if (al <= 0 || q.y > H + 10) { parts.splice(i, 1); continue; }
        } else if (q.age < .32 + q.dl) { k = Math.exp(-3.2 * dt); q.vx *= k; q.vy *= k; }
        else { var f = 60, dm = 11.5; q.vx += ((q.tx - q.x) * f - q.vx * dm) * dt; q.vy += ((q.ty - q.y) * f - q.vy * dm) * dt; }
        q.x += q.vx * dt; q.y += q.vy * dt; z = q.s * (.82 + .3 * Math.sin(now / 210 + q.p));
        c.globalAlpha = al * (.72 + .28 * Math.sin(now / 160 + q.p * 3)); c.drawImage(glow(q.col), q.x - z, q.y - z, z * 2, z * 2);
      }
      if (end && t > end + 3.2) { cv.remove(); veil.remove(); say.remove(); quiet(); sky(); return; }
      requestAnimationFrame(frame);
    })(t0);
  }

  // У сніговому полі феєрверки летять у небі: полотно лежить між краєвидом і снігом
  function sky() {
    var cv = document.createElement('canvas'), c = cv.getContext('2d'), sp = [], rk = null, last = 0, run = false, next = 0;
    cv.setAttribute('aria-hidden', 'true'); cv.style.pointerEvents = 'none';
    function open() { return document.documentElement.classList.contains('field-open') && !document.hidden; }
    function frame(now) {
      var box = cv.parentNode, W = box.clientWidth, H = box.clientHeight, d = Math.min(1.5, window.devicePixelRatio || 1), dt = Math.min(.04, (now - last) / 1000), i, q; last = now;
      if (!open() || !active()) { c.clearRect(0, 0, cv.width, cv.height); sp = []; rk = null; run = false; return; }
      if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
      c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, W, H);
      var P = pale() ? DEEP : COL;
      if (!rk && now > next) { var x = W * (.12 + Math.random() * .76); rk = { x: x, y: H * .55, x1: x + (Math.random() - .5) * 60, y1: H * (.17 + Math.random() * .2), t: 0, col: P[Math.random() * 5 | 0] }; next = now + 700 + Math.random() * 1300; }
      if (rk) {
        rk.t += dt / .8; var e = 1 - Math.pow(1 - Math.min(1, rk.t), 2.2), rx = rk.x + (rk.x1 - rk.x) * e, ry = rk.y + (rk.y1 - rk.y) * e;
        c.globalAlpha = 1; c.drawImage(glow(rk.col), rx - 10, ry - 10, 20, 20);
        if (rk.t >= 1) {
          var R = Math.min(W, H) * (.2 + Math.random() * .14);
          for (i = 0; i < 40; i++) { var a = i / 40 * 6.283, v = R * 1.8 * (.5 + .5 * Math.sqrt(Math.random())); sp.push({ x: rx, y: ry, vx: Math.cos(a) * v, vy: Math.sin(a) * v, a: 1, l: 1 + Math.random() * .8, col: Math.random() < .2 ? (P === DEEP ? DEEP[1] : '#ffffff') : rk.col, s: (P === DEEP ? 9 : 7) + Math.random() * 4 }); }
          light(box, rx, ry, rk.col, Math.max(W, H) * .9, P === DEEP ? .26 : .36, 'position:absolute');
          rk = null;
        }
      }
      for (i = sp.length - 1; i >= 0; i--) { q = sp[i]; q.a -= dt / q.l; if (q.a <= 0) { sp.splice(i, 1); continue; } var k = Math.exp(-1.8 * dt); q.vx *= k; q.vy = q.vy * k + 90 * dt; q.x += q.vx * dt; q.y += q.vy * dt; var z = q.s * (.4 + q.a * .6); c.globalAlpha = Math.min(1, q.a * 1.2); c.drawImage(glow(q.col), q.x - z, q.y - z, z * 2, z * 2); }
      requestAnimationFrame(frame);
    }
    function start() {
      var box = document.querySelector('.snow-field'); if (run || !box || !open() || !active()) return;
      if (!cv.parentNode) box.insertBefore(cv, box.children[1] || null);
      run = true; next = performance.now() + 900; last = performance.now(); requestAnimationFrame(frame);
    }
    new MutationObserver(start).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    document.addEventListener('visibilitychange', start); start();
  }

  // Між святковими заставками — тихі феєрверки позаду блоків
  function quiet() {
    var cv = canvas(-1), c = cv.x, W = innerWidth, H = innerHeight, sp = [], last = 0;
    addEventListener('resize', function () { W = innerWidth; H = innerHeight; cv.width = W * cv.d; cv.height = H * cv.d; c.scale(cv.d, cv.d); });
    function burst() {
      if (!active()) { cv.remove(); return; }
      if (!document.hidden && !document.documentElement.classList.contains('field-open')) {
        var P = pale() ? DEEP : COL, col = P[Math.random() * 5 | 0], side = W > 1240 && Math.random() < .7, x = side ? (Math.random() < .5 ? W * .06 : W * .94) + (Math.random() - .5) * W * .06 : W * Math.random(), y = H * (.12 + Math.random() * .5), R = 150 + Math.random() * 130, idle = !sp.length;
        for (var i = 0; i < 34; i++) { var a = i / 34 * 6.283, v = R * (.5 + .5 * Math.sqrt(Math.random())); sp.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, a: 1, l: 1.1 + Math.random() * .8, col: col, s: 5 + Math.random() * 4 }); }
        light(document.body, x, y, col, Math.max(W, H) * .38, P === DEEP ? .16 : .24, 'position:fixed;z-index:-1');
        if (idle) { last = performance.now(); requestAnimationFrame(frame); }
      }
      setTimeout(burst, 3200 + Math.random() * 4200);
    }
    function frame(now) {
      var dt = Math.min(.04, (now - last) / 1000), i, q; last = now; c.clearRect(0, 0, W, H);
      for (i = sp.length - 1; i >= 0; i--) { q = sp[i]; q.a -= dt / q.l; if (q.a <= 0) { sp.splice(i, 1); continue; } var k = Math.exp(-1.8 * dt); q.vx *= k; q.vy = q.vy * k + 90 * dt; q.x += q.vx * dt; q.y += q.vy * dt; var z = q.s * (.4 + q.a * .6); c.globalAlpha = q.a * .85; c.drawImage(glow(q.col), q.x - z, q.y - z, z * 2, z * 2); }
      if (sp.length) requestAnimationFrame(frame); else c.clearRect(0, 0, W, H);
    }
    burst();
  }
})();
