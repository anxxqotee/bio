// SongRate — halftone: живий растровий фон (WebGL), кольорові растрові обкладинки та акцент із обкладинки.
(() => {
  const root = document.documentElement;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const DEFAULT = [167, 139, 250];   // #a78bfa

  // ---------- акцент ----------
  let target = DEFAULT;
  function accent(rgb) {
    target = rgb || DEFAULT;
    root.style.setProperty('--ac', `rgb(${target.join(' ')})`);
    if (still.matches) frame(performance.now());
  }

  // ---------- живий растр на фоні ----------
  const cv = document.createElement('canvas');
  cv.id = 'ht-bg';
  cv.setAttribute('aria-hidden', 'true');
  document.body.prepend(cv);
  const gl = cv.getContext('webgl', { antialias: false, powerPreference: 'low-power' });
  const mouse = { x: -9999, y: -9999, tx: -9999, ty: -9999 };
  const pulse = { x: 0, y: 0, t: -1e9 };
  const col = DEFAULT.map((v) => v / 255);
  let U = null, dpr = 1;

  if (gl) {
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }'));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, `
      precision mediump float;
      uniform vec2 res, mouse; uniform vec3 col, wave; uniform float t, cell;
      // повільний «рідкий» шум: крапки набухають і перетікають, як жива тканина
      float field(vec2 p) {
        p += vec2(t * .16, t * .09);   // загальна течія, щоб рух було видно
        p += .55 * vec2(sin(p.y * 1.7 + t * .31), cos(p.x * 1.3 - t * .27));
        p += .35 * vec2(cos(p.y * 2.9 - t * .43), sin(p.x * 2.3 + t * .37));
        return .5 + .5 * sin(p.x * 1.9 + t * .22) * sin(p.y * 1.6 - t * .18);
      }
      void main() {
        vec2 px = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
        // растр повернуто на 15°, як у друці
        mat2 R = mat2(.966, .259, -.259, .966);
        vec2 q = R * px / cell;
        vec2 c = floor(q) + .5;
        vec2 cpx = c * R * cell;
        float v = field(cpx / (cell * 24.));
        float r = smoothstep(.42, 1., v) * .62;
        r += .34 * exp(-dot(cpx - mouse, cpx - mouse) / (cell * cell * 45.));
        float d = length(cpx - wave.xy) - wave.z * cell * 45.;
        r += .3 * exp(-d * d / (cell * cell * 6.)) * max(0., 1. - wave.z);
        float a = (1. - smoothstep(r - .08, r + .02, length(q - c))) * step(.04, r);
        vec3 tint = mix(col, col.brg, smoothstep(.2, .9, field(cpx / (cell * 40.) + 3.)) * .6);
        gl_FragColor = vec4(tint * a * .46, 1.);
      }`));
    gl.linkProgram(prog);
    if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const p = gl.getAttribLocation(prog, 'p');
      gl.enableVertexAttribArray(p);
      gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
      U = Object.fromEntries(['res', 'mouse', 'col', 'wave', 't', 'cell'].map((n) => [n, gl.getUniformLocation(prog, n)]));
    }
  }

  function frame(now) {
    if (!U) return;
    mouse.x += (mouse.tx - mouse.x) * 0.18; mouse.y += (mouse.ty - mouse.y) * 0.18;
    for (let i = 0; i < 3; i++) col[i] = still.matches ? target[i] / 255 : col[i] + (target[i] / 255 - col[i]) * 0.07;
    gl.uniform2f(U.res, cv.width, cv.height);
    gl.uniform2f(U.mouse, mouse.x * dpr, mouse.y * dpr);
    gl.uniform3f(U.col, col[0], col[1], col[2]);
    gl.uniform3f(U.wave, pulse.x * dpr, pulse.y * dpr, Math.min(1, (now - pulse.t) / 1400));
    gl.uniform1f(U.t, now / 1000 * 2.4);
    gl.uniform1f(U.cell, 14 * dpr);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function size() {
    dpr = Math.min(devicePixelRatio || 1, 1.5);
    cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr);
    if (gl) gl.viewport(0, 0, cv.width, cv.height);
    frame(performance.now());
  }
  let last = 0;
  function loop(now) {
    if (now - last > 30) { last = now; frame(now); }
    if (!still.matches) requestAnimationFrame(loop);
  }
  addEventListener('resize', size);
  addEventListener('pointermove', (e) => { mouse.tx = e.clientX; mouse.ty = e.clientY; }, { passive: true });
  addEventListener('pointerdown', (e) => { pulse.x = mouse.tx = e.clientX; pulse.y = mouse.ty = e.clientY; pulse.t = performance.now(); }, { passive: true });
  size();
  requestAnimationFrame(loop);

  // ---------- обкладинки ----------
  const COVERS = '.card-thumb, #album-page-cover, #rating-cover-img, #summary-album-cover, .battle-cover img:not(.ht-full)';
  const cache = new Map();   // адреса оригіналу → Promise<{ dots, rgb } | null>
  const info = new WeakMap();   // <img> → { src, dots, rgb }

  // найяскравіший «характерний» колір обкладинки, підтягнутий так, щоб читався на чорному
  function pick(px) {
    const bins = Array.from({ length: 24 }, () => [0, 0, 0, 0]);
    for (let i = 0; i < px.length; i += 16) {
      const r = px[i], g = px[i + 1], b = px[i + 2];
      const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
      if (d < 40 || max < 60) continue;
      let h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      const bin = bins[Math.floor(h * 4) % 24], w = d * d;
      bin[0] += r * w; bin[1] += g * w; bin[2] += b * w; bin[3] += w;
    }
    const best = bins.reduce((a, b) => (b[3] > a[3] ? b : a));
    if (!best[3]) return [225, 225, 225];   // чорно-біла обкладинка
    const c = [best[0] / best[3], best[1] / best[3], best[2] / best[3]];
    const max = Math.max(...c), min = Math.min(...c);
    // лишаємо відтінок, а яскравість і насиченість зводимо до спільних меж
    return c.map((v) => Math.round(105 + ((v - min) / (max - min || 1)) * 145));
  }

  // друкує квадратний растр n×n з картинки; повертає пікселі вибірки (для підбору акценту)
  function paint(o, img, x0, y0, size, n) {
    const small = document.createElement('canvas');
    small.width = small.height = n;
    const sc = small.getContext('2d', { willReadFrequently: true });
    const side = Math.min(img.width, img.height);
    sc.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, n, n);
    const px = sc.getImageData(0, 0, n, n).data;
    const cell = size / n;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const i = (y * n + x) * 4;
        const r = px[i], g = px[i + 1], b = px[i + 2];
        const max = Math.max(r, g, b, 1);
        // колір крапки — чистий колір пікселя, яскравість передає її розмір
        const k = Math.min(255 / max, 2.2);
        const rad = Math.sqrt(max / 255) * cell * 0.62;
        if (rad < cell * 0.09) continue;
        o.fillStyle = `rgb(${r * k | 0},${g * k | 0},${b * k | 0})`;
        o.beginPath(); o.arc(x0 + x * cell + cell / 2, y0 + y * cell + cell / 2, rad, 0, 6.2832); o.fill();
      }
    }
    return px;
  }
  window.SRHalftone = { paint, pick };

  function render(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onerror = () => resolve(null);
      img.onload = () => {
        try {
          const out = document.createElement('canvas');
          out.width = out.height = 560;
          const o = out.getContext('2d');
          o.fillStyle = '#000'; o.fillRect(0, 0, 560, 560);
          const px = paint(o, img, 0, 0, 560, 80);
          const rgb = pick(px);
          out.toBlob((b) => resolve(b ? { dots: URL.createObjectURL(b), rgb } : null));
        } catch (e) { resolve(null); }   // сервер без CORS — лишається звичайне фото
      };
      img.src = src;
    });
  }

  async function screen(el) {
    const src = el.getAttribute('src');
    if (!src || src.startsWith('blob:') || src.endsWith('.svg')) return;
    drop(el);
    info.delete(el);
    if (!cache.has(src)) cache.set(src, render(src));
    const made = await cache.get(src);
    if (!made || el.getAttribute('src') !== src) return;   // поки малювали, обкладинку могли змінити
    // на екрані оцінювання обкладинка лишається звичайним фото: беремо з неї тільки акцент
    if (el.id === 'rating-cover-img') info.set(el, { src, rgb: made.rgb });
    else {
      info.set(el, { src, ...made });
      el.src = made.dots;
    }
    pageAccent();
  }

  // повнокольорове фото поверх растру: крапки маски ростуть, доки не зіллються
  const overlays = new WeakMap();
  const blind = (el) => el.closest('.sr-blind-active #view-rating, .sr-blind-on .battle-card, .sr-reveal-pending');
  function drop(el) { overlays.get(el)?.remove(); overlays.delete(el); }
  function reveal(el, on) {
    const d = info.get(el);
    if (!d?.dots || blind(el)) return;
    let o = overlays.get(el);
    if (on) {
      if (!o) {
        o = new Image();
        o.className = 'ht-full'; o.alt = ''; o.src = d.src;
        if (getComputedStyle(el.parentNode).position === 'static') el.parentNode.style.position = 'relative';
        el.after(o);
        overlays.set(el, o);
      }
      Object.assign(o.style, { left: `${el.offsetLeft}px`, top: `${el.offsetTop}px`, width: `${el.offsetWidth}px`, height: `${el.offsetHeight}px` });
      o.getBoundingClientRect();   // щоб перехід стартував із нуля
      o.classList.add('is-on');
    } else if (o) {
      o.classList.remove('is-on');
      setTimeout(() => { if (!o.classList.contains('is-on') && overlays.get(el) === o) drop(el); }, 600);
    }
  }

  const BOX = '.music-card, .cover-image-inner, .battle-card, #album-page-cover, #summary-album-cover';
  const coverIn = (box) => box && (box.matches('img') ? box : box.querySelector('img:not(.ht-full)'));
  const visible = (sel) => { const el = document.querySelector(sel); return el && el.offsetParent ? el : null; };
  let hovered = null;
  // без наведення колір задає обкладинка відкритого екрана
  function pageAccent() {
    if (hovered) return accent(info.get(coverIn(hovered))?.rgb);
    const el = visible('#rating-cover-img') || visible('#summary-album-cover') || visible('#album-page-cover');
    accent(el && !blind(el) ? info.get(el)?.rgb : null);
  }
  function hover(box) {
    if (box === hovered) return;
    if (hovered) reveal(coverIn(hovered), false);
    hovered = box;
    const el = coverIn(box);
    if (el) reveal(el, true);
    pageAccent();
  }
  addEventListener('pointerover', (e) => hover(e.target.closest?.(BOX) || null));
  document.documentElement.addEventListener('pointerleave', () => hover(null));

  // на телефоні наведення немає: фарбуємо за карткою, що зараз посередині екрана
  if (matchMedia('(hover: none)').matches) {
    let wait = 0;
    addEventListener('scroll', () => {
      if (wait) return;
      wait = setTimeout(() => {
        wait = 0;
        const card = document.elementFromPoint(innerWidth * 0.25, innerHeight * 0.5)?.closest('.music-card');
        if (card) hover(card);
      }, 180);
    }, { passive: true });
  }

  const scan = (node) => {
    if (node.nodeType !== 1) return;
    if (node.matches(COVERS)) screen(node);
    node.querySelectorAll(COVERS).forEach(screen);
  };
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'childList') m.addedNodes.forEach(scan);
      else if (m.attributeName === 'src') { if (m.target.matches(COVERS)) screen(m.target); }
      else {
        const t = m.target;
        if (t.classList.contains('view')) { hover(null); pageAccent(); }
        // при повторному відкритті екрана чи вікна анімація появи має зіграти знову
        if (t.classList.contains('hidden')) {
          if (t.classList.contains('ht-done')) t.classList.remove('ht-done');   // інакше спостерігач ганяв би сам себе
          t.querySelectorAll('.ht-done').forEach((el) => el.classList.remove('ht-done'));
        }
      }
    }
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['src', 'class'] });
  scan(document.body);

  // після появи знімаємо маску, щоб не обрізала тіні
  addEventListener('animationend', (e) => { if (e.animationName === 'htIn') e.target.classList.add('ht-done'); });

  // ---------- завантаження: растрові «лампочки» набухають хвилею від центру ----------
  function bulbs(host) {
    if (host.querySelector('.ht-bulbs')) return;
    const box = document.createElement('span');
    box.className = 'ht-bulbs';
    box.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 25; i++) {
      const b = document.createElement('i');
      b.style.animationDelay = `${(Math.hypot((i % 5) - 2, Math.floor(i / 5) - 2) * 0.16 - 1.2).toFixed(2)}s`;
      box.appendChild(b);
    }
    host.prepend(box);
  }
  const LOADING = '.liquid-spinner, .sc-loading';
  const addBulbs = (n) => { if (n.nodeType !== 1) return; if (n.matches(LOADING)) bulbs(n); n.querySelectorAll(LOADING).forEach(bulbs); };
  addBulbs(document.body);
  new MutationObserver((list) => list.forEach((m) => m.addedNodes.forEach(addBulbs))).observe(document.body, { subtree: true, childList: true });

  // ---------- повзунок оцінки: 21 крапка (крок 0.5), що росте разом з балом ----------
  const track = document.getElementById('liquid-slider-track');
  const fill = document.getElementById('liquid-slider-fill');
  const core = document.querySelector('.liquid-thumb-core');
  if (track && fill && core) {
    const dots = Array.from({ length: 21 }, (_, k) => {
      const d = document.createElement('i');
      d.className = 'ht-step';
      d.style.left = `${k * 5}%`;
      d.style.setProperty('--s', `${5 + k * 0.5}px`);
      track.prepend(d);
      return d;
    });
    const paintSteps = () => {
      const v = parseFloat(fill.style.width) || 0;
      dots.forEach((d, k) => d.classList.toggle('is-on', v > 0 && k * 5 <= v + 0.1));
      track.style.setProperty('--sc', core.style.borderColor || '#fff');
    };
    const watch = new MutationObserver(paintSteps);
    watch.observe(fill, { attributes: true, attributeFilter: ['style'] });
    watch.observe(core, { attributes: true, attributeFilter: ['style'] });
    paintSteps();
  }
})();
