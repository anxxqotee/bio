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
  var allSurf = [], wrecked = false, logoImgEl = null, shOc = null, arcSurf = null, logo = null, logoTops = null, logoCapImg = null, drops = [], aqua = null;   // сніг на логотипі в темі Aqua
  var LOGO_SRC = 'img/logo-trn.webp', LOGO_RES = 256;

  var SEL = [['.link-card', 5], ['.username-badge', 3], ['.avatar-inner', 6], ['.theme-toggle', 3]];
  var COL = 4;
  var PAR = [.1, .32, .7], lastSY = window.pageYOffset || 0;   // паралакс при гортанні: коефіцієнт на шар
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

  /* ---------- контур логотипа (з тієї ж маски, що й на сторінці) ---------- */
  function loadLogo() {
    var im = new Image();
    im.onload = function () {
      try {
        var c = document.createElement('canvas'); c.width = c.height = LOGO_RES;
        var x = c.getContext('2d'); x.drawImage(im, 0, 0, LOGO_RES, LOGO_RES);
        var d = x.getImageData(0, 0, LOGO_RES, LOGO_RES).data, tops = new Float32Array(LOGO_RES), r, k;
        for (k = 0; k < LOGO_RES; k++) {
          tops[k] = -1;
          for (r = 0; r < LOGO_RES; r++) if (d[(r * LOGO_RES + k) * 4 + 3] > 90) { tops[k] = r / LOGO_RES; break; }
        }
        // на похилих краях сніг не тримається — запас товщини залежить від крутості
        var cap = new Float32Array(LOGO_RES);
        for (k = 0; k < LOGO_RES; k++) {
          var a = tops[Math.max(0, k - 3)], b = tops[Math.min(LOGO_RES - 1, k + 3)];
          if (tops[k] < 0 || a < 0 || b < 0) { cap[k] = tops[k] < 0 ? 0 : .35; continue; }
          var slope = Math.abs(b - a) / (6 / LOGO_RES);
          cap[k] = Math.max(.1, Math.min(1, 1.1 - slope * .8));
        }
        logoTops = tops; logoCapImg = cap; logoImgEl = im; surfDirty = true;
      } catch (e) { logoTops = null; }
    };
    im.src = LOGO_SRC;
  }
  function getLogo(el, r) {
    if (!logoTops) return null;
    var n = Math.max(8, Math.round(r.width / COL));
    if (!logo || logo.n !== n) {
      var cap = new Float32Array(n), nz = noiseCols(n, 3.1), j, t;
      for (j = 0; j < n; j++) {
        var c0 = Math.floor(j / n * LOGO_RES), c1 = Math.max(c0 + 1, Math.floor((j + 1) / n * LOGO_RES)), sum = 0, m = 0;
        for (t = c0; t < c1; t++) { sum += logoCapImg[t]; m++; }
        cap[j] = (sum / m) * nz[j];
      }
      logo = { dirty: true, logo: true, tops: logoTops, max: 7, n: n, h: new Float32Array(n), cap: cap, vis: 1 };
      for (j = 0; j < n; j++) logo.h[j] = level * logo.max * cap[j] * (.7 + Math.random() * .3);
    }
    logo.x0 = r.left; logo.x1 = r.right; logo.top = r.top; logo.hgt = r.height; logo.r = 0;
    logo.el = el; logo.op = effOpacity(el);
    var lh = el.closest('.avatar-wrapper') || el, lr = lh.getBoundingClientRect();
    logo.host = lh; logo.cop = effOpacity(el, lh);
    var lo = layoutOffset(el, lh, r, lr); logo.dx = lo[0]; logo.dy = lo[1]; logo.lw = el.offsetWidth || r.width; logo.lh = el.offsetHeight || r.height;
    return logo;
  }

  /* ---------- шар снігу на поверхнях ---------- */
  function noiseCols(n, seed) {          // плавний шум 0.7..1 для природної нерівності
    var a = new Float32Array(n);
    for (var i = 0; i < n; i++) a[i] = .72 + .28 * (.5 + .5 * Math.sin(i * .55 + seed) * Math.sin(i * .23 + seed * 1.7));
    return a;
  }
  function makeSurface(max, w) {
    var n = Math.max(6, Math.round(w / COL)), s = { dirty: true, max: max, n: n, h: new Float32Array(n), cap: noiseCols(n, Math.random() * 100) };
    for (var i = 0; i < n; i++) s.h[i] = level * max * s.cap[i] * (.7 + Math.random() * .3);
    return s;
  }
  function layoutOffset(el, host, r, hr) {    // позиція el у host за розкладкою — без transform (hover/тап/дискотека її не зсувають)
    var x = 0, y = 0, n = el;
    while (n && n !== host && n !== document.body) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
    return n === host ? [x, y] : [r.left - hr.left, r.top - hr.top];
  }
  function refreshSurfaces() {
    var list = [], all = [];
    if (wrecked) { surfaces = list; return; }     // у «розбитому сайті» шапки вже приклеєні до самих карток
    SEL.forEach(function (p) {
      var els = document.querySelectorAll(p[0]);
      for (var i = 0; i < els.length; i++) {
        var el = els[i], r = el.getBoundingClientRect();
        if (r.width < 24 || r.height < 12) continue;
        var st = getComputedStyle(el);
        if (st.visibility === 'hidden' || st.display === 'none') continue;
        var rad = st.borderTopLeftRadius, rv = parseFloat(rad) || 0;
        if (/%/.test(rad)) rv = rv / 100 * Math.min(r.width, r.height);
        rv = Math.min(rv, (el.offsetWidth || r.width) / 2, (el.offsetHeight || r.height) / 2);   // без transform: інакше під час тапу/дискотеки радіус «плаває» і полотно шапки перестворюється
        var m = surfMap.get(el);
        if (!m) { m = makeSurface(p[1], r.width); m.el = el; surfMap.set(el, m); }
        m.x0 = r.left; m.x1 = r.right; m.top = r.top; m.r = rv;
        var host = el.closest('.link-item-wrapper, .username-badge, .avatar-wrapper, .theme-toggle') || el, hr = host.getBoundingClientRect();
        m.host = host; all.push(m);
        // шапка — дочірній елемент блока, тому їде з ним під час гортання, появи й польоту; геометрію беремо без урахування transform
        var of = layoutOffset(el, host, r, hr);
        m.dx = of[0]; m.dy = of[1]; m.lw = el.offsetWidth || r.width; m.lh = el.offsetHeight || r.height;
        if (r.bottom < 0 || r.top > H) continue;
        m.op = effOpacity(el); m.cop = effOpacity(el, host);
        if (p[0] === '.avatar-inner') {
          arcSurf = m;
          if (aqua) { var lg = getLogo(el, r); if (lg) list.push(lg); continue; }   // в Aqua кола нема — сніг лягає на логотип
        }
        list.push(m);
      }
    });
    surfaces = list; allSurf = all;
  }
  function effOpacity(el, stop) {    // з урахуванням предків (до stop, не включно): поява блоків анімує opacity на обгортках
    var o = 1;
    while (el && el !== stop && el !== document.documentElement) {
      var v = parseFloat(getComputedStyle(el).opacity);
      if (v < 1) o *= v;
      el = el.parentElement;
    }
    return o;
  }
  function yTop(s, x) {
    if (s.logo) {
      var c = Math.floor((x - s.x0) / (s.x1 - s.x0) * LOGO_RES);
      if (c < 0 || c >= LOGO_RES || s.tops[c] < 0) return Infinity;
      return s.top + s.tops[c] * s.hgt;
    }
    var dx = Math.min(x - s.x0, s.x1 - x);
    if (dx >= s.r) return s.top;
    var q = s.r - dx; return s.top + s.r - Math.sqrt(Math.max(0, s.r * s.r - q * q));
  }
  function edgeTaper(s, x) {
    if (s.logo) return 1;
    var dx = Math.min(x - s.x0, s.x1 - x);
    if (dx >= s.r || s.r < 1) return 1;
    var t = dx / s.r; return t * t * (3 - 2 * t);
  }
  function addSnow(s, u, mass, slope) {
    s.dirty = true;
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
  function drawLogo(s) {
    if (s.op < .02) return;
    ctx.globalAlpha = s.op == null ? 1 : s.op;
    var n = s.n, h = s.h, w = s.x1 - s.x0, v = s.vis, i, run = [], shadows = [];
    function flush() {
      if (run.length < 2) { run = []; return; }
      var minY = 1e9, maxY = -1e9, k, avg = 0;
      for (k = 0; k < run.length; k++) { var q = run[k]; if (q.y - q.hh < minY) minY = q.y - q.hh; if (q.y > maxY) maxY = q.y; avg += q.hh; }
      avg /= run.length;
      var g = ctx.createLinearGradient(0, minY, 0, maxY + 1);
      g.addColorStop(0, 'rgba(255,255,255,.99)'); g.addColorStop(1, 'rgba(196,215,240,.97)');
      ctx.shadowBlur = 0; ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(run[0].x, run[0].y + 1);
      for (k = 0; k < run.length; k++) ctx.lineTo(run[k].x, run[k].y - run[k].hh);
      ctx.lineTo(run[run.length - 1].x, run[run.length - 1].y + 1);
      for (k = run.length - 1; k >= 0; k--) ctx.lineTo(run[k].x, run[k].y + 1);
      ctx.closePath(); ctx.fill();
      shadows.push({ pts: run, k: Math.min(1, avg / 3) });
      run = [];
    }
    for (i = 0; i < n; i++) {
      var u = (i + .5) / n, c = Math.floor(u * LOGO_RES), t = s.tops[c], hh = h[i] * v;
      if (t < 0 || hh < .15) { flush(); continue; }
      var tp = Math.min(1, (run.length + 1) / 3);              // плавний початок краю
      run.push({ x: s.x0 + u * w, y: s.top + t * s.hgt, hh: hh * tp });
      if (i + 1 < n && s.tops[Math.floor((i + 1.5) / n * LOGO_RES)] < 0) { run[run.length - 1].hh *= .5; }
    }
    flush();
    if (shadows.length && logoImgEl) {
      // м'яка тінь від снігу всередині логотипа: кілька тонких смуг з згасанням, обрізаних по формі знака
      var sc = Math.min(dpr, 2), ow = Math.round(w * sc), oh = Math.round(s.hgt * sc);
      if (!shOc) shOc = document.createElement('canvas');
      if (shOc.width !== ow || shOc.height !== oh) { shOc.width = ow; shOc.height = oh; }
      var o = shOc.getContext('2d');
      o.setTransform(1, 0, 0, 1, 0, 0); o.clearRect(0, 0, ow, oh); o.setTransform(sc, 0, 0, sc, 0, 0);
      o.lineCap = 'round'; o.lineJoin = 'round'; o.lineWidth = 1.5;
      for (var q = 0; q < shadows.length; q++) {
        var pts = shadows[q].pts, kk = shadows[q].k;
        for (var z = 0; z < 12; z++) {
          o.strokeStyle = 'rgba(55,90,145,' + (.09 * kk * Math.pow(1 - z / 12, 2.2)).toFixed(3) + ')';
          o.beginPath();
          for (var m = 0; m < pts.length; m++) {
            var px = pts[m].x - s.x0, py = pts[m].y - s.top + .8 + z * .55;
            if (m === 0) o.moveTo(px, py); else o.lineTo(px, py);
          }
          o.stroke();
        }
      }
      o.globalCompositeOperation = 'destination-in'; o.setTransform(1, 0, 0, 1, 0, 0);
      o.drawImage(logoImgEl, 0, 0, ow, oh); o.globalCompositeOperation = 'source-over';
      ctx.drawImage(shOc, s.x0, s.top, w, s.hgt);
    }
    ctx.globalAlpha = 1;
  }
  function drawSurface(s) {
    if (s.logo) return drawLogo(s);
    if (s.op < .02) return;
    ctx.globalAlpha = s.op == null ? 1 : s.op;
    var n = s.n, h = s.h, w = s.x1 - s.x0, sum = 0, i, vis = s.vis == null ? 1 : s.vis;
    for (i = 0; i < n; i++) sum += h[i];
    if (sum < .25) return;
    var pts = [], x, f, yt;
    ctx.beginPath();
    for (i = 0; i < n; i++) {
      x = s.x0 + (i + .5) / n * w; f = edgeTaper(s, x); yt = yTop(s, x);
      pts.push(x, yt);
      var y = yt - h[i] * f * Math.max(0, vis);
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

  /* ---------- шапки снігу як частина самих блоків ---------- */
  // Кожна поверхня має власне маленьке полотно, що лежить усередині блока (позиція absolute): воно гортається,
  // з'являється, нахиляється й летить разом із блоком — без жодного відставання від JS.
  function drawCap(s) {
    var c = s.capEl, sc = Math.min(dpr, 2), cx = c.getContext('2d'), saved = ctx;
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, c.width, c.height); cx.setTransform(sc, 0, 0, sc, 0, 0);
    if (light) { cx.fillStyle = 'rgba(255,255,255,.97)'; cx.shadowColor = 'rgba(90,120,170,.55)'; cx.shadowBlur = 3; cx.shadowOffsetY = -.5; }
    else { cx.fillStyle = 'rgba(244,248,255,.94)'; cx.shadowColor = 'rgba(190,215,255,.45)'; cx.shadowBlur = 4; cx.shadowOffsetY = 0; }
    ctx = cx;
    if (s.logo) drawLogo({ logo: true, tops: s.tops, x0: 0, x1: s.lw, top: 0, hgt: s.lh, n: s.n, h: s.h, vis: 1, op: 1 });
    else drawSurface({ x0: 0, x1: s.lw, top: s.capH, r: s.r, n: s.n, h: s.h, vis: s.vis, op: 1 });
    ctx = saved;
  }
  function syncCaps(t) {
    if (wrecked) return;
    var list = logo ? allSurf.concat([logo]) : allSurf;
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (!s.host || s.lw == null) continue;
      var hidden = s.logo ? !aqua : (aqua && s.el.matches('.avatar-inner'));
      if (!s.capEl) {
        if (hidden) continue;
        s.capEl = document.createElement('canvas'); s.capEl.setAttribute('aria-hidden', 'true');
        s.capEl.style.cssText = 'position:absolute;pointer-events:none;z-index:3';
        if (getComputedStyle(s.host).position === 'static') s.host.style.position = 'relative';
        s.host.appendChild(s.capEl); s.dirty = true;
      }
      var c = s.capEl;
      if (hidden !== !!s.capHidden) { s.capHidden = hidden; c.style.display = hidden ? 'none' : ''; if (!hidden) s.dirty = true; }
      if (hidden) continue;
      s.capH = s.logo ? 0 : Math.ceil(s.max) + 3;
      var w = Math.round(s.lw), hgt = s.logo ? Math.round(s.lh) : s.capH + Math.ceil(s.r) + 3, key = w + 'x' + hgt + 'x' + dpr;
      if (key !== s.capKey) {
        var sc = Math.min(dpr, 2); c.width = Math.round(w * sc); c.height = Math.round(hgt * sc);
        c.style.width = w + 'px'; c.style.height = hgt + 'px'; s.capKey = key; s.dirty = true; s.capAt = 0;   // зміна розміру очищає полотно — малюємо одразу, без паузи
      }
      var pos = s.dx + 'px|' + (s.dy - s.capH) + 'px';
      if (pos !== s.capPos) { s.capPos = pos; c.style.left = s.dx + 'px'; c.style.top = (s.dy - s.capH) + 'px'; }
      if (s.tfDirty || s.capOrgKey !== s.capH + '|' + s.lw) {
        s.tfDirty = false; s.capOrgKey = s.capH + '|' + s.lw;
        var og = (s.tfO || '').split(' '), ox = parseFloat(og[0]), oy = parseFloat(og[1]);
        if (!isFinite(ox)) ox = s.lw / 2; if (!isFinite(oy)) oy = s.lh / 2;
        c.style.transformOrigin = ox + 'px ' + (s.capH + oy) + 'px';
        c.style.translate = s.tfT && s.tfT !== 'none' ? s.tfT : '';
        c.style.rotate = s.tfR && s.tfR !== 'none' ? s.tfR : '';
        c.style.scale = s.tfS && s.tfS !== 'none' ? s.tfS : '';
        c.style.transform = s.tfM && s.tfM !== 'none' ? s.tfM : '';
      }
      var gk = Math.min(1, Math.max(0, (t - t0 - 3300) / 2600)); gk = gk * gk * (3 - 2 * gk);   // сніг лягає вже після появи сторінки, поступово
      var op = (s.cop == null ? 1 : s.cop) * gk; op = Math.round(op * 100) / 100;
      if (op !== s.capOp) { s.capOp = op; c.style.opacity = op; }
      if (s.capLight !== light) { s.capLight = light; s.dirty = true; }
      if (s.dirty && t - (s.capAt || 0) > 200) { s.dirty = false; s.capAt = t; drawCap(s); }
    }
  }

  /* ---------- перехід теми: сніг з кола «падає» на логотип (і навпаки) ---------- */
  function dropFrom(s, toLogo, killY) {
    var n = s.n, w = s.x1 - s.x0, cx = (s.x0 + s.x1) / 2, vis = s.vis == null ? 1 : Math.max(0, s.vis);
    for (var i = 0; i < n; i += 2) {
      var hh = (s.h[i] + (s.h[i + 1] || 0)) / 2 * vis;
      if (hh < .5) continue;
      var x = s.x0 + (i + 1) / n * w, y0 = (s.logo ? yTop(s, x) : yTop(s, x)) - hh;
      if (!isFinite(y0)) continue;
      drops.push({ x: x, y: y0, vy: 0, vx: (Math.random() - .5) * 14, size: Math.min(10, 3 + hh * 1.1),
        mass: hh * 2 * COL * .9, delay: .05 + Math.abs(x - cx) / w * .35 + Math.random() * .18, toLogo: toLogo, kill: killY, a: .95 });
    }
  }
  function themeChanged(now) {
    var av = arcSurf; if (!av) return;
    if (now && !aqua) {                          // → Aqua: сніг з кола падає на логотип
      var lg = null; surfaces.forEach(function (q) { if (q === av) lg = q; });
      aqua = true; refreshSurfaces();
      dropFrom(av, true, av.top + (av.x1 - av.x0) + 80);
      av.vis = 0; av.dirty = true;
    } else if (!now && aqua) {                   // ← Aqua: сніг із логотипа осипається, коло знову вкривається
      var L = logo; aqua = false;
      if (L) { dropFrom(L, false, L.top + L.hgt + 70); for (var i = 0; i < L.n; i++) L.h[i] = 0; L.dirty = true; }
      av.vis = -.35; refreshSurfaces();
    }
  }
  function updateDrops(dt) {
    for (var i = drops.length - 1; i >= 0; i--) {
      var d = drops[i];
      if (d.delay > 0) { d.delay -= dt; continue; }
      var py = d.y; d.vy += 1100 * dt; d.y += d.vy * dt; d.x += d.vx * dt;
      if (d.toLogo && logo) {
        var ty = yTop(logo, d.x);
        if (isFinite(ty) && py < ty && d.y >= ty) {
          addSnow(logo, (d.x - logo.x0) / (logo.x1 - logo.x0), d.mass, .8);
          for (var k = 0; k < 3; k++) drops.push({ x: d.x, y: ty - 1, vy: -60 - Math.random() * 90, vx: (Math.random() - .5) * 90, size: 2 + Math.random() * 1.5, mass: 0, delay: 0, toLogo: false, kill: ty + 40, a: .8, puff: 1 });
          drops.splice(i, 1); continue;
        }
      }
      if (d.puff) d.a -= dt * 2.4;
      if (d.y > d.kill || d.a <= 0) { drops.splice(i, 1); continue; }
      if (!d.puff && d.y > d.kill - 40) d.a = Math.max(0, d.a - dt * 4);
      ctx.globalAlpha = d.a; var sz = d.size;
      ctx.drawImage(sprites.chunk, d.x - sz / 2, d.y - sz / 2, sz, sz);
    }
    ctx.globalAlpha = 1;
  }

  function frame(t) {
    raf = requestAnimationFrame(frame);
    var raw = (t - last) / 1000; last = t;
    var dt = Math.min(raw, .05);
    // адаптивна легкість: якщо кадри довгі — один раз прибираємо частину сніжинок
    if (!cut) { slow = slow * .95 + (raw > .034 ? 1 : 0) * .05; if (slow > .6 && t - t0 > 3000) { cut = true; populate(); } }
    if (t - themeAt > 1000) { themeAt = t; pickTheme(); }
    if (surfDirty || t - surfAt > 300) { surfDirty = false; surfAt = t; refreshSurfaces(); }

    if (!wrecked && document.documentElement.classList.contains('site-wrecked')) {
      wrecked = true; surfaces = []; drops = [];   // шапки вже є частиною блоків і літають разом із ними
      if (!cut) { cut = true; populate(); }        // фізика й так вантажить CPU — сніжинок менше
    }
    // позиції поверхонь оновлюємо щокадру, щоб сніг не відставав від карток, що розкриваються/зсуваються
    for (var q = 0; q < surfaces.length; q++) {
      var sf = surfaces[q];
      if (!sf.el) continue;
      var rr = sf.el.getBoundingClientRect();
      sf.x0 = rr.left; sf.x1 = rr.right; sf.top = rr.top; if (sf.logo) sf.hgt = rr.height;
      var ecs = getComputedStyle(sf.el);     // шапка — «частина» блока: копіюємо всі його transform-властивості, тож тап, hover, дискотека діють на неї так само
      var tfs = [ecs.translate, ecs.rotate, ecs.scale, ecs.transform, ecs.transformOrigin].join('|');
      if (tfs !== sf.tfs) { sf.tfs = tfs; sf.tfT = ecs.translate; sf.tfR = ecs.rotate; sf.tfS = ecs.scale; sf.tfM = ecs.transform; sf.tfO = ecs.transformOrigin; sf.tfDirty = true; }
      if (t - t0 < 6000) { sf.op = effOpacity(sf.el); sf.cop = effOpacity(sf.el, sf.host); }   // у перші секунди стежимо за появою блоків
    }
    var isAqua = document.documentElement.getAttribute('data-theme') === 'aqua';
    if (aqua === null) { aqua = isAqua; surfDirty = true; }
    else if (isAqua !== aqua) themeChanged(isAqua);
    var av = arcSurf;
    if (av && av.vis != null && av.vis < 1 && !aqua) { av.vis = Math.min(1, av.vis + dt * .9); av.dirty = true; }   // коло знову вкривається снігом
    var egg = document.documentElement.classList.contains('egg-open');
    ctx.clearRect(0, 0, W, H);

    var wind = Math.sin(t / 5200) * 14 + Math.sin(t / 1900) * 5;   // повільні пориви вітру
    var land = !egg;
    var sy = window.pageYOffset || 0, dsy = sy - lastSY; lastSY = sy;
    if (dsy > 600 || dsy < -600) dsy = 0;           // різкі стрибки (якір, повернення нагору) — без паралаксу
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      if (dsy) {                                      // паралакс: далекі шари майже стоять, близькі їдуть майже як сторінка
        f.y -= dsy * PAR[f.layer];
        if (f.y < -40) { f.y += H + 80; f.x = Math.random() * W; }
      }
      var py = f.y;
      f.y += f.v * dt; f.s += f.sw * dt;
      f.x += (Math.sin(f.s) * f.sway + wind * f.wind) * dt;
      if (f.spin) f.rot += f.spin * dt;
      if (f.land && land) {
        var hit = false, k;
        for (k = 0; k < surfaces.length; k++) {
          var s = surfaces[k];
          if (s.op > .9 && f.x > s.x0 + 2 && f.x < s.x1 - 2) {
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

    if (!egg && ground) {
      ctx.fillStyle = light ? 'rgba(255,255,255,.97)' : 'rgba(244,248,255,.94)';
      ctx.shadowColor = light ? 'rgba(90,120,170,.55)' : 'rgba(190,215,255,.45)'; ctx.shadowBlur = light ? 3 : 4;
      ctx.globalAlpha = Math.min(1, Math.max(0, (t - t0 - 2300) / 800)); drawGround();      // замет унизу з'являється після інтро
      ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    }
    syncCaps(t);
    if (drops.length) updateDrops(dt);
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
    pickTheme(); loadLogo(); resize(); start();
    addEventListener('resize', resize);
    addEventListener('scroll', function () { surfDirty = true; }, { passive: true });
    document.addEventListener('visibilitychange', function () { document.hidden ? stop() : start(); });
    setInterval(save, 8000);
  }
  if (document.body) init(); else document.addEventListener('DOMContentLoaded', init);
})();
