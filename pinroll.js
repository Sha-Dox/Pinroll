/* Pinroll: play any webpage like a music box.
   Avoid the percent and hash characters in code: they are special inside javascript: URLs. */
(function () {
  var KEY = '__pinroll';
  if (window[KEY]) { window[KEY](); return; } // second click = off

  var AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) { return; }

  var STEP = 22;          // page pixels per sixteenth note
  var SELECTOR = 'a,h1,h2,h3,h4,h5,h6,img,picture,video,canvas,button,input,select,textarea,p,li,pre,td,th';
  var NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  var SCALES = [
    ['major', [0, 2, 4, 7, 9]],
    ['minor', [0, 3, 5, 7, 10]],
    ['hirajoshi', [0, 2, 3, 7, 8]],
    ['suspended', [0, 2, 5, 7, 10]]
  ];
  function mod(a, b) { return a - b * Math.floor(a / b); }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  // Every hostname gets its own key and scale.
  var hash = 7;
  var host = location.hostname || 'local';
  for (var i = 0; i < host.length; i++) { hash = mod(hash * 31 + host.charCodeAt(i), 1000003); }
  var root = mod(hash, 12);
  var scale = SCALES[mod(Math.floor(hash / 12), SCALES.length)];

  // Scroll the document, or the biggest scrolling panel in app-style pages.
  var doc = document.scrollingElement || document.documentElement;
  var scroller = doc;
  if (doc.scrollHeight <= innerHeight + 40) {
    var best = 0;
    document.querySelectorAll('main,div,section,article').forEach(function (el) {
      if (el.scrollHeight < el.clientHeight + 40) { return; }
      var area = el.clientWidth * el.clientHeight;
      if (area > best && area > innerWidth * innerHeight * 0.25 &&
          /auto|scroll/.test(getComputedStyle(el).overflowY)) { best = area; scroller = el; }
    });
  }
  function top0() { return scroller === doc ? 0 : scroller.getBoundingClientRect().top; }
  function viewH() { return scroller === doc ? innerHeight : scroller.clientHeight; }

  // ---------- sound ----------
  var ac = new AC();
  var out = ac.createDynamicsCompressor();
  var master = ac.createGain();
  master.gain.value = 0.55;
  var delay = ac.createDelay(1);
  var feedback = ac.createGain();
  var wet = ac.createGain();
  delay.delayTime.value = 0.29;
  feedback.gain.value = 0.32;
  wet.gain.value = 0.25;
  master.connect(out);
  master.connect(delay);
  delay.connect(feedback);
  feedback.connect(delay);
  delay.connect(wet);
  wet.connect(out);
  out.connect(ac.destination);

  function tone(freq, level, length, type) {
    var t = ac.currentTime;
    var o = ac.createOscillator();
    var g = ac.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(level, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g);
    g.connect(master);
    o.start(t);
    o.stop(t + length + 0.02);
  }
  function pitch(degree, octave) {
    var n = scale[1].length;
    var midi = 12 * (octave + 1) + root + scale[1][mod(degree, n)] + 12 * Math.floor(degree / n);
    return 440 * Math.pow(2, (midi - 69) / 12);
  }
  function pluck(note) {
    var f;
    if (note.kind === 'bass') {
      f = pitch(mod(note.degree, 5), 2);
      tone(f, 0.4, 2.2, 'triangle');
      tone(f * 2, 0.12, 1.4);
    } else if (note.kind === 'chord') {
      [0, 2, 4].forEach(function (d) { tone(pitch(mod(note.degree, 5) + d, 3), 0.12, 2.6, 'triangle'); });
    } else if (note.kind === 'knock') {
      f = pitch(note.degree, 5);
      tone(f, 0.16, 0.09, 'square');
    } else { // music-box tine: a sine plus bright, fast-fading overtones
      f = pitch(note.degree, 4);
      var v = note.kind === 'soft' ? 0.1 : 0.24;
      tone(f, v, 1.5);
      tone(f * 3.98, v * 0.3, 0.35);
      tone(f * 9.1, v * 0.08, 0.09);
    }
  }

  // ---------- the roll: page elements become pins ----------
  var rows = {};
  var total = 0;
  function kindOf(tag) {
    if (/^H[1-6]$/.test(tag)) { return 'bass'; }
    if (/^(IMG|PICTURE|VIDEO|CANVAS)$/.test(tag)) { return 'chord'; }
    if (/^(BUTTON|INPUT|SELECT|TEXTAREA)$/.test(tag)) { return 'knock'; }
    return tag === 'A' ? 'tine' : 'soft';
  }
  function punch() {
    var next = {};
    var shift = scroller.scrollTop - top0();
    total = scroller.scrollHeight;
    scroller.querySelectorAll(SELECTOR).forEach(function (el) {
      if (el === canvas || el === hud) { return; }
      var r = el.getBoundingClientRect();
      if (r.width < 6 || r.height < 6 || r.right < 0 || r.left > innerWidth) { return; }
      var y = r.top + shift;
      if (y < 0 || y > total) { return; }
      var row = Math.floor(y / STEP);
      var kind = kindOf(el.tagName);
      var degree = Math.floor(clamp(r.left / innerWidth, 0, 0.999) * 13);
      var list = next[row] || (next[row] = []);
      // One pin per tooth, four per row, so dense menus stay musical.
      if (list.length < 4 && !list.some(function (n) { return n.degree === degree; })) {
        list.push({ el: el, kind: kind, degree: degree });
      }
    });
    rows = next;
  }

  // ---------- visuals ----------
  var COLORS = { bass: '255,122,89', chord: '178,132,255', knock: '88,214,167', tine: '255,205,84', soft: '120,190,255' };
  var canvas = document.createElement('canvas');
  var ctx = canvas.getContext('2d');
  canvas.style.cssText = 'all:initial;position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:2147483646';
  var hud = document.createElement('div');
  hud.style.cssText = 'all:initial;position:fixed;left:50vw;bottom:20px;z-index:2147483647';
  hud.style.transform = 'translateX(-' + 50 + String.fromCharCode(37) + ')';
  var shadow = hud.attachShadow({ mode: 'open' });
  var bar = document.createElement('div');
  bar.style.cssText = 'display:flex;gap:4px;align-items:center;padding:6px 8px;border-radius:14px;background:rgb(28,24,20);color:rgb(247,238,220);font:500 13px/1 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35);white-space:nowrap;user-select:none';
  shadow.appendChild(bar);
  function button(label, title, fn) {
    var b = document.createElement('button');
    b.textContent = label;
    b.title = title;
    b.setAttribute('aria-label', title);
    b.style.cssText = 'min-width:32px;height:32px;padding:0 9px;border:0;border-radius:9px;background:rgba(255,255,255,.1);color:inherit;font:inherit;cursor:pointer';
    b.onclick = function () { fn(); b.blur(); };
    bar.appendChild(b);
    return b;
  }
  function label(width) {
    var s = document.createElement('span');
    s.style.cssText = 'padding:0 6px;text-align:center;min-width:' + width + 'px';
    bar.appendChild(s);
    return s;
  }
  var playing = true;
  var bpm = 96;
  var playBtn = button('Pause', 'Play or pause (Space)', toggle);
  playBtn.style.minWidth = '58px';
  button('\u2212', 'Slower (Left arrow)', function () { tempo(-8); });
  var tempoText = label(56);
  button('+', 'Faster (Right arrow)', function () { tempo(8); });
  var keyText = label(0);
  keyText.textContent = NAMES[root] + ' ' + scale[0];
  keyText.title = 'The key of ' + host + '. Scroll to crank by hand.';
  button('\u2715', 'Close (Esc)', quit);

  function toggle() {
    if (!playing && y >= total - 1) { seek(0); }
    playing = !playing;
    playBtn.textContent = playing ? 'Pause' : 'Play';
    ac.resume();
  }
  function tempo(d) {
    bpm = clamp(bpm + d, 40, 200);
    tempoText.textContent = bpm + ' bpm';
  }
  tempo(0);

  // ---------- transport ----------
  var y = scroller.scrollTop;
  var lastRow = Math.floor(y / STEP) - 1;
  var lastTime = 0;
  var lastPunch = 0;
  var frame = 0;
  var hits = [];
  var teeth = [];

  function seek(v) { y = v; lastRow = Math.floor(v / STEP) - 1; }
  function strike(row) {
    (rows[row] || []).forEach(function (n) {
      pluck(n);
      hits.push({ el: n.el, color: COLORS[n.kind], age: 0 });
      teeth[n.degree] = 1;
    });
  }
  function draw(dt, lineY) {
    var ratio = window.devicePixelRatio || 1;
    var w = Math.round(innerWidth * ratio);
    var h = Math.round(innerHeight * ratio);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    hits = hits.filter(function (p) { p.age += dt; return p.age < 0.8; });
    hits.forEach(function (p) {
      var r = p.el.getBoundingClientRect();
      var a = 1 - p.age / 0.8;
      var grow = (1 - a) * 8;
      ctx.fillStyle = 'rgba(' + p.color + ',' + a * 0.22 + ')';
      ctx.fillRect(r.left, r.top, r.width, r.height);
      ctx.strokeStyle = 'rgba(' + p.color + ',' + a + ')';
      ctx.lineWidth = 2;
      ctx.strokeRect(r.left - grow, r.top - grow, r.width + 2 * grow, r.height + 2 * grow);
    });
    // The comb: 13 steel teeth, each one a pitch. Low notes left, high notes right.
    var tw = innerWidth / 13;
    for (var k = 0; k < 13; k++) {
      var e = teeth[k] || 0;
      teeth[k] = Math.max(0, e - dt * 3);
      var bend = Math.sin(e * 28) * e * 5;
      ctx.fillStyle = e > 0.02 ? 'rgba(255,205,84,.95)' : 'rgba(60,52,44,.55)';
      ctx.fillRect(k * tw + 2, lineY - 2 + bend, tw - 4, 4);
    }
  }
  function tick(now) {
    frame = requestAnimationFrame(tick);
    var dt = lastTime ? Math.min(0.1, (now - lastTime) / 1000) : 0;
    lastTime = now;
    if (!lastPunch || now - lastPunch > 700) { punch(); lastPunch = now; } // catches lazy-loaded content
    if (playing && ac.state === 'running') { y += dt * STEP * bpm * 4 / 60; }
    if (y >= total) {
      y = total;
      if (playing) { toggle(); }
    }
    y = Math.max(0, y);
    var row = Math.floor(y / STEP);
    if (row !== lastRow) {
      var dir = row > lastRow ? 1 : -1;
      if (Math.abs(row - lastRow) > 6) { lastRow = row - dir * 6; } // big jumps should not blast every note
      while (lastRow !== row) { lastRow += dir; strike(lastRow); }
    }
    scroller.scrollTo({ top: y - viewH() * 0.45, behavior: 'instant' });
    draw(dt, y - scroller.scrollTop + top0());
  }

  // ---------- input ----------
  function onWheel(e) { // the hand crank, forwards or backwards
    if (e.ctrlKey) { return; }
    e.preventDefault();
    ac.resume();
    y = clamp(y + e.deltaY * (e.deltaMode ? 16 : 0.5), 0, total - 1);
  }
  function onKey(e) {
    var t = e.composedPath()[0];
    if (e.metaKey || e.ctrlKey || e.altKey) { return; }
    if (e.key !== 'Escape' && t && (/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(t.tagName) || t.isContentEditable)) { return; }
    if (e.key === ' ') { toggle(); }
    else if (e.key === 'ArrowLeft') { tempo(-8); }
    else if (e.key === 'ArrowRight') { tempo(8); }
    else if (e.key === 'Escape') { quit(); }
    else { return; }
    e.preventDefault();
    e.stopPropagation();
  }
  function wake() { ac.resume(); }
  function quit() {
    cancelAnimationFrame(frame);
    removeEventListener('wheel', onWheel, true);
    removeEventListener('keydown', onKey, true);
    removeEventListener('pointerdown', wake, true);
    canvas.remove();
    hud.remove();
    ac.close();
    delete window[KEY];
  }
  window[KEY] = quit;
  addEventListener('wheel', onWheel, { passive: false, capture: true });
  addEventListener('keydown', onKey, true);
  addEventListener('pointerdown', wake, true);
  document.documentElement.appendChild(canvas);
  document.documentElement.appendChild(hud);
  ac.resume();
  frame = requestAnimationFrame(tick);
})();
