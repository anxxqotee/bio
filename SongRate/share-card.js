// SongRate — картинка-підсумок 3:4 або 9:16 (для збереження й поширення): обкладинка, назва, загальний бал і оцінки всіх треків.
// Малюється на <canvas> (логічно 1080×1440 / 1080×1920, фізично ×2 для чіткості) у halftone-стилі сайту: растрове тло й обкладинка, акцент із обкладинки.
(() => {
  const W = 1080;
  const HEIGHTS = { '3:4': 1440, '9:16': 1920 };
  const FONT = '"Medeo Sans", -apple-system, "Segoe UI", Roboto, sans-serif';
  const fmt = (s) => (Number(s) >= 10 ? '10' : Number(s).toFixed(1));
  const scoreColor = (s) => (typeof getScoreColor === 'function' ? getScoreColor(s) : '#a78bfa');

  // ---------- допоміжне ----------
  const rr = (ctx, x, y, w, h, r) => {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };

  function loadImage(src, cors = true) {
    return new Promise((resolve) => {
      if (!src) return resolve(null);
      const img = new Image();
      if (cors) img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  // iTunes віддає 100×100; для картинки беремо 600×600
  const artworkSized = (url, px) => (url ? String(url).replace(/\/\d+x\d+(bb)?(-\d+)?\.(jpg|png|webp)/i, `/${px}x${px}bb.$3`) : url);

  function fitText(ctx, text, maxW) {
    text = String(text ?? '');
    if (ctx.measureText(text).width <= maxW) return text;
    while (text.length > 1 && ctx.measureText(text + '…').width > maxW) text = text.slice(0, -1);
    return text.trimEnd() + '…';
  }

  function wrapLines(ctx, text, maxW, maxLines) {
    const words = String(text ?? '').split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = '';
    for (let i = 0; i < words.length; i++) {
      const test = cur ? cur + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width <= maxW || !cur) cur = test;
      else { lines.push(cur); cur = words[i]; }
      if (lines.length === maxLines) break;
    }
    if (lines.length < maxLines && cur) lines.push(cur);
    // якщо щось не вмістилось — додаємо трикрапку в останньому рядку
    const used = lines.join(' ').split(/\s+/).length;
    if (used < words.length && lines.length) lines[lines.length - 1] = fitText(ctx, lines[lines.length - 1] + ' …', maxW);
    else if (lines.length) lines[lines.length - 1] = fitText(ctx, lines[lines.length - 1], maxW);
    return lines;
  }

  // Світіння для десяток — як на сайті: золотий текст із двома шарами сяйва
  const isTen = (v) => Number(v) >= 9.9;
  function glowText(ctx, text, x, y, color, on) {
    if (on) {
      ctx.save();
      ctx.fillStyle = color;
      ctx.shadowColor = 'rgba(251,191,36,.4)'; ctx.shadowBlur = 60; ctx.fillText(text, x, y);
      ctx.shadowColor = 'rgba(251,191,36,.8)'; ctx.shadowBlur = 36; ctx.fillText(text, x, y);
      ctx.restore();
    }
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  // ---------- растрові дрібниці ----------
  const DOT = '"Handjet", "Medeo Sans", sans-serif';
  const circle = (ctx, x, y, r, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };

  // тло сайту: поле крапок під кутом 15°, які набухають навколо кількох «джерел»
  function dotField(ctx, W, H, rgb) {
    const spots = [[0.02, 0.04, 620], [1, 0.46, 560], [0.14, 1, 640]];
    const STEP = 24, cos = Math.cos(0.262), sin = Math.sin(0.262), D = Math.hypot(W, H);
    const alt = [rgb[2], rgb[0], rgb[1]];
    for (let v = -D; v < D; v += STEP) {
      for (let u = -D; u < D; u += STEP) {
        const x = u * cos - v * sin, y = u * sin + v * cos;
        if (x < -STEP || y < -STEP || x > W + STEP || y > H + STEP) continue;
        let best = 0, k = 0;
        spots.forEach(([sx, sy, rad], i) => {
          const f = 1 - Math.hypot(x - sx * W, y - sy * H) / rad;
          if (f > best) { best = f; k = i; }
        });
        if (best > 0.04) circle(ctx, x, y, STEP * 0.62 * best, `rgba(${(k === 1 ? alt : rgb).join(',')},.5)`);
      }
    }
  }

  // ---------- малювання ----------
  // Дизайн-ключ той самий, що на сайті (×2.5): внутрішній радіус 20, зовнішній = внутрішній + відступ, рамка одна
  const RAD = 20, PAD = 40, BW = 5;

  async function build(data, ratio = '3:4', quality = 2) {
    const H = HEIGHTS[ratio] || HEIGHTS['3:4'];
    const tall = H > 1500;
    const tracks = Array.isArray(data.tracks) ? data.tracks : [];
    const who = data.username || (typeof State !== 'undefined' && State.username) || '';
    const words = [data.title, data.artist, who, ...tracks.map((t) => t.title), 'ОЦІНКА ТРЕКУ ПІДСУМОК НАЙКРАЩІ НИЖЧІ БАЛИ 0123456789'].join(' ');
    try {
      await Promise.all([
        document.fonts.load('800 40px Handjet', words.toUpperCase() + words),
        document.fonts.load('700 40px "Medeo Sans"'), document.fonts.load('400 30px "Medeo Sans"'),
      ]);
    } catch (e) {}
    const cover = await loadImage(artworkSized(data.artwork, 1200)) || await loadImage(artworkSized(data.artwork, 600));

    const cv = document.createElement('canvas');
    cv.width = Math.round(W * quality); cv.height = Math.round(H * quality);
    const ctx = cv.getContext('2d');
    ctx.scale(quality, quality);

    const single = !!data.isSingleTrack || tracks.length <= 1;
    const avg = Number(data.avgScore) || 0;
    const mainColor = scoreColor(avg);

    // — акцент із обкладинки, як на сайті
    let rgb = [167, 139, 250];
    if (cover) {
      const probe = document.createElement('canvas').getContext('2d');
      rgb = window.SRHalftone.pick(window.SRHalftone.paint(probe, cover, 0, 0, 80, 80));
    }
    const accent = `rgb(${rgb.join(',')})`;
    const line = `rgb(${rgb.map((v) => Math.round(v * 0.38 + 38 * 0.62)).join(',')})`;
    const box = (x, y, w, h, r = RAD) => {
      rr(ctx, x, y, w, h, r); ctx.fillStyle = '#000'; ctx.fill();
      rr(ctx, x + BW / 2, y + BW / 2, w - BW, h - BW, r - BW / 2); ctx.strokeStyle = line; ctx.lineWidth = BW; ctx.stroke();
    };

    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    dotField(ctx, W, H, rgb);

    const PX = 44, PY = 44, PW = W - PX * 2, PH = H - PY * 2;
    box(PX, PY, PW, PH, RAD + PAD + BW);

    const L = PX + BW + PAD, R = PX + PW - BW - PAD, IW = R - L;

    // — обкладинка + назва. Один трек і 9:16 — колонкою по центру
    const centered = single || tall;
    const CS = single ? (tall ? 620 : 400) : tall ? 440 : 300;
    const CY = tall ? (single ? 250 : 150) : PY + BW + PAD, CX = centered ? (W - CS) / 2 : L;
    ctx.save();
    rr(ctx, CX, CY, CS, CS, RAD); ctx.clip();
    ctx.fillStyle = '#000'; ctx.fillRect(CX, CY, CS, CS);
    if (cover) window.SRHalftone.paint(ctx, cover, CX, CY, CS, Math.round(CS / 4.6));
    else {
      for (let y = 10; y < CS; y += 20) for (let x = 10; x < CS; x += 20) circle(ctx, CX + x, CY + y, 9 * (1 - (x + y) / (CS * 2.2)), accent);
    }
    ctx.restore();

    const TX = centered ? L : L + CS + PAD, TW = centered ? IW : R - TX;
    const title = String(data.title || '').toUpperCase();
    let tSize = centered ? 100 : 88, lines;
    const fitTitle = () => { ctx.font = `800 ${tSize}px ${DOT}`; lines = wrapLines(ctx, title, TW, 3); };
    fitTitle();
    while ((lines.length > 2 || lines.some((l) => ctx.measureText(l).width > TW)) && tSize > 52) { tSize -= 4; fitTitle(); }
    const tagH = 48, gap1 = 22, lineH = tSize * 0.98, gap2 = 14, artH = 40;
    const blockH = tagH + gap1 + lines.length * lineH + gap2 + artH;
    const by = centered ? CY + CS + (tall ? 52 : 40) : CY + Math.max(0, (CS - blockH) / 2);

    const tag = single ? 'ОЦІНКА ТРЕКУ' : 'ПІДСУМОК ОЦІНЮВАННЯ';
    ctx.font = `800 34px ${DOT}`;
    const tagW = ctx.measureText(tag).width + 40;
    const tagX = centered ? (W - tagW) / 2 : TX;
    rr(ctx, tagX, by, tagW, tagH, RAD); ctx.fillStyle = accent; ctx.fill();
    ctx.fillStyle = '#000'; ctx.textBaseline = 'middle';
    ctx.fillText(tag, tagX + 20, by + tagH / 2 + 2);
    ctx.textBaseline = 'alphabetic';

    ctx.textAlign = centered ? 'center' : 'left';
    const tx0 = centered ? W / 2 : TX;
    let ty = by + tagH + gap1 + tSize * 0.74;
    ctx.font = `800 ${tSize}px ${DOT}`; ctx.fillStyle = '#fff';
    lines.forEach((l) => { ctx.fillText(l, tx0, ty); ty += lineH; });
    ctx.font = `700 36px ${FONT}`; ctx.fillStyle = accent;
    ctx.fillText(fitText(ctx, data.artist, TW), tx0, ty - lineH + gap2 + 40);
    ctx.textAlign = 'left';

    // — загальна оцінка: кільце з крапок, заповнене на стільки, скільки балів
    const GY = centered ? ty - lineH + gap2 + 40 + (tall ? 48 : 36) : CY + CS + 48;
    const GR = single ? (tall ? 180 : 132) : 112;
    const gcx = single ? W / 2 : L + GR + 12, gcy = GY + GR + 6;
    const N = 40, frac = Math.max(0.02, Math.min(1, avg / 10));
    for (let i = 0; i < N; i++) {
      const a = -Math.PI / 2 + (i / N) * Math.PI * 2, on = i < Math.round(frac * N);
      // заповнені крапки ростуть за годинниковою стрілкою
      circle(ctx, gcx + Math.cos(a) * GR, gcy + Math.sin(a) * GR, on ? (GR / 14) * (0.55 + 0.45 * (i / N) / frac) : 3.5, on ? mainColor : '#444');
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const numSize = single ? (tall ? 200 : 148) : 126;
    ctx.font = `800 ${numSize}px ${DOT}`;
    glowText(ctx, fmt(avg), gcx, gcy - 8, mainColor, isTen(avg));
    ctx.font = `700 ${single ? 34 : 28}px ${DOT}`; ctx.fillStyle = '#aaa';
    ctx.fillText(single ? 'З 10' : 'ЗАГАЛОМ', gcx, gcy + numSize * 0.44);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';

    // — найкращі / найнижчі треки
    const valid = tracks.filter((t) => (t.score ?? 0) > 0);
    let blockBottom = GY + GR * 2 + 12;
    if (!single && valid.length) {
      const mx = Math.max(...valid.map((t) => t.score)), mn = Math.min(...valid.map((t) => t.score));
      const bestTs = valid.filter((t) => t.score === mx), lowTs = valid.filter((t) => t.score === mn);
      const namesOf = (arr) => (arr.length > 3 ? `${arr.length} треків з однаковим балом` : arr.map((t) => t.title).join(', '));
      const bx = gcx + GR + 44, bw = R - bx;
      const chip = (y, label, text, score) => {
        ctx.font = `800 56px ${DOT}`;
        const sc = fmt(score), scW = ctx.measureText(sc).width;
        ctx.font = `700 29px ${FONT}`;
        const ls = wrapLines(ctx, text, bw - 52 - scW - 16, 2);
        const h = 60 + ls.length * 36 + 14;
        box(bx, y, bw, h);
        ctx.font = `700 26px ${DOT}`; ctx.fillStyle = '#aaa';
        ctx.fillText(label, bx + 26, y + 38);
        ctx.font = `800 56px ${DOT}`; ctx.textAlign = 'right';
        glowText(ctx, sc, bx + bw - 26, y + 80, scoreColor(score), isTen(score));
        ctx.textAlign = 'left';
        ctx.font = `700 29px ${FONT}`; ctx.fillStyle = '#fff';
        ls.forEach((l, k) => ctx.fillText(l, bx + 26, y + 78 + k * 36));
        return h;
      };
      let cy = GY + 6;
      if (mx === mn) {
        cy += chip(cy, 'ВСІ ТРЕКИ', valid.length > 1 ? `${valid.length} треків з однаковим балом` : valid[0].title, mx);
      } else {
        cy += chip(cy, bestTs.length > 1 ? 'НАЙКРАЩІ ТРЕКИ' : 'НАЙКРАЩИЙ ТРЕК', namesOf(bestTs), mx) + 18;
        cy += chip(cy, lowTs.length > 1 ? 'НАЙНИЖЧІ БАЛИ' : 'НАЙНИЖЧИЙ БАЛ', namesOf(lowTs), mn);
      }
      blockBottom = Math.max(blockBottom, cy);
    }

    // — треклист: бал показано десятьма крапками
    const footerTop = H - PY - 128;
    if (!single && tracks.length) {
      const ly = blockBottom + 52;
      ctx.font = `800 34px ${DOT}`; ctx.fillStyle = '#fff';
      ctx.fillText('ОЦІНКИ ТРЕКІВ', L, ly);
      for (let x = L + ctx.measureText('ОЦІНКИ ТРЕКІВ').width + 22; x < R; x += 16) circle(ctx, x, ly - 9, 3, line);

      const top = ly + 24, avail = footerTop - top - 8;
      const n = tracks.length;
      const cols = n <= 9 ? 1 : (n <= 2 * Math.floor(avail / 44) ? 2 : 3);
      const per = Math.ceil(n / cols);
      const gap = cols === 1 ? 0 : 22;
      const colW = (IW - gap * (cols - 1)) / cols;
      const rowH = Math.min(cols === 1 ? (n <= 6 ? (tall ? 98 : 88) : (tall ? 86 : 72)) : (tall ? 88 : 78), avail / per);
      const fs = Math.max(18, Math.min(32, Math.round(rowH * 0.44)));
      tracks.forEach((t, i) => {
        const x = L + Math.floor(i / per) * (colW + gap), y = top + (i % per) * rowH;
        const s = Number(t.score ?? avg) || 0;
        const col = scoreColor(s);
        const my = y + rowH / 2 + 1;
        box(x, y + 3, colW, rowH - 6, Math.min(RAD, (rowH - 6) / 3));
        ctx.textBaseline = 'middle';
        ctx.font = `800 ${fs}px ${DOT}`; ctx.fillStyle = accent;
        ctx.fillText(String(i + 1).padStart(2, '0'), x + 18, my);
        const numW = ctx.measureText('00').width + 18 + 16;
        ctx.font = `800 ${fs + 12}px ${DOT}`;
        const lw = ctx.measureText('10.0').width;
        ctx.textAlign = 'right';
        glowText(ctx, s > 0 ? fmt(s) : '—', x + colW - 18, my, s > 0 ? col : '#64748b', isTen(s));
        ctx.textAlign = 'left';
        const barW = cols === 1 ? 180 : cols === 2 ? 80 : 0;
        if (barW) {
          const dots = cols === 1 ? 10 : 5, step = barW / dots, bx2 = x + colW - 18 - lw - 20 - barW;
          for (let k = 0; k < dots; k++) {
            const fill = Math.max(0, Math.min(1, (s / 10) * dots - k));   // часткова крапка — менша
            circle(ctx, bx2 + step * (k + 0.5), my, 3, '#444');
            if (fill > 0) circle(ctx, bx2 + step * (k + 0.5), my, 3 + (step * 0.42 - 3) * fill, col);
          }
        }
        ctx.font = `600 ${fs}px ${FONT}`; ctx.fillStyle = '#eee';
        ctx.fillText(fitText(ctx, t.title, colW - numW - 18 - lw - (barW ? barW + 40 : 12)), x + numW, my);
        ctx.textBaseline = 'alphabetic';
      });
    }

    // — футер: растрове слово, автор, дата
    const fy = H - PY - 56 - 34;
    for (let x = L + 4; x < R; x += 16) circle(ctx, x, fy - 36, 3, line);
    ctx.textBaseline = 'middle';
    ctx.font = `900 72px ${DOT}`; ctx.fillStyle = accent;
    ctx.fillText('SONGRATE', L, fy + 14);
    ctx.textAlign = 'right';
    const when = data.date || new Date().toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', year: 'numeric' });
    ctx.font = `700 26px ${FONT}`; ctx.fillStyle = '#fff';
    ctx.fillText(who ? `@${who}` : 'haiduk.top/SongRate', R, fy - 4);
    ctx.font = `500 22px ${FONT}`; ctx.fillStyle = '#aaa';
    ctx.fillText(when, R, fy + 30);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';

    return cv;
  }

  const toBlob = (cv) => new Promise((res) => cv.toBlob((b) => res(b), 'image/png'));
  const slug = (s) => String(s || 'songrate').toLowerCase().replace(/[^a-z0-9а-яіїєґ]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'songrate';

  // Малюємо у ×2; якщо пристрій не потягнув (порожній blob) — пробуємо ×1
  async function render(data, ratio) {
    for (const q of [2, 1]) {
      try {
        const blob = await toBlob(await build(data, ratio, q));
        if (blob) return blob;
      } catch (err) { console.error('SongRate: не вдалося намалювати картинку', err); }
    }
    return null;
  }

  // ---------- вікно з попереднім переглядом ----------
  let overlay = null, objUrl = null;
  function close() {
    if (overlay) { overlay.remove(); overlay = null; }
    if (objUrl) { URL.revokeObjectURL(objUrl); objUrl = null; }
    document.removeEventListener('keydown', onKey);
  }
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  let lastRatio = '3:4';

  async function open(data) {
    if (!data) return;
    close();
    overlay = document.createElement('div');
    overlay.className = 'sc-overlay';
    overlay.innerHTML = `
      <div class="sc-card frosted" role="dialog" aria-label="Картинка-підсумок">
        <div class="sc-top">
          <div class="sc-ratio" role="tablist" aria-label="Формат">
            <button class="sc-ratio-btn" data-ratio="3:4" role="tab">3:4</button>
            <button class="sc-ratio-btn" data-ratio="9:16" role="tab">9:16</button>
          </div>
          <button class="sc-close btn btn-inactive" aria-label="Закрити"><img src="icons/close.svg" alt="" class="svg-icon"></button>
        </div>
        <div class="sc-preview"><div class="sc-loading">Малюю картинку…</div></div>
        <div class="sc-actions">
          <button class="btn btn-primary sc-save" disabled>Зберегти картинку</button>
          <button class="btn btn-inactive sc-share" disabled>Поділитися</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    document.addEventListener('keydown', onKey);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
    overlay.querySelector('.sc-close').onclick = close;

    const prev = overlay.querySelector('.sc-preview');
    const saveBtn = overlay.querySelector('.sc-save'), shareBtn = overlay.querySelector('.sc-share');
    const ratioBtns = [...overlay.querySelectorAll('.sc-ratio-btn')];
    const cache = {};   // ratio -> blob
    let seq = 0;

    async function show(ratio) {
      lastRatio = ratio;
      const my = ++seq;
      const ov = overlay;
      ratioBtns.forEach((b) => { const on = b.dataset.ratio === ratio; b.classList.toggle('active', on); b.setAttribute('aria-selected', on); });
      prev.dataset.ratio = ratio;
      saveBtn.disabled = shareBtn.disabled = true;
      if (!cache[ratio]) {
        prev.innerHTML = '<div class="sc-loading">Малюю картинку…</div>';
        cache[ratio] = await render(data, ratio);
      }
      if (overlay !== ov || my !== seq) return;   // вікно закрили або обрали інший формат
      const blob = cache[ratio];
      if (!blob) { prev.innerHTML = '<div class="sc-loading">Не вдалося створити картинку. Спробуй ще раз.</div>'; return; }
      if (objUrl) URL.revokeObjectURL(objUrl);
      objUrl = URL.createObjectURL(blob);
      const url = objUrl;
      prev.innerHTML = `<img src="${url}" alt="Картинка-підсумок ${escapeHTML(data.title || '')}" class="sc-img">`;
      const file = new File([blob], `songrate-${slug(data.title)}-${ratio.replace(':', 'x')}.png`, { type: 'image/png' });
      saveBtn.disabled = false; shareBtn.disabled = false;
      saveBtn.onclick = () => {
        const a = document.createElement('a');
        a.href = url; a.download = file.name;
        document.body.appendChild(a); a.click(); a.remove();
        if (typeof showToast === 'function') showToast('Картинку збережено!');
      };
      shareBtn.onclick = async () => {
        const link = (data.id && !(typeof isLocalReviewId === 'function' && isLocalReviewId(data.id)))
          ? (typeof shareUrl === 'function' ? shareUrl('review', data.id) : `${location.origin}${location.pathname}?review=${encodeURIComponent(data.id)}`) : '';
        const text = `${data.title} — ${data.artist}: ${fmt(data.avgScore)}/10 · SongRate`;
        try {
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], text: link ? `${text}\n${link}` : text });
            return;
          }
        } catch (err) { if (err && err.name === 'AbortError') return; }
        // Без підтримки поширення файлів: копіюємо текст із посиланням, картинку можна зберегти кнопкою зліва
        if (typeof copyToClipboard === 'function') copyToClipboard(link ? `${text}\n${link}` : text, 'Текст скопійовано. Картинку збережи кнопкою ліворуч');
      };
    }

    ratioBtns.forEach((b) => b.addEventListener('click', () => { if (b.dataset.ratio !== lastRatio) show(b.dataset.ratio); }));
    show(lastRatio);
  }

  window.SRShareCard = { build, open, close };

  document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('btn-share-image');
    if (btn) btn.addEventListener('click', () => open(typeof State !== 'undefined' ? State.displayedSummary : null));
  });
})();
