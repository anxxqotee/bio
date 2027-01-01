// ---------- допоміжне для пошуку ----------
const searchCache = new Map();
let busyHits = 0;   // скільки разів Apple відмовив через частоту запитів

async function itunes(path, params) {
  const url = `https://itunes.apple.com/${path}?${new URLSearchParams(params)}`;
  if (searchCache.has(url)) return searchCache.get(url);
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`itunes ${res.status}`);
    const list = (await res.json()).results || [];
    if (searchCache.size > 200) searchCache.clear();
    searchCache.set(url, list);
    return list;
  } catch (e) { busyHits++; return []; }
}
// те, чого немає в американському каталозі, шукаємо в українському
async function itunesLookup(params) {
  const us = await itunes('lookup', params);
  return us.length > 1 || (us.length && !params.entity) ? us : [...(await itunes('lookup', { ...params, country: 'UA' })), ...us].filter(Boolean);
}

const plain = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/ё/g, 'е').replace(/\$/g, 's')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// одна помилка в довгому слові — не привід нічого не знайти
function close(a, b) {
  if (a.length < 4 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
}
// наскільки результат відповідає запиту: 0 — якогось слова запиту в ньому немає
function match(query, item) {
  const q = plain(query);
  const title = plain((item.trackName || item.collectionName || item.artistName || '').replace(/\s+-\s+(single|ep)$/i, ''));
  const words = `${title} ${plain(item.artistName)} ${plain(item.collectionName)}`.split(' ');
  let score = 0;
  for (const t of q.split(' ')) {
    if (words.includes(t)) score += 3;
    else if (words.some((w) => w.startsWith(t))) score += 2;
    else if (words.some((w) => close(t, w))) score += 1;
    else return 0;
  }
  if (title === q) score += 6;
  else if (title.startsWith(q)) score += 3;
  return score;
}
const apiBusy = () => busyHits;
const strong = (query, list) => list.some((x) => match(query, x) >= plain(query).split(' ').length * 3);
function rank(query, list, key) {
  const seen = new Set();
  return list
    .filter((x) => x[key] && !seen.has(x[key]) && seen.add(x[key]))
    // збіг лише частини слів теж трохи піднімає; однакові бали — порядок Apple (за популярністю)
    .map((x, i) => [match(query, x) || plain(query).split(' ').filter((w) => match(w, x)).length / 10, -i, x])
    .sort((a, b) => b[0] - a[0] || b[1] - a[1])
    .map((r) => r[2]);
}
// «артист + назва»: беремо всю дискографію артиста, чиє ім'я є в запиті, і фільтруємо за рештою слів
async function fromArtist(query, artists) {
  const q = plain(query);
  let artist = artists.find((a) => ` ${q} `.includes(` ${plain(a.artistName)} `) || match(query, a) > 0);
  if (!artist && q.includes(' ')) {
    for (const part of [q.split(' ')[0], q.split(' ').slice(0, 2).join(' ')]) {
      artist = (await itunes('search', { term: part, entity: 'musicArtist', limit: 5 })).find((a) => plain(a.artistName) === part);
      if (artist) break;
    }
  }
  if (!artist) return [];
  const own = (await itunesLookup({ id: artist.artistId, entity: 'album', limit: 200 })).filter((x) => x.wrapperType === 'collection');
  const hits = own.filter((x) => match(query, x) > 0);
  return hits.length ? hits : own;
}
// набрано українською/російською розкладкою замість англійської чи навпаки
function swapLayout(s) {
  const en = "qwertyuiop[]asdfghjkl;'zxcvbnm,.", ua = 'йцукенгшщзхїфівапролджєячсмитьбю', ru = 'йцукенгшщзхъфывапролджэячсмитьбю';
  const cyr = /[а-яіїєґ]/i.test(s);
  return [...s.toLowerCase()].map((ch) => {
    if (cyr) { const i = ua.indexOf(ch) >= 0 ? ua.indexOf(ch) : ru.indexOf(ch); return i >= 0 ? en[i] : ch; }
    const i = en.indexOf(ch);
    return i >= 0 ? ru[i] : ch;
  }).join('');
}

const MusicAPI = {
  // Фото виконавця: iTunes їх не віддає, тому беремо з Deezer (JSONP — його API не має CORS). Кеш у localStorage.
  _artistImgInflight: {},
  getArtistImage(name) {
    const key = String(name || '').trim().toLowerCase();
    if (!key) return Promise.resolve('');
    const CK = 'sr_artist_img_v1';
    let cache = {};
    try { cache = JSON.parse(localStorage.getItem(CK) || '{}'); } catch (e) {}
    if (key in cache) return Promise.resolve(cache[key]);
    if (this._artistImgInflight[key]) return this._artistImgInflight[key];
    const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '');
    const p = new Promise((resolve) => {
      const cb = `__srDz${Date.now().toString(36)}${Math.floor(Math.random() * 1e6)}`;
      const sc = document.createElement('script');
      let done = false;
      const finish = (val, remember) => {
        if (done) return; done = true;
        clearTimeout(timer); delete window[cb]; sc.remove();
        if (remember) { try { const c = JSON.parse(localStorage.getItem(CK) || '{}'); c[key] = val; localStorage.setItem(CK, JSON.stringify(c)); } catch (e) {} }
        resolve(val);
      };
      const timer = setTimeout(() => finish('', false), 7000);
      window[cb] = (data) => {
        const list = (data && data.data) || [];
        const want = norm(name);
        const hit = list.find((a) => norm(a.name) === want);
        const url = hit ? (hit.picture_xl || hit.picture_big || hit.picture_medium || '') : '';
        finish(url && !/\/artist\/\//.test(url) ? url : '', true);   // порожній хеш у URL = заглушка Deezer
      };
      sc.onerror = () => finish('', false);
      sc.src = `https://api.deezer.com/search/artist?q=${encodeURIComponent(String(name).trim())}&limit=5&output=jsonp&callback=${cb}`;
      document.head.appendChild(sc);
    }).finally(() => { delete this._artistImgInflight[key]; });
    this._artistImgInflight[key] = p;
    return p;
  },

  // Ім'я та жанр виконавця за id (для прямих посилань ?artist=)
  async getArtistInfo(artistId) {
    try {
      const res = await fetch(`https://itunes.apple.com/lookup?id=${encodeURIComponent(artistId)}`);
      const data = await res.json();
      const a = (data.results || [])[0];
      return a ? { name: a.artistName, genre: a.primaryGenreName } : null;
    } catch (e) { return null; }
  },

  // 1. Пошук. Спершу американський каталог (1–3 запити); якщо там слабко — український і дискографія артиста.
  //    Запитів свідомо мало: iTunes дозволяє приблизно 20 на хвилину.
  async search(query, limit = 30, deep = true, swapped = false) {
    const q = (query || '').trim().replace(/\s+/g, ' ');
    if (!q) return [];
    const before = busyHits;
    try {
      let [artists, albums, songs] = await Promise.all([
        itunes('search', { term: q, entity: 'musicArtist', limit: 10 }),
        itunes('search', { term: q, entity: 'album', limit }),
        itunes('search', { term: q, entity: 'song', limit }),
      ]);
      if (!strong(q, [...artists, ...albums, ...songs]) && !swapped && (deep || !(albums.length + songs.length))) {
        const [uaAlbums, uaSongs, own] = await Promise.all([
          itunes('search', { term: q, entity: 'album', limit, country: 'UA' }),
          itunes('search', { term: q, entity: 'song', limit, country: 'UA' }),
          fromArtist(q, artists),
        ]);
        albums = [...albums, ...uaAlbums, ...own];
        songs = [...songs, ...uaSongs];
      }
      // нічого зовсім — може, набрано не в тій розкладці («пщкшддфя» → gorillaz)
      if (!swapped && busyHits === before && !artists.length && !albums.length && !songs.length && swapLayout(q) !== q) return this.search(swapLayout(q), limit, deep, true);

      // Автовидобуток артистів, якщо Apple повернув мало артистів напряму
      const seen = new Set(artists.map((a) => a.artistId));
      [...albums, ...songs].forEach((item) => {
        if (!item.artistId || !item.artistName || seen.has(item.artistId)) return;
        seen.add(item.artistId);
        artists.push({
          wrapperType: 'artist', artistType: 'Artist', artistId: item.artistId, artistName: item.artistName,
          primaryGenreName: item.primaryGenreName || 'Музика', artworkUrl100: item.artworkUrl100 || null,
        });
      });
      return [...rank(q, artists, 'artistId'), ...rank(q, albums, 'collectionId'), ...rank(q, songs, 'trackId')];
    } catch (err) {
      console.error('Помилка пошуку MusicAPI:', err);
      return [];
    }
  },

  // 1.0 Пошук альбому для режимів: за назвою, артистом, «артист + назва» або назвою пісні з нього
  async findAlbums(query, swapped = false) {
    const q = (query || '').trim().replace(/\s+/g, ' ');
    if (!q) return { list: [], busy: false };
    const before = busyHits;
    const [us, ua] = await Promise.all([
      itunes('search', { term: q, entity: 'album', limit: 50 }),
      itunes('search', { term: q, entity: 'album', limit: 50, country: 'UA' }),
    ]);
    let list = [...us, ...ua];
    if (!swapped && !strong(q, list)) {
      const [songs, artists] = await Promise.all([
        itunes('search', { term: q, entity: 'song', limit: 50 }),
        itunes('search', { term: q, entity: 'musicArtist', limit: 5 }),
      ]);
      // альбоми, в яких є така пісня
      const bySong = songs.filter((s) => match(q, s) > 0 && s.collectionId)
        .map((s) => ({ ...s, wrapperType: 'collection' }));
      list = [...list, ...(await fromArtist(q, artists)), ...bySong];
    }
    if (!swapped && !list.length && busyHits === before && swapLayout(q) !== q) return this.findAlbums(swapLayout(q), true);
    return { list: rank(q, list, 'collectionId'), busy: busyHits > before };
  },

  // 1.1 Пошук лише альбомів (для рекомендацій — 1 запит замість 3, щоб не впиратися в ліміт iTunes)
  async searchAlbums(query, limit = 8) {
    if (!query) return [];
    const q = encodeURIComponent(query.trim().replace(/\s+/g, ' '));
    try {
      const res = await fetch(`https://itunes.apple.com/search?term=${q}&entity=album&limit=${limit}`);
      if (!res.ok) return [];
      const data = await res.json();
      return data.results || [];
    } catch (err) {
      console.error('Помилка пошуку альбомів:', err);
      return [];
    }
  },

  // 1.2 Окремий трек (щоб дістати previewUrl, якщо його немає)
  async getTrack(trackId) {
    if (!trackId) return null;
    try {
      const res = await fetch(`https://itunes.apple.com/lookup?id=${encodeURIComponent(trackId)}`);
      if (!res.ok) return null;
      const data = await res.json();
      return (data.results || []).find(item => item.wrapperType === 'track') || null;
    } catch (err) {
      console.error('Помилка завантаження треку:', err);
      return null;
    }
  },

  // 2. Отримання альбому та всіх його треків
  async getAlbumWithTracks(albumId) {
    try {
      const data = { results: await itunesLookup({ id: albumId, entity: 'song', limit: 200 }) };

      if (!data.results.length) return null;

      const albumMeta = data.results.find(item => item.wrapperType === 'collection') || data.results[0];
      const tracks = data.results
        .filter(item => item.wrapperType === 'track' && item.kind !== 'music-video')
        .sort((a, b) => ((a.discNumber || 1) - (b.discNumber || 1)) || ((a.trackNumber || 0) - (b.trackNumber || 0)));

      const rawArt = albumMeta.artworkUrl100 || '';
      const highResArt = rawArt ? rawArt.replace('100x100bb', '1000x1000bb') : '';

      return {
        id: albumMeta.collectionId,
        title: albumMeta.collectionName || 'Альбом',
        artist: albumMeta.artistName || 'Невідомий артист',
        genre: albumMeta.primaryGenreName || 'Музика',
        artwork: highResArt,
        tracks: tracks.map((t, idx) => ({
          id: t.trackId || idx,
          title: t.trackName || `Трек ${idx + 1}`,
          previewUrl: t.previewUrl || null,
          duration: 30
        }))
      };
    } catch (err) {
      console.error('Помилка завантаження альбому:', err);
      return null;
    }
  },

  // 3. Дискографія артиста
  async getArtistDiscography(artistId) {
    try {
      const data = { results: await itunesLookup({ id: artistId, entity: 'album', limit: 200 }) };

      const items = (data.results || []).filter(item => item.wrapperType === 'collection');

      const albums = [];
      const eps = [];
      const singles = [];

      items.forEach(item => {
        const name = (item.collectionName || '').trim();
        const count = item.trackCount || 1;
        const rawArt = item.artworkUrl100 || '';
        const art = rawArt ? rawArt.replace('100x100bb', '600x600bb') : '';

        const release = {
          id: item.collectionId,
          title: item.collectionName,
          artist: item.artistName,
          genre: item.primaryGenreName,
          artwork: art,
          count
        };

        // iTunes підписує релізи як "Назва - Single" / "Назва - EP".
        // Раніше перевірка includes('ep') ловила будь-яке слово з "ep" (Deep, Sleep...)
        if (count <= 2 || /\s-\s*single$/i.test(name)) {
          singles.push(release);
        } else if (count <= 6 || /\s-\s*ep$/i.test(name)) {
          eps.push(release);
        } else {
          albums.push(release);
        }
      });

      return { albums, eps, singles };
    } catch (err) {
      console.error('Помилка дискографії артиста:', err);
      return { albums: [], eps: [], singles: [] };
    }
  },

  // 4. Вилучення кольорів з перевіркою контрастності та яскравості (WCAG / HSL)
  extractColorsFromImage(imgUrl, callback) {
    const defaultColors = {
      purple: '#8b5cf6',
      purpleLight: '#a78bfa',
      glow1: '#581c87',
      glow2: '#831843',
      glow3: '#1e1b4b'
    };

    if (!imgUrl) {
      callback(defaultColors);
      return;
    }

    const img = new Image();
    img.crossOrigin = 'Anonymous';
    img.src = imgUrl;

    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        canvas.width = 16;
        canvas.height = 16;
        ctx.drawImage(img, 0, 0, 16, 16);

        const pixels = [];
        for (let x = 2; x < 14; x += 4) {
          for (let y = 2; y < 14; y += 4) {
            const p = ctx.getImageData(x, y, 1, 1).data;
            pixels.push({ r: p[0], g: p[1], b: p[2] });
          }
        }

        function rgbToHsl(r, g, b) {
          r /= 255; g /= 255; b /= 255;
          const max = Math.max(r, g, b), min = Math.min(r, g, b);
          let h, s, l = (max + min) / 2;
          if (max === min) {
            h = s = 0;
          } else {
            const d = max - min;
            s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
            switch (max) {
              case r: h = (g - b) / d + (g < b ? 6 : 0); break;
              case g: h = (b - r) / d + 2; break;
              case b: h = (r - g) / d + 4; break;
            }
            h /= 6;
          }
          return [h * 360, s * 100, l * 100];
        }

        function hslToRgb(h, s, l) {
          h /= 360; s /= 100; l /= 100;
          let r, g, b;
          if (s === 0) {
            r = g = b = l;
          } else {
            const hue2rgb = (p, q, t) => {
              if (t < 0) t += 1;
              if (t > 1) t -= 1;
              if (t < 1/6) return p + (q - p) * 6 * t;
              if (t < 1/2) return q;
              if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
              return p;
            };
            const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
            const p = 2 * l - q;
            r = hue2rgb(p, q, h + 1/3);
            g = hue2rgb(p, q, h);
            b = hue2rgb(p, q, h - 1/3);
          }
          return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
        }

        let bestColor = pixels[0];
        let maxSaturation = -1;

        pixels.forEach(p => {
          const [, s] = rgbToHsl(p.r, p.g, p.b);
          if (s > maxSaturation) {
            maxSaturation = s;
            bestColor = p;
          }
        });

        let [h, s, l] = rgbToHsl(bestColor.r, bestColor.g, bestColor.b);

        if (s < 18 || l < 35) {
          h = 265;
          s = 55;
        }

        const [rLight, gLight, bLight] = hslToRgb(h, Math.max(s, 60), 80);
        const [rDeep, gDeep, bDeep] = hslToRgb(h, s, 32);

        const accentPurple = `rgb(${rLight}, ${gLight}, ${bLight})`;
        const glowBase = `rgb(${rDeep}, ${gDeep}, ${bDeep})`;

        callback({
          purple: accentPurple,
          purpleLight: `rgb(${rLight}, ${gLight}, ${bLight})`,
          glow1: glowBase,
          glow2: `rgb(${Math.round(rDeep * 0.8)}, ${Math.round(gDeep * 0.4)}, ${Math.round(bDeep * 0.9)})`,
          glow3: '#0f0e1a'
        });
      } catch (e) {
        callback(defaultColors);
      }
    };

    img.onerror = () => callback(defaultColors);
  }
};
