// SongRate — сторінки-превʼю для месенджерів (Telegram, Discord, WhatsApp…) на Cloudflare Workers.
//
// Навіщо: сайт лежить на GitHub Pages — це статичний хостинг, і за будь-яким посиланням ?review=… / ?album=… / ?user=…
// месенджер бачить одну й ту саму сторінку. Цей воркер віддає ботам маленьку HTML-сторінку з потрібними Open Graph-тегами
// (обкладинка, назва, оцінка), а людину миттєво перекидає на справжній сайт.
//
// Як підключити — див. README.md у цій папці.

const SUPABASE_URL = 'https://uldidiwmyhojyjatpwud.supabase.co';
const SUPABASE_KEY = 'sb_publishable_92VCW9pqVze2MfwF3tRHIA_Bu5tYUto';   // публічний ключ, той самий, що на сайті
const SITE = 'https://haiduk.top/SongRate/';
const DEFAULT_IMAGE = SITE + 'og-image.jpg';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (s) => (Number(s) >= 10 ? '10' : Number(s).toFixed(1));
// iTunes віддає 100×100; для превʼю беремо 600×600
const bigArt = (u) => (u ? String(u).replace(/\/\d+x\d+(bb)?(-\d+)?\.(jpg|png|webp)/i, '/600x600bb.$3') : '');

async function sb(path) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } });
  if (!r.ok) throw new Error('supabase ' + r.status);
  return r.json();
}

async function reviewMeta(id) {
  const [row] = await sb(`ratings?id=eq.${encodeURIComponent(id)}&select=title,artist,artwork,avg_score,username,tracks,is_single_track&limit=1`);
  if (!row) return null;
  const score = Number(row.avg_score);
  const who = row.username ? `@${row.username}` : 'користувач';
  const tracks = Array.isArray(row.tracks) ? row.tracks.filter((t) => (t.score ?? 0) > 0) : [];
  const single = row.is_single_track || tracks.length <= 1;
  let desc;
  if (single) {
    desc = `Оцінка треку від ${who}: ${fmt(score)} з 10`;
  } else {
    const mx = Math.max(...tracks.map((t) => t.score)), mn = Math.min(...tracks.map((t) => t.score));
    const best = tracks.find((t) => t.score === mx), low = tracks.find((t) => t.score === mn);
    desc = `Оцінка від ${who} · ${tracks.length} треків · найкращий: ${best.title} (${fmt(mx)})` +
      (mx !== mn ? ` · найнижчий: ${low.title} (${fmt(mn)})` : '');
  }
  return {
    title: `${row.title} — ${row.artist} · ${fmt(score)}/10`,
    description: desc,
    image: bigArt(row.artwork)
  };
}

async function albumMeta(id) {
  const r = await fetch(`https://itunes.apple.com/lookup?id=${encodeURIComponent(id)}&entity=song`);
  if (!r.ok) throw new Error('itunes ' + r.status);
  const data = await r.json();
  const a = (data.results || []).find((x) => x.wrapperType === 'collection');
  if (!a) return null;
  return {
    title: `${a.collectionName} — ${a.artistName}`,
    description: `Альбом${a.trackCount ? ` · ${a.trackCount} треків` : ''}${a.primaryGenreName ? ` · ${a.primaryGenreName}` : ''}. Оціни кожен трек у SongRate!`,
    image: bigArt(a.artworkUrl100)
  };
}

async function userMeta(id) {
  const rows = await sb(`ratings?user_id=eq.${encodeURIComponent(id)}&select=title,artist,artwork,avg_score,username&order=avg_score.desc&limit=200`);
  if (!rows.length) return null;
  const avg = rows.reduce((a, r) => a + Number(r.avg_score), 0) / rows.length;
  const top = rows.slice(0, 3).map((r) => `${r.title} (${fmt(r.avg_score)})`).join(', ');
  return {
    title: `@${rows[0].username || 'користувач'} у SongRate`,
    description: `Оцінено: ${rows.length} · середня оцінка: ${fmt(avg)} · топ: ${top}`,
    image: bigArt(rows[0].artwork)
  };
}

function page(meta, target) {
  const m = meta || { title: 'SongRate — оцінка музики', description: 'Оцінюй альбоми, влаштовуй батли треків і вгадуй пісні за 5 секунд.', image: '' };
  const image = m.image || DEFAULT_IMAGE;
  const square = !!m.image;
  return `<!doctype html>
<html lang="uk"><head><meta charset="utf-8">
<title>${esc(m.title)}</title>
<meta name="description" content="${esc(m.description)}">
<link rel="canonical" href="${esc(target)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="SongRate">
<meta property="og:title" content="${esc(m.title)}">
<meta property="og:description" content="${esc(m.description)}">
<meta property="og:url" content="${esc(target)}">
<meta property="og:image" content="${esc(image)}">
<meta property="og:image:width" content="${square ? 600 : 1200}">
<meta property="og:image:height" content="${square ? 600 : 630}">
<meta name="twitter:card" content="${square ? 'summary' : 'summary_large_image'}">
<meta name="twitter:title" content="${esc(m.title)}">
<meta name="twitter:description" content="${esc(m.description)}">
<meta name="twitter:image" content="${esc(image)}">
<meta name="theme-color" content="#050508">
<meta http-equiv="refresh" content="0;url=${esc(target)}">
</head><body style="background:#050508;color:#f8fafc;font-family:system-ui,sans-serif">
<p style="padding:24px">Відкриваю SongRate… <a style="color:#a78bfa" href="${esc(target)}">Перейти</a></p>
<script>location.replace(${JSON.stringify(target)});</script>
</body></html>`;
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const q = url.searchParams;
    let kind = null, id = null;
    for (const k of ['review', 'album', 'user']) if (q.get(k)) { kind = k; id = q.get(k); break; }
    // Ідентифікатори — лише безпечні символи (uuid / числа / rev_…)
    if (id && !/^[\w-]{1,64}$/.test(id)) { kind = null; id = null; }

    const target = kind ? `${SITE}?${kind}=${encodeURIComponent(id)}` : SITE;
    let meta = null;
    try {
      if (kind === 'review') meta = await reviewMeta(id);
      else if (kind === 'album') meta = await albumMeta(id);
      else if (kind === 'user') meta = await userMeta(id);
    } catch (e) { meta = null; }

    return new Response(page(meta, target), {
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' }
    });
  }
};
