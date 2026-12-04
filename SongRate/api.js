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

  // 1. Розумний пошук з ранжуванням та захистом від одруківок
  async search(query, limit = 30) {
    if (!query) return [];
    const cleanQuery = query.trim().replace(/\s+/g, ' ');
    const q = encodeURIComponent(cleanQuery);
    
    try {
      const [artistsData, albumsData, songsData] = await Promise.all([
        fetch(`https://itunes.apple.com/search?term=${q}&entity=musicArtist&limit=10`).then(r => r.json()).catch(() => ({ results: [] })),
        fetch(`https://itunes.apple.com/search?term=${q}&entity=album&limit=${limit}`).then(r => r.json()).catch(() => ({ results: [] })),
        fetch(`https://itunes.apple.com/search?term=${q}&entity=song&limit=${limit}`).then(r => r.json()).catch(() => ({ results: [] }))
      ]);

      const artists = artistsData.results || [];
      const albums = albumsData.results || [];
      const songs = songsData.results || [];

      // Автовидобуток артистів, якщо Apple повернув мало артистів напряму
      const seenArtistIds = new Set(artists.map(a => a.artistId));
      [...albums, ...songs].forEach(item => {
        if (item.artistId && item.artistName && !seenArtistIds.has(item.artistId)) {
          seenArtistIds.add(item.artistId);
          artists.push({
            wrapperType: 'artist',
            artistType: 'Artist',
            artistId: item.artistId,
            artistName: item.artistName,
            primaryGenreName: item.primaryGenreName || 'Музика',
            artworkUrl100: item.artworkUrl100 || null
          });
        }
      });

      // Ранжування: точний збіг запиту ставимо нагору
      const lowerQ = cleanQuery.toLowerCase();
      artists.sort((a, b) => {
        const aExact = (a.artistName || '').toLowerCase() === lowerQ;
        const bExact = (b.artistName || '').toLowerCase() === lowerQ;
        return (bExact ? 1 : 0) - (aExact ? 1 : 0);
      });

      return [...artists, ...albums, ...songs];
    } catch (err) {
      console.error('Помилка пошуку MusicAPI:', err);
      return [];
    }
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
    const url = `https://itunes.apple.com/lookup?id=${encodeURIComponent(albumId)}&entity=song&limit=200`;
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
      const data = await res.json();

      if (!data.results || data.results.length === 0) return null;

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
    const url = `https://itunes.apple.com/lookup?id=${encodeURIComponent(artistId)}&entity=album&limit=200`;
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
      const data = await res.json();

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