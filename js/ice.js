/* Плитки з прозорого льоду — пара до снігу (js/snow.js), до 31 січня 2027 включно, далі вертаються звичайні плитки.
   Кожна плитка отримує власне полотно .ice під вмістом. Воно малюється один раз (і ще раз після зміни теми чи розміру),
   тож під час гортання нічого не коштує: опуклий край і хвиляста поверхня рахуються попіксельно зі світлом згори зліва,
   зверху домальовано тріщини та бульбашки. Стилі — у index.html, усі під html.ice */
(function () {
  'use strict';
  if (Date.now() > new Date(2027, 0, 31, 23, 59, 59).getTime()) return;
  var root = document.documentElement, N = 256, field = null, items = [], queue = [], busy = false, mode = '';
  if (!document.createElement('canvas').getContext('2d')) return;
  root.classList.add('ice');

  // основа (колір, щільність), темне заломлення, сила білого світла, видимість тріщин
  var LOOK = {
    light: { base: [168, 208, 229], a: .4, dark: [34, 98, 134], da: .5, w: 1, tint: [255, 255, 255], line: '255,255,255', edge: '40,108,148', ea: .5 },
    dark: { base: [92, 178, 208], a: .19, dark: [1, 16, 26], da: .5, w: .72, tint: [176, 228, 246], line: '206,240,252', edge: '0,12,20', ea: .5 },
    aqua: { base: [196, 230, 244], a: .15, dark: [6, 40, 62], da: .42, w: .78, tint: [236, 250, 255], line: '236,250,255', edge: '6,40,62', ea: .42 },
    lead: { base: [27, 92, 122], a: .84, dark: [5, 42, 64], da: .62, w: .68, tint: [206, 240, 250], line: '206,240,250', edge: '4,40,60', ea: .5 }
  };

  function rng(s) { return function () { s = s + 0x6D2B79F5 | 0; var t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // Безшовна карта висот N×N і її нахили: спільна для всіх плиток
  function makeField() {
    var h = new Float32Array(N * N), rnd = rng(7), x, y;
    [[4, 1], [8, .5], [18, .2], [40, .07]].forEach(function (o) {
      var c = o[0], g = [], i; for (i = 0; i < c * c; i++) g.push(rnd());
      for (y = 0; y < N; y++) for (x = 0; x < N; x++) {
        var fx = x / N * c, fy = y / N * c, ix = fx | 0, iy = fy | 0, u = fx - ix, v = fy - iy;
        u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10);
        var x1 = (ix + 1) % c, y1 = (iy + 1) % c;
        var a = g[iy * c + ix] * (1 - u) + g[iy * c + x1] * u, b = g[y1 * c + ix] * (1 - u) + g[y1 * c + x1] * u;
        h[y * N + x] += (a * (1 - v) + b * v) * o[1];
      }
    });
    var dx = new Float32Array(N * N), dy = new Float32Array(N * N);
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) {
      var k = y * N + x;
      dx[k] = h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N]; dy[k] = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x];
    }
    for (x = 0; x < N * N; x++) h[x] /= 1.77;
    return { h: h, dx: dx, dy: dy };
  }

  function surface(c, w, h, r, sc, L, seed) {
    var pw = c.canvas.width, ph = c.canvas.height, im = c.createImageData(pw, ph), D = im.data;
    var F = field, hw = w / 2, hh = h / 2, B = Math.min(17, h * .28), ox = seed * 61 % N, oy = seed * 97 % N, small = h < 60;
    var lx = -.5, ly = -.72, lz = .48, hl = Math.hypot(lx, ly, lz + 1), Hx = lx / hl, Hy = ly / hl, Hz = (lz + 1) / hl;
    for (var j = 0, p = 0; j < ph; j++) for (var i = 0; i < pw; i++, p += 4) {
      var x = (i + .5) / sc, y = (j + .5) / sc, k = ((y * .9 + oy) & 255) * N + ((x * .9 + ox) & 255);
      var px = x - hw, py = y - hh, sx = px < 0 ? -1 : 1, sy = py < 0 ? -1 : 1;
      var qx = px * sx - hw + r, qy = py * sy - hh + r, gx, gy, d;
      if (qx > 0 && qy > 0) { var l = Math.sqrt(qx * qx + qy * qy) || 1; d = r - l; gx = qx / l * sx; gy = qy / l * sy; }
      else if (qx > qy) { d = r - qx; gx = sx; gy = 0; } else { d = r - qy; gx = 0; gy = sy; }
      if (d < -1) continue;
      var f = F.h[k], e = d + (f - .5) * (small ? 2 : 7), t = e / B; t = t < 0 ? 0 : t > 1 ? 1 : t;
      var s = (1 - t) * (1 - t) * 1.9, wav = small ? 2.4 : 5;
      var nx = gx * s + F.dx[k] * wav, ny = gy * s + F.dy[k] * wav, m = 1 / Math.sqrt(nx * nx + ny * ny + 1); nx *= m; ny *= m;
      var sp = nx * Hx + ny * Hy + m * Hz; sp = sp > 0 ? Math.pow(sp, 42) : 0;
      var face = gx * lx + gy * ly;                                   // >0 — край до світла, <0 — у тіні
      var far = face < 0 ? -face : 0, glow = (e - B * .95) / (B * .55);
      var white = sp * .42 * (.35 + .65 * (1 - t)) + (face > 0 ? face * s * .3 : 0)
        + far * .5 * Math.exp(-glow * glow)                           // світло, що пройшло наскрізь, збирається біля дальнього краю
        + (d < 1.6 ? (.35 + .55 * Math.abs(face)) * (1 - Math.abs(d - .7) / 1.6) : 0)
        + (f > .5 ? (f - .5) * .55 : 0);                              // молочні хмаринки в товщі
      var dk = far * s * .34 + (1 - t) * t * .55 + (f < .47 ? (.47 - f) * .35 : 0);
      white *= L.w; dk *= L.da; if (white > .95) white = .95; if (dk > .8) dk = .8;
      // накладання: основа ← темне ← біле
      var a = L.a, R = L.base[0] * a, G = L.base[1] * a, Bl = L.base[2] * a;
      R = L.dark[0] * dk + R * (1 - dk); G = L.dark[1] * dk + G * (1 - dk); Bl = L.dark[2] * dk + Bl * (1 - dk); a = dk + a * (1 - dk);
      R = L.tint[0] * white + R * (1 - white); G = L.tint[1] * white + G * (1 - white); Bl = L.tint[2] * white + Bl * (1 - white); a = white + a * (1 - white);
      D[p] = R / a; D[p + 1] = G / a; D[p + 2] = Bl / a; D[p + 3] = 255 * a * (d < 0 ? 1 + d : 1);
    }
    c.putImageData(im, 0, 0);
  }

  // Тріщина: ламана з гілками, а вздовж неї — ледь видна площина зламу, що ловить світло
  function crack(c, x, y, ang, len, L, rnd, depth) {
    var pts = [[x, y]], n = Math.max(3, len / 15 | 0), a = ang, i;
    for (i = 0; i < n; i++) { a += (rnd() - .5) * .62; x += Math.cos(a) * len / n; y += Math.sin(a) * len / n; pts.push([x, y]); }
    var side = rnd() < .5 ? -1 : 1, wd = len * (.16 + rnd() * .16), nx = -Math.sin(ang) * side, ny = Math.cos(ang) * side;
    if (!depth) {
      var g = c.createLinearGradient(pts[0][0], pts[0][1], pts[0][0] + nx * wd, pts[0][1] + ny * wd);
      g.addColorStop(0, 'rgba(' + L.line + ',' + .3 * L.w + ')'); g.addColorStop(.5, 'rgba(' + L.line + ',' + .09 * L.w + ')'); g.addColorStop(1, 'rgba(' + L.line + ',0)');
      c.fillStyle = g; c.beginPath(); pts.forEach(function (q, k) { k ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); });
      for (i = n; i >= 0; i--) { var z = wd * Math.sin(Math.PI * Math.min(1, .15 + i / n * .85)); c.lineTo(pts[i][0] + nx * z, pts[i][1] + ny * z); }
      c.closePath(); c.fill();
    }
    [[1, L.edge, L.ea], [0, L.line, .85 * (L.w + 1) / 2]].forEach(function (s) {
      for (var k = 0; k < n; k++) {                                   // до кінця тріщина тоншає
        c.strokeStyle = 'rgba(' + s[1] + ',' + s[2] * (1 - k / n * .8) + ')'; c.lineWidth = (depth ? .6 : 1) * (1.25 - k / n * .8);
        c.beginPath(); c.moveTo(pts[k][0] + s[0], pts[k][1] + s[0]); c.lineTo(pts[k + 1][0] + s[0], pts[k + 1][1] + s[0]); c.stroke();
      }
    });
    if (depth < 2) for (i = 1; i < n; i++) if (rnd() < .3) crack(c, pts[i][0], pts[i][1], a + (rnd() < .5 ? -1 : 1) * (.5 + rnd() * .6), len * (.2 + rnd() * .22), L, rnd, depth + 1);
  }
  function bubble(c, x, y, r, L) {
    var g = c.createRadialGradient(x, y, r * .3, x, y, r);
    g.addColorStop(0, 'rgba(' + L.line + ',.04)'); g.addColorStop(.75, 'rgba(' + L.line + ',' + .2 * L.w + ')'); g.addColorStop(1, 'rgba(' + L.line + ',' + .6 * L.w + ')');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill();
    c.strokeStyle = 'rgba(' + L.edge + ',' + L.ea * .8 + ')'; c.lineWidth = .5; c.beginPath(); c.arc(x, y, r, .2, 2.4); c.stroke();
    if (r > 1.4) { c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.arc(x - r * .35, y - r * .4, r * .22, 0, 6.2832); c.fill(); }
  }

  function draw(o) {
    var el = o.el, w = el.offsetWidth, h = el.offsetHeight; if (!w || !h) return;
    var sc = Math.min(1.5, Math.max(1, window.devicePixelRatio || 1)), cv = document.createElement('canvas'), c = cv.getContext('2d');
    cv.className = 'ice'; cv.setAttribute('aria-hidden', 'true'); cv.width = Math.round(w * sc); cv.height = Math.round(h * sc);
    var r = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2);
    var L = LOOK[el.classList.contains('is-lead') ? 'lead' : mode], rnd = rng(o.seed * 977);
    surface(c, w, h, r, sc, L, o.seed);
    if (h > 60) {
      c.setTransform(sc, 0, 0, sc, 0, 0); c.lineCap = c.lineJoin = 'round'; c.globalCompositeOperation = 'source-atop';
      var n = 2 + Math.round(w * h / 130000), i, k;
      for (i = 0; i < n; i++) {                                       // тріщини йдуть від правого й нижнього країв: назви зліва лишаються чистими
        var right = i % 2 === 0, len = Math.min(w, h) * (.45 + rnd() * .5);
        if (right) crack(c, w - 2, h * (.12 + rnd() * .7), Math.PI + (rnd() - .5) * 1.3, len, L, rnd, 0);
        else crack(c, w * (.3 + rnd() * .6), h - 2, -Math.PI / 2 + (rnd() - .5) * 1.2, len, L, rnd, 0);
      }
      for (i = 0; i < 2 + w * h / 45000; i++) {                       // бульбашки ланцюжками, як у справжньому замерзлому льоді
        var x = w * (.08 + rnd() * .86), y = h * (.25 + rnd() * .7), q = 3 + rnd() * 6;
        for (k = 0; k < q; k++) bubble(c, x + (rnd() - .5) * 9, y - k * (5 + rnd() * 6), .7 + rnd() * rnd() * 3.2, L);
      }
    }
    var old = o.cv; el.insertBefore(cv, el.firstChild); o.cv = cv; o.key = w + 'x' + h;
    if (old) {                                                        // зміна теми: лід перетікає, а не блимає
      if (o.fade && cv.animate) { cv.animate([{ opacity: 0 }, { opacity: 1 }], 600); old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600, fill: 'forwards' }).onfinish = function () { old.remove(); }; }
      else old.remove();
    }
    o.fade = false;
  }
  function run() {
    var o = queue.shift(); if (!o) { busy = false; return; }
    draw(o); setTimeout(run, 0);
  }
  function add(o) { if (queue.indexOf(o) < 0) queue.push(o); if (!busy) { busy = true; setTimeout(run, 0); } }
  function pick() {
    if (root.getAttribute('data-theme') === 'aqua') return 'aqua';
    var m = /^#([0-9a-f]{6})$/i.exec(getComputedStyle(document.body).getPropertyValue('--bg').trim()), v = m ? parseInt(m[1], 16) : 0;
    return ((v >> 8) & 255) > 150 ? 'light' : 'dark';
  }
  function theme() { var m = pick(); if (m === mode) return; mode = m; items.forEach(function (o) { o.fade = true; add(o); }); }

  function init() {
    field = makeField(); mode = pick();
    var els = document.querySelectorAll('#mainContainer .link-card, #mainContainer .username-badge');
    var timer = 0, ro = window.ResizeObserver && new ResizeObserver(function () {
      clearTimeout(timer); timer = setTimeout(function () { items.forEach(function (o) { if (o.key && o.key !== o.el.offsetWidth + 'x' + o.el.offsetHeight) add(o); }); }, 160);
    });
    for (var i = 0; i < els.length; i++) { var o = { el: els[i], seed: i + 3 }; items.push(o); add(o); if (ro) ro.observe(els[i]); }
    new MutationObserver(theme).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () { setTimeout(theme, 50); });
  }
  init();
})();
