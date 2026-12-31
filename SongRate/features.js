// SongRate — додаткові можливості: аватарки, режими (Рулетка, Батл треків, Вгадай трек, Сліпе оцінювання)
(() => {
  const $ = (id) => document.getElementById(id);
  // Векторні іконки (замість емодзі) — спільні для всього SongRate
  const SR_ICON_PATHS = {
    dice: '<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
    swords: '<path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="m13 19 6-6M16 16l4 4M19 21l2-2"/><path d="M14.5 6.5 18 3h3v3l-3.5 3.5"/><path d="m5 14 4 4M7 17l-3 3M3 19l2 2"/>',
    headphones: '<path d="M3 14v-2a9 9 0 0 1 18 0v2"/><rect x="2" y="14" width="5" height="7" rx="2"/><rect x="17" y="14" width="5" height="7" rx="2"/>',
    eyeoff: '<path d="M9.9 4.2A9.6 9.6 0 0 1 12 4c6.4 0 10 8 10 8a17 17 0 0 1-2.2 3.2M6.6 6.6A16.5 16.5 0 0 0 2 12s3.6 8 10 8a9.3 9.3 0 0 0 5.4-1.6M3 3l18 18"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0Z"/><path d="M17 5h3a3 3 0 0 1-3 4M7 5H4a3 3 0 0 0 3 4"/>',
    refresh: '<path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 21v-5h5"/>',
    flame: '<path d="M12 22a7 7 0 0 0 7-7c0-4-3-6-4-9-1 2-2 3-4 4 0-2-1-4-2-6-2 3-4 6-4 11a7 7 0 0 0 7 7Z"/>',
    star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9Z"/>',
    sparkles: '<path d="M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7-4.7-1.8 4.7-1.8Z"/><path d="M19 15l.8 2.2 2.2.8-2.2.8L19 21l-.8-2.2-2.2-.8 2.2-.8Z"/>',
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1Z"/>',
    gamepad: '<path d="M6 11h4M8 9v4M15 12h.01M18 10h.01"/><path d="M17.3 5H6.7a4 4 0 0 0-4 3.6L2 14.5A3 3 0 0 0 7.3 17l1.2-1.5h7l1.2 1.5a3 3 0 0 0 5.3-2.5l-.7-5.9a4 4 0 0 0-4-3.6Z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'
  };
  const SRIcon = (name) => `<svg class="sr-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SR_ICON_PATHS[name] || ''}</svg>`;
  window.SRIcon = SRIcon;

  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  const vibrate = (p) => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} };
  const shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  const esc = (v) => (typeof escapeHTML === 'function' ? escapeHTML(v) : String(v ?? ''));
  const toast = (t) => (typeof showToast === 'function' ? showToast(t) : null);

  // =====================================================================
  // АВАТАРКИ
  // =====================================================================
  const AVATAR_KEY = 'songrate_avatar';
  const avatarCache = new Map();   // userId -> dataURL | null
  let pendingFill = new Map();     // userId -> [{img, name}]
  let fillTimer = null;

  function hashStr(str) {
    let h = 0;
    for (const c of String(str || '')) h = (h * 31 + c.codePointAt(0)) >>> 0;
    return h;
  }

  // Автоматична аватарка в растрі: перша літера набрана білими крапками, тло — кольорові крапки, що ростуть по діагоналі
  const letterCache = new Map();
  function generatedAvatar(name) {
    const clean = String(name || 'U').replace(/^@+/, '').trim() || 'U';
    if (letterCache.has(clean)) return letterCache.get(clean);
    const letter = [...clean][0].toUpperCase();
    const h = hashStr(clean) % 360;
    const N = 13, CELL = 16, SIZE = N * CELL;
    const canvas = () => { const cv = document.createElement('canvas'); cv.width = cv.height = SIZE; return cv; };

    // спершу звичайна літера — з неї читаємо, які клітинки растру вона накриває
    const mask = canvas().getContext('2d', { willReadFrequently: true });
    mask.font = `800 ${SIZE * 0.76}px "Segoe UI", Roboto, Arial, sans-serif`;
    mask.textAlign = 'center';
    const m = mask.measureText(letter);
    mask.fillText(letter, SIZE / 2, SIZE / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    const alpha = mask.getImageData(0, 0, SIZE, SIZE).data;
    const cover = (cx, cy) => {
      let sum = 0;
      for (let y = 2; y < CELL; y += 4) for (let x = 2; x < CELL; x += 4) sum += alpha[((cy * CELL + y) * SIZE + cx * CELL + x) * 4 + 3];
      return sum / (16 * 255);
    };

    const out = canvas(), g = out.getContext('2d');
    g.fillStyle = `hsl(${h},55%,13%)`;
    g.fillRect(0, 0, SIZE, SIZE);
    for (let cy = 0; cy < N; cy++) for (let cx = 0; cx < N; cx++) {
      const k = cover(cx, cy), t = (cx + cy) / (2 * N - 2);
      const on = k > 0.44;
      g.fillStyle = on ? '#fff' : `hsl(${(h + 70 * t) % 360},80%,62%)`;
      g.beginPath();
      g.arc((cx + 0.5) * CELL, (cy + 0.5) * CELL, CELL * (on ? 0.52 : 0.14 + 0.28 * t), 0, Math.PI * 2);
      g.fill();
    }
    const url = out.toDataURL('image/png');
    letterCache.set(clean, url);
    return url;
  }

  const myAvatar = () => LS.get(AVATAR_KEY, null) || generatedAvatar(State.username);

  function renderMyAvatar() {
    const url = myAvatar();
    const profileImg = $('profile-avatar-img');
    if (profileImg) profileImg.src = url;
    const headerBtn = $('btn-profile-toggle');
    if (headerBtn) {
      const img = headerBtn.querySelector('img');
      if (img) {
        img.src = url;
        img.classList.remove('svg-icon');
        img.classList.add('header-avatar');
      }
    }
    if (State.user) avatarCache.set(State.user.id, LS.get(AVATAR_KEY, null));
  }

  // Підставляє аватарку будь-якого користувача (з таблиці profiles), або згенеровану
  function fillAvatar(img, userId, name) {
    if (!img) return;
    img.onerror = () => { img.onerror = null; img.src = generatedAvatar(name); };
    if (State.user && userId && String(userId) === String(State.user.id)) { img.src = myAvatar(); return; }
    img.src = generatedAvatar(name);
    if (!userId || !supabaseClient) return;
    if (avatarCache.has(userId)) {
      const a = avatarCache.get(userId);
      if (a) img.src = a;
      return;
    }
    if (!pendingFill.has(userId)) pendingFill.set(userId, []);
    pendingFill.get(userId).push(img);
    clearTimeout(fillTimer);
    fillTimer = setTimeout(flushFill, 40);
  }

  async function flushFill() {
    const batch = pendingFill;
    pendingFill = new Map();
    const ids = [...batch.keys()];
    if (!ids.length) return;
    try {
      const { data, error } = await supabaseClient.from('profiles').select('id, avatar').in('id', ids);
      if (error) throw error;
      const found = new Map((data || []).map((r) => [String(r.id), r.avatar]));
      ids.forEach((id) => {
        const a = found.get(String(id)) || null;
        avatarCache.set(id, a);
        if (a) batch.get(id).forEach((img) => { img.src = a; });
      });
    } catch (e) {
      ids.forEach((id) => avatarCache.set(id, null)); // таблиці може ще не бути — не повторюємо запит
    }
  }

  async function pushProfile() {
    if (!supabaseClient || !State.user) return;
    try {
      await supabaseClient.from('profiles').upsert({
        id: State.user.id,
        username: State.username,
        avatar: LS.get(AVATAR_KEY, null),
        updated_at: new Date().toISOString()
      });
    } catch (e) {}
  }

  async function onAuthChange(user) {
    renderMyAvatar();
    if (!user || !supabaseClient) return;
    try {
      const { data } = await supabaseClient.from('profiles').select('avatar').eq('id', user.id).maybeSingle();
      const local = LS.get(AVATAR_KEY, null);
      if (data && data.avatar && !local) {
        LS.set(AVATAR_KEY, data.avatar);  // зайшов з іншого пристрою — підтягуємо свою аватарку
        renderMyAvatar();
      } else {
        pushProfile();
      }
    } catch (e) {}
  }

  // ---------- Обрізка аватарки ----------
  const crop = { img: null, zoom: 1, ox: 0, oy: 0 };
  const CROP_SIZE = 560;

  function cropBaseScale() {
    return Math.max(CROP_SIZE / crop.img.width, CROP_SIZE / crop.img.height);
  }

  function clampCrop() {
    const s = cropBaseScale() * crop.zoom;
    const w = crop.img.width * s, h = crop.img.height * s;
    const maxX = Math.max(0, (w - CROP_SIZE) / 2), maxY = Math.max(0, (h - CROP_SIZE) / 2);
    crop.ox = Math.max(-maxX, Math.min(maxX, crop.ox));
    crop.oy = Math.max(-maxY, Math.min(maxY, crop.oy));
  }

  function drawCrop(ctx, size) {
    const k = size / CROP_SIZE;
    const s = cropBaseScale() * crop.zoom * k;
    const w = crop.img.width * s, h = crop.img.height * s;
    ctx.fillStyle = '#12101a';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(crop.img, (size - w) / 2 + crop.ox * k, (size - h) / 2 + crop.oy * k, w, h);
  }

  function redrawCrop() {
    if (!crop.img) return;
    clampCrop();
    drawCrop($('avatar-crop-canvas').getContext('2d'), CROP_SIZE);
  }

  function openCropWith(file) {
    if (!file) return;
    if (!/^image\//.test(file.type)) { toast('Це не схоже на картинку'); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      crop.img = img; crop.zoom = 1; crop.ox = 0; crop.oy = 0;
      $('avatar-zoom').value = '1';
      $('modal-avatar').classList.remove('hidden');
      redrawCrop();
      URL.revokeObjectURL(url);
    };
    img.onerror = () => { toast('Не вдалося відкрити це фото'); URL.revokeObjectURL(url); };
    img.src = url;
  }

  function initAvatarUI() {
    const fileInput = $('avatar-file-input');
    const modal = $('modal-avatar');
    if (!fileInput || !modal) return;
    $('btn-avatar-edit').addEventListener('click', () => fileInput.click());
    $('btn-avatar-pick').addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', () => { openCropWith(fileInput.files[0]); fileInput.value = ''; });

    const close = () => modal.classList.add('hidden');
    $('btn-close-avatar').addEventListener('click', close);
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });

    $('avatar-zoom').addEventListener('input', (e) => { crop.zoom = Number(e.target.value); redrawCrop(); });

    const canvas = $('avatar-crop-canvas');
    let drag = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (!crop.img) return;
      e.preventDefault();
      drag = { x: e.clientX, y: e.clientY, ox: crop.ox, oy: crop.oy, k: CROP_SIZE / canvas.getBoundingClientRect().width };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag) return;
      crop.ox = drag.ox + (e.clientX - drag.x) * drag.k;
      crop.oy = drag.oy + (e.clientY - drag.y) * drag.k;
      redrawCrop();
    });
    const end = () => { drag = null; };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    // Колесо миші — масштаб
    canvas.addEventListener('wheel', (e) => {
      if (!crop.img) return;
      e.preventDefault();
      crop.zoom = Math.max(1, Math.min(3, crop.zoom - e.deltaY * 0.002));
      $('avatar-zoom').value = String(crop.zoom);
      redrawCrop();
    }, { passive: false });

    $('btn-avatar-save').addEventListener('click', () => {
      if (!crop.img) return;
      const out = document.createElement('canvas');
      out.width = out.height = 256;
      drawCrop(out.getContext('2d'), 256);
      const data = out.toDataURL('image/jpeg', 0.85);
      LS.set(AVATAR_KEY, data);
      renderMyAvatar();
      pushProfile();
      close();
      toast('Аватарку збережено!');
      vibrate(15);
    });
    $('btn-avatar-reset').addEventListener('click', () => {
      LS.del(AVATAR_KEY);
      renderMyAvatar();
      pushProfile();
      close();
      toast('Аватарку прибрано');
    });
  }

  // =====================================================================
  // РЕЖИМИ
  // =====================================================================
  const BLIND_KEY = 'songrate_blind';
  const modeAudio = new Audio();
  modeAudio.preload = 'auto';
  let snippetTimer = null;

  function stopModeAudio() {
    clearTimeout(snippetTimer);
    modeAudio.pause();
    document.querySelectorAll('.is-audio-playing').forEach((el) => el.classList.remove('is-audio-playing'));
  }

  function playPreview(url, el, fromSec = 0, lengthSec = 0) {
    stopModeAudio();
    if (!url) { toast('Для цього треку немає прев\'ю'); return; }
    modeAudio.volume = State.volume ?? 0.8;
    if (modeAudio.getAttribute('src') !== url) modeAudio.src = url;
    const go = () => {
      try { modeAudio.currentTime = fromSec; } catch (e) {}
      modeAudio.play().catch(() => {});
      if (el) el.classList.add('is-audio-playing');
      if (lengthSec) snippetTimer = setTimeout(stopModeAudio, lengthSec * 1000);
    };
    if (modeAudio.readyState >= 1) go(); else modeAudio.addEventListener('loadedmetadata', go, { once: true });
  }
  modeAudio.addEventListener('ended', () => stopModeAudio());

  // Будь-який перехід між екранами зупиняє звук режимів
  if (typeof window.showView === 'function') {
    const origShowView = window.showView;
    window.showView = function (viewId, pushHistory) {
      stopModeAudio();
      document.body.classList.toggle('sr-blind-active', viewId === 'view-rating' && LS.get(BLIND_KEY, false));
      return origShowView.call(this, viewId, pushHistory);
    };
  }

  const MODES = [
    { id: 'roulette', icon: 'dice', title: 'Рулетка', desc: 'Крутиш — і оцінюєш альбом, який випав' },
    { id: 'battle', icon: 'swords', title: 'Батл треків', desc: 'Треки альбому б\'ються попарно. Хто переможе?' },
    { id: 'quiz', icon: 'headphones', title: 'Вгадай трек', desc: '5 секунд уривку з твоїх оцінених треків і схожих' },
    { id: 'blind', icon: 'eyeoff', title: 'Сліпе оцінювання', desc: 'Без обкладинки і назв — тільки музика', toggle: true }
  ];

  function renderModes() {
    const grid = $('modes-grid');
    if (!grid) return;
    grid.innerHTML = '';
    MODES.forEach((m) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'mode-card frosted mode-' + m.id;
      const on = m.toggle && LS.get(BLIND_KEY, false);
      card.innerHTML = `
        <span class="mode-emoji">${SRIcon(m.icon)}</span>
        <span class="mode-title">${m.title}</span>
        <span class="mode-desc">${m.desc}</span>
        ${m.toggle ? `<span class="mode-switch ${on ? 'is-on' : ''}"><span></span></span>` : '<span class="mode-go">Грати →</span>'}
      `;
      card.addEventListener('click', () => onModeClick(m.id));
      grid.appendChild(card);
    });
  }

  function onModeClick(id) {
    vibrate(10);
    if (id === 'blind') {
      const on = !LS.get(BLIND_KEY, false);
      LS.set(BLIND_KEY, on);
      renderModes();
      document.body.classList.toggle('sr-blind-on', on);
      toast(on ? 'Сліпе оцінювання увімкнено — обкладинку й назви побачиш у кінці' : 'Сліпе оцінювання вимкнено');
    } else if (id === 'roulette') {
      runRoulette();
    } else if (id === 'battle') {
      openPicker('Батл треків: вибери альбом', startBattle);
    } else if (id === 'quiz') {
      if (window.SRSmart && SRSmart.startPersonalQuiz) SRSmart.startPersonalQuiz();
      else openPicker('Вгадай трек: вибери альбом', startQuiz);
    }
  }

  // ---------- Випадковий альбом ----------
  function artistPool() {
    try { return Object.values(GENRE_ARTIST_MAP).flat(); } catch (e) { return ['Tame Impala', 'Kendrick Lamar', 'Daft Punk', 'The Weeknd']; }
  }

  async function randomAlbums(n = 8) {
    const artists = shuffle(artistPool()).slice(0, 3);
    const lists = await Promise.all(artists.map((a) => MusicAPI.searchAlbums(a, 10)));
    const seen = new Set();
    return shuffle(lists.flat().filter((it) => {
      if (!it.collectionId || seen.has(it.collectionId) || (it.trackCount || 0) < 4) return false;
      seen.add(it.collectionId);
      return true;
    })).slice(0, n);
  }

  const art = (it, size = 600) => (it.artworkUrl100 ? thumbArt(it.artworkUrl100, size) : 'icons/album-placeholder.svg');

  // ---------- Рулетка ----------
  async function runRoulette() {
    const overlay = document.createElement('div');
    overlay.className = 'roulette-overlay';
    overlay.innerHTML = `
      <div class="roulette-card frosted">
        <div class="roulette-window"><div class="roulette-strip"></div></div>
        <div class="roulette-meta"><span class="roulette-title">Крутимо...</span><span class="roulette-artist"></span></div>
        <div class="roulette-actions hidden">
          <button class="btn btn-inactive" data-act="again">${SRIcon('dice')} Ще раз</button>
          <button class="btn btn-inactive" data-act="open">Відкрити</button>
          <button class="btn btn-primary" data-act="rate">Оцінити</button>
        </div>
        <button class="icon-btn roulette-close" data-act="close" aria-label="Закрити"><img src="icons/close.svg" alt="" class="svg-icon"></button>
      </div>`;
    document.body.appendChild(overlay);
    const strip = overlay.querySelector('.roulette-strip');
    let chosen = null;

    const spin = async () => {
      overlay.querySelector('.roulette-actions').classList.add('hidden');
      overlay.querySelector('.roulette-title').textContent = 'Крутимо...';
      overlay.querySelector('.roulette-artist').textContent = '';
      const albums = await randomAlbums(10);
      if (!overlay.isConnected) return;
      if (!albums.length) { overlay.querySelector('.roulette-title').textContent = 'Не вдалося знайти альбоми'; return; }
      chosen = albums[albums.length - 1];
      // Стрічка обкладинок: кілька кіл і зупинка на вибраному
      const seq = [];
      for (let r = 0; r < 4; r++) seq.push(...albums);
      strip.style.transition = 'none';
      strip.style.transform = 'translateX(0)';
      strip.innerHTML = seq.map((a) => `<img src="${esc(art(a, 300))}" alt="" onerror="this.src='icons/album-placeholder.svg'">`).join('');
      void strip.offsetWidth;
      const imgW = strip.firstElementChild.getBoundingClientRect().width || 180;
      const cell = imgW + 16;
      const win = overlay.querySelector('.roulette-window').clientWidth;
      const target = (seq.length - 1) * cell - (win - imgW) / 2;
      strip.style.transition = 'transform 3.2s cubic-bezier(0.12, 0.7, 0.1, 1)';
      strip.style.transform = `translateX(${-target}px)`;
      // "Клацання" поки крутиться
      let ticks = 0;
      const tick = setInterval(() => { if (++ticks > 14) clearInterval(tick); vibrate(5); }, 180);
      setTimeout(() => {
        if (!overlay.isConnected) return;
        overlay.querySelector('.roulette-title').textContent = chosen.collectionName;
        overlay.querySelector('.roulette-artist').textContent = chosen.artistName;
        overlay.querySelector('.roulette-actions').classList.remove('hidden');
        strip.lastElementChild.classList.add('is-chosen');
        vibrate([20, 40, 30]);
      }, 3300);
    };

    overlay.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (e.target === overlay || act === 'close') overlay.remove();
      else if (act === 'again') spin();
      else if (act === 'open' && chosen) { overlay.remove(); openAlbumPage(chosen.collectionId); }
      else if (act === 'rate' && chosen) { overlay.remove(); startAlbumRating(chosen.collectionId); }
    });
    spin();
  }

  // ---------- Вибір альбому ----------
  let pickerCb = null;
  let pickerSeq = 0;

  // Уже оцінені альбоми (з історії) — їх зручно брати для режимів, навіть якщо пошук iTunes їх не знаходить
  function ratedAlbums(q = '') {
    const hist = (typeof State !== 'undefined' && State.ratingsHistory) || [];
    const seen = new Set(), out = [];
    const needle = q.toLowerCase();
    for (const h of hist) {
      if (!h || h.isSingleTrack || !h.albumId || seen.has(String(h.albumId))) continue;
      if (Array.isArray(h.tracks) && h.tracks.length < 2) continue;
      if (needle && !`${h.title} ${h.artist}`.toLowerCase().includes(needle)) continue;
      seen.add(String(h.albumId));
      out.push({ collectionId: h.albumId, collectionName: h.title, artistName: h.artist, artworkUrl100: h.artwork, trackCount: Array.isArray(h.tracks) ? h.tracks.length : 0, rated: true });
    }
    return out;
  }

  function openPicker(title, cb) {
    pickerCb = cb;
    $('picker-title').textContent = title;
    $('picker-input').value = '';
    $('modal-picker').classList.remove('hidden');
    const mine = ratedAlbums().slice(0, 8);
    renderPickerList(mine.length ? [] : null, '', mine);
    // Одразу кілька пропозицій
    const seq = ++pickerSeq;
    randomAlbums(6).then((list) => { if (seq === pickerSeq) renderPickerList(list, 'Можна вибрати з цих:', mine); });
    setTimeout(() => $('picker-input').focus(), 50);
  }

  // mine — оцінені альбоми, показуються першими; list — результати пошуку / пропозиції
  function renderPickerList(list, caption, mine = []) {
    const box = $('picker-results');
    const own = new Set(mine.map((m) => String(m.collectionId)));
    if (list) list = list.filter((it) => !own.has(String(it.collectionId)));
    if (list === null && !mine.length) { box.innerHTML = '<p class="item-sub">Шукаємо альбоми...</p>'; return; }
    if (!mine.length && !list.length) { box.innerHTML = '<p class="item-sub">Нічого не знайдено</p>'; return; }
    box.innerHTML = '';
    if (mine.length) box.insertAdjacentHTML('beforeend', '<p class="item-sub picker-caption">З твоїх оцінених:</p>');
    mine.forEach((it) => addPickerRow(box, it));
    if (list === null) { box.insertAdjacentHTML('beforeend', '<p class="item-sub picker-caption">Шукаємо ще...</p>'); return; }
    if (list.length && caption) box.insertAdjacentHTML('beforeend', `<p class="item-sub picker-caption">${esc(caption)}</p>`);
    list.forEach((it) => addPickerRow(box, it));
  }

  function addPickerRow(box, it) {
    {
      const row = document.createElement('div');
      row.className = 'dropdown-item';
      row.innerHTML = `
        <img src="${esc(art(it, 120))}" alt="" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='icons/album-placeholder.svg'">
        <div class="item-info">
          <span class="item-title">${esc(it.collectionName)}</span>
          <span class="item-sub">${esc(it.artistName)} · ${it.trackCount || '?'} треків</span>
        </div>`;
      row.addEventListener('click', () => choosePicked(it.collectionId));
      box.appendChild(row);
    }
  }

  function choosePicked(id) {
    $('modal-picker').classList.add('hidden');
    const cb = pickerCb;
    pickerCb = null;
    if (cb) cb(id);
  }

  function initPicker() {
    const modal = $('modal-picker');
    if (!modal) return;
    const close = () => { modal.classList.add('hidden'); pickerCb = null; };
    $('btn-close-picker').addEventListener('click', close);
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
    let t = null;
    $('picker-input').addEventListener('input', (e) => {
      clearTimeout(t);
      const q = e.target.value.trim();
      if (q.length < 2) return;
      const mine = ratedAlbums(q);
      renderPickerList(null, '', mine);   // оцінені з історії — миттєво, без очікування iTunes
      t = setTimeout(async () => {
        const seq = ++pickerSeq;
        const { list, busy } = await MusicAPI.findAlbums(q);
        if (seq !== pickerSeq) return;
        const found = list.filter((it) => (it.trackCount || 0) >= 2).slice(0, 30);
        renderPickerList(found, '', mine);
        if (busy && !found.length) $('picker-results').insertAdjacentHTML('beforeend', '<p class="item-sub">Apple просить зачекати: забагато запитів. Спробуй за хвилину.</p>');
      }, 500);
    });
    $('btn-picker-random').addEventListener('click', async () => {
      const list = await randomAlbums(1);
      if (list[0]) choosePicked(list[0].collectionId); else toast('Не вдалося знайти альбом');
    });
    document.querySelectorAll('.mode-exit').forEach((b) => b.addEventListener('click', () => {
      stopModeAudio();
      showView('view-home');
    }));
  }

  async function loadAlbumForMode(id, minTracks) {
    toast('Завантажуємо альбом...');
    const album = await MusicAPI.getAlbumWithTracks(id);
    if (!album) { toast('Не вдалося завантажити альбом'); return null; }
    const playable = album.tracks.filter((t) => t.previewUrl);
    if (playable.length < minTracks) {
      toast(`Потрібно щонайменше ${minTracks} треки з прев'ю — вибери інший альбом`);
      return null;
    }
    return { ...album, tracks: playable };
  }

  // ---------- Батл треків ----------
  const battle = { album: null, round: [], next: [], idx: 0, roundNo: 1, done: 0, total: 0, out: [] };

  async function startBattle(albumId, updateUrl = true) {
    const album = await loadAlbumForMode(albumId, 2);
    if (!album) return;
    if (updateUrl === true) setUrl(`battle=${encodeURIComponent(albumId)}`);
    Object.assign(battle, {
      album, round: shuffle(album.tracks), next: [], idx: 0, roundNo: 1, done: 0,
      total: album.tracks.length - 1, out: []
    });
    $('battle-album-title').textContent = `${album.title}`;
    showView('view-battle');
    renderMatch();
  }

  function roundName() {
    const left = battle.round.length;
    if (left === 2) return 'Фінал';
    if (left <= 4) return 'Півфінал';
    if (left <= 8) return 'Чвертьфінал';
    return `Раунд ${battle.roundNo}`;
  }

  function renderMatch() {
    // Непарний трек проходить далі без бою
    if (battle.idx === battle.round.length - 1) {
      battle.next.push(battle.round[battle.idx]);
      battle.idx++;
    }
    if (battle.idx >= battle.round.length) {
      battle.round = battle.next;
      battle.next = [];
      battle.idx = 0;
      battle.roundNo++;
      if (battle.round.length === 1) { renderBattleWinner(); return; }
      return renderMatch();
    }
    const a = battle.round[battle.idx], b = battle.round[battle.idx + 1];
    $('battle-round-label').textContent = roundName();
    $('battle-hint').textContent = 'Послухай обидва треки і вибери кращий';
    $('battle-progress').style.width = `${(battle.done / Math.max(1, battle.total)) * 100}%`;
    const arena = $('battle-arena');
    arena.innerHTML = '';
    [a, b].forEach((t, side) => {
      const card = document.createElement('div');
      card.className = 'battle-card frosted ' + (side ? 'is-right' : 'is-left');
      card.innerHTML = `
        <div class="battle-cover">
          <img src="${esc(thumbArt(battle.album.artwork, 300))}" alt="" decoding="async" onerror="this.src='icons/album-placeholder.svg'">
          <button class="playback-btn battle-play" aria-label="Слухати"><img src="icons/play.svg" alt="" class="svg-icon"></button>
        </div>
        <div class="battle-title">${document.body.classList.contains('sr-blind-on') ? (side ? 'Трек B' : 'Трек A') : esc(t.title)}</div>
        <button class="btn btn-primary battle-pick">Цей краще</button>`;
      card.querySelector('.battle-play').addEventListener('click', (e) => {
        e.stopPropagation();
        if (card.classList.contains('is-audio-playing')) stopModeAudio();
        else playPreview(t.previewUrl, card, 0, 0);
      });
      card.querySelector('.battle-pick').addEventListener('click', () => pickWinner(side));
      arena.appendChild(card);
      if (side === 0) {
        const vs = document.createElement('div');
        vs.className = 'battle-vs';
        vs.textContent = 'VS';
        arena.appendChild(vs);
      }
    });
  }

  function pickWinner(side) {
    stopModeAudio();
    vibrate(15);
    const a = battle.round[battle.idx], b = battle.round[battle.idx + 1];
    const win = side ? b : a, lose = side ? a : b;
    battle.next.push(win);
    battle.out.push({ track: lose, round: battle.roundNo });
    battle.done++;
    const cards = $('battle-arena').querySelectorAll('.battle-card');
    cards[side].classList.add('is-winner');
    cards[side ? 0 : 1].classList.add('is-loser');
    battle.idx += 2;
    setTimeout(renderMatch, 650);
  }

  function renderBattleWinner() {
    const winner = battle.round[0];
    $('battle-round-label').textContent = 'Результат';
    $('battle-hint').textContent = 'Ось як ти розставив треки';
    $('battle-progress').style.width = '100%';
    // Рейтинг: переможець, потім за тим, в якому раунді вилетіли (пізніше — вище)
    const ranking = [winner, ...battle.out.slice().sort((x, y) => y.round - x.round).map((o) => o.track)];
    const arena = $('battle-arena');
    arena.innerHTML = `
      <div class="battle-result">
        <div class="battle-trophy">${SRIcon('trophy')}</div>
        <div class="battle-cover big"><img src="${esc(thumbArt(battle.album.artwork, 600))}" alt="" decoding="async"></div>
        <div class="battle-winner-label">Твій найкращий трек</div>
        <div class="battle-winner-title">${esc(winner.title)}</div>
        <ol class="battle-ranking">${ranking.map((t, i) => `<li><span>${i + 1}</span>${esc(t.title)}</li>`).join('')}</ol>
        <div class="battle-actions">
          <button class="btn btn-inactive" data-act="again">${SRIcon('swords')} Ще раз</button>
          <button class="btn btn-inactive" data-act="other">Інший альбом</button>
          <button class="btn btn-primary" data-act="rate">Оцінити альбом</button>
        </div>
      </div>`;
    playPreview(winner.previewUrl, null, 0, 0);
    vibrate([30, 50, 30, 50, 60]);
    arena.querySelector('[data-act="again"]').onclick = () => startBattle(battle.album.id);
    arena.querySelector('[data-act="other"]').onclick = () => openPicker('Батл треків: вибери альбом', startBattle);
    arena.querySelector('[data-act="rate"]').onclick = () => startAlbumRating(battle.album.id);
  }

  // ---------- Вгадай трек ----------
  const quiz = { album: null, order: [], q: 0, total: 10, score: 0, correct: 0, streak: 0, startedAt: 0, answered: false, extra: 0 };

  async function startQuiz(albumId, updateUrl = true) {
    const album = await loadAlbumForMode(albumId, 4);
    if (!album) return;
    if (updateUrl === true) setUrl(`quiz=${encodeURIComponent(albumId)}`);
    const total = Math.min(10, album.tracks.length);
    Object.assign(quiz, { album, order: shuffle(album.tracks).slice(0, total), q: 0, total, score: 0, correct: 0, streak: 0 });
    showView('view-quiz');
    renderQuestion();
  }

  function playQuizSnippet(len) {
    const t = quiz.order[quiz.q];
    const start = 3 + Math.random() * 18;
    playPreview(t.previewUrl, $('quiz-disc'), start, len);
  }

  function renderQuestion() {
    const t = quiz.order[quiz.q];
    quiz.answered = false;
    quiz.extra = 0;
    $('quiz-round-label').textContent = `Питання ${quiz.q + 1} з ${quiz.total}`;
    const others = shuffle(quiz.album.tracks.filter((x) => x.id !== t.id)).slice(0, 3);
    const options = shuffle([t, ...others]);
    const stage = $('quiz-stage');
    stage.innerHTML = `
      <div class="quiz-head">
        <span class="badge-tag">${SRIcon('headphones')} Вгадай трек</span>
        <div class="quiz-score"><b id="quiz-score">${quiz.score}</b> очок${quiz.streak > 1 ? ` · ${SRIcon('flame')} ${quiz.streak}` : ''}</div>
      </div>
      <div class="quiz-disc-wrap">
        <button class="quiz-disc" id="quiz-disc" aria-label="Слухати уривок">
          <img src="${esc(thumbArt(quiz.album.artwork, 400))}" alt="" decoding="async" onerror="this.src='icons/album-placeholder.svg'">
          <span class="quiz-disc-hole"></span>
        </button>
      </div>
      <p class="view-subtitle quiz-album">${esc(quiz.album.title)} — ${esc(quiz.album.artist)}</p>
      <div class="quiz-options">${options.map((o) => `<button class="btn btn-inactive quiz-opt" data-id="${esc(o.id)}">${esc(o.title)}</button>`).join('')}</div>
      <div class="quiz-footer">
        <button class="btn btn-inactive" id="quiz-more"><img src="icons/play.svg" alt="" class="svg-icon btn-icon">Ще 5 секунд (−25)</button>
      </div>`;
    $('quiz-disc').addEventListener('click', () => playQuizSnippet(5));
    $('quiz-more').addEventListener('click', () => {
      if (quiz.answered) return;
      quiz.extra++;
      playQuizSnippet(5 + quiz.extra * 5);
    });
    stage.querySelectorAll('.quiz-opt').forEach((btn) => btn.addEventListener('click', () => answer(btn, String(t.id))));
    quiz.startedAt = performance.now();
    playQuizSnippet(5);
  }

  function answer(btn, rightId) {
    if (quiz.answered) return;
    quiz.answered = true;
    stopModeAudio();
    const ok = btn.dataset.id === rightId;
    const secs = (performance.now() - quiz.startedAt) / 1000;
    $('quiz-stage').querySelectorAll('.quiz-opt').forEach((b) => {
      b.disabled = true;
      if (b.dataset.id === rightId) b.classList.add('is-right');
    });
    if (ok) {
      quiz.streak++;
      quiz.correct++;
      const pts = Math.max(20, 100 + Math.max(0, 50 - Math.round(secs * 5)) - quiz.extra * 25 + (quiz.streak > 1 ? 10 * (quiz.streak - 1) : 0));
      quiz.score += pts;
      btn.classList.add('is-right');
      vibrate(20);
      toast(quiz.streak > 2 ? `+${pts} · серія ${quiz.streak}` : `+${pts}`);
    } else {
      quiz.streak = 0;
      btn.classList.add('is-wrong');
      vibrate([40, 40, 40]);
    }
    $('quiz-score').textContent = quiz.score;
    const footer = $('quiz-stage').querySelector('.quiz-footer');
    footer.innerHTML = `<button class="btn btn-primary" id="quiz-next">${quiz.q + 1 < quiz.total ? 'Далі →' : 'Результат'}</button>`;
    $('quiz-next').addEventListener('click', () => {
      quiz.q++;
      if (quiz.q < quiz.total) renderQuestion(); else renderQuizResult();
    });
    // Правильний трек грає ще раз — щоб запам'ятати
    const t = quiz.order[quiz.q];
    playPreview(t.previewUrl, null, 0, 6);
  }

  function renderQuizResult() {
    const key = 'songrate_quiz_best';
    const best = LS.get(key, {});
    const prev = best[quiz.album.id] || 0;
    const isRecord = quiz.score > prev;
    if (isRecord) { best[quiz.album.id] = quiz.score; LS.set(key, best); }
    const ratio = quiz.correct / quiz.total;
    const verdict = ratio === 1 ? 'Ти знаєш цей альбом напам\'ять' : ratio >= 0.7 ? 'Справжній фанат' : ratio >= 0.4 ? 'Непогано, але є куди рости' : 'Схоже, альбом варто переслухати';
    $('quiz-round-label').textContent = 'Результат';
    $('quiz-stage').innerHTML = `
      <div class="battle-result">
        <div class="battle-trophy">${SRIcon(ratio >= 0.7 ? 'trophy' : 'headphones')}</div>
        <div class="quiz-final-score">${quiz.score}</div>
        <div class="battle-winner-label">${quiz.correct} з ${quiz.total} правильно${isRecord ? ' · новий рекорд!' : prev ? ` · рекорд ${prev}` : ''}</div>
        <div class="battle-winner-title">${verdict}</div>
        <div class="battle-actions">
          <button class="btn btn-inactive" data-act="again">${SRIcon('refresh')} Ще раз</button>
          <button class="btn btn-inactive" data-act="other">Інший альбом</button>
          <button class="btn btn-primary" data-act="rate">Оцінити альбом</button>
        </div>
      </div>`;
    vibrate(isRecord ? [30, 50, 30, 50, 80] : 20);
    const s = $('quiz-stage');
    s.querySelector('[data-act="again"]').onclick = () => startQuiz(quiz.album.id);
    s.querySelector('[data-act="other"]').onclick = () => openPicker('Вгадай трек: вибери альбом', startQuiz);
    s.querySelector('[data-act="rate"]').onclick = () => startAlbumRating(quiz.album.id);
  }

  // =====================================================================
  // Повзунок гучності у верхній панелі режимів (батл, вікторина): та сама гучність, що й у студії оцінювання
  function initModeVolume() {
    document.querySelectorAll('#view-battle .rating-top-bar, #view-quiz .rating-top-bar').forEach((bar) => {
      if (bar.querySelector('.mode-vol')) return;
      const box = document.createElement('div');
      box.className = 'mode-vol';
      box.innerHTML = `
        <button type="button" class="mode-vol-btn" aria-label="Вимкнути звук">
          <img src="icons/volume.svg" alt="" class="svg-icon vol-on"><img src="icons/volume-mute.svg" alt="" class="svg-icon vol-off">
        </button>
        <input type="range" class="mode-vol-range" min="0" max="100" step="1" value="${Math.round((State.volume ?? 0.5) * 100)}" aria-label="Гучність">`;
      bar.appendChild(box);
      const range = box.querySelector('input');
      let last = 0.5;
      range.addEventListener('input', () => { if (window.srApplyVolume) window.srApplyVolume(range.value / 100); });
      box.querySelector('button').addEventListener('click', () => {
        const cur = State.volume ?? 0.5;
        if (cur > 0) { last = cur; window.srApplyVolume(0); } else window.srApplyVolume(last || 0.5);
      });
    });
  }
  const setAudioVolume = (p) => { modeAudio.volume = p; };
  window.SRModes = { startBattle, startQuiz, setAudioVolume };
  window.SR = {
    fillAvatar,
    onAuthChange,
    onUsernameChange: () => { renderMyAvatar(); pushProfile(); },
    onProfileRender: renderMyAvatar,
    renderModes,
    myAvatar,
    playPreview,
    stopModeAudio,
    isBlind: () => !!LS.get(BLIND_KEY, false),
    setBlind: (on) => { LS.set(BLIND_KEY, !!on); renderModes(); document.body.classList.toggle('sr-blind-on', !!on); }
  };

  function init() {
    initAvatarUI();
    initPicker();
    initModeVolume();
    renderModes();
    renderMyAvatar();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
