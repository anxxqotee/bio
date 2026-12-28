/* Сезонний сніг до 31 січня 2027 (включно), далі сам вимикається.
   Три шари сніжинок (далекі / середні / близькі) з різними формами + легкий шар снігу, що поступово
   накопичується там, де сніжинки реально приземляються: на верхніх краях карток, бейджів, аватара та внизу екрана.
   Намети можна згрібати курсором чи пальцем, ліпити сніжку й кидати; сніг поволі наростає знову. На плитках стоять
   сніговички (MEN): стежать за курсором, розсипаються від сніжки чи дотику й складаються назад.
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
  // Далекі сніжинки падають ЗА блоками: крізь лід їх видно, за непрозорим — ні
  var bk = cv.cloneNode(), bctx = bk.getContext('2d'); bk.id = 'snow-back'; bk.style.zIndex = -1;

  var LS = 'snow_level_v1';
  var W = 0, H = 0, dpr = 1, raf = 0, last = 0, t0 = 0;
  var flakes = [], sprites = null, spriteLight = null, light = false, themeAt = 0;
  var surfaces = [], surfMap = new WeakMap(), ground = null, surfAt = 0, surfDirty = true;
  var growAt = 0, level = 0, slow = 0, cut = false;
  var allSurf = [], wrecked = false, logoImgEl = null, shOc = null, arcSurf = null, logo = null, logoTops = null, logoCapImg = null, drops = [], aqua = null;   // сніг на логотипі в темі Aqua
  var LOGO_SRC = 'img/logo-trn.webp', LOGO_RES = 256;

  var SEL = [['.link-card', 11], ['.username-badge', 5], ['.avatar-inner', 9], ['.theme-toggle', 5]];
  // сніговички: плитка → [місце по ширині 0..1, зріст на телефоні, зріст на комп'ютері]
  var MEN = { 'at-youtube': [[.8, 29, 42], [.9, 21, 30]], 'at-code': [[.86, 27, 34]] };
  var GROW = 70;                     // за скільки секунд згребений сніг наростає повністю
  var ptr = { x: -999, y: -999, vx: 0, vy: 0, t: 0 }, hand = null, balls = [], noClick = 0;
  var COL = 4;
  var PAR = [.1, .32, .7], lastSY = window.pageYOffset || 0;   // паралакс при гортанні: коефіцієнт на шар
  var RATE = 5;                      // множник швидкості накопичення (~4–6 хв до помітного шару)                       // ширина стовпчика карти висот, px

  try { level = Math.min(0.9, Math.max(.15, parseFloat(localStorage.getItem(LS)) || 0)); } catch (e) {}

  /* ---------- спрайти сніжинок ---------- */
  function mk(size, fn) {
    var c = document.createElement('canvas'); c.width = c.height = size;
    var x = c.getContext('2d'); x.translate(size / 2, size / 2); fn(x, size / 2); return c;
  }
  // Гіллясті кристали: шість однакових променів, у кожного варіанта свої гілочки
  var ICE = [
    [[.34, .2], [.55, .27], [.76, .15]],
    [[.46, .34], [.7, .2]],
    [[.28, .13], [.44, .2], [.6, .25], [.77, .14]],
    [[.62, .3]]
  ];
  function crystal(x, r, v, col) {
    x.lineCap = x.lineJoin = 'round'; x.strokeStyle = col(1);
    for (var i = 0; i < 6; i++) {
      x.save(); x.rotate(i * Math.PI / 3);
      x.lineWidth = r * .075; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -r * .92); x.stroke();
      x.lineWidth = r * .055; x.beginPath();
      ICE[v].forEach(function (b) {
        for (var k = -1; k <= 1; k += 2) { x.moveTo(0, -r * b[0]); x.lineTo(k * r * b[1] * .87, -r * (b[0] + b[1] * .5)); }
      });
      x.stroke(); x.restore();
    }
    if (v === 1 || v === 3) {                        // пластинка посередині
      x.fillStyle = col(.45); x.beginPath();
      for (i = 0; i < 6; i++) { var a = i * Math.PI / 3 + Math.PI / 6; x.lineTo(Math.cos(a) * r * .27, Math.sin(a) * r * .27); }
      x.closePath(); x.fill(); x.lineWidth = r * .045; x.stroke();
    }
  }
  function buildSprites(rgb) {
    var col = function (a) { return 'rgba(' + rgb + ',' + a + ')'; };
    var S = 96;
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
      ice: [0, 1, 2, 3].map(function (v) { return mk(S, function (x, r) { crystal(x, r, v, col); }); }),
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
    f.sw = .4 + Math.random() * .9; f.v4 = Math.random() * 4 | 0; f.px = f.py = 0;
    if (layer === 0) {                  // далекі: дрібні, повільні, тьмяні
      f.type = 'dot'; f.size = 3 + Math.random() * 2.5; f.v = 12 + Math.random() * 12; f.a = .3 + Math.random() * .25;
      f.sway = 6; f.wind = .35; f.land = false;
    } else if (layer === 1) {           // середні: основна маса, вони й осідають
      var r = Math.random();
      f.type = r < .55 ? 'dot' : r < .7 ? 'chunk' : 'ice';
      f.size = f.type === 'ice' ? 10 + Math.random() * 6 : 4.5 + Math.random() * 3.5;
      f.v = 28 + Math.random() * 24; f.a = .55 + Math.random() * .3; f.sway = 12; f.wind = 1;
      f.land = true; f.mass = 1.6 + f.size * .12; f.spin = (Math.random() - .5) * 1.2;
    } else {                            // близькі: великі кристали та розфокусовані пластівці
      var c = Math.random() < .5;
      f.type = c ? 'ice' : 'fluff';
      f.size = c ? 15 + Math.random() * 9 : 18 + Math.random() * 16;
      f.v = 55 + Math.random() * 40; f.a = c ? .7 + Math.random() * .25 : (light ? .1 : .16) + Math.random() * .14;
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
    for (var i = 0; i < n; i++) a[i] = Math.min(1, .72 + .2 * Math.sin(i * .11 + seed) + .1 * Math.sin(i * .29 + seed * 1.7) + .05 * Math.sin(i * .7 + seed * 3));
    return a;
  }
  function makeSurface(max, w) {
    var n = Math.max(6, Math.round(w / COL)), s = { dirty: true, max: max, n: n, h: new Float32Array(n), cap: noiseCols(n, Math.random() * 100) };
    for (var i = 0; i < n; i++) s.h[i] = level * max * s.cap[i] * (.94 + Math.random() * .06);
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
        if (!m) { m = makeSurface(p[1], r.width); m.el = el; surfMap.set(el, m);
          for (var mk2 in MEN) if (el.parentElement.classList.contains(mk2)) m.men = MEN[mk2].map(function (d) { return { u: d[0], d: d, g: -.4 - Math.random() * .4, look: 0 }; });
        }
        if (m.men) m.men.forEach(function (o) { o.size = o.d[W < 700 ? 1 : 2]; });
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
    var t = Math.max(0, (dx / s.r - .12) / .88); return Math.sqrt(t) * t * (2.5 - 1.5 * t);      // заокруглений край без довгих хвостиків
  }
  function addSnow(s, u, mass, slope) {
    s.dirty = true;
    var n = s.n, i = Math.min(n - 1, Math.max(0, Math.floor(u * n))), h = s.h;
    var colW = s.colW || COL, K = [.1, .2, .4, .2, .1];
    for (var k = -2; k <= 2; k++) {
      var j = i + k; if (j < 0 || j >= n) continue;
      h[j] = Math.max(h[j], Math.min(s.max * s.cap[j], h[j] + mass * K[k + 2] / colW));   // гора снігу може бути вищою за звичайний шар
    }
    for (var p = Math.max(1, i - 3); p <= Math.min(n - 1, i + 3); p++) {   // кут природного укосу
      var d = h[p] - h[p - 1];
      if (d > slope) { var m = (d - slope) * .35; h[p] -= m; h[p - 1] += m; }
      else if (-d > slope) { m = (-d - slope) * .35; h[p - 1] -= m; h[p] += m; }
    }
  }
  function buildGround() {
    var n = Math.ceil(W / 6) + 1;
    ground = { ground: true, dirty: true, max: W < 700 ? 15 : 24, n: n, h: new Float32Array(n), cap: new Float32Array(n), colW: 6 };
    for (var i = 0; i < n; i++) {                    // низькі замети різної довжини
      ground.cap[i] = .62 + .24 * Math.sin(i * .05 + 1) + .12 * Math.sin(i * .13 + 4);
      ground.h[i] = level * ground.max * ground.cap[i];
    }
  }
  function grow(s, dt) {                             // сніг поволі намітає сам і згладжує сліди
    var h = s.h, n = s.n, st = s.max / GROW * dt, ch = false, prev = h[0];
    for (var i = 0; i < n; i++) {
      var top = s.max * s.cap[i], cur = h[i], av = (prev + (i + 1 < n ? h[i + 1] : cur)) / 2;
      prev = cur;
      var v = cur + (av - cur) * .22; if (v < top) v = Math.min(top, v + st);
      if (Math.abs(v - cur) > .012) { h[i] = v; ch = true; }
    }
    if (ch) s.dirty = true;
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
  function curve(c, p, back) {                       // плавна лінія через точки [x, y, x, y…]
    var n = p.length / 2, i, k = function (j) { return (back ? n - 1 - j : j) * 2; };
    c.lineTo(p[k(0)], p[k(0) + 1]);
    for (i = 1; i < n - 1; i++) { var a = k(i), b = k(i + 1); c.quadraticCurveTo(p[a], p[a + 1], (p[a] + p[b]) / 2, (p[a + 1] + p[b + 1]) / 2); }
    c.lineTo(p[k(n - 1)], p[k(n - 1) + 1]);
  }
  // Намет: білий верх, м'яка синювата тінь уздовж нижнього краю, тінь на картці під ним
  function drawPile(c, top, bot, thick) {
    var i;
    c.save();
    c.beginPath(); c.moveTo(top[0], top[1]); curve(c, top); curve(c, bot, true); c.closePath();
    c.shadowColor = light ? 'rgba(52,92,140,.42)' : 'rgba(0,10,24,.5)'; c.shadowBlur = 5 * Math.min(dpr, 2); c.shadowOffsetY = 1.5 * Math.min(dpr, 2);
    c.fillStyle = light ? '#fdfeff' : '#f4f8fd'; c.fill();
    c.shadowColor = 'transparent'; c.clip();
    c.lineJoin = 'round';
    // тінь набирається з багатьох тонких прозорих проходів, тому сходинок не видно
    c.strokeStyle = light ? 'rgba(120,160,206,.062)' : 'rgba(92,132,184,.062)';
    for (i = 0; i < 12; i++) { c.lineWidth = .8 + thick * 1.35 * i / 11; c.beginPath(); c.moveTo(bot[0], bot[1]); curve(c, bot); c.stroke(); }
    if (light) for (i = 0; i < 2; i++) { c.lineWidth = i ? 1 : 2.6; c.strokeStyle = i ? 'rgba(112,150,196,.38)' : 'rgba(150,182,218,.2)'; c.beginPath(); c.moveTo(top[0], top[1]); curve(c, top); c.stroke(); }
    c.restore();
  }
  function drawSurface(s) {
    if (s.logo) return drawLogo(s);
    var n = s.n, h = s.h, w = s.x1 - s.x0, i, vis = Math.max(0, s.vis == null ? 1 : s.vis), runs = [], top = null, bot, mx = 0;
    for (i = 0; i < n; i++) {
      var x = s.x0 + (i + .5) / n * w, yt = yTop(s, x), hh = h[i] * edgeTaper(s, x) * vis;
      if (hh < .7) { if (top) runs.push([top, bot]); top = null; continue; }
      if (!top) { top = [x - w / n * .5, yt]; bot = [x - w / n * .5, yt]; }
      mx = Math.max(mx, hh);
      top.push(x, yt - hh * .8);
      // край трохи звисає на картку, нерівно, як справжній
      bot.push(x, yt + Math.min(hh, 12) * (.2 + .2 * (.5 + .5 * Math.sin(i * .31 + n)) * (.6 + .4 * Math.sin(i * .83))));
    }
    if (top) runs.push([top, bot]);
    runs.forEach(function (q) {
      var l = q[0].length; if (l < 6) return;
      q[0].push(q[0][l - 2] + w / n * .5, q[1][l - 1]); q[1].push(q[0][l], q[1][l - 1]);
      drawPile(ctx, q[0], q[1], Math.min(mx, 16));
    });
  }
  var gcv = document.createElement('canvas'), GH = 100;
  function drawGround(t) {                           // замет унизу екрана: окреме полотно, перемальовуємо лише коли змінився
    if (ground.light !== light) { ground.light = light; ground.dirty = true; }
    if (ground.dirty && t - (ground.at || 0) > (ground.hot > t ? 30 : 300)) {
      ground.dirty = false; ground.at = t;
      var gw = Math.round(W * dpr), gh = Math.round(GH * dpr), g = gcv.getContext('2d'), top = [], bot = [], i;
      if (gcv.width !== gw || gcv.height !== gh) { gcv.width = gw; gcv.height = gh; }
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, gw, gh); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (i = 0; i < ground.n; i++) { top.push(i * 6, GH + 1.5 - ground.h[i]); bot.push(i * 6, GH + 3); }
      drawPile(g, top, bot, 16);
    }
    ctx.drawImage(gcv, 0, H - GH, W, GH);
    if (ground.stacks) ground.stacks.forEach(function (o) { drawStack(ctx, o.u * W, H - seat(ground, o.u), o, ground); });
  }

  /* ---------- сніговички ---------- */
  function colAt(s, u) { return s.h[Math.min(s.n - 1, Math.max(0, Math.floor(u * s.n)))]; }
  function pop(v) { v = Math.min(1, Math.max(0, v)); return v <= 0 ? 0 : 1 + 2.2 * Math.pow(v - 1, 3) + 1.2 * Math.pow(v - 1, 2); }
  function drawMan(c, x, y, S, m) {                  // y — низ, S — зріст; g 0..1: куля, куля, голова, дрібниці
    var a = pop(m.g * 3.6), b = pop(m.g * 3.6 - .8), d = pop(m.g * 3.6 - 1.6), e = pop(m.g * 3.6 - 2.6), L = m.look * S * .035;
    function ball(cy, r) {
      if (r < .5) return;
      var g = c.createRadialGradient(x - r * .35, cy - r * .45, r * .1, x, cy, r * 1.05);
      g.addColorStop(0, '#fff'); g.addColorStop(.55, light ? '#f3f8fd' : '#eef4fb'); g.addColorStop(1, light ? '#a9c3de' : '#a3bedb');
      c.fillStyle = g; c.beginPath(); c.arc(x, cy, r, 0, 6.2832); c.fill();
    }
    c.save(); c.lineCap = 'round';
    c.shadowColor = light ? 'rgba(52,92,140,.45)' : 'rgba(0,10,24,.45)'; c.shadowBlur = 5; c.shadowOffsetY = 1;
    ball(y - S * .2, S * .24 * a); c.shadowColor = 'transparent';
    if (e > 0) {                                     // руки-гілочки
      c.strokeStyle = light ? '#6b4a35' : '#8a6248'; c.lineWidth = Math.max(1, S * .035); c.beginPath();
      c.moveTo(x - S * .14, y - S * .5); c.lineTo(x - S * (.14 + .2 * e), y - S * .62); c.moveTo(x - S * .27 * e, y - S * .58); c.lineTo(x - S * .28 * e, y - S * .67);
      c.moveTo(x + S * .14, y - S * .5); c.lineTo(x + S * (.14 + .2 * e), y - S * .6); c.moveTo(x + S * .27 * e, y - S * .565); c.lineTo(x + S * .31 * e, y - S * .65); c.stroke();
    }
    ball(y - S * .48, S * .175 * b); ball(y - S * .72, S * .14 * d);
    if (e > 0) {
      c.globalAlpha = Math.min(1, e);
      c.strokeStyle = '#2f8f95'; c.lineWidth = S * .07;                                   // шарф кольору сайту
      c.beginPath(); c.arc(x, y - S * .685, S * .125, .35, Math.PI - .35); c.stroke();
      c.beginPath(); c.moveTo(x + S * .08, y - S * .59); c.lineTo(x + S * .11, y - S * .46); c.stroke();
      c.fillStyle = '#1d2a33';
      c.beginPath(); c.arc(x - S * .05 + L, y - S * .75, S * .022, 0, 7); c.arc(x + S * .05 + L, y - S * .75, S * .022, 0, 7); c.fill();
      c.beginPath(); c.arc(x, y - S * .47, S * .02, 0, 7); c.arc(x, y - S * .4, S * .02, 0, 7); c.fill();
      var nd = m.look < 0 ? -1 : 1; c.fillStyle = '#ee8033';                               // морквина
      c.beginPath(); c.moveTo(x + L, y - S * .735); c.lineTo(x + L + nd * S * .13, y - S * .7); c.lineTo(x + L, y - S * .685); c.fill();
      c.save(); c.translate(x, y - S * .835); c.rotate(-.12 + (1 - e) * .5); c.fillStyle = light ? '#1f5f7c' : '#2b7488';   // шапка
      c.beginPath(); c.moveTo(-S * .13, 0); c.quadraticCurveTo(-S * .11, -S * .15, 0, -S * .15); c.quadraticCurveTo(S * .11, -S * .15, S * .13, 0); c.closePath(); c.fill();
      c.strokeStyle = '#fff'; c.lineWidth = S * .045; c.beginPath(); c.moveTo(-S * .125, 0); c.lineTo(S * .125, 0); c.stroke();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(0, -S * .155, S * .038, 0, 7); c.fill(); c.restore();
    }
    c.restore();
  }
  function manAt(x, y, pad) {
    for (var i = 0; i < surfaces.length; i++) {
      var s = surfaces[i]; if (!s.men) continue;
      for (var k = 0; k < s.men.length; k++) {
        var m = s.men[k], mx = s.x0 + m.u * (s.x1 - s.x0), my = s.top - colAt(s, m.u) * .6;
        if (m.g > .3 && Math.abs(x - mx) < m.size * .26 + pad && y < my + 3 && y > my - m.size - pad) return { s: s, m: m, x: mx, y: my };
      }
    }
  }
  function breakMan(o, vx, vy) {
    for (var i = 0; i < 26; i++) puff(o.x + (Math.random() - .5) * o.m.size * .4, o.y - Math.random() * o.m.size * .9, vx * .25 + (Math.random() - .5) * 190, vy * .2 - 40 - Math.random() * 150, 2 + Math.random() * 4.5);
    o.m.g = -1.6; o.s.dirty = true; o.s.hot = last + 400;       // за кілька секунд складеться знову
  }
  function updateMen(dt) {
    surfaces.forEach(function (s) {
      if (!s.men || s.op < .9 || last - t0 < 5000) return;
      s.men.forEach(function (m) {
        if (m.g < 1) { var was = m.g; m.g = Math.min(1, m.g + dt * .32); if (m.g > 0 || was > 0) { s.dirty = true; s.hot = last + 200; } }
        var dx = ptr.x - (s.x0 + m.u * (s.x1 - s.x0)), lk = ptr.x < 0 ? 0 : Math.max(-1, Math.min(1, Math.round(dx / 90) / 2));
        if (lk !== m.look) { m.look = lk; s.dirty = true; s.hot = last + 100; }
      });
    });
  }

  /* ---------- сніговики зі сніжок ---------- */
  // s.stacks = [{ u, b: [маса кожної кулі знизу вгору] }]: 1 — сніжка, 2..4 — сніговик, 5 — з обличчям із пасхалки, 6 — гора снігу
  var SOFT = 430, face = null;                      // швидкість удару, до якої сніжка лишається цілою (падіння десь до 60 px)
  function seat(s, u) { var h = colAt(s, u); return h < 14 ? h * .5 : h * .8 - 4.2; }      // наскільки куля стоїть над краєм: у тонкому шарі потопає, на горі стоїть зверху
  function stackGeo(s, o) {
    var n = o.b.length, a = [], y = 0, p = 0, i, r;
    for (i = 0; i < n; i++) {
      r = Math.max(7, ballR(o.b[i])); if (i) r = Math.min(r, p * .92);
      if (i === 4) r = Math.max(23, a[0].r * 1.15, r * 1.8);
      y += i ? (p + r) * (i === 4 ? .84 : .78) : r * .84; a.push({ y: y, r: r }); p = r;
    }
    a.h = y + p * (n > 1 && n < 5 ? 1.75 : 1.05);
    var lim = s.ground ? 130 : Math.max(40, Math.min(W < 700 ? 130 : 180, s.top + (window.pageYOffset || 0) - 9))   /* не вилазить за верх сторінки */;
    a.k = Math.min(1, lim / a.h); return a;
  }
  function extraH(s) {                              // запас висоти полотна під сніговиків і гори
    var m = 0, i; if (s.stacks) s.stacks.forEach(function (o) { var g = stackGeo(s, o); m = Math.max(m, g.h * Math.max(g.k, o.k || 0) + 12); });
    for (i = 0; i < s.n; i++) if (s.h[i] - s.max > m) m = s.h[i] - s.max;
    return Math.ceil(m / 8) * 8;
  }
  function stackAt(x, y, pad) {
    var list = ground ? surfaces.concat([ground]) : surfaces;
    for (var i = 0; i < list.length; i++) {
      var s = list[i]; if (!s.stacks || (!s.ground && s.op < .9)) continue;
      for (var k = 0; k < s.stacks.length; k++) {
        var o = s.stacks[k], g = stackGeo(s, o), sx = s.ground ? o.u * W : s.x0 + o.u * (s.x1 - s.x0), sy = (s.ground ? H : s.top) - seat(s, o.u);
        for (var j = 0; j < g.length; j++) if (Math.hypot(x - sx, y - sy + g[j].y * o.k) < g[j].r * o.k + pad) return { s: s, o: o };
      }
    }
  }
  function touchStack(s, o) {
    if (!o.b.length) s.stacks.splice(s.stacks.indexOf(o), 1);
    o.t = 1; s.dirty = true; s.hot = last + 700;
  }
  function put(s, b, o) {
    var w = s.ground ? W : s.x1 - s.x0, x0 = s.ground ? 0 : s.x0, pad = Math.min(w / 2, Math.max(b.r * .7, (s.r || 0) * .7)), x = Math.max(pad, Math.min(w - pad, b.x - x0));
    s.stacks = s.stacks || [];
    if (!o) s.stacks.forEach(function (q) { if (Math.abs(q.u * w - x) < (Math.max(7, ballR(q.b[0])) + b.r) * .7) o = q; });
    if (!o) { o = { u: x / w, b: [], k: 1, look: 0 }; s.stacks.push(o); if (s.stacks.length > 6) crumble(s, s.stacks[0], 0, 0); }
    o.b.push(b.m); o.t = 0;
    var g = stackGeo(s, o), n = o.b.length, top = g[n - 1], base = (s.ground ? H : s.top) - seat(s, o.u), i;
    if (n > 5) {                                    // шоста вже зайва: усе валиться у велику гору
      crumble(s, o, 0, 60, true); return;
    }
    if (n > 2 && !face) { face = new Image(); face.src = 'img/easter-egg.webp'; }
    o.fx = b.x - x0 - o.u * w; o.fy = Math.max(-30, Math.min(30, b.y - (base - top.y * o.k)));     // звідки куля «доїжджає» на місце
    for (i = 0; i < (n === 5 ? 34 : 6); i++) puff(b.x + (Math.random() - .5) * b.r, base - (top.y - top.r) * o.k, (Math.random() - .5) * (n === 5 ? 320 : 120), -20 - Math.random() * (n === 5 ? 220 : 60), 1.5 + Math.random() * 3);
    s.dirty = true; s.hot = last + 900;
  }
  function crumble(s, o, vx, vy, big) {
    var g = stackGeo(s, o), w = s.ground ? W : s.x1 - s.x0, x = (s.ground ? 0 : s.x0) + o.u * w, base = s.ground ? H : s.top, m = 0;
    g.forEach(function (q, i) { m += o.b[i]; for (var k = 0; k < 12; k++) puff(x + (Math.random() - .5) * q.r * 2, base - q.y * o.k + (Math.random() - .5) * q.r, vx * .3 + (Math.random() - .5) * 260, vy * .2 - 30 - Math.random() * 170, 2 + Math.random() * 5); });
    s.stacks.splice(s.stacks.indexOf(o), 1);
    var R = Math.sqrt(m / Math.PI);
    if (big) heap(s, o.u, Math.min(s.el && !s.el.matches('.link-card') ? 24 : 62, 40 + R * .5), Math.min(w * .42, 80 + R * 1.4));
    else heap(s, o.u, s.max * .9 + Math.min(16, R * .35), 16 + R * 1.5);
    s.dirty = true; s.hot = last + 900;
  }
  function heap(s, u, hh, half) { (s.rise = s.rise || []).push({ u: u, h: hh, w: half, t: 0, p: Math.random() * 9 }); }
  function updateStacks(dt) {
    (ground ? allSurf.concat([ground]) : allSurf).forEach(function (s) {
      if (s.rise) for (var i = s.rise.length - 1; i >= 0; i--) {                          // купа осідає за пів секунди
        var q = s.rise[i], cw = s.ground ? 6 : s.lw / s.n, c = q.u * s.n; q.t = Math.min(1, q.t + dt * 2.2); var e = 1 - Math.pow(1 - q.t, 3);
        for (var j = Math.max(0, Math.floor(c - q.w / cw * 1.3)); j <= Math.min(s.n - 1, c + q.w / cw * 1.3); j++) {
          var d = (j + .5 - c) * cw / q.w, f = Math.exp(-3 * d * d) - .006, v = q.h * e * f * (1 + .06 * Math.sin(j * .5 + q.p) + .04 * Math.sin(j * 1.1 + q.p * 2));
          if (v > s.h[j]) s.h[j] = v;
        }
        s.dirty = true; s.hot = last + 200; if (q.t >= 1) s.rise.splice(i, 1);
      }
      if (s.stacks) s.stacks.forEach(function (o) {
        var k = stackGeo(s, o).k, lk = ptr.x < 0 || s.x0 == null && !s.ground ? 0 : Math.max(-1, Math.min(1, Math.round((ptr.x - (s.ground ? o.u * W : s.x0 + o.u * (s.x1 - s.x0))) / 90) / 2));
        if (Math.abs(k - o.k) > .004) { o.k += (k - o.k) * Math.min(1, dt * 9); s.dirty = true; s.hot = last + 200; }
        if (o.t < 1) { o.t = Math.min(1, o.t + dt * 3.2); s.dirty = true; s.hot = last + 200; }
        if (lk !== o.look) { o.look = lk; s.dirty = true; s.hot = last + 100; }
      });
    });
  }
  function drawStack(c, x, base, o, s) {
    var g = stackGeo(s, o), n = g.length, e = 1 - Math.pow(1 - o.t, 3), pp = n > 1 ? pop(o.t * 1.3 - .3) : 0, i;
    if (!n) return;
    c.save(); c.translate(x, base); c.scale(o.k, o.k); c.lineCap = 'round'; c.globalAlpha = 1;
    function pos(i) { var last1 = i === n - 1; return [last1 ? (o.fx || 0) * (1 - e) : 0, -g[i].y + (last1 ? (o.fy || 0) * (1 - e) : 0), g[i].r]; }
    function ball(q, sh) {
      var r = q[2], G = c.createRadialGradient(q[0] - r * .35, q[1] - r * .45, r * .1, q[0], q[1], r * 1.05);
      G.addColorStop(0, '#fff'); G.addColorStop(.55, light ? '#f3f8fd' : '#eef4fb'); G.addColorStop(1, light ? '#a9c3de' : '#a3bedb');
      c.shadowColor = light ? 'rgba(52,92,140,.4)' : 'rgba(0,10,24,.45)'; c.shadowBlur = sh ? 5 : 3; c.shadowOffsetY = 1;
      c.fillStyle = G; c.beginPath(); c.arc(q[0], q[1], r, 0, 6.2832); c.fill(); c.shadowColor = 'transparent';
    }
    var hd = pos(n - 1), R = hd[2], bd = n > 1 ? pos(n - 2) : null, B = bd && bd[2], L = o.look * R * .22;
    if (bd) {                                        // руки-гілочки
      c.strokeStyle = light ? '#6b4a35' : '#8a6248'; c.lineWidth = Math.max(1.2, B * .13); c.beginPath();
      [-1, 1].forEach(function (d) {
        var ax = d * B * .8, ay = bd[1] - B * .15, ex = ax + d * B * 1.05 * pp, ey = ay - B * (d < 0 ? .75 : .6) * pp;
        c.moveTo(ax, ay); c.lineTo(ex, ey); c.moveTo(ax + (ex - ax) * .62, ay + (ey - ay) * .62); c.lineTo(ax + (ex - ax) * .68, ay + (ey - ay) * .62 - B * .36 * pp);
      }); c.stroke();
    }
    for (i = 0; i < n; i++) ball(pos(i), !i);
    if (bd) {
      c.fillStyle = '#1d2a33'; c.beginPath(); c.arc(bd[0], bd[1] - B * .1, B * .09, 0, 7); c.arc(bd[0], bd[1] + B * .32, B * .09, 0, 7); c.fill();
      if (n === 5 && face && face.complete && face.naturalWidth) {                        // пасхалка: замість сніжної голови — обличчя
        c.save(); c.beginPath(); c.ellipse(hd[0], hd[1], R * .8, R * .93, 0, 0, 7); c.clip(); c.imageSmoothingQuality = 'high';
        c.drawImage(face, 412, 88, 586, 306, hd[0] - R * .82, hd[1] - R * .95, R * 1.64, R * 1.9); c.restore();
      } else {
        c.fillStyle = '#1d2a33'; c.beginPath(); c.arc(hd[0] - R * .34 + L, hd[1] - R * .2, R * .13, 0, 7); c.arc(hd[0] + R * .34 + L, hd[1] - R * .2, R * .13, 0, 7); c.fill();
        var nd = o.look < 0 ? -1 : 1; c.fillStyle = '#ee8033';
        c.beginPath(); c.moveTo(hd[0] + L, hd[1] - R * .08); c.lineTo(hd[0] + L + nd * R * .9 * pp, hd[1] + R * .14); c.lineTo(hd[0] + L, hd[1] + R * .26); c.fill();
        c.save(); c.translate(hd[0], hd[1] - R * .72); c.rotate(-.12 + (1 - pp) * .5); c.scale(pp, pp); c.fillStyle = light ? '#1f5f7c' : '#2b7488';
        c.beginPath(); c.moveTo(-R * .86, 0); c.quadraticCurveTo(-R * .74, -R * .95, 0, -R * .95); c.quadraticCurveTo(R * .74, -R * .95, R * .86, 0); c.closePath(); c.fill();
        c.strokeStyle = '#fff'; c.lineWidth = R * .28; c.beginPath(); c.moveTo(-R * .82, 0); c.lineTo(R * .82, 0); c.stroke();
        c.fillStyle = '#fff'; c.beginPath(); c.arc(0, -R, R * .24, 0, 7); c.fill(); c.restore();
      }
      var ny = hd[1] + R * .8, sw = Math.min(R, B) * .74; c.strokeStyle = '#2f8f95'; c.lineWidth = Math.min(R, B) * .36;     // шарф
      c.beginPath(); c.moveTo(hd[0] - sw, ny - R * .08); c.quadraticCurveTo(hd[0], ny + R * .26, hd[0] + sw, ny - R * .08); c.stroke();
      c.beginPath(); c.moveTo(hd[0] + sw * .6, ny + R * .08); c.lineTo(hd[0] + sw * .8, ny + Math.min(R, B) * .85); c.stroke();
    }
    c.restore();
  }

  /* ---------- згрібання й сніжки ---------- */
  function puff(x, y, vx, vy, size) {
    if (drops.length < 170) drops.push({ x: x, y: y, vy: vy, vx: vx, size: size, mass: 0, delay: 0, toLogo: false, kill: H + 20, a: .95, puff: 1 });
  }
  // Знімає сніг у точці; повертає скільки зняло (px²)
  function scoop(x, y, rad, part) {
    var got = 0, list = surfaces.concat(ground ? [ground] : []);
    for (var i = 0; i < list.length; i++) {
      var s = list[i], g = s.ground, x0 = g ? 0 : s.x0, w = g ? W : s.x1 - s.x0;
      if (s.logo || (!g && (s.op < .9 || x < x0 || x > x0 + w))) continue;
      var c = Math.floor((x - x0) / w * s.n), yt = g ? H : yTop(s, x), hh = s.h[Math.min(s.n - 1, Math.max(0, c))];
      if (y > yt + 6 || y < yt - hh - 6) continue;
      for (var j = Math.max(0, c - rad); j <= Math.min(s.n - 1, c + rad); j++) {
        var k = part * (1 - Math.pow(Math.abs(j - c) / (rad + 1), 2)), m = s.h[j] * k;
        s.h[j] -= m; got += m * (s.colW || w / s.n);
      }
      if (got > .5) { s.dirty = true; s.hot = last + 250; }
    }
    return got;
  }
  function overSnow(x, y) {                          // чи є під курсором сніг, який можна взяти (плитки й замет)
    for (var i = 0; i < surfaces.length; i++) {
      var s = surfaces[i];
      if (s.logo || !s.el.matches('.link-card') || x < s.x0 || x > s.x1) continue;
      var hh = colAt(s, (x - s.x0) / (s.x1 - s.x0)), yt = yTop(s, x);
      if (hh > 1.5 && y < yt + 3 && y > yt - hh - 5) return true;
    }
    return ground && y > H - colAt(ground, x / W) - 4 && !document.elementFromPoint(x, y).closest('a,button');
  }
  function busy() { return wrecked || document.documentElement.classList.contains('egg-open'); }
  function onDown(e) {
    if (busy() || e.button || !e.isPrimary || last - t0 < 5500) return;
    var x = e.clientX, y = e.clientY, st = stackAt(x, y, 3), man = !st && manAt(x, y, 3);
    if (!st && !man && !overSnow(x, y)) return;
    hand = { x: x, y: y, x2: x, y2: y, m: 0, r: 0, id: e.pointerId, tr: [], up: e.pointerType === 'mouse' ? 0 : 34 };   // під пальцем сніжку не видно, тож вона трохи вище
    ptr.x = x; ptr.y = y; ptr.t = performance.now();
    if (man) { breakMan(man, 0, 0); hand.m = 260; }
    if (st) { hand.m = st.o.b.pop(); hand.r = ballR(hand.m); touchStack(st.s, st.o); }        // верхню кулю можна зняти назад
    else hand.m += scoop(x, y, 4, .95);
    noClick = last + 60000; e.stopPropagation();
  }
  function onMove(e) {
    if (busy() || !e.isPrimary) return;
    var x = e.clientX, y = e.clientY, now = performance.now(), gap = Math.max(4, now - ptr.t);
    var ox = ptr.x, oy = ptr.y, dx = x - ox, dy = y - oy, held = hand && hand.id === e.pointerId, far = ox < 0 || (gap > 200 && !held);
    ptr.x = x; ptr.y = y; ptr.t = now;
    if (far) return;
    ptr.vx = Math.max(-1500, Math.min(1500, dx / gap * 1000)); ptr.vy = Math.max(-1500, Math.min(1500, dy / gap * 1000)); ptr.sp = Math.hypot(ptr.vx, ptr.vy);
    if (last - t0 < 5500) return;
    var n = Math.min(60, Math.ceil(Math.hypot(dx, dy) / 5));
    if (!held && (e.pointerType !== 'mouse' || ptr.sp < 180)) return;
    for (var i = 1; i <= n; i++) {
      var px = ox + dx * i / n, py = oy + dy * i / n, got = scoop(px, py, held ? 3 : 2, held ? .9 : .3);
      if (held) hand.m = Math.min(2900, hand.m + got);
      // те, що не вмістилось у руку, летить пилом
      for (var k = Math.min(3, got / 14); k > Math.random(); k--) puff(px, py, ptr.vx * .22 + (Math.random() - .5) * 70, ptr.vy * .1 - 30 - Math.random() * 80, 1.6 + Math.random() * 2.8);
    }
    if (held) { hand.tr.push([now, x, y]); while (hand.tr.length > 2 && now - hand.tr[0][0] > 90) hand.tr.shift(); }
  }
  function onUp(e) {
    if (!hand || hand.id !== e.pointerId) return;
    var a = hand.tr[0], now = performance.now(), vx = 0, vy = 0;
    if (a && now - hand.tr[hand.tr.length - 1][0] < 80) { var d = Math.max(16, now - a[0]) / 1000; vx = (hand.x2 - a[1]) / d; vy = (hand.y2 - a[2]) / d; }
    var q = Math.min(1, 1900 / (Math.hypot(vx, vy) || 1));
    if (hand.m > 12) balls.push({ x: ptr.x, y: ptr.y - hand.up, vx: vx * q, vy: vy * q, m: hand.m, r: ballR(hand.m), free: [] });
    hand = null; noClick = last + 250;
  }
  function ballR(m) { return Math.max(4, Math.min(32, Math.sqrt(m / Math.PI) * 1.08)); }
  function drawBall(x, y, r) {
    var g = ctx.createRadialGradient(x - r * .35, y - r * .45, r * .1, x, y, r);
    g.addColorStop(0, '#fff'); g.addColorStop(.6, '#eff5fb'); g.addColorStop(1, '#a6c0dc');
    ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
  }
  function splat(b, s) {
    for (var i = 0; i < 8 + b.r; i++) puff(b.x, b.y - 2, b.vx * .15 + (Math.random() - .5) * 230, -30 - Math.random() * 190, 1.8 + Math.random() * b.r * .3);
    if (s) heap(s, (b.x - (s.x0 || 0)) / (s.ground ? W : s.x1 - s.x0), s.max * .8 + b.r * .5, b.r * 1.7 + 8);
    if (s) s.hot = last + 200;
  }
  // Відстань до краю блока (заокруглений прямокутник, <0 — усередині) і нормаль назовні
  function edgeDist(s, x, y) {
    var hw = (s.x1 - s.x0) / 2, hh = s.lh / 2, dx = x - s.x0 - hw, dy = y - s.top - hh, r = Math.min(s.r, hw, hh);
    var sx = dx < 0 ? -1 : 1, sy = dy < 0 ? -1 : 1, qx = dx * sx - hw + r, qy = dy * sy - hh + r;
    if (qx > 0 && qy > 0) { var l = Math.sqrt(qx * qx + qy * qy) || 1; return [l - r, qx / l * sx, qy / l * sy]; }
    return qx > qy ? [qx - r, sx, 0] : [qy - r, 0, sy];
  }
  // Сніжка розбилась об край: до нього прилипає такий самий намет, як зверху (drawPile), лише боком; потім сповзає й тане.
  // Слід — дитина блока, тож рухається разом із ним
  var marks = 0;
  function hitEdge(b, s, e) {
    var nx = e[1], ny = e[2], px = b.x - nx * e[0], py = b.y - ny * e[0], i, a, R = b.r * 1.25 + 4;
    var hit = Math.min(1, Math.abs(b.vx * nx + b.vy * ny) / 900);
    for (i = 0; i < 10 + b.r * (1 + hit); i++) {                 // бризки відлітають від краю віялом
      a = Math.atan2(ny, nx) + (Math.random() - .5) * 2.7; var v = (60 + Math.random() * 230) * (.5 + hit);
      puff(px + nx * 3, py + ny * 3, Math.cos(a) * v + (Math.random() - .5) * 40, Math.sin(a) * v - 30, 1.8 + Math.random() * b.r * .3);
    }
    if (s.host.animate) { var k = (1 + b.r * .3) * (.4 + hit); s.host.animate([{ translate: '0 0' }, { translate: -nx * k + 'px ' + -ny * k + 'px', offset: .2 }, { translate: nx * k * .3 + 'px ' + ny * k * .3 + 'px', offset: .55 }, { translate: '0 0' }], { duration: 340, easing: 'ease-out' }); }
    if (ny < -.75) { heap(s, (px - s.x0) / (s.x1 - s.x0), s.max * .8 + b.r * .5, b.r * 1.7 + 8); return; }   // зверху сніг просто додається до намету
    if (marks > 11 || !s.host.animate) return;
    var q = s.host.getBoundingClientRect(), S = Math.ceil(R * 5), sc = Math.min(dpr, 2), c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = c.height = S * sc; c.setAttribute('aria-hidden', 'true');
    c.style.cssText = 'position:absolute;pointer-events:none;z-index:4;width:' + S + 'px;height:' + S + 'px;left:' + (px - q.left - S / 2) + 'px;top:' + (py - q.top - S / 2) + 'px';
    x.setTransform(sc, 0, 0, sc, (S / 2 - px) * sc, (S / 2 - py) * sc);
    // контур іде вздовж краю (і заокруглення теж): товщина — плавний горбик із легкою нерівністю
    var top = [], bot = [], L = R * 1.75, D = R * .62, ph = Math.random() * 9, cx0 = px, cy0 = py, line = [], dirn, st = 2.5;
    for (dirn = -1; dirn <= 1; dirn += 2) {
      var X = cx0, Y = cy0, ee = e, tt;
      for (tt = dirn < 0 ? 0 : st; tt <= L; tt += st) {
        if (tt) { X += -ee[2] * st * dirn; Y += ee[1] * st * dirn; ee = edgeDist(s, X, Y); X -= ee[1] * ee[0]; Y -= ee[2] * ee[0]; }
        line.push([tt * dirn, X, Y, ee[1], ee[2]]);
      }
    }
    line.sort(function (m, o) { return m[0] - o[0]; });
    line.forEach(function (o) {
      var u = o[0] / L, f = Math.pow(Math.max(0, 1 - u * u), .8), t = D * f * (1 + .12 * Math.sin(o[0] * .1 + ph) + .05 * Math.sin(o[0] * .19 + ph * 2)), lip = f * (2.4 + .8 * Math.sin(o[0] * .13 + ph));
      top.push(o[1] + o[3] * t, o[2] + o[4] * t); bot.push(o[1] - o[3] * lip, o[2] - o[4] * lip);
    });
    drawPile(x, top, bot, D);
    s.host.appendChild(c); marks++;
    c.animate([{ scale: .5 }, { scale: 1.08, offset: .7 }, { scale: 1 }], { duration: 140, easing: 'ease-out' });
    var side = Math.abs(nx) > .5, drop = side ? 26 + R * .6 : 12;     // з боку сповзає вздовж краю, знизу — зривається краплею
    c.animate([{ transform: 'none', opacity: 1, easing: 'ease-in' }, { transform: 'translateY(3px)', opacity: 1, offset: .55, easing: 'ease-in' }, { transform: 'translateY(' + drop + 'px) scale(.85,1.1)', opacity: 0 }], { duration: 8000, fill: 'forwards' })
      .onfinish = function () { c.remove(); marks--; };
  }
  function updateBalls(dt) {
    if (hand) { hand.r += (ballR(hand.m) - hand.r) * Math.min(1, dt * 12); drawBall(hand.x2, hand.y2 - hand.up, hand.r); }   // що більше снігу набрав, то більша
    for (var i = balls.length - 1; i >= 0; i--) {
      var b = balls[i], done = false, k, n = Math.max(1, Math.ceil(Math.hypot(b.vx, b.vy) * dt / 7)), sd = dt / n;
      while (n-- && !done) {                         // дрібні кроки, щоб швидка сніжка не проскочила крізь край
        b.vy += 1500 * sd; b.x += b.vx * sd; b.y += b.vy * sd;
        var soft = Math.hypot(b.vx, b.vy) < SOFT, st = stackAt(b.x, b.y, b.r * .8), man = !st && manAt(b.x, b.y, b.r);
        if (st) { if (soft) put(st.s, b, st.o); else { crumble(st.s, st.o, b.vx, b.vy); splat(b, null); } done = true; break; }
        if (man) { breakMan(man, b.vx, b.vy); splat(b, null); done = true; }
        for (k = 0; !done && k < surfaces.length; k++) {
          var s = surfaces[k]; if (s.logo || s.op < .9) continue;
          var e = edgeDist(s, b.x, b.y), was = b.free.indexOf(s);
          // обережно покладена на блок лишається лежати цілою
          if (soft && b.vy >= 0 && e[2] < -.75 && e[0] > (b.seen ? -6 : -16) && was < 0 && s.el.matches('.link-card, .username-badge') && e[0] < b.r * .86 + seat(s, (b.x - s.x0) / (s.x1 - s.x0))) { put(s, b); done = true; continue; }
          if (!b.seen && e[0] < 0) { b.free.push(s); continue; }    // кинута з-над блока: спершу вилітає з нього
          if (was >= 0) { if (e[0] > b.r * .5) b.free.splice(was, 1); continue; }
          if (e[0] < b.r * .5 && b.vx * e[1] + b.vy * e[2] < 0) { hitEdge(b, s, e); done = true; }
        }
        b.seen = true;
        if (!done && soft && ground && b.vy >= 0 && b.x > 0 && b.x < W && b.y > H - b.r * .86 - seat(ground, b.x / W)) { put(ground, b); done = true; }
      }
      if (!done && b.y > H - 6 && b.x > 0 && b.x < W) { b.y = H - 6; splat(b, ground); done = true; }
      if (done || b.x < -40 || b.x > W + 40 || b.y > H + 40) { balls.splice(i, 1); continue; }
      drawBall(b.x, b.y, b.r);
    }
  }

  /* ---------- шапки снігу як частина самих блоків ---------- */
  // Кожна поверхня має власне маленьке полотно, що лежить усередині блока (позиція absolute): воно гортається,
  // з'являється, нахиляється й летить разом із блоком — без жодного відставання від JS.
  function drawCap(s) {
    var c = s.capEl, sc = Math.min(dpr, 2), cx = c.getContext('2d'), saved = ctx;
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, c.width, c.height); cx.setTransform(sc, 0, 0, sc, 0, 0);
    ctx = cx;
    if (s.logo) drawLogo({ logo: true, tops: s.tops, x0: 0, x1: s.lw, top: 0, hgt: s.lh, n: s.n, h: s.h, vis: 1, op: 1 });
    else drawSurface({ x0: 0, x1: s.lw, top: s.capH, r: s.r, n: s.n, h: s.h, vis: s.vis, op: 1 });
    if (s.men) s.men.forEach(function (m) { if (m.g > 0) drawMan(cx, m.u * s.lw, s.capH - colAt(s, m.u) * .55, m.size, m); });
    if (s.stacks) s.stacks.forEach(function (o) { drawStack(cx, o.u * s.lw, s.capH - seat(s, o.u), o, s); });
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
      s.capH = s.logo ? 0 : Math.ceil(s.max) + 5 + Math.max(s.men ? Math.max.apply(null, s.men.map(function (m) { return m.size; })) : 0, extraH(s));
      var w = Math.round(s.lw), hgt = s.logo ? Math.round(s.lh) : s.capH + Math.ceil(s.r) + 9, key = w + 'x' + hgt + 'x' + dpr;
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
      if (s.dirty && (s.logo || s.top > -80 && s.top < H + 80) && t - (s.capAt || 0) > (s.hot > t ? 30 : 400)) { s.dirty = false; s.capAt = t; drawCap(s); }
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
      if (d.puff) { d.a -= dt * 1.5; d.vy -= 520 * dt; d.vx *= 1 - 1.6 * dt; }   // пил легкий, осідає повільніше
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
    ctx.clearRect(0, 0, W, H); bctx.clearRect(0, 0, W, H);
    ptr.sp = (ptr.sp || 0) * Math.exp(-6 * dt);
    if (!wrecked && t - growAt > 500) { var gd = Math.min(1, (t - growAt) / 1000); growAt = t; allSurf.forEach(function (q) { grow(q, gd); }); if (aqua && logo) grow(logo, gd); if (ground) grow(ground, gd); }
    if (!wrecked) { updateMen(dt); updateStacks(dt); }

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
      f.x += (Math.sin(f.s) * f.sway + (wind + Math.sin(t / 2600 + f.y * .006) * 7) * f.wind) * dt;
      if (f.layer) {                                  // курсор жене повітря: сніжинки поруч підхоплює
        var ax = f.x - ptr.x, ay = f.y - ptr.y, ad = ax * ax + ay * ay;
        if (ad < 12000 && ptr.sp > 60) { var ak = (1 - ad / 12000) * f.layer * dt * 2.2; f.px += ptr.vx * ak; f.py += ptr.vy * ak; }
        if (f.px || f.py) { f.x += f.px * dt; f.y += f.py * dt; var dk = Math.exp(-2.4 * dt); f.px *= dk; f.py *= dk; }
      }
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
        if (!hit && ground && f.y >= H - 2) { addSnow(ground, f.x / W, f.mass * RATE, .9); hit = true; }
        if (hit) { flakes[i] = make(false, f.layer); continue; }
      }
      if (f.y > H + 30) { flakes[i] = make(false, f.layer); continue; }
      if (f.x < -30) f.x = W + 30; else if (f.x > W + 30) f.x = -30;
      var sp = f.type === 'ice' ? sprites.ice[f.v4] : sprites[f.type], d = f.size;
      if (!f.layer) { bctx.globalAlpha = Math.min(1, f.a * 1.5); d *= 1.5; bctx.drawImage(sp, f.x - d / 2, f.y - d / 2, d, d); continue; }
      ctx.globalAlpha = f.a;
      if (f.spin) { ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot); if (f.type === 'ice') ctx.scale(1, .45 + .55 * Math.abs(Math.cos(f.s * .9)));   // кружляє й у глибину
        ctx.drawImage(sp, -d / 2, -d / 2, d, d); ctx.restore(); }
      else ctx.drawImage(sp, f.x - d / 2, f.y - d / 2, d, d);
    }
    ctx.globalAlpha = 1;

    if (!egg && ground) {
      ctx.globalAlpha = Math.min(1, Math.max(0, (t - t0 - 2300) / 800)); drawGround(t);     // замет унизу з'являється після інтро
      ctx.globalAlpha = 1;
    }
    syncCaps(t);
    if (drops.length) updateDrops(dt);
    if (hand || balls.length) updateBalls(dt);
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    var ow = W; W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bk.width = W; bk.height = H;                    // вони м'які, тож вистачає звичайної роздільності
    if (!ground || Math.abs(ow - W) > 40) { var gs = ground && ground.stacks; buildGround(); if (gs) ground.stacks = gs; }
    populate(); surfDirty = true;
  }
  function save() {
    var tot = 0, mx = 0, i;
    var all = surfaces.concat(ground ? [ground] : []);
    all.forEach(function (s) { for (i = 0; i < s.n; i++) { tot += Math.min(s.h[i], s.max * s.cap[i]); mx += s.max * s.cap[i]; } });
    if (mx > 0) { level = Math.max(level, Math.min(.9, tot / mx)); try { localStorage.setItem(LS, String(level)); } catch (e) {} }
  }
  function start() { if (!raf) { last = t0 = performance.now(); raf = requestAnimationFrame(frame); } }
  function stop() { cancelAnimationFrame(raf); raf = 0; save(); }

  function init() {
    document.body.appendChild(bk); document.body.appendChild(cv);
    pickTheme(); loadLogo(); resize(); start();
    addEventListener('resize', resize);
    addEventListener('pointerdown', onDown, true);
    addEventListener('pointermove', function (e) { onMove(e); if (hand) { hand.x2 = e.clientX; hand.y2 = e.clientY; } }, { passive: true });
    addEventListener('pointerup', onUp); addEventListener('pointercancel', onUp);
    document.documentElement.addEventListener('pointerleave', function () { ptr.x = ptr.y = -999; });
    // поки тримаємо сніжку, картка під нею не відкривається й текст не виділяється
    addEventListener('click', function (e) { if (last < noClick) { noClick = 0; e.preventDefault(); e.stopPropagation(); } }, true);
    ['mousedown', 'dragstart', 'selectstart'].forEach(function (n) { addEventListener(n, function (e) { if (hand) e.preventDefault(); }, true); });
    var box = document.getElementById('mainContainer'); if (box) box.style.touchAction = 'pan-y pinch-zoom';   // рух пальцем убік згрібає сніг, угору-вниз гортає
    addEventListener('touchstart', function (e) { if (hand && e.cancelable) e.preventDefault(); }, { passive: false });   // узяв сніг — сторінка не гортається, і сніжку можна підняти вгору
    addEventListener('scroll', function () { surfDirty = true; }, { passive: true });
    document.addEventListener('visibilitychange', function () { document.hidden ? stop() : start(); });
    setInterval(save, 8000);
  }
  if (document.body) init(); else document.addEventListener('DOMContentLoaded', init);
})();
