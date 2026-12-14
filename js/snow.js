/* Сезонний сніг: показується лише до 31 січня 2027 (включно), потім сам вимикається.
   Легке 2D-полотно, без взаємодії; пауза у фоновій вкладці; вимкнено при prefers-reduced-motion. */
(function () {
  'use strict';
  if (Date.now() > new Date(2027, 0, 31, 23, 59, 59).getTime()) return;
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var cv = document.createElement('canvas');
  cv.id = 'snow-canvas'; cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:40';
  var ctx = cv.getContext('2d');
  if (!ctx) return;

  var W = 0, H = 0, dpr = 1, flakes = [], raf = 0, last = 0, color = '255,255,255', colorAt = 0;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var n = Math.max(40, Math.min(110, Math.round(W * H / 14000)));
    while (flakes.length < n) flakes.push(make(true));
    flakes.length = n;
  }
  function make(anywhere) {
    var z = Math.random(); // глибина: 0 — далеко, 1 — близько
    return {
      x: Math.random() * W, y: anywhere ? Math.random() * H : -10,
      r: 0.8 + z * 2.2, v: 18 + z * 42, s: Math.random() * 6.28,
      sw: 0.4 + Math.random() * 0.8, a: 0.35 + z * 0.5
    };
  }
  // На світлій темі сніжинки блакитно-сірі, на темних — білі
  function pickColor() {
    var bg = getComputedStyle(document.body).getPropertyValue('--bg').trim();
    var m = /^#([0-9a-f]{6})$/i.exec(bg), light = false;
    if (m) { var n = parseInt(m[1], 16); light = ((n >> 16) * .299 + ((n >> 8) & 255) * .587 + (n & 255) * .114) > 160; }
    color = light ? '110,140,185' : '255,255,255';
  }
  function frame(t) {
    raf = requestAnimationFrame(frame);
    var dt = Math.min((t - last) / 1000, 0.05); last = t;
    if (t - colorAt > 1000) { colorAt = t; pickColor(); }
    ctx.clearRect(0, 0, W, H);
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      f.y += f.v * dt;
      f.s += f.sw * dt;
      f.x += Math.sin(f.s) * 14 * dt;
      if (f.y > H + 10) { flakes[i] = f = make(false); }
      if (f.x < -10) f.x = W + 10; else if (f.x > W + 10) f.x = -10;
      ctx.fillStyle = 'rgba(' + color + ',' + f.a + ')';
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.2832); ctx.fill();
    }
  }
  function start() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  function stop() { cancelAnimationFrame(raf); raf = 0; }

  function init() {
    document.body.appendChild(cv);
    resize(); pickColor(); start();
    addEventListener('resize', resize);
    document.addEventListener('visibilitychange', function () { document.hidden ? stop() : start(); });
  }
  if (document.body) init(); else document.addEventListener('DOMContentLoaded', init);
})();
