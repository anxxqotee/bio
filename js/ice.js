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

  /* ---------- замерзлі фото: запотіле скло, яке можна протерти ---------- */
  var CELL = 2, panes = [], ticking = 0, lastT = 0, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Пір'їна паморозі: стебло, від якого під 60° ростуть усе коротші гілочки
  function fern(c, x, y, a, len, rnd, depth) {
    var n = Math.max(4, len / 5 | 0), st = len / n, bend = (rnd() - .5) * .05;
    for (var i = 0; i < n; i++) {
      var k = 1 - i / n, nx = x + Math.cos(a) * st, ny = y + Math.sin(a) * st;
      c.lineWidth = (depth ? .5 : 1) * (.35 + k); c.globalAlpha = (depth === 0 ? .8 : depth === 1 ? .55 : .4) * (.3 + .7 * k);
      c.beginPath(); c.moveTo(x, y); c.lineTo(nx, ny); c.stroke();
      if (depth < 2 && i) for (var q = -1; q <= 1; q += 2) if (rnd() < .86) fern(c, nx, ny, a + q * (.85 + rnd() * .3), len * (depth ? .2 : .3) * (.35 + k * .75) * (.6 + rnd() * .6), rnd, depth + 1);
      x = nx; y = ny; a += bend + (rnd() - .5) * .07;
    }
  }
  // Справжнє гаусове розмиття в повній роздільності (три проходи ковзного середнього = гаус з точністю ~3%).
  // Рахуємо в лінійному світлі, як в об'єктиві: світлі місця розпливаються, а не сіріють. ctx.filter не працює в Safari.
  function blur(x, w, h, sigma) {
    var im = x.getImageData(0, 0, w, h), D = im.data, n = w * h, a = new Float32Array(n), b = new Float32Array(n), R = Math.max(1, Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2)), k = 1 / (2 * R + 1);
    function pass(src, dst, len, step, lines, jump) {
      for (var l = 0; l < lines; l++) {
        var o = l * jump, end = o + (len - 1) * step, v0 = src[o], v1 = src[end], sum = v0 * (R + 1), i;
        for (i = 0; i < R; i++) sum += i < len ? src[o + i * step] : v1;
        for (i = 0; i < len; i++) {
          sum += i + R < len ? src[o + (i + R) * step] : v1; if (i > 0 || R === 0) sum -= i - R - 1 >= 0 ? src[o + (i - R - 1) * step] : v0; else sum -= v0;
          dst[o + i * step] = sum * k;
        }
      }
    }
    for (var c = 0; c < 3; c++) {
      var i, v; for (i = 0; i < n; i++) { v = D[i * 4 + c]; a[i] = v * v; }
      for (i = 0; i < 3; i++) { pass(a, b, w, 1, h, w); pass(b, a, h, w, w, 1); }
      for (i = 0; i < n; i++) D[i * 4 + c] = Math.sqrt(a[i]) + Math.random() - .5;        // дрібний дизеринг, щоб на плавних переходах не було смуг
    }
    x.putImageData(im, 0, 0);
  }
  function freeze(o) {
    var im = o.img, w = o.el.offsetWidth, h = o.el.offsetHeight; if (!w || !im.naturalWidth) return;
    var sc = Math.min(2, Math.max(1, window.devicePixelRatio || 1)), W = Math.round(w * sc), H = Math.round(h * sc), rnd = rng(o.seed * 331);
    var pos = getComputedStyle(im).objectPosition.split(' '), fx = (parseFloat(pos[0]) || 0) / 100, fy = (parseFloat(pos[1]) || 0) / 100;
    var z = Math.max(w / im.naturalWidth, h / im.naturalHeight), sw = w / z, sh = h / z, src = document.createElement('canvas'), sx = src.getContext('2d');
    src.width = w; src.height = h; sx.imageSmoothingQuality = 'high';
    sx.drawImage(im, (im.naturalWidth - sw) * fx, (im.naturalHeight - sh) * fy, sw, sh, 0, 0, w, h); blur(sx, w, h, 7 + Math.min(w, h) * .016);
    var f = document.createElement('canvas'), c = f.getContext('2d'); f.width = W; f.height = H;
    c.imageSmoothingQuality = 'high'; c.drawImage(src, 0, 0, W, H); c.setTransform(sc, 0, 0, sc, 0, 0);
    c.fillStyle = 'rgba(214,234,244,.26)'; c.fillRect(0, 0, w, h);                       // пара на склі
    var m = Math.min(w, h), g;
    [[0, 0, 0, m * .34], [0, h, 0, h - m * .42], [0, 0, m * .3, 0], [w, 0, w - m * .3, 0]].forEach(function (q) {
      g = c.createLinearGradient(q[0], q[1], q[2], q[3]); g.addColorStop(0, 'rgba(238,248,253,.5)'); g.addColorStop(1, 'rgba(238,248,253,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    });
    c.strokeStyle = '#f6fcff'; c.lineCap = 'round';
    for (var i = 0, n = Math.round((w + h) / 26); i < n; i++) {                            // паморозь росте від країв, найгустіше в кутах
      var e = rnd() * 4 | 0, u = rnd(); u = rnd() < .6 ? (u < .5 ? u * u * 1.4 : 1 - (1 - u) * (1 - u) * 1.4) : u;
      var near = 1 - Math.min(u, 1 - u) * 1.1, L = m * (.16 + rnd() * .3) * near;
      if (e === 0) fern(c, u * w, -2, Math.PI / 2 + (rnd() - .5) * 1.1, L, rnd, 0); else if (e === 1) fern(c, u * w, h + 2, -Math.PI / 2 + (rnd() - .5) * 1.1, L * 1.15, rnd, 0);
      else if (e === 2) fern(c, -2, u * h, (rnd() - .5) * 1.1, L, rnd, 0); else fern(c, w + 2, u * h, Math.PI + (rnd() - .5) * 1.1, L, rnd, 0);
    }
    c.globalAlpha = 1;
    for (i = 0; i < w * h / 260; i++) { c.fillStyle = 'rgba(248,253,255,' + (.12 + rnd() * .35) + ')'; c.beginPath(); c.arc(rnd() * w, rnd() * h, .3 + rnd() * .7, 0, 6.2832); c.fill(); }   // дрібні краплі

    if (!o.cv) { o.cv = document.createElement('canvas'); o.cv.className = 'frost'; o.cv.setAttribute('aria-hidden', 'true'); o.el.appendChild(o.cv); }
    o.cv.width = W; o.cv.height = H; o.frost = f; o.w = w; o.h = h; o.gw = Math.ceil(w / CELL) + 1; o.gh = Math.ceil(h / CELL) + 1;
    o.u = new Float32Array(o.gw * o.gh); o.g = new Float32Array(o.gw * o.gh).fill(1); o.drips = []; o.at = 0;
    o.mask = document.createElement('canvas'); o.mask.width = o.gw; o.mask.height = o.gh; o.mx = o.mask.getContext('2d'); o.md = o.mx.createImageData(o.gw, o.gh);
    paint(o);
  }
  function paint(o) {
    var c = o.cv.getContext('2d'), n = o.g.length, d = o.md.data;
    for (var i = 0; i < n; i++) { var g = o.g[i]; d[i * 4 + 3] = 255 * g * g * (3 - 2 * g); }
    o.mx.putImageData(o.md, 0, 0);
    c.globalCompositeOperation = 'copy'; c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    var kx = o.cv.width / o.w * CELL, ky = o.cv.height / o.h * CELL;
    c.drawImage(o.mask, 0, 0, o.gw * kx, o.gh * ky); c.globalCompositeOperation = 'source-in'; c.drawImage(o.frost, 0, 0);
    c.globalCompositeOperation = 'source-over';
    o.drips.forEach(function (p) {                                                       // крапля-лінза на кінці доріжки
      var s = o.cv.width / o.w, x = p.x * s, y = p.y * s, r = p.r * s, g = c.createRadialGradient(x - r * .3, y - r * .4, r * .1, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,.85)'); g.addColorStop(.45, 'rgba(225,242,250,.25)'); g.addColorStop(1, 'rgba(30,70,95,.4)');
      c.fillStyle = g; c.beginPath(); c.ellipse(x, y, r * .8, r, 0, 0, 6.2832); c.fill();
    });
  }
  // o.g — густота паморозі в точці (0 чисто, 1 замерзло): росте поволі, відколи до точки дійшов холод.
  // o.u — скільки пікселів від точки до найближчого льоду (0 = замерзла). Протерте отримує «нескінченність», а два проходи
  // по сітці перетворюють її на справжню відстань. Холод іде від країв, бо щокадру від усіх відстаней віднімається однаково
  function depth(o) {
    var u = o.u, w = o.gw, h = o.gh, n = w * h, a = CELL, b = CELL * 1.4142, c = CELL * 2.2361, x, y, k, v, i, any = false;
    for (i = 0; i < n && !any; i++) any = u[i] <= 0;
    if (!any) for (i = 0; i < n; i++) { x = i % w; y = i / w | 0; if (!x || !y || x === w - 1 || y === h - 1) u[i] = Math.min(u[i], CELL); }   // протерли геть усе — тоді від рамки
    for (var p = 0; p < 2; p++) for (var j = 0; j < n; j++) {
      i = p ? n - 1 - j : j; v = u[i]; if (v <= 0) continue;
      k = p ? -1 : 1; x = p ? w - 1 - i % w : i % w; y = p ? h - 1 - (i / w | 0) : i / w | 0;     // другий прохід — дзеркальний
      if (x > 0) v = Math.min(v, u[i - k] + a);
      if (y > 0) {
        v = Math.min(v, u[i - k * w] + a);
        if (x > 0) v = Math.min(v, u[i - k * (w + 1)] + b); if (x < w - 1) v = Math.min(v, u[i - k * (w - 1)] + b);
        if (x > 1) v = Math.min(v, u[i - k * (w + 2)] + c); if (x < w - 2) v = Math.min(v, u[i - k * (w - 2)] + c);
        if (y > 1) { if (x > 0) v = Math.min(v, u[i - k * (2 * w + 1)] + c); if (x < w - 1) v = Math.min(v, u[i - k * (2 * w - 1)] + c); }
      }
      u[i] = v;
    }
    o.dirty = false; o.max = 0; for (i = 0; i < n; i++) if (u[i] > o.max) o.max = u[i];
  }
  function wipe(o, x, y, R) {
    var x0 = Math.max(0, Math.floor((x - R) / CELL)), x1 = Math.min(o.gw - 1, Math.ceil((x + R) / CELL)), y0 = Math.max(0, Math.floor((y - R) / CELL)), y1 = Math.min(o.gh - 1, Math.ceil((y + R) / CELL));
    for (var j = y0; j <= y1; j++) for (var i = x0; i <= x1; i++) {
      var q = Math.hypot(i * CELL - x, j * CELL - y) / R, k = j * o.gw + i; if (q >= 1) continue;
      if (q < .85) o.u[k] = 1e6;
      q = q < .6 ? 0 : (q - .6) / .4; if (q < o.g[k]) o.g[k] = q;                          // м'який край протертого
    }
    o.dirty = true;
    o.live = true; if (!ticking) { lastT = performance.now(); ticking = requestAnimationFrame(tick); }
  }
  function drip(o, x, y) { if (!calm && o.drips.length < 5) o.drips.push({ x: x, y: y, r: 2 + Math.random() * 1.8, v: 6, wait: Math.random() * .5 }); }
  function stroke(o, x, y) {                                                             // протерти від попередньої точки до цієї
    var R = Math.max(17, Math.min(34, o.w * .085)), now = performance.now(), p = o.last && now - o.last[2] < 250 ? o.last : [x, y], d = Math.hypot(x - p[0], y - p[1]), n = Math.ceil(d / (R * .3)) || 1;
    for (var i = 1; i <= n; i++) wipe(o, p[0] + (x - p[0]) * i / n, p[1] + (y - p[1]) * i / n, R);
    o.at = now;
    o.run = (o.run || 0) + d; if (o.run > 130) { o.run = 0; drip(o, x + (Math.random() - .5) * R, y + R * .8); }
    o.last = [x, y, now];
  }
  function tick(t) {
    var dt = Math.min(.06, (t - lastT) / 1000), any = false; lastT = t;
    panes.forEach(function (o) {
      if (!o.live) return;
      // за 2 с після дотику холод іде від країв протертого до середини (за ~4 с), а паморозь за ним густішає ще 5 с: межа виходить широка й м'яка
      var full = true, i, p, idle = (performance.now() - o.at) / 1000 - 2, go;
      if (o.dirty) { depth(o); o.v = Math.max(5, o.max / 4); }
      if (idle > 0) { go = o.v * dt * Math.min(1, idle / 1.2); for (i = 0; i < o.u.length; i++) if (o.u[i] > 0) o.u[i] -= go; else if (o.g[i] < 1) o.g[i] = Math.min(1, o.g[i] + dt / 5); }
      for (i = 0; full && i < o.g.length; i++) if (o.g[i] < 1) full = false;
      for (i = o.drips.length - 1; i >= 0; i--) {
        p = o.drips[i]; if ((p.wait -= dt) > 0) continue;
        p.v += (30 - p.v * .7) * dt;
        p.y += p.v * dt; p.x += Math.sin(p.y * .07 + p.r * 9) * 5 * dt; wipe(o, p.x, p.y, p.r);   // доріжка завширшки з саму краплю
        if (p.y > o.h + 6) o.drips.splice(i, 1);
      }
      // поки скло саме намерзає, малювати вистачає кожного другого кадру
      if (o.dirty) { p = o.v; depth(o); o.v = p; full = false; }
      o.live = !full || o.drips.length > 0; o.odd = !o.odd;
      if (!o.live || o.odd || (o.last && performance.now() - o.last[2] < 120)) paint(o);
      any = any || o.live;
    });
    ticking = any ? requestAnimationFrame(tick) : 0;        // лише один цикл: wipe() з крапель нового не запускає
  }
  function photos() {
    [].forEach.call(document.querySelectorAll('.insta-preview-card'), function (el, i) {
      var o = { el: el, img: el.querySelector('img'), seed: i + 5, drips: [] }, press = null, block = false; panes.push(o);
      var at = function (e) { if (!o.cv) return; var q = el.getBoundingClientRect(); stroke(o, (e.clientX - q.left) / q.width * o.w, (e.clientY - q.top) / q.height * o.h); };
      var once = function () { if (!o.cv) freeze(o); }; o.img.addEventListener('load', once); if (o.img.complete) setTimeout(once, i * 30);
      el.addEventListener('pointermove', function (e) { if (e.pointerType !== 'touch') at(e); if (press && Math.hypot(e.clientX - press[0], e.clientY - press[1]) > 12) block = true; });
      el.addEventListener('pointerdown', function (e) { press = [e.clientX, e.clientY]; block = false; at(e); });
      ['touchmove', 'touchstart'].forEach(function (n) { el.addEventListener(n, function (e) { at(e.touches[0]); }, { passive: true }); });   // працює й тоді, коли палець заодно гортає сторінку
      el.addEventListener('dragstart', function (e) { e.preventDefault(); });
      el.addEventListener('click', function (e) { if (block) e.preventDefault(); block = false; press = null; });   // протирання із затиснутою кнопкою не відкриває Instagram
      el.addEventListener('focus', function () { if (o.cv && el.matches(':focus-visible')) wipe(o, o.w / 2, o.h / 2, Math.max(o.w, o.h) * .42), o.at = performance.now() + 4000; });
      if (window.IntersectionObserver) new IntersectionObserver(function (en, ob) {        // перша поява: кілька крапель самі збігають і показують, що скло мокре
        if (en[0].isIntersecting && o.cv) { ob.disconnect(); setTimeout(function () { for (var k = 0; k < 2; k++) drip(o, o.w * (.2 + Math.random() * .6), o.h * (.12 + Math.random() * .25)); if (o.drips[0]) wipe(o, o.drips[0].x, o.drips[0].y, 2); }, 1500); }
      }, { threshold: .5 }).observe(el);
      if (window.ResizeObserver) { var tm = 0; new ResizeObserver(function () { clearTimeout(tm); tm = setTimeout(function () { if (o.cv && (o.w !== el.offsetWidth || o.h !== el.offsetHeight)) freeze(o); }, 180); }).observe(el); }
    });
  }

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
  init(); photos();
})();
