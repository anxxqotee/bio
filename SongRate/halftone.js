// SongRate — halftone: живий растровий фон і растрові обкладинки (наведення / дотик повертає колір).
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  // ---------- фон ----------
  const cv = document.createElement('canvas');
  cv.id = 'ht-bg';
  cv.setAttribute('aria-hidden', 'true');
  document.body.prepend(cv);
  const ctx = cv.getContext('2d');
  const STEP = 14;
  let last = 0;
  function paint(t) {
    const w = cv.width, h = cv.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#3a3a3a';
    ctx.beginPath();
    for (let y = STEP / 2; y < h; y += STEP) {
      for (let x = STEP / 2; x < w; x += STEP) {
        // дві повільні хвилі; крапки є лише на «гребенях», тож тло лишається спокійним
        const v = Math.sin(x * 0.006 + y * 0.004 + t * 0.00025) * Math.sin(y * 0.007 - x * 0.002 - t * 0.00018);
        const r = 0.6 + Math.max(0, v) * 4.6;
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, 6.2832);
      }
    }
    ctx.fill();
  }
  function size() { cv.width = innerWidth; cv.height = innerHeight; paint(last); }
  function loop(t) {
    if (t - last > 66) { last = t; paint(t); }   // ~15 кадрів/с вистачає для повільного руху
    if (!still.matches) requestAnimationFrame(loop);
  }
  addEventListener('resize', size);
  size();
  requestAnimationFrame(loop);

  // ---------- обкладинки ----------
  const COVERS = '.card-thumb, #album-page-cover, #rating-cover-img, #summary-album-cover, .battle-cover img';
  const cache = new Map();   // адреса оригіналу → Promise<адреса растрової копії | null>

  function render(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onerror = () => resolve(null);
      img.onload = () => {
        try {
          const N = 90, CELL = 6, S = N * CELL;
          const small = document.createElement('canvas');
          small.width = small.height = N;
          const sc = small.getContext('2d', { willReadFrequently: true });
          const side = Math.min(img.width, img.height);
          sc.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, N, N);
          const px = sc.getImageData(0, 0, N, N).data;
          const lum = new Float32Array(N * N);
          let lo = 255, hi = 0;
          for (let i = 0; i < N * N; i++) {
            const l = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
            lum[i] = l; lo = Math.min(lo, l); hi = Math.max(hi, l);
          }
          const out = document.createElement('canvas');
          out.width = out.height = S;
          const o = out.getContext('2d');
          o.fillStyle = '#000'; o.fillRect(0, 0, S, S);
          o.fillStyle = '#fff'; o.beginPath();
          for (let y = 0; y < N; y++) {
            for (let x = 0; x < N; x++) {
              const v = (lum[y * N + x] - lo) / Math.max(40, hi - lo);
              const r = Math.sqrt(v) * CELL * 0.68;
              if (r < 0.4) continue;
              const cx = x * CELL + CELL / 2, cy = y * CELL + CELL / 2;
              o.moveTo(cx + r, cy); o.arc(cx, cy, r, 0, 6.2832);
            }
          }
          o.fill();
          out.toBlob((b) => resolve(b ? URL.createObjectURL(b) : null));
        } catch (e) { resolve(null); }   // сервер без CORS — лишається чорно-біле фото
      };
      img.src = src;
    });
  }

  async function screen(el) {
    const src = el.getAttribute('src');
    if (!src || src.startsWith('blob:') || src.endsWith('.svg') || el.dataset.htSkip === src) return;
    delete el.dataset.ht;
    el.dataset.htSrc = src;
    if (!cache.has(src)) cache.set(src, render(src));
    const dots = await cache.get(src);
    if (!dots || el.getAttribute('src') !== src) return;   // поки малювали, обкладинку могли змінити
    el.dataset.htDots = dots;
    el.dataset.ht = 'on';
    el.src = dots;
  }

  function color(el, on) {
    if (!el.dataset.ht) return;
    // у сліпому режимі обкладинку не відкриваємо
    if (on && el.closest('.sr-blind-active #view-rating, .sr-blind-on .battle-card, .sr-reveal-pending')) return;
    if (on) { el.dataset.htSkip = el.dataset.htSrc; el.dataset.ht = 'color'; el.src = el.dataset.htSrc; }
    else { delete el.dataset.htSkip; el.dataset.ht = 'on'; el.src = el.dataset.htDots; }
  }
  const coverUnder = (e) => {
    const box = e.target.closest?.('.music-card, .cover-image-inner, .battle-cover, #album-page-cover, #summary-album-cover');
    return box && (box.matches('img') ? box : box.querySelector('img'));
  };
  addEventListener('pointerover', (e) => { const el = coverUnder(e); if (el && el.dataset.ht === 'on') color(el, true); });
  addEventListener('pointerout', (e) => {
    const el = coverUnder(e);
    if (el && el.dataset.ht === 'color' && coverUnder({ target: e.relatedTarget || document.body }) !== el) color(el, false);
  });

  const scan = (node) => {
    if (node.nodeType !== 1) return;
    if (node.matches(COVERS)) screen(node);
    node.querySelectorAll(COVERS).forEach(screen);
  };
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'childList') m.addedNodes.forEach(scan);
      else if (m.target.matches(COVERS)) screen(m.target);
    }
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['src'] });
  scan(document.body);

  // після анімації появи знімаємо маску
  addEventListener('animationend', (e) => { if (e.animationName === 'htIn' && !e.target.matches('img')) e.target.classList.add('ht-done'); });
  // а при повторному відкритті екрана чи вікна повертаємо
  new MutationObserver((list) => {
    for (const m of list) if (m.target.classList.contains('hidden')) {
      if (m.target.classList.contains('ht-done')) m.target.classList.remove('ht-done');   // інакше спостерігач ганяв би сам себе
      m.target.querySelectorAll('.ht-done').forEach((el) => el.classList.remove('ht-done'));
    }
  }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
})();
