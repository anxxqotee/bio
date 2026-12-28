// SongRate — halftone: живий растровий фон (WebGL), кольорові растрові обкладинки та акцент із обкладинки.
(() => {
  const root = document.documentElement;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const DEFAULT = [167, 139, 250];   // #a78bfa
  const DEFAULT2 = [244, 92, 182];   // друга фарба растру без альбому — рожева

  // ---------- акцент ----------
  let target = DEFAULT, target2 = DEFAULT2;
  function accent(rgb, rgb2) {
    target = rgb || DEFAULT;
    target2 = rgb2 || DEFAULT2;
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
  // кожен клік — своя хвиля; тримаємо останні WAVES, тож швидкі кліки не перезапускають попередні
  const WAVES = 16;
  const pulses = [];
  const waveData = new Float32Array(WAVES * 4);
  const col = DEFAULT.map((v) => v / 255), col2 = DEFAULT2.map((v) => v / 255);
  // басові хвилі: прямокутні, від країв панелі, в якій грає музика
  const RINGS = 8;
  const rings = [];
  const ringData = new Float32Array(RINGS * 2);
  let box = [0, 0, 0, 0], boxR = 24;   // центр, пів-розміри та заокруглення панелі, CSS px
  let U = null, dpr = 1;

  if (gl) {
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }'));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, `
      #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
      #else
      precision mediump float;
      #endif
      uniform vec2 res, mouse, ring[8]; uniform vec3 col, col2; uniform vec4 wave[16], box; uniform float t, cell, beat, round; uniform int rings, taps;   // скільки хвиль зараз живих

      // повільний «рідкий» шум: крапки набухають і перетікають, як жива тканина
      float field(vec2 p) {
        p += vec2(t * .16, t * .09);   // загальна течія, щоб рух було видно
        p += .55 * vec2(sin(p.y * 1.7 + t * .31), cos(p.x * 1.3 - t * .27));
        p += .35 * vec2(cos(p.y * 2.9 - t * .43), sin(p.x * 2.3 + t * .37));
        return .5 + .5 * sin(p.x * 1.9 + t * .22) * sin(p.y * 1.6 - t * .18);
      }

      // хвилі в точці: x — прямокутні басові, y — круглі від кліків
      vec2 waves(vec2 p) {
        // відстань до заокругленого прямокутника: хвиля повторює форму блока
        vec2 e = abs(p - box.xy) - box.zw + round;
        float d = length(max(e, 0.)) + min(max(e.x, e.y), 0.) - round;
        float bass = beat * .14 * exp(-max(d, 0.) / (cell * 1.6));
        for (int i = 0; i < 8; i++) {
          if (i >= rings) break;
          float k = ring[i].x;
          float x = d - (1. - (1. - k) * (1. - k)) * cell * 9.;
          bass += ring[i].y * exp(-x * x / (cell * cell * (.9 + 1.8 * k))) * (1. - k);
        }
        float tap = 0.;
        for (int i = 0; i < 16; i++) {
          if (i >= taps) break;
          float x = length(p - wave[i].xy) - wave[i].z * cell * 45.;
          tap += wave[i].w * exp(-x * x / (cell * cell * 7.)) * sqrt(max(0., 1. - wave[i].z));
        }
        return vec2(bass * step(-cell, d), tap);
      }

      void main() {
        vec2 px = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
        // растр повернуто на 15°, як у друці
        mat2 R = mat2(.966, .259, -.259, .966);
        vec2 q = R * px / cell;
        vec2 id = floor(q);
        vec2 cpx = (id + .5) * R * cell;
        // у кожної крапки свій характер: фаза, швидкість і напрямок
        float h = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453);
        float h2 = fract(h * 91.73);
        float phase = h * 6.2832 + t * (1.6 + 2.2 * h2);
        vec2 w = waves(cpx);
        float v = field(cpx / (cell * 24.));
        float r = smoothstep(.34, 1., v) * .44;
        r *= 1. + .3 * sin(phase);                                   // дихає
        r += .09 * smoothstep(.86, 1., sin(phase * .37 + h2 * 40.)); // зрідка спалахує
        r += .34 * exp(-dot(cpx - mouse, cpx - mouse) / (cell * cell * 45.));
        r = min(r * (1. + beat * .12) + w.x + w.y, .5);   // до пів клітинки — крапка лишається круглою
        // малі крапки кружляють у своїй клітинці; великим нема куди, тож їх не обрізає
        vec2 off = vec2(cos(phase * .8), sin(phase * .8)) * clamp(.5 - r, 0., .24);
        float a = (1. - smoothstep(r - .06, r + .02, length(q - id - .5 - off))) * smoothstep(.02, .09, r);
        vec3 tint = mix(col, col2, smoothstep(.2, .8, field(cpx / (cell * 40.) + 3.)));
        float lit = .46 + .14 * sin(phase * 1.3) + .4 * min(1., w.x * 1.5 + w.y);
        gl_FragColor = vec4(tint * a * lit, 1.);
      }`));
    gl.linkProgram(prog);
    if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const p = gl.getAttribLocation(prog, 'p');
      gl.enableVertexAttribArray(p);
      gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
      U = Object.fromEntries(['res', 'mouse', 'col', 'col2', 'wave[0]', 'ring[0]', 'box', 't', 'cell', 'beat', 'round', 'rings', 'taps'].map((n) => [n, gl.getUniformLocation(prog, n)]));
    }
  }

  function frame(now) {
    if (!U) return;
    mouse.x += (mouse.tx - mouse.x) * 0.18; mouse.y += (mouse.ty - mouse.y) * 0.18;
    for (let i = 0; i < 3; i++) col[i] = still.matches ? target[i] / 255 : col[i] + (target[i] / 255 - col[i]) * 0.07;
    for (let i = 0; i < 3; i++) col2[i] = still.matches ? target2[i] / 255 : col2[i] + (target2[i] / 255 - col2[i]) * 0.07;
    gl.uniform2f(U.res, cv.width, cv.height);
    gl.uniform2f(U.mouse, mouse.x * dpr, mouse.y * dpr);
    gl.uniform3f(U.col, col[0], col[1], col[2]);
    gl.uniform3f(U.col2, col2[0], col2[1], col2[2]);
    // у шейдер ідуть лише живі хвилі — поки тихо, він нічого зайвого не рахує
    let taps = 0, live = 0;
    for (const w of pulses) {
      const k = (now - w.t) / 1400;
      if (k < 1) waveData.set([w.x * dpr, w.y * dpr, k, w.amp], taps++ * 4);
    }
    for (const w of rings) {
      const k = (now - w.t) / 800;
      if (k < 1) ringData.set([k, w.amp], live++ * 2);
    }
    gl.uniform4fv(U['wave[0]'], waveData);
    gl.uniform2fv(U['ring[0]'], ringData);
    gl.uniform1i(U.taps, taps);
    gl.uniform1i(U.rings, live);
    gl.uniform1f(U.beat, kick);
    gl.uniform4f(U.box, box[0] * dpr, box[1] * dpr, box[2] * dpr, box[3] * dpr);
    gl.uniform1f(U.round, boxR * dpr);
    gl.uniform1f(U.t, (now / 1000 * 1.7) % 6283.2);
    gl.uniform1f(U.cell, 13 * dpr);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function size() {
    dpr = Math.min(devicePixelRatio || 1, 1.5);
    cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr);
    if (gl) gl.viewport(0, 0, cv.width, cv.height);
    frame(performance.now());
  }
  let last = 0;

  // ---------- у такт музиці ----------
  // Сам звук не чіпаємо (без WebAudio-маршруту, щоб на телефоні грало як раніше):
  // уривок окремо розбираємо на удари басу і звіряємося з currentTime плеєра.
  let player = null, lastT = 0, kick = 0;
  const analysed = new Map();   // адреса → удари | null, поки рахується чи не вийшло
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    player = this;
    const url = this.src;
    if (url && !url.startsWith('data:') && !analysed.has(url)) {
      analysed.set(url, null);
      analyse(url).then((d) => analysed.set(url, d)).catch(() => {});   // не вийшло — хвиль просто не буде
    }
    return play.apply(this, arguments);
  };

  async function analyse(url) {
    const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const raw = await (await fetch(url)).arrayBuffer();
    const audio = await new Promise((ok, bad) => new Ctx(1, 1, 44100).decodeAudioData(raw, ok, bad));
    const off = new Ctx(1, audio.length, audio.sampleRate);
    const src = off.createBufferSource(), low = off.createBiquadFilter(), low2 = off.createBiquadFilter();
    src.buffer = audio;
    for (const f of [low, low2]) { f.type = 'lowpass'; f.frequency.value = 90; }   // два фільтри поспіль — лишається суббас
    src.connect(low); low.connect(low2); low2.connect(off.destination); src.start();
    const data = (await off.startRendering()).getChannelData(0);
    const HOP = 0.02, step = Math.round(audio.sampleRate * HOP);
    const env = Array.from({ length: Math.floor(data.length / step) }, (_, i) => {
      let sum = 0;
      for (let k = i * step; k < (i + 1) * step; k++) sum += data[k] * data[k];
      return Math.sqrt(sum / step);
    });
    // удар — різке зростання басу, помітно більше за звичне для цього місця
    const flux = env.map((v, i) => Math.max(0, v - (env[i - 2] ?? v)));
    const top = Math.max(...flux) || 1;
    const beats = [];
    flux.forEach((f, i) => {
      const near = flux.slice(Math.max(0, i - 40), i + 40);
      const mean = near.reduce((a, b) => a + b, 0) / near.length;
      if (f < mean * 2 + top * 0.08) return;
      if (f < Math.max(...flux.slice(Math.max(0, i - 3), i + 4))) return;
      if (beats.length && i * HOP - beats[beats.length - 1].t < 0.24) return;
      beats.push({ t: i * HOP, power: Math.min(1, f / (top * 0.6)) });
    });
    return beats;
  }

  function wave(x, y, amp) {
    pulses.push({ x, y, amp, t: performance.now() });
    if (pulses.length > WAVES) pulses.shift();
  }

  // панель, від якої розходиться бас
  const PANELS = ['.roulette-card', '#view-rating .rating-layout-card', '#view-battle .wide-page-card', '#view-quiz .wide-page-card'];
  let panel = null;
  function follow() {
    kick *= 0.86;
    const playing = player && !player.paused;
    const el = playing ? PANELS.map((s) => document.querySelector(s)).find((e) => e && e.getClientRects().length) || null : null;
    if (el !== panel) {
      if (panel) panel.style.boxShadow = panel.style.borderColor = '';
      panel = el;
    }
    if (el) {
      const r = el.getBoundingClientRect();
      box = [r.left + r.width / 2, r.top + r.height / 2, r.width / 2, r.height / 2];
      boxR = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
    } else if (playing) { box = [innerWidth / 2, innerHeight / 2, innerWidth * 0.32, innerHeight * 0.22]; boxR = 38; }
    // рамка панелі спалахує разом з ударом (на телефоні її видно краще за фон)
    if (panel) {
      const k = kick > 0.04 ? kick : 0;
      panel.style.boxShadow = k ? `0 0 0 ${(k * 2).toFixed(1)}px var(--ac), 0 0 ${Math.round(k * 18)}px var(--ac)` : '';
      panel.style.borderColor = k ? 'var(--ac)' : '';
    }
    if (!playing) return;
    const now = player.currentTime, beats = analysed.get(player.src);
    // після перемотки чи паузи пропущене не надолужуємо
    const from = now < lastT || now - lastT > 0.5 ? now : lastT;
    lastT = now;
    for (const b of beats || []) {
      if (b.t <= from || b.t > now) continue;
      kick = Math.max(kick, b.power);
      rings.push({ amp: 0.14 + b.power * 0.24, t: performance.now() });
      if (rings.length > RINGS) rings.shift();
    }
  }
  function loop(now) {
    if (now - last > 22) { last = now; follow(); frame(now); }
    if (!still.matches) requestAnimationFrame(loop);
  }
  addEventListener('resize', size);
  addEventListener('pointermove', (e) => { mouse.tx = e.clientX; mouse.ty = e.clientY; }, { passive: true });
  addEventListener('pointerdown', (e) => {
    mouse.tx = e.clientX; mouse.ty = e.clientY;
    wave(e.clientX, e.clientY, 0.55);
  }, { passive: true });

  // ---------- звук кліку по фону ----------
  // Синтезуємо на місці, без файлів. Тиша — м'який «плюх» у випадковій ноті, під музику — басовий удар.
  const NOTES = [392, 440, 523.25, 587.33, 659.25];
  let ac = null;
  function tone(type, from, to, glide, level, len) {
    const at = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(to, at + glide);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(level, at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(g); g.connect(ac.destination);
    o.start(at); o.stop(at + len + 0.02);
  }
  function click(bass) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    ac = ac || new Ctx();
    if (ac.state === 'suspended') ac.resume();
    if (bass) {
      tone('sine', 120, 42, 0.22, 0.5, 0.55);       // суббас
      tone('triangle', 240, 84, 0.16, 0.14, 0.28);  // призвук, щоб удар чули й динаміки телефона
    } else {
      const f = NOTES[Math.floor(Math.random() * NOTES.length)];
      tone('sine', f * 1.9, f, 0.07, 0.12, 0.26);
      tone('sine', f * 3, f * 2, 0.05, 0.035, 0.12);
    }
  }
  // лише порожнє тло: кнопки, повзунки, картки й шапка мовчать. Подія click не спрацьовує під час гортання.
  const SOLID = 'button, a, input, textarea, select, label, img, header, .frosted, .bottom-nav, .modal-backdrop, .roulette-overlay, .search-box, .ht-range, [role="button"]';
  addEventListener('click', (e) => {
    if (!e.isTrusted || e.target.closest(SOLID)) return;
    click(!!(player && !player.paused && !player.muted));
  }, true);
  size();
  requestAnimationFrame(loop);

  // ---------- режими оцінювання: без гортання, усе на одному екрані ----------
  // Спершу CSS стискає обкладинки під висоту екрана; якщо все одно не влазить — зменшуємо картку цілком.
  const PLAY = ['view-rating', 'view-battle', 'view-quiz'].map((id) => document.getElementById(id)).filter(Boolean);
  let fitted = null, queued = false;
  function fit() {
    queued = false;
    const view = PLAY.find((v) => !v.classList.contains('hidden'));
    const card = view ? view.firstElementChild : null;
    if (root.classList.contains('sr-play') !== !!view) {
      root.classList.toggle('sr-play', !!view);
      if (view) scrollTo(0, 0);
    }
    if (fitted && fitted !== card) fitted.style.zoom = '';
    fitted = card;
    if (!card) return;
    card.style.zoom = '';
    const area = view.parentElement, pad = getComputedStyle(area);
    const free = area.clientHeight - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom);
    const need = card.getBoundingClientRect().height;
    if (need > free) card.style.zoom = Math.max(0.55, free / need).toFixed(3);
  }
  const refit = () => { if (!queued) { queued = true; requestAnimationFrame(fit); } };
  const sizes = new ResizeObserver(refit);
  for (const view of PLAY) {
    new MutationObserver(refit).observe(view, { attributes: true, attributeFilter: ['class'] });
    if (view.firstElementChild) sizes.observe(view.firstElementChild);
  }
  addEventListener('resize', refit);
  refit();

  // ---------- обкладинки ----------
  const COVERS = '.card-thumb, #album-page-cover, #rating-cover-img, #summary-album-cover, .battle-cover img:not(.ht-full)';
  const cache = new Map();   // адреса оригіналу → Promise<{ dots, rgb } | null>
  const info = new WeakMap();   // <img> → { src, dots, rgb }

  // дві характерні фарби самої обкладинки, підтягнуті так, щоб читались на чорному.
  // Вага — насиченість (не в квадраті), тож велика площа перемагає дрібну яскраву деталь.
  function palette(px) {
    const bins = Array.from({ length: 24 }, () => [0, 0, 0, 0]);
    for (let i = 0; i < px.length; i += 16) {
      const r = px[i], g = px[i + 1], b = px[i + 2];
      const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
      if (d < 24 || max < 40 || d / max < 0.18) continue;
      const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      const bin = bins[Math.floor(h * 4) % 24];
      bin[0] += r * d; bin[1] += g * d; bin[2] += b * d; bin[3] += d;
    }
    const lift = (bin) => {
      const v = [0, 1, 2].map((i) => bin[i] / bin[3]);
      const max = Math.max(...v), min = Math.min(...v);
      return v.map((x) => Math.round(105 + ((x - min) / (max - min || 1)) * 145));
    };
    const order = bins.map((bin, i) => [bin, i]).filter(([bin]) => bin[3]).sort((a, b) => b[0][3] - a[0][3]);
    if (!order.length) return [[225, 225, 225], [150, 150, 150]];   // чорно-біла обкладинка
    const [first, at] = order[0];
    const next = order.find(([bin, i]) => Math.min(Math.abs(i - at), 24 - Math.abs(i - at)) >= 3 && bin[3] > first[3] * 0.12);
    const main = lift(first);
    return [main, next ? lift(next[0]) : main.map((v) => Math.round(v * 0.6))];
  }
  const pick = (px) => palette(px)[0];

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
          const [rgb, rgb2] = palette(px);
          out.toBlob((b) => resolve(b ? { dots: URL.createObjectURL(b), rgb, rgb2 } : null));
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
    if (el.id === 'rating-cover-img') info.set(el, { src, rgb: made.rgb, rgb2: made.rgb2 });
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
    if (hovered) { const h = info.get(coverIn(hovered)); return accent(h?.rgb, h?.rgb2); }
    const el = visible('#rating-cover-img') || visible('#summary-album-cover') || visible('#album-page-cover') || visible('#view-battle .battle-cover img:not(.ht-full)');
    const d = el && !blind(el) ? info.get(el) : null;
    accent(d?.rgb, d?.rgb2);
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

  // ---------- повзунки: один вигляд на весь сайт — крапки, що ростуть, і біла ручка ----------
  function ramp(host, n) {
    const dots = Array.from({ length: n }, (_, k) => {
      const d = document.createElement('i');
      d.className = 'ht-step';
      d.style.left = `${(k / (n - 1)) * 100}%`;
      d.style.setProperty('--s', `${5 + (k / (n - 1)) * 9}px`);
      host.appendChild(d);
      return d;
    });
    return (pct) => dots.forEach((d, k) => d.classList.toggle('is-on', pct > 0 && (k / (n - 1)) * 100 <= pct + 0.1));
  }
  // власні повзунки app.js: читаємо ширину прихованої заливки
  for (const [trackId, fillId, n] of [['liquid-slider-track', 'liquid-slider-fill', 21], ['liquid-vol-track', 'liquid-vol-fill', 11]]) {
    const track = document.getElementById(trackId), fill = document.getElementById(fillId);
    if (!track || !fill) continue;
    const set = ramp(track, n);
    const update = () => set(parseFloat(fill.style.width) || 0);
    new MutationObserver(update).observe(fill, { attributes: true, attributeFilter: ['style'] });
    update();
  }
  // звичайні input[type=range] (гучність у режимах, масштаб аватарки): крапки під прозорим повзунком
  const ranges = new Map();
  function dress(input) {
    if (ranges.has(input)) return;
    const box = document.createElement('span');
    box.className = `ht-range ${input.className}-box`;
    input.before(box);
    const set = ramp(box, 11);
    box.appendChild(input);
    const update = () => set(((input.value - input.min) / (input.max - input.min || 1)) * 100);
    ranges.set(input, update);
    input.addEventListener('input', update);
    update();
  }
  const RANGE = 'input[type="range"]';
  document.querySelectorAll(RANGE).forEach(dress);
  new MutationObserver((list) => list.forEach((m) => m.addedNodes.forEach((n) => {
    if (n.nodeType !== 1) return;
    if (n.matches(RANGE)) dress(n);
    n.querySelectorAll(RANGE).forEach(dress);
  }))).observe(document.body, { subtree: true, childList: true });
  // значення можуть міняти й кодом (кнопка «без звуку», скидання аватарки)
  addEventListener('click', () => setTimeout(() => ranges.forEach((update) => update()), 50));
})();
