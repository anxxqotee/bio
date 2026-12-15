/* Сезонний сніг до 31 січня 2027 (включно), далі сам вимикається.
   Три шари сніжинок (далекі / середні / близькі) з різними формами + легкий шар снігу, що поступово
   накопичується там, де сніжинки реально приземляються: на верхніх краях карток, бейджів, аватара та внизу екрана.
   Рівень накопичення зберігається між візитами (localStorage). Вимкнено при prefers-reduced-motion. */
(function () {
  'use strict';
  if (Date.now() > new Date(2027, 0, 31, 23, 59, 59).getTime()) return;
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var cv = document.createElement('canvas');
  cv.id = 'snow-canvas'; cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:40';
  var ctx = cv.getContext('2d');
  if (!ctx) return;

  var LS = 'snow_level_v1';
  var W = 0, H = 0, dpr = 1, raf = 0, last = 0, t0 = 0;
  var flakes = [], sprites = null, spriteLight = null, light = false, themeAt = 0;
  var surfaces = [], surfMap = new WeakMap(), ground = null, surfAt = 0, surfDirty = true;
  var level = 0, slow = 0, cut = false;

  var SEL = [['.link-card', 5], ['.username-badge', 3], ['.avatar-inner', 6], ['.theme-toggle', 3]];
  var COL = 4;
  var RATE = 5;                      // множник швидкості накопичення (~4–6 хв до помітного шару)                       // ширина стовпчика карти висот, px

  try { level = Math.min(0.9, Math.max(0, parseFloat(localStorage.getItem(LS)) || 0)); } catch (e) {}

  /* ---------- спрайти сніжинок ---------- */
  function mk(size, fn) {
    var c = document.createElement('canvas'); c.width = c.height = size;
    var x = c.getContext('2d'); x.translate(size / 2, size / 2); fn(x, size / 2); return c;
  }
  function buildSprites(rgb) {
    var col = function (a) { return 'rgba(' + rgb + ',' + a + ')'; };
    var S = 48;
    return {
      dot: mk(16, function (x, r) {                       // м'яка крапка
        var g = x.createRadialGradient(0, 0, 0, 0, 0, r);
        g.addColorStop(0, col(1)); g.addColorStop(.55, col(.85)); g.addColorStop(1, col(0));
        x.fillStyle = g; x.beginPath(); x.arc(0, 0, r, 0, 6.2832); x.fill();
      }),
      fluff: mk(64, function (x, r) {                     // розфокусований «боке»
        var g = x.createRadialGradient(0, 0, 0, 0, 0, r);
        g.addColorStop(0, col(.9)); g.addColorStop(.5, col(.5)); g.addColorStop(1, col(0));
        x.fillStyle = g; x.beginPath(); x.arc(0, 0, r, 0, 6.2832); x.fill();
      }),
      star: mk(S, function (x, r) {                       // шестипроменева зірочка
        x.strokeStyle = col(1); x.lineCap = 'round'; x.lineWidth = r * .09;
        for (var i = 0; i < 6; i++) {
          x.save(); x.rotate(i * Math.PI / 3);
          x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -r * .9); x.stroke();
          x.beginPath(); x.moveTo(0, -r * .5); x.lineTo(-r * .2, -r * .7); x.moveTo(0, -r * .5); x.lineTo(r * .2, -r * .7); x.stroke();
          x.restore();
        }
      }),
      crystal: mk(S, function (x, r) {                    // кристал: промені з шестикутником
        x.strokeStyle = col(1); x.fillStyle = col(.55); x.lineCap = 'round'; x.lineWidth = r * .08;
        x.beginPath();
        for (var i = 0; i < 6; i++) { var a = i * Math.PI / 3; x.lineTo(Math.cos(a) * r * .32, Math.sin(a) * r * .32); }
        x.closePath(); x.fill();
        for (i = 0; i < 6; i++) {
          x.save(); x.rotate(i * Math.PI / 3);
          x.beginPath(); x.moveTo(0, -r * .32); x.lineTo(0, -r * .95); x.stroke();
          x.beginPath(); x.moveTo(-r * .16, -r * .7); x.lineTo(0, -r * .52); x.lineTo(r * .16, -r * .7); x.stroke();
          x.restore();
        }
      }),
      chunk: mk(24, function (x, r) {                     // грудочка з кількох сніжинок
        x.fillStyle = col(.95);
        [[-.25, .1, .42], [.25, -.05, .38], [0, -.3, .3], [.05, .3, .3]].forEach(function (p) {
          x.beginPath(); x.arc(p[0] * r, p[1] * r, p[2] * r, 0, 6.2832); x.fill();
        });
      })
    };
  }
  function pickTheme() {
    var bg = getComputedStyle(document.body).getPropertyValue('--bg').trim();
    var m = /^#([0-9a-f]{6})$/i.exec(bg), l = false;
    if (m) { var n = parseInt(m[1], 16); l = ((n >> 16) * .299 + ((n >> 8) & 255) * .587 + (n & 255) * .114) > 160; }
    if (l !== light || !sprites) { light = l; sprites = buildSprites(l ? '118,148,192' : '255,255,255'); }
  }

  /* ---------- сніжинки: 3 шари ---------- */
  function make(anywhere, layer) {
    var f = { layer: layer, x: Math.random() * W, y: anywhere ? Math.random() * H : -20, s: Math.random() * 6.28, rot: Math.random() * 6.28 };
    f.sw = .4 + Math.random() * .9;
    if (layer === 0) {                  // далекі: дрібні, повільні, тьмяні
      f.type = 'dot'; f.size = 3 + Math.random() * 2.5; f.v = 12 + Math.random() * 12; f.a = .3 + Math.random() * .25;
      f.sway = 6; f.wind = .35; f.land = false;
    } else if (layer === 1) {           // середні: основна маса, вони й осідають
      var r = Math.random();
      f.type = r < .55 ? 'dot' : r < .8 ? 'chunk' : 'star';
      f.size = f.type === 'star' ? 9 + Math.random() * 5 : 4.5 + Math.random() * 3.5;
      f.v = 28 + Math.random() * 24; f.a = .55 + Math.random() * .3; f.sway = 12; f.wind = 1;
      f.land = true; f.mass = 1.6 + f.size * .12; f.spin = (Math.random() - .5) * 1.2;
    } else {                            // близькі: великі кристали та розфокусовані пластівці
      var c = Math.random() < .5;
      f.type = c ? 'crystal' : 'fluff';
      f.size = c ? 15 + Math.random() * 9 : 18 + Math.random() * 16;
      f.v = 55 + Math.random() * 40; f.a = c ? .7 + Math.random() * .25 : .22 + Math.random() * .2;
      f.sway = 22; f.wind = 1.8; f.land = c; f.mass = 3.2; f.spin = (Math.random() - .5) * 2;
    }
    return f;
  }
  function populate() {
    var n = Math.max(55, Math.min(150, Math.round(W * H / 11000))) * (cut ? .65 : 1);
    var want = [Math.round(n * .5), Math.round(n * .35), Math.round(n * .15)];
    var cnt = [0, 0, 0], out = [];
    flakes.forEach(function (f) { if (cnt[f.layer] < want[f.layer]) { cnt[f.layer]++; out.push(f); } });
    for (var l = 0; l < 3; l++) while (cnt[l] < want[l]) { out.push(make(true, l)); cnt[l]++; }
    flakes = out;
  }

  /* ---------- шар снігу на поверхнях ---------- */
  function noiseCols(n, seed) {          // плавний шум 0.7..1 для природної нерівності
    var a = new Float32Array(n);
    for (var i = 0; i < n; i++) a[i] = .72 + .28 * (.5 + .5 * Math.sin(i * .55 + seed) * Math.sin(i * .23 + seed * 1.7));
    return a;
  }
  function makeSurface(max, w) {
    var n = Math.max(6, Math.round(w / COL)), s = { max: max, n: n, h: new Float32Array(n), cap: noiseCols(n, Math.random() * 100) };
    for (var i = 0; i < n; i++) s.h[i] = level * max * s.cap[i] * (.7 + Math.random() * .3);
    return s;
  }
  function refreshSurfaces() {
    var list = [];
    SEL.forEach(function (p) {
      var els = document.querySelectorAll(p[0]);
      for (var i = 0; i < els.length; i++) {
        var el = els[i], r = el.getBoundingClientRect();
        if (r.width < 24 || r.height < 12 || r.bottom < 0 || r.top > H) continue;
        var st = getComputedStyle(el);
        if (st.visibility === 'hidden' || st.display === 'none') continue;
        var rad = st.borderTopLeftRadius, rv = parseFloat(rad) || 0;
        if (/%/.test(rad)) rv = rv / 100 * Math.min(r.width, r.height);
        rv = Math.min(rv, r.width / 2, r.height / 2);
        var m = surfMap.get(el);
        if (!m) { m = makeSurface(p[1], r.width); surfMap.set(el, m); }
        m.x0 = r.left; m.x1 = r.right; m.top = r.top; m.r = rv;
        list.push(m);
      }
    });
    surfaces = list;
  }
  function yTop(s, x) {
    var dx = Math.min(x - s.x0, s.x1 - x);
    if (dx >= s.r) return s.top;
    var q = s.r - dx; return s.top + s.r - Math.sqrt(Math.max(0, s.r * s.r - q * q));
  }
  function edgeTaper(s, x) {
    var dx = Math.min(x - s.x0, s.x1 - x);
    if (dx >= s.r || s.r < 1) return 1;
    var t = dx / s.r; return t * t * (3 - 2 * t);
  }
  function addSnow(s, u, mass, slope) {
    var n = s.n, i = Math.min(n - 1, Math.max(0, Math.floor(u * n))), h = s.h;
    var colW = s.colW || COL, K = [.1, .2, .4, .2, .1];
    for (var k = -2; k <= 2; k++) {
      var j = i + k; if (j < 0 || j >= n) continue;
      h[j] = Math.min(s.max * s.cap[j], h[j] + mass * K[k + 2] / colW);
    }
    for (var p = Math.max(1, i - 3); p <= Math.min(n - 1, i + 3); p++) {   // кут природного укосу
      var d = h[p] - h[p - 1];
      if (d > slope) { var m = (d - slope) * .35; h[p] -= m; h[p - 1] += m; }
      else if (-d > slope) { m = (-d - slope) * .35; h[p - 1] -= m; h[p] += m; }
    }
  }
  function buildGround() {
    var n = Math.ceil(W / 6);
    ground = { max: 16, n: n, h: new Float32Array(n), cap: noiseCols(n, 7.3), colW: 6 };
    for (var i = 0; i < n; i++) ground.h[i] = level * ground.max * ground.cap[i] * (.75 + Math.random() * .25);
  }

  /* ---------- малювання ---------- */
  function drawSurface(s) {
    var n = s.n, h = s.h, w = s.x1 - s.x0, sum = 0, i;
    for (i = 0; i < n; i++) sum += h[i];
    if (sum < .25) return;
    var pts = [], x, f, yt;
    ctx.beginPath();
    for (i = 0; i < n; i++) {
      x = s.x0 + (i + .5) / n * w; f = edgeTaper(s, x); yt = yTop(s, x);
      pts.push(x, yt);
      var y = yt - h[i] * f;
      if (i === 0) ctx.moveTo(x, yt + 1); 
      ctx.lineTo(x, y);
    }
    for (i = n - 1; i >= 0; i--) ctx.lineTo(pts[i * 2], pts[i * 2 + 1] + 1.5);
    ctx.closePath();
    ctx.fill();
  }
  function drawGround() {
    var n = ground.n, h = ground.h, i, sum = 0;
    for (i = 0; i < n; i++) sum += h[i];
    if (sum < .5) return;
    ctx.beginPath(); ctx.moveTo(0, H);
    for (i = 0; i < n; i++) ctx.lineTo(i * 6 + 3, H - h[i]);
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  }

  function frame(t) {
    raf = requestAnimationFrame(frame);
    var raw = (t - last) / 1000; last = t;
    var dt = Math.min(raw, .05);
    // адаптивна легкість: якщо кадри довгі — один раз прибираємо частину сніжинок
    if (!cut) { slow = slow * .95 + (raw > .034 ? 1 : 0) * .05; if (slow > .6 && t - t0 > 3000) { cut = true; populate(); } }
    if (t - themeAt > 1000) { themeAt = t; pickTheme(); }
    if (surfDirty || t - surfAt > 300) { surfDirty = false; surfAt = t; refreshSurfaces(); }

    var egg = document.documentElement.classList.contains('egg-open');
    ctx.clearRect(0, 0, W, H);

    var wind = Math.sin(t / 5200) * 14 + Math.sin(t / 1900) * 5;   // повільні пориви вітру
    var land = !egg;
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i], py = f.y;
      f.y += f.v * dt; f.s += f.sw * dt;
      f.x += (Math.sin(f.s) * f.sway + wind * f.wind) * dt;
      if (f.spin) f.rot += f.spin * dt;
      if (f.land && land) {
        var hit = false, k;
        for (k = 0; k < surfaces.length; k++) {
          var s = surfaces[k];
          if (f.x > s.x0 + 2 && f.x < s.x1 - 2) {
            var ty = yTop(s, f.x);
            if (py < ty && f.y >= ty) { addSnow(s, (f.x - s.x0) / (s.x1 - s.x0), f.mass * RATE, 1.3); hit = true; break; }
          }
        }
        if (!hit && ground && f.y >= H - 2) { addSnow(ground, f.x / W, f.mass * RATE * 2.6, .9); hit = true; }
        if (hit) { flakes[i] = make(false, f.layer); continue; }
      }
      if (f.y > H + 30) { flakes[i] = make(false, f.layer); continue; }
      if (f.x < -30) f.x = W + 30; else if (f.x > W + 30) f.x = -30;
      var sp = sprites[f.type], d = f.size;
      ctx.globalAlpha = f.a;
      if (f.spin) { ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot); ctx.drawImage(sp, -d / 2, -d / 2, d, d); ctx.restore(); }
      else ctx.drawImage(sp, f.x - d / 2, f.y - d / 2, d, d);
    }
    ctx.globalAlpha = 1;

    if (!egg) {
      if (light) { ctx.fillStyle = 'rgba(255,255,255,.97)'; ctx.shadowColor = 'rgba(90,120,170,.55)'; ctx.shadowBlur = 3; ctx.shadowOffsetY = -.5; }
      else { ctx.fillStyle = 'rgba(244,248,255,.94)'; ctx.shadowColor = 'rgba(190,215,255,.45)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 0; }
      for (var j = 0; j < surfaces.length; j++) drawSurface(surfaces[j]);
      if (ground) drawGround();
      ctx.shadowBlur = 0;
    }
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    var ow = W; W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!ground || Math.abs(ow - W) > 40) buildGround();
    populate(); surfDirty = true;
  }
  function save() {
    var tot = 0, mx = 0, i;
    var all = surfaces.concat(ground ? [ground] : []);
    all.forEach(function (s) { for (i = 0; i < s.n; i++) { tot += s.h[i]; mx += s.max * s.cap[i]; } });
    if (mx > 0) { level = Math.max(level, Math.min(.9, tot / mx)); try { localStorage.setItem(LS, String(level)); } catch (e) {} }
  }
  function start() { if (!raf) { last = t0 = performance.now(); raf = requestAnimationFrame(frame); } }
  function stop() { cancelAnimationFrame(raf); raf = 0; save(); }

  function init() {
    document.body.appendChild(cv);
    pickTheme(); resize(); start();
    addEventListener('resize', resize);
    addEventListener('scroll', function () { surfDirty = true; }, { passive: true });
    document.addEventListener('visibilitychange', function () { document.hidden ? stop() : start(); });
    setInterval(save, 8000);
  }
  if (document.body) init(); else document.addEventListener('DOMContentLoaded', init);
})();
