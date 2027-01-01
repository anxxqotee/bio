/* Снігове поле для експериментів: панель, краєвид і кнопки. Фізика й сам сніг живуть у js/snow.js (розділ «поле»),
   який викликає SnowField(api). На комп'ютері ліва колонка від'їжджає до краю, на телефоні поле займає весь екран. */
window.SnowField = function (api) {
  'use strict';
  var root = document.documentElement, box = document.getElementById('mainContainer'), themeBtn = document.getElementById('themeBtn'), who = document.querySelector('.who');
  if (!box || !themeBtn || !who) return null;
  var st = document.createElement('style');
  st.textContent = [
    '.theme-toggle.field-toggle{top:58px}',
    '@media (hover:hover) and (pointer:fine){.theme-toggle.field-toggle{top:calc(82px + env(safe-area-inset-top,0px))}}',
    '@media (max-width:959px){.theme-toggle.field-toggle{top:6px;right:54px}}',
    '@media (max-width:959px) and (hover:hover) and (pointer:fine){.theme-toggle.field-toggle{top:calc(26px + env(safe-area-inset-top,0px));right:78px}}',
    '.theme-toggle.field-toggle:hover svg{transform:none}',
    '.who,.links-list,#mainContainer>.footer{transition:translate .95s cubic-bezier(.6,.02,.12,1),opacity .35s ease .66s}',   // назад плитки проявляються, коли шапка вже стала на місце
    '#mainContainer>.who{align-content:flex-start}',
    '#mainContainer>.who{transition:translate .95s cubic-bezier(.6,.02,.12,1),max-width .95s cubic-bezier(.6,.02,.12,1)}',
    '.field-open{overflow:hidden}.field-open body{overflow:visible}',
    '.field-open .who{translate:var(--field-shift,0) var(--field-lift,0)}',
    '@media (min-width:960px){.field-open .who{max-width:480px}.field-open .who .profile-title{font-size:3.8rem}.field-open .who .avatar-wrapper{width:108px;height:108px}#mainContainer .who .profile-title{transition:font-size .95s cubic-bezier(.6,.02,.12,1)}#mainContainer .who .avatar-wrapper{transition:width .95s cubic-bezier(.6,.02,.12,1),height .95s cubic-bezier(.6,.02,.12,1)}}',          // широка шапка звужується, щоб уміститися зліва від поля
    '@media (min-width:960px){.field-open .links-list,.field-open #mainContainer>.footer{opacity:0;transition:opacity .22s ease}}',      // плитки лишаються на місці й гаснуть
    '@media (max-width:959px){.field-open #mainContainer>*{translate:-100vw 0!important}}',
    '.snow-field{position:fixed;top:0;bottom:0;right:0;left:var(--field-x,0);z-index:30;overflow:hidden;visibility:hidden;translate:104% 0;will-change:translate;touch-action:none;user-select:none;-webkit-user-select:none;transition:translate .95s cubic-bezier(.6,.02,.12,1),visibility 0s .95s}',
    '@media (min-width:960px){.snow-field{border-radius:32px 0 0 0}}',
    '.field-open .snow-field{visibility:visible;translate:0 0;transition-delay:0s}',
    '.snow-field canvas{position:absolute;left:0;top:0;width:100%;height:100%}',
    '.field-bar{position:fixed;z-index:45;top:calc(18px + env(safe-area-inset-top,0px));right:20px;left:calc(var(--field-x,0px) + 20px);display:flex;gap:8px;visibility:hidden;translate:calc(100vw - var(--field-x,0px)) 0;pointer-events:none;transition:translate .95s cubic-bezier(.6,.02,.12,1),visibility 0s .95s}',
    '.field-open .field-bar{visibility:visible;translate:0 0;transition-delay:0s}',
    '.field-bar button{pointer-events:auto;display:flex;align-items:center;justify-content:center;gap:8px;min-height:46px;padding:0 16px;border:0;border-radius:16px;background:#fff;color:#123f57;font:700 .95rem/1 inherit;font-family:inherit;box-shadow:0 6px 18px -8px rgba(8,38,58,.45);transition:background-color .2s ease,color .2s ease,scale .2s ease;-webkit-tap-highlight-color:transparent}',
    '.field-bar button svg{width:20px;height:20px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}',
    '.field-bar .is-sound{margin-right:auto;width:46px;padding:0!important}.field-bar .is-sound .t{display:none}',
    '.field-bar .no{opacity:0}.field-bar .is-off .no{opacity:1}.field-bar .is-off{color:#6b8795}',
    '.field-bar button{touch-action:none}',
    '.field-bar button[aria-pressed=true]{background:#1f5f7c;color:#fff}',
    '.field-bar button:active{scale:.96}',
    '.field-bar button:focus-visible{outline:3px solid #1f5f7c;outline-offset:3px}',
    '@media (hover:hover) and (pointer:fine){.field-bar button:hover{background:#dff1f2}.field-bar button[aria-pressed=true]:hover{background:#184e69}}',
    '@media (max-width:599px){.field-bar{left:12px;right:12px;gap:6px}.field-bar button{flex:1 1 0;min-width:0;flex-direction:column;gap:5px;min-height:58px;padding:0 2px;font-size:.72rem;border-radius:15px}.field-bar .is-sound{position:absolute;top:calc(100% + 10px);left:0;width:46px;min-height:46px;margin:0}}',
    '@media (min-width:600px) and (max-width:1180px){.field-bar button{padding:0 12px;font-size:.88rem}}',
    '.field-bar .is-secret svg,.field-bar .is-secret .t{display:none}',
    '.field-bar .q{display:none;font-size:1.35rem;font-weight:900;line-height:1}',
    '.field-bar .is-secret .q{display:block}',
    '.field-bar .is-found{animation:fieldFound .5s cubic-bezier(.3,1.6,.5,1)}',
    '@keyframes fieldFound{0%{transform:scale(.7) rotate(-6deg)}100%{transform:none}}'
  ].join('\n');
  document.head.appendChild(st);

  var ICON = {
    man: '<circle cx="12" cy="16" r="5"/><circle cx="12" cy="7.5" r="3.5"/><path d="M7.5 14 4 11.5M16.5 14l3.5-2.5"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    storm: '<path d="M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3M3 19h6"/>',
    bomb: '<circle cx="10" cy="15" r="6"/><path d="M14 10.5l2-2c1.500-1.500 3-.500 3 1M20 4v.01M17 4.500v.01M21 7v.01"/>',
    sled: '<path d="M3 18h14c3 0 4-1.500 4-4M5 13h12M7 13v5M14 13v5"/>',
    sound: '<path d="M9 18V6l10-2v12"/><circle cx="6.500" cy="18" r="2.500"/><circle cx="16.500" cy="16" r="2.500"/><path class="no" d="M3 3l18 18"/>',
    flat: '<path d="M3 19h18M5 14c3-4 5-4 7-1s5 2 7-1"/>'
  };
  function svg(n) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICON[n] + '</svg>'; }
  function button(cls, icon, text) { var b = document.createElement('button'); b.type = 'button'; b.className = cls; b.innerHTML = svg(icon) + '<span class="t">' + text + '</span>'; return b; }

  var open = document.createElement('button');
  open.type = 'button'; open.className = 'theme-toggle field-toggle'; open.innerHTML = svg('man');
  open.setAttribute('aria-label', 'Снігове поле'); open.title = 'Снігове поле'; open.setAttribute('aria-expanded', 'false');
  themeBtn.after(open);

  var el = document.createElement('section'); el.className = 'snow-field'; el.setAttribute('aria-label', 'Снігове поле');
  var scene = document.createElement('canvas'), snow = document.createElement('canvas'); el.appendChild(scene); el.appendChild(snow);
  var bar = document.createElement('div'); bar.className = 'field-bar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Снігові експерименти');
  var B = { back: button('is-back', 'back', 'Назад'), sound: button('is-sound', 'sound', ''), storm: button('', 'storm', 'Хуртовина'), bomb: button('', 'bomb', 'Петарда'), sled: button('', 'sled', 'Санчата'), flat: button('', 'flat', 'Розрівняти') };
  for (var k in B) bar.appendChild(B[k]);
  B.storm.setAttribute('aria-pressed', 'false');
  document.body.appendChild(el); document.body.appendChild(bar);

  // Що робить кнопка — секрет, доки її не натиснули вперше
  var LS = 'field_found_v1', found = [];
  try { found = JSON.parse(localStorage.getItem(LS)) || []; } catch (e) {}
  ['storm', 'bomb', 'sled', 'flat'].forEach(function (n) {
    if (found.indexOf(n) >= 0) return;
    var b = B[n], q = document.createElement('span'); q.className = 'q'; q.textContent = '?'; q.setAttribute('aria-hidden', 'true'); b.appendChild(q);
    b.classList.add('is-secret'); b.setAttribute('aria-label', 'Невідома кнопка');
    b.found = function () {
      if (!b.classList.contains('is-secret')) return;
      if (window.siteHaptics && n !== 'storm') window.siteHaptics.pattern([8, 40, 20]);
      b.classList.remove('is-secret'); b.classList.add('is-found'); b.removeAttribute('aria-label');
      found.push(n); try { localStorage.setItem(LS, JSON.stringify(found)); } catch (e) {}
    };
    b.addEventListener('click', b.found);
  });

  /* ---------- краєвид ---------- */
  function rnd(seed) { return function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }
  function ridge(c, w, h, y, amp, seed, col) {
    var g = c.createLinearGradient(0, y - amp, 0, h); g.addColorStop(0, col[0]); g.addColorStop(1, col[1]);
    c.fillStyle = g; c.beginPath(); c.moveTo(0, h);
    for (var x = 0; x <= w + 6; x += 6) {
      var q = x / 520 + seed; c.lineTo(x, y - amp * (.5 + .34 * Math.sin(q * 2.1) + .17 * Math.sin(q * 5.3 + 1) + .07 * Math.sin(q * 13 + 2)));
    }
    c.lineTo(w, h); c.fill();
    return function (x) { var q = x / 520 + seed; return y - amp * (.5 + .34 * Math.sin(q * 2.1) + .17 * Math.sin(q * 5.3 + 1) + .07 * Math.sin(q * 13 + 2)); };
  }
  function spruce(c, x, y, s, col, snowCol, R) {
    var n = 5, i, j;
    c.fillStyle = col; c.fillRect(x - s * .022, y - s * .1, s * .044, s * .11);
    for (i = 0; i < n; i++) {
      var top = y - s * (1 - i * .16), bot = y - s * (.71 - i * .163), hw = s * (.1 + i * .056), lean = (R() - .5) * s * .015, e = [];
      for (j = 0; j <= 8; j++) { var u = j / 4 - 1; e.push([x + lean + u * hw, bot - (1 - Math.abs(u)) * s * .03 * (j % 2 ? -1 : 1) - Math.abs(u) * s * .012]); }
      c.fillStyle = col; c.beginPath(); c.moveTo(x, top); c.quadraticCurveTo(x + hw * .35, (top + bot) / 2, e[8][0], e[8][1]);
      for (j = 7; j >= 0; j--) c.lineTo(e[j][0], e[j][1]);
      c.quadraticCurveTo(x - hw * .35, (top + bot) / 2, x, top); c.fill();
      if (snowCol) {                                                       // сніг лежить на лапах, з одного боку густіше
        c.fillStyle = snowCol; c.beginPath(); c.moveTo(x, top - s * .008); c.quadraticCurveTo(x - hw * .35, (top + bot) / 2 - s * .01, e[0][0], e[0][1] - s * .004);
        c.quadraticCurveTo(x - hw * .45, bot - s * .055, x - hw * .12, bot - s * .07); c.quadraticCurveTo(x + hw * .25, bot - s * .075, x + hw * .62, bot - s * .05); c.quadraticCurveTo(x + hw * .3, (top + bot) / 2, x, top - s * .008); c.fill();
      }
    }
  }
  function cabin(c, x, y, s, P) {
    c.fillStyle = P.wood; c.fillRect(x - s * .5, y - s * .46, s, s * .5);
    c.strokeStyle = P.woodLine; c.lineWidth = Math.max(1, s * .012); for (var i = 1; i < 5; i++) { c.beginPath(); c.moveTo(x - s * .5, y - s * .46 + i * s * .1); c.lineTo(x + s * .5, y - s * .46 + i * s * .1); c.stroke(); }
    c.fillStyle = P.wood; c.fillRect(x + s * .2, y - s * .98, s * .13, s * .3);
    c.beginPath(); c.moveTo(x - s * .5, y - s * .44); c.lineTo(x, y - s * .88); c.lineTo(x + s * .5, y - s * .44); c.fill();       // фронтон: стіна під дахом
    for (i = 1; i < 4; i++) { c.beginPath(); c.moveTo(x - s * (.5 - i * .113), y - s * (.46 + i * .1)); c.lineTo(x + s * (.5 - i * .113), y - s * (.46 + i * .1)); c.stroke(); }
    c.fillStyle = P.roof; c.beginPath(); c.moveTo(x - s * .66, y - s * .4); c.quadraticCurveTo(x - s * .3, y - s * .74, x, y - s * .96); c.quadraticCurveTo(x + s * .3, y - s * .74, x + s * .66, y - s * .4); c.quadraticCurveTo(x + s * .5, y - s * .36, x + s * .42, y - s * .46); c.lineTo(x, y - s * .74); c.lineTo(x - s * .42, y - s * .46); c.quadraticCurveTo(x - s * .5, y - s * .36, x - s * .66, y - s * .4); c.fill();
    c.fillRect(x + s * .18, y - s * 1.01, s * .17, s * .05);
    c.save(); c.shadowColor = P.glow; c.shadowBlur = s * .5; c.fillStyle = P.win; c.fillRect(x - s * .3, y - s * .33, s * .2, s * .18); c.fillRect(x + s * .12, y - s * .33, s * .2, s * .18); c.restore();
    c.strokeStyle = P.woodLine; c.lineWidth = Math.max(1, s * .02); [-.2, .22].forEach(function (d) { c.beginPath(); c.moveTo(x + s * d, y - s * .33); c.lineTo(x + s * d, y - s * .15); c.moveTo(x + s * (d - .1), y - s * .24); c.lineTo(x + s * (d + .1), y - s * .24); c.stroke(); });
  }
  var PAL = {
    light: { sky: ['#a9d7e2', '#d9eef2', '#f4fafb'], m1: ['#c3dde6', '#e3f0f4'], m2: ['#a4c9d6', '#dcecf1'], h1: ['#e6f1f6', '#d3e5ee'], h2: ['#f5fafc', '#dbe9f1'], far: '#7fa9b8', tree: '#2b6473', tcap: 'rgba(255,255,255,.92)', orb: '#fff', halo: 'rgba(255,255,255,.75)', wood: '#6d5140', woodLine: 'rgba(40,24,16,.35)', roof: '#fbfdff', win: '#ffd88a', glow: 'rgba(255,196,96,.7)' },
    dark: { sky: ['#071219', '#0f2a38', '#24505f'], m1: ['#17394a', '#24505f'], m2: ['#112c3a', '#1f4757'], h1: ['#44687c', '#2c4c5e'], h2: ['#6c90a5', '#40647a'], far: '#0f2a36', tree: '#0b202a', tcap: 'rgba(178,208,224,.72)', orb: '#eaf4f7', halo: 'rgba(150,205,218,.32)', wood: '#2f2520', woodLine: 'rgba(0,0,0,.4)', roof: '#a9c3d4', win: '#ffc765', glow: 'rgba(255,176,70,.95)', stars: true },
    aqua: { sky: ['#16425b', '#2f7f90', '#8fcfcb'], m1: ['#3c8794', '#7fc0c0'], m2: ['#2a6d80', '#6bb0b5'], h1: ['#a9d9da', '#7dbcc4'], h2: ['#d5eff0', '#98cdd4'], far: '#235f72', tree: '#174a5c', tcap: 'rgba(232,250,250,.88)', orb: '#f3ffff', halo: 'rgba(220,255,252,.45)', wood: '#4d4038', woodLine: 'rgba(0,0,0,.3)', roof: '#eefafa', win: '#ffd27a', glow: 'rgba(255,196,96,.85)' }
  };
  function theme() { return root.getAttribute('data-theme') === 'aqua' ? 'aqua' : api.isLight() ? 'light' : 'dark'; }
  // Небо й сяйво місяця рахуємо по пікселях і додаємо крихту шуму ДО округлення: так плавний перехід не розпадається на смуги.
  // Рахується один раз на розмір і тему
  function skyFill(c, W, H, d, P, end, ox, oy, or) {
    var img = c.createImageData(W, H), px = img.data, stops = P.sky.map(function (q) { return [1, 3, 5].map(function (i) { return parseInt(q.substr(i, 2), 16); }); });
    var halo = P.halo.match(/[\d.]+/g).map(Number), r0 = or * .6 * d, span = or * 6 * d - r0, seed = 9301, x, y, i = 0, k;
    function rnd() { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; }
    ox *= d; oy *= d; end *= d;
    for (y = 0; y < H; y++) {
      var t = Math.min(1, y / end) * 2, j = t < 1 ? 0 : 1, f = t - j, a = stops[j], b = stops[j + 1];
      var R = a[0] + (b[0] - a[0]) * f, G = a[1] + (b[1] - a[1]) * f, B = a[2] + (b[2] - a[2]) * f, dy = (y - oy) * (y - oy);
      for (x = 0; x < W; x++, i += 4) {
        var dist = Math.sqrt((x - ox) * (x - ox) + dy);
        k = dist < r0 + span ? halo[3] * (1 - Math.max(0, dist - r0) / span) : 0;
        var n = rnd() + rnd() - 1;                   // трикутний шум ±1 рівень (масив пікселів сам округлює)
        px[i] = R + (halo[0] - R) * k + n; px[i + 1] = G + (halo[1] - G) * k + n; px[i + 2] = B + (halo[2] - B) * k + n; px[i + 3] = 255;
      }
    }
    c.putImageData(img, 0, 0);
  }
  var painted = '';
  function paint() {
    var w = el.offsetWidth, h = el.offsetHeight, t = theme(), key = w + 'x' + h + t; if (key === painted || !w) return; painted = key;
    var d = Math.min(2, window.devicePixelRatio || 1), c = scene.getContext('2d'), P = PAL[t], R = rnd(7717), i, x;
    scene.width = Math.round(w * d); scene.height = Math.round(h * d); c.setTransform(d, 0, 0, d, 0, 0);
    var ox = w * .76, oy = h * .27, or = Math.min(46, w * .075), g;
    skyFill(c, scene.width, scene.height, d, P, h * .75, ox, oy, or);
    if (P.stars) for (i = 0; i < w * h / 6500; i++) { c.globalAlpha = .25 + R() * .7; c.fillStyle = '#fff'; c.beginPath(); c.arc(R() * w, R() * h * .5, .5 + R() * .9, 0, 7); c.fill(); }
    c.globalAlpha = 1;
    c.fillStyle = P.orb; c.beginPath(); c.arc(ox, oy, or, 0, 7); c.fill();
    ridge(c, w, h, h * .56, h * .2, 1.3, P.m1); ridge(c, w, h, h * .62, h * .15, 4.1, P.m2);
    var f = ridge(c, w, h, h * .68, h * .07, 2.2, P.h1);
    for (x = -10; x < w + 20; x += 9 + R() * 15) spruce(c, x, f(x) + 5, h * (.045 + R() * .04), P.far, null, R);
    f = ridge(c, w, h, h * .76, h * .09, 6.4, P.h2);
    var list = [], cx = w * (w < 600 ? .3 : .4);
    for (i = 0; i < Math.max(12, w / 62); i++) { x = R() * w; if (Math.abs(x - cx) > h * .085) list.push([x, h * (.12 + R() * .15)]); }
    cabin(c, cx, f(cx) + 6, h * .1, P);
    list.sort(function (a, b) { return a[1] - b[1]; }).forEach(function (q) { spruce(c, q[0], f(q[0]) + q[1] * .1, q[1], P.tree, P.tcap, R); });
  }

  function layout() {
    var wide = innerWidth >= 960, r = Math.min(480, box.offsetWidth), left = box.offsetLeft + (box.offsetWidth - r) / 2, pad = Math.min(left, Math.max(28, Math.round(innerWidth * .043)));
    root.style.setProperty('--field-x', (wide ? pad + r + 48 : 0) + 'px'); root.style.setProperty('--field-shift', (wide ? pad - left : -innerWidth) + 'px');
  }
  /* ---------- музика поля ---------- */
  // Файл вантажиться лише при першому вході. Гучність наростає й згасає плавно (на iPhone гучність керується тільки кнопками, там просто грає й стихає)
  var tune = null, VOL = .45, fadeId = 0, MUTE = 'field_mute_v1', mute = false;
  try { mute = localStorage.getItem(MUTE) === '1'; } catch (e) {}
  function music(on) {
    on = on && !mute && !document.hidden;
    if (!tune) { if (!on) return; tune = new Audio('music/field.mp3?v=1'); tune.loop = true; tune.volume = 0; }
    cancelAnimationFrame(fadeId);
    if (on && tune.paused) { var pr = tune.play(); if (pr && pr.catch) pr.catch(function () {}); }
    var from = tune.volume, to = on ? VOL : 0, t0 = performance.now(), ms = on ? 1600 : 800;
    (function step() { var k = Math.min(1, (performance.now() - t0) / ms); tune.volume = from + (to - from) * k; if (k < 1) fadeId = requestAnimationFrame(step); else if (!on) tune.pause(); })();
  }
  function soundLook() { B.sound.classList.toggle('is-off', mute); B.sound.setAttribute('aria-label', mute ? 'Увімкнути музику' : 'Вимкнути музику'); B.sound.title = mute ? 'Увімкнути музику' : 'Вимкнути музику'; }
  soundLook();
  B.sound.addEventListener('click', function () { mute = !mute; try { localStorage.setItem(MUTE, mute ? '1' : '0'); } catch (e) {} soundLook(); music(true); if (window.siteHaptics) window.siteHaptics.tick(8); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) { cancelAnimationFrame(fadeId); if (tune) { tune.pause(); tune.volume = 0; } } else if (isOpen) music(true); });
  addEventListener('pagehide', function () { if (tune) tune.pause(); });

  var isOpen = false, unlock = 0;
  function release() { who.style.height = ''; root.classList.remove('field-lock'); }
  function toggle(v) {
    if (v === isOpen) return; isOpen = v; layout(); music(v); if (window.siteHaptics) window.siteHaptics.pattern(v ? [6, 50, 9, 50, 14] : [12, 50, 6]);
    // Висота шапки на час поля фіксується, інакше плитки під нею стрибають; прогорнуту сторінку не гортаємо, а опускаємо шапку у вікно
    clearTimeout(unlock);
    if (v) {
      if (innerWidth >= 960 && !who.style.height) who.style.height = who.offsetHeight + 'px';
      root.style.setProperty('--field-lift', (innerWidth >= 960 ? scrollY : 0) + 'px'); root.classList.add('field-lock');
    } else unlock = setTimeout(release, 620);
    if (v) paint();
    var sb = innerWidth - root.clientWidth;          // смуга прокрутки зникає — сторінка не має від цього стрибати вбік
    document.body.style.paddingRight = v && sb > 0 ? parseFloat(getComputedStyle(document.body).paddingRight) + sb + 'px' : '';
    void el.offsetWidth; root.classList.toggle('field-open', v); open.setAttribute('aria-expanded', String(v));
    var wide = innerWidth >= 960; [].forEach.call(box.children, function (q) { if (!wide || q !== who) q.inert = v; });
    api.open(v); if (!v) pressed('storm', false);
    (v ? B.back : open).focus({ preventScroll: true });
  }
  function pressed(n, v) { B[n].setAttribute('aria-pressed', String(!!v)); }
  ['pointerenter', 'pointerdown', 'focus'].forEach(function (n) { open.addEventListener(n, function () { if (!isOpen) { layout(); paint(); } }); });      // краєвид малюємо заздалегідь, щоб виїзд не смикався
  open.addEventListener('click', function () { toggle(true); });
  B.back.addEventListener('click', function () { toggle(false); });
  B.storm.addEventListener('click', function () { pressed('storm', api.storm()); });
  // петарду дають у руки одразу при натисканні: можна тягнути просто з кнопки або натиснути й потім кинути
  B.bomb.addEventListener('pointerdown', function (e) { if (e.button) return; if (B.bomb.releasePointerCapture && B.bomb.hasPointerCapture && B.bomb.hasPointerCapture(e.pointerId)) B.bomb.releasePointerCapture(e.pointerId); api.bomb(e.clientX, e.clientY, e.pointerType); if (B.bomb.found) B.bomb.found(); });
  B.bomb.addEventListener('click', function (e) { if (!e.detail) { var q = B.bomb.getBoundingClientRect(); api.bomb(q.left + q.width / 2, q.bottom + 50, 'key'); } });
  B.sled.addEventListener('click', function () { api.sled(); });
  B.flat.addEventListener('click', function () { api.flat(); });
  addEventListener('keydown', function (e) { if (e.key === 'Escape' && isOpen && !root.classList.contains('egg-open')) toggle(false); });
  addEventListener('resize', function () { who.style.height = ''; layout(); if (isOpen) { paint(); [].forEach.call(box.children, function (q) { q.inert = innerWidth < 960 || q !== who; }); } });
  // поле не гортається, і жести в ньому не відкривають пасхалку внизу сторінки
  el.addEventListener('touchstart', function (e) { e.stopPropagation(); if (e.cancelable) e.preventDefault(); }, { passive: false });
  el.addEventListener('touchmove', function (e) { e.stopPropagation(); }, { passive: true });
  el.addEventListener('wheel', function (e) { e.stopPropagation(); e.preventDefault(); }, { passive: false });
  return { el: el, snow: snow, bar: bar, paint: function () { if (isOpen) paint(); } };
};
