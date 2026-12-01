// Фонове світіння у WebGL2 з дизерінгом у шейдері (світла й темна теми).
//
// Навіщо: CSS-градієнти малюються у 8 біт, і на плавних спадах видно сходинки. Тут усе (фон + три м'які плями)
// рахується у плаваючій комі, а перед записом у 8-бітний кадр до кожного пікселя додається крихітний шум
// (interleaved gradient noise, трикутний розподіл, ±1 рівень яскравості) — сходинок немає, а самого шуму не видно.
// Шум змінюється щокадру на частоті екрана, тому не виглядає як статичне зерно.
//
// Це надбудова: CSS-плями в .bg-glow лишаються запасним варіантом (немає WebGL2, програмний рендер, втрата
// контексту). Коли WebGL працює, на <html> стоїть клас gl-on, а CSS-плями приховані.
(() => {
  'use strict';
  const root = document.documentElement;
  const holder = document.querySelector('.bg-glow');
  if (!holder || /[?&]nogl\b/.test(location.search)) return;

  const forced = /[?&]forcegl\b/.test(location.search);   // для перевірок: дозволяє й програмний WebGL
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const DITHER = 1.2;                                     // амплітуда шуму, рівнів яскравості (0..255)
  let maxDpr = Infinity;                                  // рендеримо 1:1 до фізичних пікселів: так шум дизерінгу не згладжується; на слабких пристроях захист нижче знизить

  // ---------- форма й рух плям: ті самі, що були в CSS ----------
  // left/top — частка розміру вікна; drift — зсув (частки ширини/висоти) і масштаб за один напівцикл; pulse — дихання;
  // k/cap — паралакс при гортанні (швидкість відносно сторінки і межа зсуву в частках висоти екрана).
  const BLOBS = [
    { col: [113, 191, 188], left: -0.10, top: -0.04, T: 34, dx: 0.05,  dy: 0.04,  s0: 1.00, s1: 1.12, P: 13, d: -4,  k: 0.25, cap: 0.25 },
    { col: [33, 99, 131],   left: 1.10,  top: 0.48,  T: 42, dx: -0.05, dy: -0.03, s0: 1.06, s1: 1.00, P: 17, d: -11, k: 0.45, cap: 0.40 },
    { col: [113, 191, 188], left: -0.08, top: 1.04,  T: 38, dx: 0.04,  dy: -0.05, s0: 1.00, s1: 1.10, P: 21, d: -1,  k: 0.70, cap: 0.55 }
  ];

  const VS = `#version 300 es
  void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
  const FS = `#version 300 es
  precision highp float;
  uniform vec2 uRes;       // розмір буфера, фізичні пікселі
  uniform float uDpr;      // фізичних пікселів на CSS-піксель
  uniform vec3 uBg;        // колір фону 0..1
  uniform vec3 uCol[3];    // кольори плям
  uniform vec2 uCen[3];    // центри, CSS-пікселі (початок зліва вгорі)
  uniform float uRad[3];   // радіуси, CSS-пікселі
  uniform float uAmp[3];   // непрозорість у центрі з урахуванням дихання
  uniform float uDither;   // амплітуда шуму, рівні 0..255
  uniform float uFrame;    // лічильник кадрів для шуму
  out vec4 o;

  float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

  void main() {
    vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
    vec3 col = uBg;
    for (int i = 0; i < 3; i++) {
      float t = clamp(length(p - uCen[i]) / uRad[i], 0.0, 1.0);
      float a = uAmp[i] * (1.0 - t);                       // як radial-gradient(closest-side): лінійне спадання
      col = col * (1.0 - a) + uCol[i] * a;
    }
    vec2 q = gl_FragCoord.xy + uFrame * vec2(47.0, 17.0);
    float n = ign(q) + ign(q + 71.0 + uFrame * vec2(11.0, 59.0)) - 1.0;   // два шуми → трикутний розподіл [-1, 1]
    o = vec4(col + n * uDither / 255.0, 1.0);
  }`;

  // ---------- стан ----------
  let canvas = null, gl = null, prog = null, U = null;
  let ok = false;                      // WebGL готовий і показується
  let raf = 0, drawQueued = false;
  let cssW = 0, cssH = 0, dprBuf = 1;
  let scrollTarget = scrollY || 0, scrollCur = scrollTarget;
  let lastT = 0, lastDraw = 0, lastScrollT = -1e9, frameNo = 0;
  let prevTheme = null;
  const P = { bg: [15, 15, 15], amp: [0.5, 0.62, 0.3] };      // поточні параметри теми
  let tween = null;                                            // { from, to, t0 }
  const uCol = new Float32Array(9), uCen = new Float32Array(6), uRad = new Float32Array(3), uAmp = new Float32Array(3);

  const motion = () => !reduce.matches;
  const ease = (x) => 0.5 - 0.5 * Math.cos(Math.PI * x);       // ease-in-out
  const outQuart = (x) => 1 - Math.pow(1 - x, 4);              // = cubic-bezier(0.25, 1, 0.5, 1), як перехід фону в CSS

  // ---------- параметри теми беремо з CSS-змінних (одне джерело правди) ----------
  function hex(str) {
    const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec((str || '').trim());
    if (!m) return null;
    let h = m[1]; if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function readTheme() {
    const cs = getComputedStyle(root);
    const bg = hex(cs.getPropertyValue('--bg'));
    const a = ['--glow-a', '--glow-b', '--glow-c'].map((n) => parseFloat(cs.getPropertyValue(n)));
    if (!bg || a.some((v) => !isFinite(v))) return null;
    return { bg, amp: a };
  }
  function applyTheme() {
    const th = root.getAttribute('data-theme');
    if (th === 'aqua') { prevTheme = th; return; }           // в Aqua світіння вимкнене, параметри лишаємо як були
    const t = readTheme();
    if (t) {
      if (prevTheme === null || prevTheme === 'aqua' || !raf) { P.bg = t.bg; P.amp = t.amp; tween = null; }
      else tween = { from: { bg: P.bg.slice(), amp: P.amp.slice() }, to: t, t0: performance.now() };
    }
    prevTheme = th;
    requestDraw();
  }
  function stepTween(now) {
    if (!tween) return;
    const x = Math.min(1, (now - tween.t0) / 400), e = outQuart(x);
    for (let i = 0; i < 3; i++) P.bg[i] = tween.from.bg[i] + (tween.to.bg[i] - tween.from.bg[i]) * e;
    for (let i = 0; i < 3; i++) P.amp[i] = tween.from.amp[i] + (tween.to.amp[i] - tween.from.amp[i]) * e;
    if (x >= 1) tween = null;
  }

  // ---------- WebGL ----------
  function setup() {
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    U = {};
    ['uRes', 'uDpr', 'uBg', 'uCol', 'uCen', 'uRad', 'uAmp', 'uDither', 'uFrame'].forEach((n) => { U[n] = gl.getUniformLocation(prog, n); });
  }

  function init() {
    if (canvas) return ok;
    try {
      canvas = document.createElement('canvas');
      canvas.className = 'bg-glow-gl';
      canvas.setAttribute('aria-hidden', 'true');
      gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', preserveDrawingBuffer: false, failIfMajorPerformanceCaveat: !forced });
      if (!gl) throw new Error('no webgl2');
      setup();
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); ok = false; root.classList.remove('gl-on'); kick(); });
      canvas.addEventListener('webglcontextrestored', () => { try { setup(); ok = true; root.classList.add('gl-on'); resize(); kick(); } catch (err) { /* лишається CSS-варіант */ } });
      holder.appendChild(canvas);
      ok = true;
      root.classList.add('gl-on');
      resize();
      applyTheme();
      return true;
    } catch (e) {
      if (canvas) canvas.remove();
      canvas = gl = null; ok = false;
      root.classList.remove('gl-on');
      failed = true;
      return false;
    }
  }
  let failed = false;

  function resize() {
    if (!canvas) return;
    cssW = holder.clientWidth; cssH = holder.clientHeight;
    dprBuf = Math.min(window.devicePixelRatio || 1, maxDpr);
    const w = Math.max(1, Math.round(cssW * dprBuf)), h = Math.max(1, Math.round(cssH * dprBuf));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    if (gl && !gl.isContextLost()) gl.viewport(0, 0, w, h);
    requestDraw();
  }

  function draw(now) {
    if (!ok || !gl || gl.isContextLost() || !cssW) return;
    const t = motion() ? now / 1000 : 0;                           // без руху — фіксований кадр
    // На широкому екрані плями прив'язані до колонки контенту (460px по центру), а не до країв вікна:
    // так вони лежать під блоками, як на телефоні, а не розїжджаються по боках
    const Wv = Math.min(cssW, 460), x0 = cssW / 2, vmax = Math.max(Wv, cssH), H = window.innerHeight;
    for (let i = 0; i < 3; i++) {
      const b = BLOBS[i];
      const ph = (t % (2 * b.T)) / b.T, e = ease(ph <= 1 ? ph : 2 - ph);      // дрейф туди-назад
      const sc = b.s0 + (b.s1 - b.s0) * e;
      const c = b.cap * H, par = motion() ? -c * Math.tanh((scrollCur * b.k) / c) : 0;   // паралакс
      const pul = motion() ? 0.12 + 0.88 * (0.5 - 0.5 * Math.cos(2 * Math.PI * (t + b.d) / b.P)) : 0.56;   // дихання
      uCol.set([b.col[0] / 255, b.col[1] / 255, b.col[2] / 255], i * 3);
      uCen[i * 2] = x0 + (b.left - 0.5) * Wv + b.dx * Wv * e;
      uCen[i * 2 + 1] = b.top * cssH + b.dy * cssH * e + par;
      uRad[i] = 0.35 * vmax * sc;
      uAmp[i] = P.amp[i] * pul;
    }
    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    gl.uniform1f(U.uDpr, canvas.width / cssW);
    gl.uniform3f(U.uBg, P.bg[0] / 255, P.bg[1] / 255, P.bg[2] / 255);
    gl.uniform3fv(U.uCol, uCol); gl.uniform2fv(U.uCen, uCen); gl.uniform1fv(U.uRad, uRad); gl.uniform1fv(U.uAmp, uAmp);
    gl.uniform1f(U.uDither, DITHER);
    gl.uniform1f(U.uFrame, motion() ? (frameNo++ % 997) : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // ---------- захист від слабких пристроїв ----------
  // Якщо перші ~90 кадрів повільні (менше ~33 кадрів/с), спершу знижуємо роздільність до 1×, а якщо не допомогло —
  // повертаємося до CSS-плям (вони безкоштовні). Для перевірок (?forcegl) захист вимкнено.
  let guardSamples = [], guardSkip = 40, guardDone = forced;
  function guard(dt) {
    if (guardDone || !motion()) return;
    if (guardSkip > 0) { guardSkip--; return; }          // перші кадри після завантаження сторінки не рахуємо
    guardSamples.push(dt);
    if (guardSamples.length < 90) return;
    const s = guardSamples.slice().sort((a, b) => a - b), med = s[Math.floor(s.length * 0.8)];   // 80-й перцентиль: ловить і важкі кадри через один
    guardSamples = [];
    if (med <= 30) { guardDone = true; return; }
    // повільно: 1:1 → не більше 2× → 1× → CSS-плями (щаблі, що нічого не міняють для цього екрана, пропускаємо)
    const dpr = window.devicePixelRatio || 1;
    let next = maxDpr === Infinity ? 2 : maxDpr === 2 ? 1 : 0;
    while (next > 0 && next >= dpr) next = next === 2 ? 1 : 0;
    if (next > 0) { maxDpr = next; guardSkip = 20; resize(); }
    else { guardDone = true; fallback(); }
  }
  function fallback() {
    ok = false; failed = true;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    root.classList.remove('gl-on');
    if (canvas) { canvas.remove(); canvas = null; }
    gl = null;
    dispatchEvent(new Event('scroll'));                  // CSS-паралакс одразу підхоплює поточну позицію
  }

  // ---------- цикл: працює лише коли світіння видно ----------
  const wanted = () => ok && !document.hidden && !root.classList.contains('glow-off') && !root.classList.contains('egg-open');

  function frame(now) {
    raf = 0;
    if (!wanted()) return;
    const dt = lastT ? Math.min(now - lastT, 100) : 16.7; lastT = now;
    guard(dt);
    if (!ok) return;
    scrollCur += (scrollTarget - scrollCur) * (1 - Math.exp(-dt / 1000 * 9));   // швидкість не залежить від частоти кадрів
    stepTween(now);
    // У спокої (не гортаємо, немає переходу теми) малюємо ~30 разів на секунду: дрейф і дихання настільки повільні,
    // що різниці не видно, а відеокарта й батарея працюють вдвічі менше. Під час руху — на повній частоті екрана.
    const active = !!tween || !motion() || Math.abs(scrollTarget - scrollCur) > 0.3 || now - lastScrollT < 300;
    if (active || now - lastDraw >= 28) { lastDraw = now; draw(now); }
    if (motion() || tween) raf = requestAnimationFrame(frame);
  }
  function requestDraw() {                                          // разовий кадр (зміна розміру, теми, без руху)
    if (raf || !wanted()) return;
    raf = requestAnimationFrame(frame);
  }
  function kick() {
    if (!wanted()) { if (raf) { cancelAnimationFrame(raf); raf = 0; } lastT = 0; return; }
    if (!raf) raf = requestAnimationFrame(frame);
  }

  // ---------- старт і підписки ----------
  function ensure() {
    if (failed) return;
    if (!root.classList.contains('glow-off') && !canvas) init();
    kick();
  }
  addEventListener('scroll', () => { scrollTarget = scrollY || 0; lastScrollT = performance.now(); if (!motion()) requestDraw(); }, { passive: true });
  addEventListener('resize', resize);
  document.addEventListener('visibilitychange', kick);
  if (reduce.addEventListener) reduce.addEventListener('change', () => { kick(); requestDraw(); });
  if (window.ResizeObserver) new ResizeObserver(resize).observe(holder);
  new MutationObserver((muts) => {
    ensure();
    for (const m of muts) if (m.attributeName === 'data-theme') applyTheme();
    // Негайно малюємо кадр: інакше після Aqua (полотно щойно показали) на один кадр видно чорний буфер або старий колір
    if (canvas && wanted()) { try { draw(performance.now()); } catch (e) {} }
  }).observe(root, { attributes: true, attributeFilter: ['class', 'data-theme'] });

  ensure();
  if (ok) applyTheme();

  // тільки для перевірок і діагностики
  window.__glowGL = { quality: () => maxDpr, on: () => ok, running: () => !!raf, failed: () => failed, centers: () => Array.from(uCen), params: () => ({ bg: P.bg.slice(), amp: P.amp.slice() }), gl: () => gl, size: () => [canvas && canvas.width, canvas && canvas.height] };
})();
