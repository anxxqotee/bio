// SongRate — Spotify: улюблені й нові збережені треки з пропозицією їх оцінити.
// Вхід — PKCE, без серверу й без Client Secret. Інструкція з налаштування — нижче, біля SPOTIFY.
(() => {
  const SPOTIFY = {
    // Client ID з developer.spotify.com/dashboard (Redirect URI там: https://haiduk.top/SongRate/)
    clientId: '4a01e0af1e5f498cafa162fd387cdaaa',
    // Кому показувати кнопку входу: SHA-256 від IP-адреси. Порожньо — нікому.
    //   printf '%s' '1.2.3.4' | sha256sum
    // Це лише ховає кнопку. Справжній захист — список користувачів у налаштуваннях застосунку Spotify.
    ipHashes: ['2ad5740c1b1f48f73619b6d44dacccfb40ad859acd776e5138f3f4b69bdedd84'],
  };
  const KEY = 'songrate_spotify', SKIP = 'songrate_spotify_skip', PKCE = 'songrate_spotify_pkce';
  const redirectUri = location.origin + location.pathname;
  const $ = (id) => document.getElementById(id);
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  if (!SPOTIFY.clientId) return;

  const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const sha = (text) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));

  async function allowedIp() {
    if (!SPOTIFY.ipHashes.length) return false;
    try {
      const { ip } = await (await fetch('https://api.ipify.org?format=json')).json();
      const hex = [...new Uint8Array(await sha(ip))].map((b) => b.toString(16).padStart(2, '0')).join('');
      return SPOTIFY.ipHashes.includes(hex);
    } catch (e) { return false; }
  }

  // ---------- вхід ----------
  async function login() {
    const verifier = b64(crypto.getRandomValues(new Uint8Array(48)));
    const state = b64(crypto.getRandomValues(new Uint8Array(12)));
    sessionStorage.setItem(PKCE, JSON.stringify({ verifier, state }));
    location.assign('https://accounts.spotify.com/authorize?' + new URLSearchParams({
      response_type: 'code', client_id: SPOTIFY.clientId, redirect_uri: redirectUri, state,
      scope: 'user-top-read user-library-read', code_challenge_method: 'S256', code_challenge: b64(await sha(verifier)),
    }));
  }
  async function token(params) {
    const r = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST', body: new URLSearchParams({ client_id: SPOTIFY.clientId, ...params }),
    });
    if (!r.ok) throw new Error(`token ${r.status}`);
    const t = await r.json();
    const saved = { access: t.access_token, refresh: t.refresh_token || read(KEY, {}).refresh, until: Date.now() + (t.expires_in - 60) * 1000 };
    write(KEY, saved);
    return saved;
  }
  async function finishLogin() {
    const q = new URLSearchParams(location.search);
    const pkce = JSON.parse(sessionStorage.getItem(PKCE) || 'null');
    if (!pkce || q.get('state') !== pkce.state) return;
    sessionStorage.removeItem(PKCE);
    history.replaceState(history.state, '', location.pathname);
    if (!q.get('code')) { showToast('Вхід через Spotify скасовано'); return; }
    try {
      await token({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: redirectUri, code_verifier: pkce.verifier });
      showToast('Spotify підключено');
    } catch (e) { console.error('SongRate Spotify:', e); showToast('Не вдалося увійти в Spotify'); }
  }
  function logout() {
    try { localStorage.removeItem(KEY); } catch (e) {}
    $('spotify-new')?.remove();
    profile();
  }
  async function api(path) {
    let t = read(KEY, null);
    if (!t) return null;
    if (Date.now() > t.until) t = await token({ grant_type: 'refresh_token', refresh_token: t.refresh });
    const r = await fetch(`https://api.spotify.com/v1/${path}`, { headers: { Authorization: `Bearer ${t.access}` } });
    if (!r.ok) throw Object.assign(new Error(`spotify ${r.status}`), { status: r.status });
    return r.json();
  }

  // ---------- треки ----------
  const norm = (s) => String(s || '').toLowerCase().replace(/\s*[([].*?[)\]]/g, '').replace(/\s+-\s+.*$/, '').replace(/[^\p{L}\p{N}]+/gu, '');
  const rated = (t) => State.ratingsHistory.some((h) => norm(h.title) === norm(t.name) && norm(h.artist).includes(norm(t.artists[0].name)));
  let saved = [], top = [];
  let status = '';   // що відповів Spotify — показуємо в профілі, щоб не гадати

  // оцінювання і прев'ю в SongRate живуть на iTunes, тож шукаємо там той самий трек
  async function rate(t, button) {
    button.disabled = true;
    try {
      const term = encodeURIComponent(`${t.artists[0].name} ${t.name}`);
      const { results = [] } = await (await fetch(`https://itunes.apple.com/search?term=${term}&entity=song&limit=10`)).json();
      const it = results.find((x) => norm(x.trackName) === norm(t.name) && norm(x.artistName).includes(norm(t.artists[0].name)));
      if (!it) { showToast('Цього треку немає в каталозі, оцінити не вийде'); return; }
      startSingleTrackRating({
        id: it.trackId, title: it.trackName, artist: it.artistName, albumTitle: it.collectionName || 'Сингл',
        genre: it.primaryGenreName || 'Музика', previewUrl: it.previewUrl,
        artwork: it.artworkUrl100 ? it.artworkUrl100.replace('100x100bb', '1000x1000bb') : 'icons/album-placeholder.svg',
      });
    } catch (e) { showToast('Не вдалося знайти трек'); } finally { button.disabled = false; }
  }

  function row(t) {
    const el = document.createElement('div');
    el.className = 'history-item-card frosted';
    el.innerHTML = `
      <img src="${escapeHTML(t.album.images.at(-1)?.url || 'icons/album-placeholder.svg')}" class="history-thumb" alt="" loading="lazy">
      <div class="item-info"><span class="item-title">${escapeHTML(t.name)}</span><span class="item-sub">${escapeHTML(t.artists.map((a) => a.name).join(', '))}</span></div>
      <button type="button" class="btn btn-inactive sp-rate">Оцінити</button>
      <button type="button" class="btn btn-inactive history-delete sp-skip" aria-label="Не пропонувати"><img src="icons/close.svg" alt="" class="svg-icon"></button>`;
    el.querySelector('.sp-rate').addEventListener('click', (e) => rate(t, e.currentTarget));
    el.querySelector('.sp-skip').addEventListener('click', () => { write(SKIP, [...read(SKIP, []), t.id].slice(-500)); render(); });
    return el;
  }

  function render() {
    $('spotify-new')?.remove();
    const skip = new Set(read(SKIP, []));
    const fresh = (t) => t && !skip.has(t.id) && !rated(t);
    const added = saved.filter(fresh).slice(0, 5);
    const ids = new Set(added.map((t) => t.id));
    const loved = top.filter((t) => fresh(t) && !ids.has(t.id)).slice(0, 5);
    const host = document.querySelector('.home-main-col');
    if (!host || (!added.length && !loved.length)) return;
    const box = document.createElement('div');
    box.id = 'spotify-new';
    for (const [title, list] of [['Нещодавно додані у Spotify', added], ['Зараз слухаєш найчастіше', loved]]) {
      if (!list.length) continue;
      const h = document.createElement('h3');
      h.className = 'section-title';
      h.textContent = title;
      box.append(h, ...list.map(row));
    }
    host.prepend(box);
  }

  // чому запит не пройшов — зрозумілими словами
  function reason(e) {
    if (e.status === 403) return 'Spotify не пускає (403). Додай цей акаунт у User Management застосунку; у власника застосунку має бути Premium.';
    if (e.status === 429) return 'Spotify просить зачекати: забагато запитів (429).';
    if (e.status === 401 || String(e.message).startsWith('token')) return 'Вхід прострочився. Відключи Spotify й увійди знову.';
    return `Не вдалося звʼязатися зі Spotify (${e.status || e.message}).`;
  }
  async function load() {
    if (!read(KEY, null)) return;
    status = 'Завантажуємо треки…';
    // запити незалежні: якщо один не пройшов, другий усе одно покажемо
    const [lib, best] = await Promise.allSettled([api('me/tracks?limit=50'), api('me/top/tracks?limit=20&time_range=short_term')]);
    saved = lib.value ? lib.value.items.map((i) => i.track || i.item).filter(Boolean) : [];
    top = best.value ? best.value.items : [];
    const failed = [lib, best].find((r) => r.status === 'rejected');
    if (failed) console.error('SongRate Spotify:', failed.reason);
    status = failed ? reason(failed.reason) : '';
    if (lib.value || best.value) status = `Отримано: ${saved.length} збережених, ${top.length} найчастіших.${status ? ' ' + status : ''}`;
    if (failed) showToast(reason(failed.reason));
    render();
    profile();
  }

  // ---------- кнопка в профілі ----------
  let allowed = null;
  async function profile() {
    const host = $('bg-settings');
    if (!host) return;
    const connected = !!read(KEY, null);
    if (!connected) allowed = allowed ?? allowedIp();
    const show = connected || await allowed;
    $('spotify-settings')?.remove();
    if (!show) return;
    const box = document.createElement('div');
    box.id = 'spotify-settings';
    box.className = 'profile-settings-block';
    box.innerHTML = `<h3 class="section-title">Spotify</h3>
      <div class="bg-modes"><button type="button" class="btn ${connected ? 'btn-inactive' : 'btn-primary'}">${connected ? 'Відключити Spotify' : 'Увійти через Spotify'}</button>${connected
        ? '<button type="button" class="btn btn-primary sp-show">Показати треки</button>' : ''}</div>${connected && status ? `<p class="item-sub">${escapeHTML(status)}</p>` : ''}`;
    box.querySelector('button').addEventListener('click', connected ? logout : login);
    box.querySelector('.sp-show')?.addEventListener('click', async () => {
      await load();
      if (!$('spotify-new')) { showToast('Пропонувати поки нічого: треків немає або всі вже оцінені'); return; }
      showView('view-home');
    });
    host.before(box);
  }

  const onView = () => {
    if (!$('view-profile').classList.contains('hidden')) profile();
    else if (!$('view-home').classList.contains('hidden') && (saved.length || top.length)) render();
  };
  for (const id of ['view-profile', 'view-home']) new MutationObserver(onView).observe($(id), { attributes: true, attributeFilter: ['class'] });
  finishLogin().then(() => { load(); onView(); });
})();
