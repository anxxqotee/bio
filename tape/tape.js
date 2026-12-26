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

  var cv = $('led'), cx = cv.getContext('2d'), off = document.createElement('canvas'), dot = document.createElement('canvas');
  var ROWS = 9, cols = 0, pitch = 0, padX = 0, text = '', data = [], pos = 0, fits = true, acc = 0, holdT = 0, boot = calm.matches ? 1e9 : -4;      // boot: хвиля вогників при ввімкненні

  function sizeLed() {
    var d = Math.min(devicePixelRatio || 1, 3), w = Math.round(cv.clientWidth * d), h = Math.round(cv.clientHeight * d);
    if (!w || !h) return;
    cv.width = off.width = w; cv.height = off.height = h;
    pitch = h / ROWS; cols = Math.floor(w / pitch); padX = (w - cols * pitch) / 2;
    var o = off.getContext('2d'); o.fillStyle = '#0d0b0d'; o.fillRect(0, 0, w, h); o.fillStyle = '#34130f';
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
    cx.drawImage(off, 0, 0);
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

  /* ---------- касета ---------- */
  var hubL = $('hubL'), hubR = $('hubR'), aL = 0, aR = 0, rL = 44, rR = 20, wind = 0;
  function spools(p) {                    // плівка перемотується з лівої котушки на праву
    rL = Math.sqrt(400 + 1536 * (1 - p)); rR = Math.sqrt(400 + 1536 * p);
    $('spL').setAttribute('r', rL.toFixed(1)); $('spR').setAttribute('r', rR.toFixed(1));
  }
  function hubs() {
    hubL.setAttribute('transform', 'translate(90 69) rotate(' + (aL % 360).toFixed(1) + ')');
    hubR.setAttribute('transform', 'translate(210 69) rotate(' + (aR % 360).toFixed(1) + ')');
  }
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
    var v = wind ? wind * 9 : playing() ? 1 : 0;
    if (v && !calm.matches) { aL -= v * 2600 / rL * dt; aR -= v * 2600 / rR * dt; hubs(); }
    requestAnimationFrame(frame);
  }

  /* ---------- клацання клавіш ---------- */
  function thud() {                     // корпус здригається, коли клавіша доходить до упору
    if (navigator.vibrate) try { navigator.vibrate(9); } catch (e) {}
    if (calm.matches || !deck.animate) return;
    deck.animate([{ transform: 'none' }, { transform: 'translateY(2.5px) rotate(.12deg)' }, { transform: 'translateY(-1px)' }, { transform: 'none' }], { duration: 190, easing: 'ease-out' });
  }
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
    var s = document.createElement('span'); s.innerHTML = '0<br>1<br>2<br>3<br>4<br>5<br>6<br>7<br>8<br>9'; b.appendChild(s); return s;
  });
  var cur = 0, loaded = false, dragging = false;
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
    $('kPlay').setAttribute('aria-pressed', on);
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
    $('seek').setAttribute('aria-valuetext', mmss(c));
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
    b.className = 'btn'; n.className = 'num'; t.className = 'tt'; n.textContent = i + 1; t.textContent = s.title;
    if (s.artist) { var a = document.createElement('small'); a.textContent = s.artist; t.appendChild(a); }
    b.append(n, t); li.appendChild(b); $('tracks').appendChild(li);
    b.addEventListener('click', function () { click(); if (loaded && i === cur && playing()) audio.pause(); else play(i); });
  });
  if (!songs.length) { var li = document.createElement('li'); li.className = 'empty'; li.textContent = 'Касета поки порожня. Скоро тут будуть мої улюблені пісні.'; $('tracks').appendChild(li); }

  $('kPlay').addEventListener('click', function () { click(1); if (playing()) audio.pause(); else play(); });
  $('kStop').addEventListener('click', function () { click(1); stop(); });
  $('kPrev').addEventListener('click', function () { click(1); go(-1); });
  $('kNext').addEventListener('click', function () { click(1); go(1); });
  $('seek').addEventListener('input', function () { dragging = true; if (audio.duration) audio.currentTime = this.value / 1000 * audio.duration; });
  $('seek').addEventListener('change', function () { dragging = false; });
  if ('mediaSession' in navigator) [['play', function () { play(); }], ['pause', function () { audio.pause(); }], ['previoustrack', function () { go(-1); }], ['nexttrack', function () { go(1); }]].forEach(function (h) { try { navigator.mediaSession.setActionHandler(h[0], h[1]); } catch (e) {} });

  var vol = 80;
  try { vol = +(localStorage.getItem('tape_vol') || 80); } catch (e) {}
  function setVol(v) { audio.volume = v * v / 1e4; $('volOut').textContent = v; $('vol').value = v; }
  audio.volume = .5;
  if (audio.volume !== .5) $('volBox').hidden = true;     // iOS: гучність керується лише кнопками телефона
  setVol(vol);
  $('vol').addEventListener('input', function () { setVol(+this.value); flash('Гучність ' + this.value, 900); try { localStorage.setItem('tape_vol', this.value); } catch (e) {} });

  /* ---------- режими: #links / #player ---------- */
  var mode = '', ejT;
  function setMode(first) {
    var m = location.hash === '#player' ? 'player' : 'links';
    if (m === mode) return;
    mode = m;
    $('links').hidden = m !== 'links'; $('player').hidden = m !== 'player';
    [['mLinks', 'links'], ['mPlayer', 'player']].forEach(function (p) { if (p[1] === m) $(p[0]).setAttribute('aria-current', 'true'); else $(p[0]).removeAttribute('aria-current'); });
    deck.classList.toggle('b', m === 'player');
    if (first === true) { label(); return; }
    deck.classList.add('eject'); clearTimeout(ejT);
    ejT = setTimeout(function () { label(); deck.classList.remove('eject'); }, calm.matches ? 0 : 320);
  }
  [['mLinks', '#links'], ['mPlayer', '#player']].forEach(function (p) {
    $(p[0]).addEventListener('click', function (e) { e.preventDefault(); if (location.hash !== p[1]) { click(1); history.replaceState(null, '', p[1]); setMode(); } });   // без стрибка до якоря
  });
  addEventListener('hashchange', function () { setMode(); });

  /* ---------- кнопки-посилання ---------- */
  document.querySelectorAll('[data-led]').forEach(function (b) {
    var say = function () { flash(b.dataset.led, 2500); };
    b.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') say(); });
    b.addEventListener('focus', function () { if (b.matches(':focus-visible')) say(); });
    b.addEventListener('click', function () { click(); b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit'); if (b.id !== 'card') say(); });
    b.addEventListener('animationend', function (e) { if (e.animationName === 'hit') b.classList.remove('hit'); });
    if (b.tagName === 'A' && /^https/.test(b.getAttribute('href'))) { b.target = '_blank'; b.rel = 'noopener'; }
  });
  $('card').addEventListener('click', function () {
    var num = this.dataset.card, ok = function () { flash('Скопійовано', 2200); $('say').textContent = 'Номер картки скопійовано'; };
    var no = function () { flash(num, 15000); $('say').textContent = 'Номер картки: ' + num; };   // копіювання заборонене — показуємо номер на табло
    if (navigator.clipboard) navigator.clipboard.writeText(num.replace(/ /g, '')).then(ok, no); else no();
  });

  document.querySelectorAll('.panel').forEach(function (p) { p.querySelectorAll('.btn, .fader').forEach(function (b, i) { b.style.setProperty('--n', Math.min(i, 14)); }); });
  setMode(true); spools(0); hubs(); idle(); sizeLed();
  new ResizeObserver(sizeLed).observe(cv);
  requestAnimationFrame(function (t) { last = t; frame(t); });
})();
