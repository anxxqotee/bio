// SongRate — картинка-підсумок 3:4 або 9:16 (для збереження й поширення): обкладинка, назва, загальний бал і оцінки всіх треків.
// Малюється на <canvas> (логічно 1080×1440 / 1080×1920, фізично ×2 для чіткості) у стилі сайту: темний фон з розмитою обкладинкою, скляна панель, фіолетові акценти.
(() => {
  const W = 1080;
  const HEIGHTS = { '3:4': 1440, '9:16': 1920 };
  let Q = 1;   // множник якості: тіні/розмиття canvas не масштабуються трансформацією, тому множимо вручну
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
      ctx.shadowColor = 'rgba(251,191,36,.4)'; ctx.shadowBlur = 44 * Q; ctx.fillText(text, x, y);
      ctx.shadowColor = 'rgba(251,191,36,.8)'; ctx.shadowBlur = 24 * Q; ctx.fillText(text, x, y);
      ctx.restore();
    }
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  function placeholderCover(ctx, x, y, s) {
    const g = ctx.createLinearGradient(x, y, x + s, y + s);
    g.addColorStop(0, '#581c87'); g.addColorStop(1, '#831843');
    ctx.fillStyle = g; ctx.fillRect(x, y, s, s);
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.font = `700 ${Math.round(s * 0.5)}px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('♪', x + s / 2, y + s / 2 + s * 0.03);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  }

  // ---------- малювання ----------
  async function build(data, ratio = '3:4', quality = 2) {
    const H = HEIGHTS[ratio] || HEIGHTS['3:4'];
    const tall = H > 1500;
    Q = quality;
    try { await Promise.all([document.fonts.load(`700 40px "Medeo Sans"`), document.fonts.load(`400 30px "Medeo Sans"`)]); } catch (e) {}
    const [cover0, logo] = await Promise.all([loadImage(artworkSized(data.artwork, 1200)), loadImage('logo.png', false)]);
    const cover = cover0 || await loadImage(artworkSized(data.artwork, 600));

    const cv = document.createElement('canvas');
    cv.width = Math.round(W * Q); cv.height = Math.round(H * Q);
    const ctx = cv.getContext('2d');
    ctx.scale(Q, Q);
    ctx.imageSmoothingQuality = 'high';

    const tracks = Array.isArray(data.tracks) ? data.tracks : [];
    const single = !!data.isSingleTrack || tracks.length <= 1;
    const avg = Number(data.avgScore) || 0;
    const mainColor = scoreColor(avg);

    // — фон: розмита обкладинка + фіолетово-рожеві плями, як на сайті
    ctx.fillStyle = '#07060d';
    ctx.fillRect(0, 0, W, H);
    if (cover) {
      ctx.save();
      ctx.filter = `blur(${70 * Q}px) saturate(1.5) brightness(0.55)`;
      const k = Math.max(W, H) / Math.min(cover.width, cover.height) * 1.25;
      const w = cover.width * k, h = cover.height * k;
      ctx.drawImage(cover, (W - w) / 2, (H - h) / 2, w, h);
      ctx.restore();
    }
    const blob = (cx, cy, r, col, a) => {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, col.replace('A', a)); g.addColorStop(1, col.replace('A', 0));
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    };
    blob(120, 90, 760, 'rgba(139,92,246,A)', 0.42);
    blob(W - 80, Math.round(H * 0.49), 700, 'rgba(131,24,67,A)', 0.38);
    blob(260, H - 60, 760, 'rgba(88,28,135,A)', 0.4);
    const veil = ctx.createLinearGradient(0, 0, 0, H);
    veil.addColorStop(0, 'rgba(5,5,8,.35)'); veil.addColorStop(1, 'rgba(5,5,8,.65)');
    ctx.fillStyle = veil; ctx.fillRect(0, 0, W, H);

    // — скляна панель
    const PX = 44, PY = 44, PW = W - PX * 2, PH = H - PY * 2;
    ctx.save();
    rr(ctx, PX, PY, PW, PH, 64);
    ctx.fillStyle = 'rgba(255,255,255,0.055)';
    ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 60 * Q; ctx.shadowOffsetY = 20 * Q;
    ctx.fill();
    ctx.restore();
    ctx.save();
    rr(ctx, PX + .5, PY + .5, PW - 1, PH - 1, 64);
    const rim = ctx.createLinearGradient(PX, PY, PX + PW, PY + PH);
    rim.addColorStop(0, 'rgba(255,255,255,.34)'); rim.addColorStop(.35, 'rgba(255,255,255,.08)');
    rim.addColorStop(.7, 'rgba(255,255,255,.06)'); rim.addColorStop(1, 'rgba(255,255,255,.22)');
    ctx.strokeStyle = rim; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();

    const L = PX + 56, R = PX + PW - 56, IW = R - L;

    // — шапка: обкладинка + назва
    // Альбом: обкладинка ліворуч, текст праворуч. Один трек: усе по центру (колонкою), щоб не лишалось порожнечі.
    const centered = single || tall;
    const CS = single ? (tall ? 620 : 400) : tall ? 440 : 290, CY = tall ? (single ? 250 : 150) : 118, CX = centered ? (W - CS) / 2 : L;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 50 * Q; ctx.shadowOffsetY = 18 * Q;
    rr(ctx, CX, CY, CS, CS, 52); ctx.fillStyle = '#000'; ctx.fill();
    ctx.restore();
    ctx.save();
    rr(ctx, CX, CY, CS, CS, centered ? 52 : 44); ctx.clip();
    if (cover) ctx.drawImage(cover, CX, CY, CS, CS); else placeholderCover(ctx, CX, CY, CS);
    ctx.restore();
    ctx.save();
    rr(ctx, CX + .5, CY + .5, CS - 1, CS - 1, centered ? 52 : 44);
    ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();

    const TX = centered ? L : L + CS + 44, TW = centered ? IW : R - TX;
    // назва: до 3 рядків, шрифт підбираємо
    let tSize = centered ? 72 : 64, lines;
    ctx.font = `800 ${tSize}px ${FONT}`;
    lines = wrapLines(ctx, data.title, TW, 3);
    while ((lines.length > 2 || lines.some((l) => ctx.measureText(l).width > TW)) && tSize > 40) {
      tSize -= 4; ctx.font = `800 ${tSize}px ${FONT}`; lines = wrapLines(ctx, data.title, TW, 3);
    }
    // весь текстовий блок (тег + назва + виконавець) центруємо по висоті обкладинки
    const tagH = 48, gap1 = 26, lineH = tSize * 1.12, gap2 = 14, artH = 40;
    const blockH = tagH + gap1 + lines.length * lineH + gap2 + artH;
    const by = centered ? CY + CS + (tall ? 52 : 44) : CY + Math.max(0, (CS - blockH) / 2);
    // тег
    const tag = single ? 'ОЦІНКА ТРЕКУ' : 'ПІДСУМОК ОЦІНЮВАННЯ';
    ctx.font = `700 24px ${FONT}`;
    const tagW = ctx.measureText(tag).width + 44;
    const tagX = centered ? (W - tagW) / 2 : TX;
    rr(ctx, tagX, by, tagW, tagH, 24);
    ctx.fillStyle = 'rgba(139,92,246,.22)'; ctx.fill();
    ctx.strokeStyle = 'rgba(167,139,250,.5)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#c4b5fd'; ctx.textBaseline = 'middle';
    ctx.fillText(tag, tagX + 22, by + tagH / 2 + 1);
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = centered ? 'center' : 'left';
    const tx0 = centered ? W / 2 : TX;
    let ty = by + tagH + gap1 + tSize * 0.86;
    ctx.font = `800 ${tSize}px ${FONT}`;
    ctx.fillStyle = '#f8fafc';
    lines.forEach((l) => { ctx.fillText(l, tx0, ty); ty += lineH; });
    ctx.font = `600 36px ${FONT}`;
    ctx.fillStyle = '#a78bfa';
    ctx.fillText(fitText(ctx, data.artist, TW), tx0, ty - lineH + gap2 + 34);
    ctx.textAlign = 'left';

    // — блок загальної оцінки: кільце-датчик + підсумок
    const GY = centered ? ty - lineH + gap2 + 34 + (tall ? 48 : 40) : CY + CS + 52;               // верх блоку
    const GR = single ? (tall ? 180 : 132) : 112;         // радіус кільця
    const gcx = single ? W / 2 : L + GR + 10, gcy = GY + GR + 6;
    const track = 22;
    // кільце
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = track;
    ctx.strokeStyle = 'rgba(255,255,255,.09)';
    ctx.beginPath(); ctx.arc(gcx, gcy, GR, 0, Math.PI * 2); ctx.stroke();
    const frac = Math.max(0.02, Math.min(1, avg / 10));
    ctx.strokeStyle = mainColor;
    ctx.shadowColor = isTen(avg) ? 'rgba(251,191,36,.85)' : mainColor; ctx.shadowBlur = (isTen(avg) ? 40 : 26) * Q;
    ctx.beginPath(); ctx.arc(gcx, gcy, GR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac); ctx.stroke();
    ctx.restore();
    // число
    ctx.save();
    ctx.textAlign = 'center';
    const numSize = single ? (tall ? 136 : 100) : 88;
    ctx.font = `800 ${numSize}px ${FONT}`;
    ctx.textBaseline = 'middle';
    glowText(ctx, fmt(avg), gcx, gcy - 6, mainColor, isTen(avg));
    ctx.font = `600 ${single ? (tall ? 30 : 26) : 22}px ${FONT}`;
    ctx.fillStyle = 'rgba(203,213,225,.8)';
    ctx.fillText(single ? 'з 10' : 'ЗАГАЛОМ', gcx, gcy + numSize * 0.62);
    ctx.restore();

    // найкращі / найнижчі треки (лише для альбомів). Якщо таких кілька — показуємо всі (до 3 назв, інакше кількість)
    const valid = tracks.filter((t) => (t.score ?? 0) > 0);
    let blockBottom = GY + GR * 2 + 12;
    if (!single && valid.length) {
      const mx = Math.max(...valid.map((t) => t.score)), mn = Math.min(...valid.map((t) => t.score));
      const bestTs = valid.filter((t) => t.score === mx), lowTs = valid.filter((t) => t.score === mn);
      const namesOf = (arr) => (arr.length > 3 ? `${arr.length} треків з однаковим балом` : arr.map((t) => t.title).join(', '));
      const bx = gcx + GR + 56, bw = R - bx;
      const chipLines = (text, scW) => { ctx.font = `700 30px ${FONT}`; return wrapLines(ctx, text, bw - 52 - scW - 16, 2); };
      const chip = (y, label, text, score) => {
        ctx.font = `800 40px ${FONT}`;
        const sc = fmt(score), scW = ctx.measureText(sc).width;
        const lines = chipLines(text, scW);
        const h = 62 + lines.length * 36 + 14;
        rr(ctx, bx, y, bw, h, 28);
        ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.font = `700 21px ${FONT}`; ctx.fillStyle = 'rgba(203,213,225,.75)';
        ctx.fillText(label, bx + 26, y + 36);
        ctx.font = `800 40px ${FONT}`; ctx.textAlign = 'right';
        glowText(ctx, sc, bx + bw - 26, y + 76, scoreColor(score), isTen(score));
        ctx.textAlign = 'left';
        ctx.font = `700 30px ${FONT}`; ctx.fillStyle = '#f8fafc';
        lines.forEach((l, k) => ctx.fillText(l, bx + 26, y + 76 + k * 36));
        return h;
      };
      let cy = GY + 8;
      if (mx === mn) {
        cy += chip(cy, 'ВСІ ТРЕКИ', valid.length > 1 ? `${valid.length} треків з однаковим балом` : valid[0].title, mx);
      } else {
        cy += chip(cy, bestTs.length > 1 ? 'НАЙКРАЩІ ТРЕКИ' : 'НАЙКРАЩИЙ ТРЕК', namesOf(bestTs), mx) + 20;
        cy += chip(cy, lowTs.length > 1 ? 'НАЙНИЖЧІ БАЛИ' : 'НАЙНИЖЧИЙ БАЛ', namesOf(lowTs), mn);
      }
      blockBottom = Math.max(blockBottom, cy);
    }

    // — треклист
    const footerTop = H - PY - 128;
    if (!single && tracks.length) {
      const ly = blockBottom + 52;
      ctx.font = `700 24px ${FONT}`; ctx.fillStyle = 'rgba(203,213,225,.8)';
      ctx.fillText('ОЦІНКИ ТРЕКІВ', L, ly);
      ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(L + 232, ly - 8, IW - 232, 2);

      const top = ly + 28, avail = footerTop - top - 8;
      const n = tracks.length;
      const cols = n <= 9 ? 1 : (n <= 2 * Math.floor(avail / 44) ? 2 : 3);
      const per = Math.ceil(n / cols);
      const gap = cols === 1 ? 0 : 24;
      const colW = (IW - gap * (cols - 1)) / cols;
      const rowH = Math.min(cols === 1 ? (n <= 6 ? (tall ? 98 : 88) : (tall ? 86 : 72)) : (tall ? 88 : 78), avail / per);
      const fs = Math.max(18, Math.min(32, Math.round(rowH * 0.44)));
      tracks.forEach((t, i) => {
        const c = Math.floor(i / per), r = i % per;
        const x = L + c * (colW + gap), y = top + r * rowH;
        const s = Number(t.score ?? avg) || 0;
        const col = scoreColor(s);
        if (r % 2 === 0) { rr(ctx, x, y + 2, colW, rowH - 4, rowH * 0.3); ctx.fillStyle = 'rgba(255,255,255,.04)'; ctx.fill(); }
        ctx.textBaseline = 'middle';
        const my = y + rowH / 2 + 1;
        ctx.font = `700 ${fs - 4}px ${FONT}`; ctx.fillStyle = 'rgba(148,163,184,.9)';
        ctx.fillText(String(i + 1).padStart(2, '0'), x + 18, my);
        const numW = ctx.measureText('00').width + 18 + 16;
        // оцінка праворуч + міні-смужка
        const label = s > 0 ? fmt(s) : '—';
        ctx.font = `800 ${fs + 2}px ${FONT}`;
        const lw = ctx.measureText('10').width;
        ctx.textAlign = 'right';
        glowText(ctx, label, x + colW - 18, my, s > 0 ? col : '#64748b', isTen(s));
        ctx.textAlign = 'left';
        const barW = cols === 1 ? 150 : cols === 2 ? 70 : 0;
        if (barW) {
          const bx2 = x + colW - 18 - lw - 26 - barW;
          rr(ctx, bx2, my - 5, barW, 10, 5); ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fill();
          if (s > 0) { rr(ctx, bx2, my - 5, Math.max(10, barW * s / 10), 10, 5); ctx.fillStyle = col; ctx.fill(); }
        }
        ctx.font = `600 ${fs}px ${FONT}`; ctx.fillStyle = '#e2e8f0';
        const maxTitle = colW - numW - 18 - lw - 26 - (barW ? barW + 26 : 0) - 8;
        ctx.fillText(fitText(ctx, t.title, maxTitle), x + numW, my);
        ctx.textBaseline = 'alphabetic';
      });
    }

    // — футер: логотип, автор, дата
    const fy = H - PY - 56 - 40;
    ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(L, fy - 36, IW, 2);
    let fx = L;
    if (logo) { ctx.drawImage(logo, fx, fy - 22, 52, 52); fx += 52 + 16; }
    ctx.textBaseline = 'middle';
    ctx.font = `800 34px ${FONT}`; ctx.fillStyle = '#f8fafc';
    ctx.fillText('SongRate', fx, fy + 4);
    ctx.textAlign = 'right';
    const who = data.username || (typeof State !== 'undefined' && State.username) || '';
    const when = data.date || new Date().toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', year: 'numeric' });
    ctx.font = `600 26px ${FONT}`; ctx.fillStyle = '#a78bfa';
    ctx.fillText(who ? `@${who}` : 'haiduk.top/SongRate', R, fy - 8);
    ctx.font = `500 22px ${FONT}`; ctx.fillStyle = 'rgba(203,213,225,.7)';
    ctx.fillText(who ? `${when}` : when, R, fy + 24);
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
