(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var deck = $('deck'), audio = $('audio'), songs = window.SONGS || [];
  var calm = matchMedia('(prefers-reduced-motion: reduce)');
  var HELLO = 'Артем Гай  ♥  відео · стріми · мемчики · вайбкодинг';

  /* ---------- LED-табло: шрифт 5×7, рядок гліфа = одна цифра base32 (5 біт) ---------- */
  var F = {};
  ('A EHHVHHH|B UHHUHHU|C EHGGGHE|D UHHHHHU|E VGGUGGV|F VGGUGGG|G EHGNHHE|H HHHVHHH|I E44444E|J 72222IC|K HIKOKIH|L GGGGGGV|M HRLLHHH|N HHPLJHH|O EHHHHHE|P UHHUGGG|Q EHHHLID|R UHHUKIH|S FGGE11U|T V444444|U HHHHHHE|V HHHHHA4|W HHHLLLA|X HHA4AHH|Y HHHA444|Z V1248GV|' +
   '0 EHJLPHE|1 4C4444E|2 EH1248V|3 V2421HE|4 26AIV22|5 VGU11HE|6 68GUHHE|7 V124888|8 EHHEHHE|9 EHHF12C|' +
   'Б VGGUHHU|Г VGGGGGG|Ґ 1VGGGGG|Д 6AAAAVH|Є EHGSGHE|Ж LLE4ELL|З EH161HE|И HHJLPHH|Ї A0E444E|Й A4HJLPH|Л 799999H|П VHHHHHH|У HHHF1HE|Ф 4ELLLE4|Ц IIIIIV1|Ч HHHF111|Ш LLLLLLV|Щ LLLLLV1|Ь GGGUHHU|Ю ILLTLLI|Я FHHF59H|Ъ O88E99E|Ы HHHPLLP|Э EH171HE|' +
   '- 000E000|— 000V000|– 000E000|. 00000CC|, 0000C48|: 0CC0CC0|! 4444404|? EH12404|/ 01248G0|& CIK8LID|\' 4480000|@ EHNLNGE|+ 044V440|# AAVAVAA|( 2488842|) 8422248|♥ 0AVVE40|· 0004000|" AA00000|« 05AKA50|» 0KA5AK0|▶ 8CEFEC8').split('|')
    .forEach(function (p) { F[p[0]] = p.slice(2); });
  'АA ВB ЕE ЁE ІI КK МM НH ОO РP СC ТT ХX ’\' ʼ\' “" ”" „"'.split(' ').forEach(function (p) { F[p[0]] = F[p[1]]; });

  function columns(text) {               // текст → масив стовпчиків (7 біт)
    var out = [];
    Array.from(text.toUpperCase()).forEach(function (ch) {
      var g = F[ch] || F[ch.normalize('NFD')[0]];
      if (!g) { out.push(0, 0, 0); return; }
      for (var x = 0; x < 5; x++) {
        var c = 0;
        for (var y = 0; y < 7; y++) if (parseInt(g[y], 32) >> (4 - x) & 1) c |= 1 << y;
        out.push(c);
      }
      out.push(0);
    });
    out.pop();
    return out;
  }

  var cv = $('cv'), cx = cv.getContext('2d'), off = document.createElement('canvas'), dot = document.createElement('canvas');
  var ROWS = 9, cols = 0, pitch = 0, padX = 0, text = '', data = [], pos = 0, fits = true, acc = 0, holdT = 0, boot = calm.matches ? 1e9 : -4;      // boot: хвиля вогників при ввімкненні

  function sizeLed() {
    var d = Math.min(devicePixelRatio || 1, 3), w = Math.round(cv.clientWidth * d), h = Math.round(cv.clientHeight * d);
    if (!w || !h) return;
    cv.width = off.width = w; cv.height = off.height = h;
    pitch = h / ROWS; cols = Math.floor(w / pitch); padX = (w - cols * pitch) / 2;
    var o = off.getContext('2d'); o.fillStyle = 'rgba(120, 34, 22, .3)';      // саме скло табло — з рендера, тут лише діоди
    for (var x = 0; x < cols; x++) for (var y = 0; y < ROWS; y++) { o.beginPath(); o.arc(padX + (x + .5) * pitch, (y + .5) * pitch, pitch * .3, 0, 7); o.fill(); }
    var s = dot.width = dot.height = Math.ceil(pitch * 2.4), q = dot.getContext('2d'), g = q.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, '#ffd2b8'); g.addColorStop(.16, '#ff5a36'); g.addColorStop(.33, '#ff2b14'); g.addColorStop(.37, 'rgba(255,43,20,.34)'); g.addColorStop(1, 'rgba(255,43,20,0)');
    q.fillStyle = g; q.fillRect(0, 0, s, s);
    layout();
  }
  function layout() {
    fits = data.length <= cols;
    pos = fits ? -Math.floor((cols - data.length) / 2) : (calm.matches ? 0 : -Math.floor(cols * .35));
    acc = 0; paint();
  }
  function paint() {
    if (!cols) return;
    cx.clearRect(0, 0, cv.width, cv.height); cx.drawImage(off, 0, 0);
    var gap = 14, len = data.length + gap, s = dot.width;
    for (var x = 0; x < cols; x++) {
      if (x > boot) break;
      var i = x + pos, c = x > boot - 7 && boot < cols + 7 ? 127 : fits || i < 0 ? data[i] : data[i % len];
      if (c) for (var y = 0; y < 7; y++) if (c >> y & 1) cx.drawImage(dot, padX + (x + .5) * pitch - s / 2, (y + 1.5) * pitch - s / 2);
    }
  }
  function show(t) { if (t !== text) { text = t; data = columns(t); layout(); } }
  function flash(t, ms) { holdT = performance.now() + (ms || 1600); show(t); }       // тимчасове повідомлення
  function idle() { holdT = 0; show(playing() ? '▶ ' + name(cur) : loaded ? name(cur) : HELLO); }

  /* ---------- деталі з рендера: --f обирає кадр у стрічці ---------- */
  var FR = { key: [[-.06, 0], [.17, -1], [.52, 1], [.85, 2], [9, 3]], btn: [[.25, -1], [.75, 0], [9, 1]], sw: [[.17, -1], [.5, 0], [.83, 1], [9, 2]] };
  var parts = [], held = new Set(), latch = 0;
  function part(el, kind) { var o = { el: el, spr: el.querySelector('.spr'), kind: kind, x: 0, v: 0, to: 0, f: -1 }; parts.push(o); return o; }
  function setFrame(spr, f) { spr.style.setProperty('--f', f); }
  function move(dt) {                      // пружина: клавіша провалюється, вилітає назад і трохи перелітає
    parts.forEach(function (o) {
      if (o.x === o.to && !o.v) return;
      if (calm.matches) { o.x = o.to; o.v = 0; }
      else for (var i = 0, h = Math.min(dt, .034) / 4; i < 4; i++) { o.v += ((o.to - o.x) * 1500 - o.v * 38) * h; o.x += o.v * h; if (o.x > 1) { o.x = 1; o.v = 0; } }
      if (Math.abs(o.to - o.x) < .004 && Math.abs(o.v) < .05) { o.x = o.to; o.v = 0; }
      var f = FR[o.kind].find(function (p) { return o.x < p[0]; })[1];
      if (f !== o.f) setFrame(o.spr, o.f = f);
      if (o.kind === 'btn') o.el.style.setProperty('--p', o.x.toFixed(3));
    });
  }

  var playKey = part($('k2'), 'key'), knob = part($('sw'), 'sw');

  /* ---------- касета ---------- */
  var ang = 0, reelF = 0, twF = -2, wind = 0, reelS = $('reel').firstElementChild, twS = $('tw').firstElementChild;
  function spools(p) { var f = Math.round(p * 7); if (f !== twF) setFrame(twS, twF = f); }      // плівка перемотується з лівої котушки на праву
  function hubs() { var f = Math.floor(((ang % 60) + 60) % 60 / 7.5); if (f !== reelF) setFrame(reelS, reelF = f); }
  function label() { $('tapeText').textContent = mode === 'player' ? 'Улюблене' : 'Артем Гай, сторона А'; }

  var last = 0;
  function frame(t) {
    var dt = Math.min(.1, (t - last) / 1000); last = t;
    if (holdT && t > holdT) idle();
    if (boot < cols + 7) { boot += dt * cols * 1.7; paint(); }
    else if (!fits) {
      acc += dt;
      var step = calm.matches ? 2.2 : .036;     // без анімацій — гортаємо сторінками
      if (acc >= step) { var n = calm.matches ? 1 : Math.floor(acc / step); acc -= n * step; pos += calm.matches ? Math.max(1, cols - 6) : n; paint(); }
    }
    move(dt);
    var v = wind ? wind * 5 : playing() ? 1 : 0;
    if (v && !calm.matches) { ang += v * 80 * dt; hubs(); }
    requestAnimationFrame(frame);
  }

  /* ---------- клацання клавіш ---------- */
  function thud() { if (navigator.vibrate) try { navigator.vibrate(9); } catch (e) {} }
  var ac;
  function click(low) {
    if (low) thud();
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      var n = Math.floor(ac.sampleRate * .035), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / n * 9);
      var s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      f.type = 'bandpass'; f.frequency.value = low ? 900 : 1900; g.gain.value = .3;
      s.buffer = b; s.connect(f); f.connect(g); g.connect(ac.destination); s.start();
    } catch (e) {}
  }

  /* ---------- плеєр ---------- */
  var drums = Array.prototype.map.call($('cnt').children, function (b) {      // барабани лічильника 0–9
    var s = document.createElement('span'); s.innerHTML = '0123456789'.replace(/./g, '<i>$&</i>'); b.appendChild(s); return s;
  });
  var cur = 0, loaded = false, dragging = false;
  function thumb(id) { var e = $(id); $(id + 'T').style.setProperty('--v', e.value / e.max); }
  function playing() { return loaded && !audio.paused; }
  function name(i) { var s = songs[i]; return s ? (s.artist ? s.artist + ' — ' : '') + s.title : ''; }
  function src(s) { return /^https?:/.test(s.file) ? s.file : 'music/' + encodeURIComponent(s.file); }
  function mmss(s) { s = Math.floor(s || 0); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }

  function play(i) {
    if (!songs.length) { flash('Касета порожня', 2200); return; }
    if (i !== undefined && (i !== cur || !loaded)) { cur = i; loaded = false; }
    if (!loaded) {
      audio.src = src(songs[cur]); loaded = true; tick();
      $('say').textContent = 'Грає: ' + name(cur);
      if ('mediaSession' in navigator && window.MediaMetadata) navigator.mediaSession.metadata = new MediaMetadata({ title: songs[cur].title, artist: songs[cur].artist || '', artwork: [{ src: '../img/logo.png' }] });
    }
    var p = audio.play();
    if (p) p.catch(function (e) { if (e.name === 'NotAllowedError') state(); });
  }
  function stop() {
    audio.pause(); audio.removeAttribute('src'); audio.load();
    loaded = false; cur = 0; tick(); state(); idle();
  }
  function go(d) {
    if (!songs.length) { flash('Касета порожня', 2200); return; }
    wind = d < 0 ? -1 : 1; setTimeout(function () { wind = 0; }, 420);
    if (d < 0 && audio.currentTime > 3) { audio.currentTime = 0; return; }
    play((cur + (loaded ? d : 0) + songs.length) % songs.length);
  }
  function state() {
    var on = playing();
    deck.classList.toggle('on', on);
    $('k2').setAttribute('aria-pressed', on);
    latch = on ? .72 : 0; if (!held.has(playKey)) playKey.to = latch;      // «Грати» лишається втопленою, поки грає
    Array.prototype.forEach.call($('tracks').querySelectorAll('button'), function (b, i) {
      if (loaded && i === cur) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    });
    if (!holdT) idle();
  }
  function tick() {
    var d = loaded && isFinite(audio.duration) ? audio.duration : 0, c = loaded ? audio.currentTime : 0;
    $('seek').disabled = !d;
    if (!dragging) $('seek').value = d ? c / d * 1000 : 0;
    $('time').textContent = d ? mmss(c) + ' / ' + mmss(d) : '0:00';
    $('seek').setAttribute('aria-valuetext', mmss(c)); thumb('seek');
    ('00' + Math.floor(c) % 1000).slice(-3).split('').forEach(function (n, i) { drums[i].style.transform = 'translateY(' + -n * 10 + '%)'; });
    spools(d ? c / d : 0);
  }
  ['play', 'pause'].forEach(function (e) { audio.addEventListener(e, state); });
  ['timeupdate', 'loadedmetadata', 'seeked'].forEach(function (e) { audio.addEventListener(e, tick); });
  audio.addEventListener('ended', function () { if (cur < songs.length - 1) play(cur + 1); else stop(); });
  audio.addEventListener('error', function () {
    if (!loaded) return;
    var n = name(cur); loaded = false; audio.pause(); state(); tick();
    flash('Файл не знайдено', 3000); $('say').textContent = 'Не вдалося відкрити: ' + n;
  });

  songs.forEach(function (s, i) {
    var li = document.createElement('li'), b = document.createElement('button'), n = document.createElement('span'), t = document.createElement('span');
    b.className = 'tr'; n.className = 'num'; t.className = 'tt'; n.textContent = i + 1; t.textContent = s.title;
    if (s.artist) { var a = document.createElement('small'); a.textContent = s.artist; t.appendChild(a); }
    b.append(n, t); if (s.time) { var d = document.createElement('time'); d.textContent = mmss(s.time); b.appendChild(d); } li.appendChild(b); $('tracks').appendChild(li);
    b.addEventListener('click', function () { click(); if (loaded && i === cur && playing()) audio.pause(); else play(i); });
  });
  if (!songs.length) { var li = document.createElement('li'); li.className = 'empty'; li.textContent = 'Касета поки порожня. Скоро тут будуть мої улюблені пісні.'; $('tracks').appendChild(li); }

  $('k2').addEventListener('click', function () { click(1); if (playing()) audio.pause(); else play(); });
  $('k0').addEventListener('click', function () { click(1); stop(); });
  $('k1').addEventListener('click', function () { click(1); go(-1); });
  $('k3').addEventListener('click', function () { click(1); go(1); });
  $('seek').addEventListener('input', function () { dragging = true; if (audio.duration) audio.currentTime = this.value / 1000 * audio.duration; thumb('seek'); });
  $('seek').addEventListener('change', function () { dragging = false; });
  if ('mediaSession' in navigator) [['play', function () { play(); }], ['pause', function () { audio.pause(); }], ['previoustrack', function () { go(-1); }], ['nexttrack', function () { go(1); }]].forEach(function (h) { try { navigator.mediaSession.setActionHandler(h[0], h[1]); } catch (e) {} });

  var vol = 80;
  try { vol = +(localStorage.getItem('tape_vol') || 80); } catch (e) {}
  function setVol(v) { audio.volume = v * v / 1e4; $('vol').value = v; thumb('vol'); }
  audio.volume = .5;
  if (audio.volume !== .5) $('vol').disabled = true;     // iOS: гучність керується лише кнопками телефона
  setVol(vol);
  $('vol').addEventListener('input', function () { setVol(+this.value); flash('Гучність ' + this.value, 900); try { localStorage.setItem('tape_vol', this.value); } catch (e) {} });

  /* ---------- натискання ---------- */
  function rest(o) { held.delete(o); o.to = o === playKey ? latch : 0; }
  document.querySelectorAll('.key, .btn').forEach(function (el) {
    var o = el.id === 'k2' ? playKey : part(el, el.classList.contains('key') ? 'key' : 'btn');
    el.addEventListener('pointerdown', function () { held.add(o); o.to = 1; });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (e) { el.addEventListener(e, function () { if (held.has(o)) setTimeout(rest, 70, o); }); });
    el.addEventListener('click', function (e) { if (!e.detail) { held.add(o); o.to = 1; setTimeout(rest, 130, o); } });      // з клавіатури
  });

  /* ---------- режими: #links / #player ---------- */
  var mode = '', ejT;
  function setMode(first) {
    var m = location.hash === '#player' ? 'player' : 'links';
    if (m === mode) return;
    mode = m;
    $('links').hidden = m !== 'links'; $('player').hidden = m !== 'player';
    knob.to = m === 'player' ? 1 : 0;
    [['sA', 'links'], ['sB', 'player']].forEach(function (p) { if (p[1] === m) $(p[0]).setAttribute('aria-current', 'true'); else $(p[0]).removeAttribute('aria-current'); });
    if (first === true) { label(); return; }
    deck.classList.add('eject'); clearTimeout(ejT);
    ejT = setTimeout(function () { label(); deck.classList.remove('eject'); }, calm.matches ? 0 : 320);
  }
  [['sA', '#links'], ['sB', '#player']].forEach(function (p) {
    $(p[0]).addEventListener('click', function (e) { e.preventDefault(); if (location.hash !== p[1]) { click(1); history.replaceState(null, '', p[1]); setMode(); } });   // без стрибка до якоря
  });
  addEventListener('hashchange', function () { setMode(); });

  /* ---------- кнопки-посилання ---------- */
  document.querySelectorAll('[data-led]').forEach(function (b) {
    var say = function () { flash(b.dataset.led, 2500); };
    b.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') say(); });
    b.addEventListener('focus', function () { if (b.matches(':focus-visible')) say(); });
    b.addEventListener('click', function () { click(); b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit'); if (b.id !== 'b9') say(); });
    b.addEventListener('animationend', function (e) { if (e.animationName === 'hit') b.classList.remove('hit'); });
    if (b.tagName === 'A' && /^https/.test(b.getAttribute('href'))) { b.target = '_blank'; b.rel = 'noopener'; }
  });
  $('b9').addEventListener('click', function () {
    var num = this.dataset.card, ok = function () { flash('Скопійовано', 2200); $('say').textContent = 'Номер картки скопійовано'; };
    var no = function () { flash(num, 15000); $('say').textContent = 'Номер картки: ' + num; };   // копіювання заборонене — показуємо номер на табло
    if (navigator.clipboard) navigator.clipboard.writeText(num.replace(/ /g, '')).then(ok, no); else no();
  });

  setMode(true); spools(0); hubs(); idle(); sizeLed();
  new ResizeObserver(sizeLed).observe(cv);
  requestAnimationFrame(function (t) { last = t; frame(t); });
})();
