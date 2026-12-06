/*
 * App-Steuerung: Spielzustand, Ansichts-Umschaltung (2D/3D), Computergegner,
 * Schachuhr, Rückblick in der Zugliste, Speichern im Browser,
 * PGN/FEN-Export und -Import, Zugtöne, Dialoge, Tastenkürzel.
 */
(function () {
  'use strict';
  var E = window.ChessEngine;
  var START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  var SAVE_KEY = 'schach.partie.v1';
  var SETTINGS_KEY = 'schach.einstellungen.v1';
  var CLOCKS = { '3+2': [3, 2], '5+0': [5, 0], '10+0': [10, 0], '15+10': [15, 10], '30+0': [30, 0] };
  var LEVEL_NAME = { easy: 'leicht', medium: 'mittel', hard: 'schwer' };

  function $(id) { return document.getElementById(id); }
  function other(c) { return c === 'w' ? 'b' : 'w'; }
  function colorName(c) { return c === 'w' ? 'Weiß' : 'Schwarz'; }

  /* ---------- Einstellungen ---------- */
  var settings = { opponent: 'human', humanColor: 'w', clock: 'none', sound: true, view: '3d', flipped: false };
  try {
    var savedSettings = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
    if (savedSettings) for (var k in settings) if (k in savedSettings) settings[k] = savedSettings[k];
  } catch (err) { /* kein Speicher verfügbar */ }
  function saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (err) { /* egal */ }
  }

  /* ---------- Spielzustand ---------- */
  var game = E.createGame();
  var startFen = START_FEN;
  var selected = -1;
  var legalForSelected = [];
  var viewPly = null;          // null = aktuelle Stellung, sonst Rückblick auf Halbzug n
  var dirty3d = false;
  var pendingPromotion = null;
  var aiThinking = false;
  var aiToken = 0;
  var timeout = null;          // Farbe, deren Zeit abgelaufen ist
  var endSoundPlayed = false;
  var bannerDismissed = false;
  var clock = null;            // {base, inc, w, b, running, lastTick, snapshots}

  var view2d = new window.Board2D($('view2d'), onSquareClick);
  var view3d = null;
  try {
    view3d = new window.Board3D($('view3d'), onSquareClick);
  } catch (err) {
    console.warn('3D-Ansicht nicht verfügbar (WebGL?):', err);
    view3d = null;
    $('tab3d').disabled = true;
    $('tab3d').title = '3D nicht verfügbar';
  }

  /* ---------- Hilfen ---------- */
  function replay(n) {
    var g = E.createGame();
    g.loadFen(startFen);
    var h = game.history();
    for (var i = 0; i < n && i < h.length; i++) {
      g.move({ from: h[i].from, to: h[i].to, promotion: h[i].promotion || undefined });
    }
    return g;
  }
  function shownPly() { return viewPly === null ? game.history().length : viewPly; }
  function shownGame() { return viewPly === null ? game : replay(viewPly); }
  function isComputer(color) { return settings.opponent !== 'human' && color !== settings.humanColor; }

  function hasMatingMaterial(board, color) {
    var minors = 0;
    for (var i = 0; i < 64; i++) {
      var p = board[i];
      if (!p || E.colorOf(p) !== color) continue;
      var t = E.typeOf(p);
      if (t === 'p' || t === 'r' || t === 'q') return true;
      if (t === 'n' || t === 'b') minors++;
    }
    return minors >= 2;
  }

  // Ergebnis der laufenden Partie (inkl. Zeitüberschreitung)
  function outcome() {
    var s = game.status();
    if (s.checkmate) return { over: true, result: s.winner === 'w' ? '1-0' : '0-1', text: 'Schachmatt – ' + colorName(s.winner) + ' gewinnt!' };
    if (s.stalemate) return { over: true, result: '1/2-1/2', text: 'Remis – Patt' };
    if (s.draw) return { over: true, result: '1/2-1/2', text: 'Remis – ' + s.drawReason };
    if (timeout) {
      var winner = other(timeout);
      if (!hasMatingMaterial(game.state().board, winner)) {
        return { over: true, result: '1/2-1/2', text: 'Remis – Zeit abgelaufen, aber ' + colorName(winner) + ' kann nicht mehr mattsetzen' };
      }
      return { over: true, result: winner === 'w' ? '1-0' : '0-1', text: 'Zeit abgelaufen – ' + colorName(winner) + ' gewinnt!' };
    }
    return { over: false, result: '*', text: '' };
  }

  /* ---------- Darstellung ---------- */
  function refresh() {
    var sg = shownGame();
    var state = sg.state();
    var status = sg.status();
    var live = viewPly === null;
    var out = outcome();
    var checkSq = status.check ? E.findKing(state.board, status.turn) : -1;
    var h = game.history();
    var n = shownPly();
    var lastMove = n > 0 ? { from: h[n - 1].from, to: h[n - 1].to } : null;
    var hl = { selected: live ? selected : -1, legal: live ? legalForSelected : [], lastMove: lastMove, checkSq: checkSq };

    view2d.setBoard(state);
    view2d.setHighlights(hl);
    view2d.setInteractive(live && canHumanMove());
    if (view3d) view3d.setHighlights(hl);

    var txt;
    if (!live) txt = 'Rückblick – Stellung nach Halbzug ' + n + ' von ' + h.length;
    else if (out.over) txt = out.text;
    else if (aiThinking) txt = 'Computer (' + colorName(status.turn) + ') denkt …';
    else txt = colorName(status.turn) + ' ist am Zug' + (status.check ? ' – Schach!' : '');
    $('statusText').textContent = txt;
    $('turnDot').className = 'dot ' + (status.turn === 'w' ? 'w' : 'b') + (aiThinking && live ? ' thinking' : '');

    if (out.over && live && !bannerDismissed) {
      $('bannerText').textContent = out.text;
      $('banner').classList.remove('hidden');
    } else {
      $('banner').classList.add('hidden');
    }

    if (out.over && !endSoundPlayed) { endSoundPlayed = true; Sound.play('end'); }
    if (!out.over) bannerDismissed = false;

    updateMovelist();
    updateCaptures();
    updateClockDisplay();
    $('btnUndo').disabled = h.length === 0;
    $('navStart').disabled = $('navPrev').disabled = n === 0;
    $('navNext').disabled = $('navEnd').disabled = live;
    $('navInfo').textContent = h.length ? n + ' / ' + h.length : '–';
    $('boardArea').classList.toggle('browsing', !live);
  }

  function canHumanMove() {
    var out = outcome();
    if (out.over || aiThinking) return false;
    return !isComputer(game.state().turn);
  }

  function sync3d(animRec) {
    if (!view3d) return;
    if (settings.view !== '3d') { dirty3d = true; return; }
    if (animRec) view3d.playMove(animRec);
    else view3d.setBoard(shownGame().state());
  }

  /* ---------- Eingabe ---------- */
  function clearSelection() { selected = -1; legalForSelected = []; }

  function onSquareClick(sq) {
    Sound.unlock();
    if (!$('promoModal').classList.contains('hidden')) return;
    if (viewPly !== null) { goToPly(game.history().length); return; } // Klick im Rückblick: zurück zur Partie
    if (!canHumanMove()) return;

    if (sq < 0) {
      if (selected >= 0) { clearSelection(); refresh(); }
      return;
    }
    if (selected >= 0) {
      var mv = null;
      for (var i = 0; i < legalForSelected.length; i++) {
        if (legalForSelected[i].to === sq) { mv = legalForSelected[i]; break; }
      }
      if (mv) {
        if (mv.promotion) { showPromotion(mv); return; }
        doMove(mv);
        return;
      }
    }
    var state = game.state();
    var p = state.board[sq];
    if (p && E.colorOf(p) === state.turn) {
      if (selected === sq) clearSelection();
      else { selected = sq; legalForSelected = game.movesFrom(sq); }
    } else {
      clearSelection();
    }
    refresh();
  }

  function doMove(mv) {
    var mover = game.state().turn;
    var rec = game.move({ from: mv.from, to: mv.to, promotion: mv.promotion || undefined });
    if (!rec) return;
    clockAfterMove(mover);
    clearSelection();
    if (viewPly === null) sync3d(rec);
    var st = game.status();
    if (!st.checkmate) {
      Sound.play(st.check ? 'check' : rec.captured ? 'capture' : rec.castle ? 'castle' : 'move');
    }
    save();
    refresh();
    maybeComputerMove();
  }

  /* ---------- Computergegner ---------- */
  function positionKeys() {
    var g = E.createGame();
    g.loadFen(startFen);
    var keys = [];
    function key() { var s = g.state(); return s.board.map(function (p) { return p || '.'; }).join('') + s.turn; }
    keys.push(key());
    game.history().forEach(function (r) {
      g.move({ from: r.from, to: r.to, promotion: r.promotion || undefined });
      keys.push(key());
    });
    return keys;
  }

  function cancelComputer() {
    aiToken++;
    aiThinking = false;
    if (window.ChessAI) window.ChessAI.cancel();
  }

  function maybeComputerMove() {
    if (!window.ChessAI || aiThinking) return;
    var turn = game.state().turn;
    if (!isComputer(turn) || outcome().over) return;
    if (!$('promoModal').classList.contains('hidden')) return;
    aiThinking = true;
    var token = ++aiToken;
    refresh();
    // kurz warten, damit die Zug-Animation des Menschen ungestört läuft
    setTimeout(function () {
      if (token !== aiToken) return;
      var maxTime = null;
      if (clock) {
        var left = currentClockMs(turn);
        maxTime = left / 25 + clock.inc * 0.8;
      }
      window.ChessAI.think({
        fen: game.fen(),
        level: settings.opponent,
        seenKeys: positionKeys(),
        maxTimeMs: maxTime
      }, function (res) {
        if (token !== aiToken) return;
        aiThinking = false;
        if (res && res.move && !outcome().over) doMove(res.move);
        else refresh();
      });
    }, 380);
  }

  /* ---------- Schachuhr ---------- */
  function setupClock() {
    var c = CLOCKS[settings.clock];
    if (!c) { clock = null; $('clocks').classList.add('hidden'); return; }
    var base = c[0] * 60000;
    clock = { base: base, inc: c[1] * 1000, w: base, b: base, running: false, lastTick: 0, snapshots: [] };
    $('clocks').classList.remove('hidden');
  }

  function currentClockMs(color) {
    if (!clock) return Infinity;
    var t = clock[color];
    if (clock.running && game.state().turn === color) t -= Date.now() - clock.lastTick;
    return Math.max(0, t);
  }

  function clockAfterMove(mover) {
    if (!clock) return;
    var now = Date.now();
    if (clock.running) {
      clock[mover] = Math.max(0, clock[mover] - (now - clock.lastTick)) + clock.inc;
    }
    clock.running = !outcome().over;
    clock.lastTick = now;
    clock.snapshots.push({ w: clock.w, b: clock.b });
  }

  function clockAfterUndo() {
    if (!clock) return;
    clock.snapshots.pop();
    var last = clock.snapshots[clock.snapshots.length - 1] || { w: clock.base, b: clock.base };
    clock.w = last.w;
    clock.b = last.b;
    clock.running = game.history().length > 0;
    clock.lastTick = Date.now();
  }

  function fmtTime(ms) {
    if (ms === Infinity) return '';
    var s = Math.ceil(ms / 1000);
    if (ms < 10000) return (ms / 1000).toFixed(1).replace('.', ',');
    var m = Math.floor(s / 60);
    return m + ':' + ('0' + (s % 60)).slice(-2);
  }

  function updateClockDisplay() {
    if (!clock) return;
    var turn = game.state().turn;
    ['w', 'b'].forEach(function (c) {
      var ms = currentClockMs(c);
      var el = $(c === 'w' ? 'clockW' : 'clockB');
      $(c === 'w' ? 'timeW' : 'timeB').textContent = fmtTime(ms);
      el.classList.toggle('active', clock.running && turn === c && !outcome().over);
      el.classList.toggle('low', ms < 20000);
      el.classList.toggle('flag', timeout === c);
    });
  }

  setInterval(function () {
    if (!clock || !clock.running) return;
    var turn = game.state().turn;
    if (currentClockMs(turn) <= 0 && !timeout && !outcome().over) {
      clock[turn] = 0;
      clock.running = false;
      timeout = turn;
      cancelComputer();
      clearSelection();
      hidePromotion();
      save();
      refresh();
      return;
    }
    updateClockDisplay();
  }, 100);

  /* ---------- Umwandlung ---------- */
  var G = window.Board2D.GLYPH;
  var PROMO_NAME = { q: 'Dame', r: 'Turm', b: 'Läufer', n: 'Springer' };

  function showPromotion(mv) {
    pendingPromotion = mv;
    var color = game.state().turn;
    var box = $('promoChoices');
    box.innerHTML = '';
    ['q', 'r', 'b', 'n'].forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = color === 'w' ? 'pw' : 'pb';
      b.title = PROMO_NAME[t];
      b.textContent = G[t];
      b.addEventListener('click', function () {
        var m = pendingPromotion;
        hidePromotion();
        if (m) doMove({ from: m.from, to: m.to, promotion: t });
      });
      box.appendChild(b);
    });
    $('promoModal').classList.remove('hidden');
  }

  function hidePromotion() {
    pendingPromotion = null;
    $('promoModal').classList.add('hidden');
  }

  $('btnPromoCancel').addEventListener('click', function () {
    hidePromotion();
    clearSelection();
    refresh();
  });

  /* ---------- Seitenleiste: Zugliste & Rückblick ---------- */
  function updateMovelist() {
    var h = game.history();
    var n = shownPly();
    var html = '<table>';
    var i = 0;
    // Startet die Partie mit Schwarz am Zug (FEN-Import), erste Zeile mit „…“
    if (h.length && h[0].color === 'b') {
      html += '<tr><td class="no">' + h[0].number + '.</td><td class="mv dim">…</td>' + cell(0) + '</tr>';
      i = 1;
    }
    for (; i < h.length; i += 2) {
      html += '<tr><td class="no">' + h[i].number + '.</td>' + cell(i) + (h[i + 1] ? cell(i + 1) : '<td></td>') + '</tr>';
    }
    html += '</table>';
    function cell(j) {
      return '<td class="mv' + (j + 1 === n ? ' cur' : '') + '" data-ply="' + (j + 1) + '">' + h[j].san + '</td>';
    }
    var el = $('movelist');
    el.innerHTML = h.length ? html : '';
    var cur = el.querySelector('.cur');
    if (viewPly === null) el.scrollTop = el.scrollHeight;
    else if (cur) cur.scrollIntoView({ block: 'nearest' });
  }

  $('movelist').addEventListener('click', function (e) {
    var td = e.target.closest('[data-ply]');
    if (td) goToPly(parseInt(td.dataset.ply, 10));
  });

  function goToPly(n) {
    var len = game.history().length;
    n = Math.max(0, Math.min(len, n));
    var prev = shownPly();
    if (n === prev) return;
    clearSelection();
    viewPly = n === len ? null : n;
    if (n === prev + 1) sync3d(game.history()[n - 1]);
    else sync3d(null);
    refresh();
  }

  $('navStart').addEventListener('click', function () { goToPly(0); });
  $('navPrev').addEventListener('click', function () { goToPly(shownPly() - 1); });
  $('navNext').addEventListener('click', function () { goToPly(shownPly() + 1); });
  $('navEnd').addEventListener('click', function () { goToPly(game.history().length); });

  var CAP_VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9 };

  function updateCaptures() {
    var h = game.history().slice(0, shownPly());
    var byW = [], byB = [];
    for (var i = 0; i < h.length; i++) {
      if (h[i].captured) (h[i].color === 'w' ? byW : byB).push(h[i].captured);
    }
    function render(el, list, capturedByWhite) {
      var sorted = list.slice().sort(function (a, b) {
        return (CAP_VALUE[E.typeOf(b)] || 0) - (CAP_VALUE[E.typeOf(a)] || 0);
      });
      var html = '';
      for (var i = 0; i < sorted.length; i++) {
        html += '<span class="' + (capturedByWhite ? 'pb' : 'pw') + '">' + G[E.typeOf(sorted[i])] + '</span>';
      }
      el.innerHTML = html;
    }
    render($('capturesW'), byW, true);
    render($('capturesB'), byB, false);
    var matW = byW.reduce(function (s, p) { return s + (CAP_VALUE[E.typeOf(p)] || 0); }, 0);
    var matB = byB.reduce(function (s, p) { return s + (CAP_VALUE[E.typeOf(p)] || 0); }, 0);
    $('advW').textContent = matW > matB ? '+' + (matW - matB) : '';
    $('advB').textContent = matB > matW ? '+' + (matB - matW) : '';
  }

  /* ---------- Speichern & Laden (Browser-Speicher) ---------- */
  function save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        startFen: startFen,
        moves: game.history().map(function (r) { return [r.from, r.to, r.promotion || '']; }),
        timeout: timeout,
        clock: clock ? { setting: settings.clock, w: currentClockMs('w'), b: currentClockMs('b'), snapshots: clock.snapshots } : null
      }));
    } catch (err) { /* Speicher voll/gesperrt: ignorieren */ }
  }
  window.addEventListener('beforeunload', save);
  document.addEventListener('visibilitychange', function () { if (document.hidden) save(); });

  function restore() {
    var data;
    try { data = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (err) { return false; }
    if (!data || !data.moves) return false;
    if (data.startFen && validateFen(data.startFen)) return false;
    startFen = data.startFen || START_FEN;
    game.loadFen(startFen);
    for (var i = 0; i < data.moves.length; i++) {
      var m = data.moves[i];
      if (!game.move({ from: m[0], to: m[1], promotion: m[2] || undefined })) break;
    }
    timeout = data.timeout || null;
    if (clock && data.clock && data.clock.setting === settings.clock) {
      clock.w = data.clock.w;
      clock.b = data.clock.b;
      clock.snapshots = (data.clock.snapshots || []).slice(0, game.history().length);
      clock.running = game.history().length > 0 && !outcome().over;
      clock.lastTick = Date.now();
    }
    endSoundPlayed = outcome().over;
    return true;
  }

  /* ---------- Aktionen ---------- */
  function gameInProgress() {
    return game.history().length > 0 && !outcome().over;
  }

  function undo() {
    if (!game.history().length) return;
    cancelComputer();
    hidePromotion();
    viewPly = null;
    timeout = null;
    endSoundPlayed = false;
    game.undo();
    clockAfterUndo();
    // Gegen den Computer: bis zum eigenen Zug zurücknehmen
    if (settings.opponent !== 'human' && isComputer(game.state().turn) && game.history().length) {
      game.undo();
      clockAfterUndo();
    }
    clearSelection();
    sync3d(null);
    save();
    refresh();
    maybeComputerMove();
  }

  function startGame(fen, moves) {
    cancelComputer();
    hidePromotion();
    startFen = fen || START_FEN;
    game.loadFen(startFen);
    (moves || []).forEach(function (m) { game.move(m); });
    viewPly = null;
    timeout = null;
    endSoundPlayed = outcome().over;
    clearSelection();
    setupClock();
    applyOrientation();
    sync3d(null);
    save();
    refresh();
    maybeComputerMove();
  }

  function newGame() {
    if (gameInProgress() && !confirm('Laufende Partie abbrechen und neu beginnen?')) return;
    startGame(START_FEN);
  }

  // Unten steht beim Spiel gegen den Computer die eigene Farbe
  function applyOrientation() {
    if (settings.opponent !== 'human') settings.flipped = settings.humanColor === 'b';
    if (view2d.flipped !== settings.flipped) {
      view2d.flip();
      if (view3d) view3d.flip();
    }
    $('clocks').classList.toggle('flipped', settings.flipped);
    saveSettings();
  }

  function flip() {
    settings.flipped = !settings.flipped;
    view2d.flip();
    if (view3d) view3d.flip();
    $('clocks').classList.toggle('flipped', settings.flipped);
    saveSettings();
  }

  function setView(v) {
    if (v === '3d' && !view3d) v = '2d';
    settings.view = v;
    saveSettings();
    $('tab2d').classList.toggle('active', v === '2d');
    $('tab3d').classList.toggle('active', v === '3d');
    $('view2d').classList.toggle('hidden', v !== '2d');
    $('view3d').classList.toggle('hidden', v !== '3d');
    if (view3d) {
      view3d.setActive(v === '3d');
      if (v === '3d' && dirty3d) { view3d.setBoard(shownGame().state()); dirty3d = false; }
    }
    refresh();
  }

  /* ---------- Einstellungen (Gegner, Farbe, Uhr, Ton) ---------- */
  function syncSettingsUI() {
    $('selOpponent').value = settings.opponent;
    $('selColor').value = settings.humanColor;
    $('selClock').value = settings.clock;
    $('rowColor').classList.toggle('hidden', settings.opponent === 'human');
    $('btnSound').textContent = settings.sound ? 'Ton an' : 'Ton aus';
    $('btnSound').setAttribute('aria-pressed', settings.sound ? 'true' : 'false');
    $('btnSound').classList.toggle('off', !settings.sound);
  }

  $('selOpponent').addEventListener('change', function () {
    settings.opponent = this.value;
    cancelComputer();
    clearSelection();
    syncSettingsUI();
    applyOrientation();
    refresh();
    maybeComputerMove();
  });

  $('selColor').addEventListener('change', function () {
    settings.humanColor = this.value;
    cancelComputer();
    clearSelection();
    applyOrientation();
    refresh();
    maybeComputerMove();
  });

  $('selClock').addEventListener('change', function () {
    if (gameInProgress() && !confirm('Die Uhr gilt für eine neue Partie. Laufende Partie abbrechen und neu beginnen?')) {
      this.value = settings.clock;
      return;
    }
    settings.clock = this.value;
    saveSettings();
    startGame(START_FEN);
  });

  $('btnSound').addEventListener('click', function () {
    settings.sound = !settings.sound;
    saveSettings();
    syncSettingsUI();
    if (settings.sound) { Sound.unlock(); Sound.play('move'); }
  });

  /* ---------- Zugtöne (Web Audio, ohne Dateien) ---------- */
  var Sound = (function () {
    var ctx = null;
    function unlock() {
      if (!settings.sound) return;
      try {
        if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
        if (ctx.state === 'suspended') ctx.resume();
      } catch (err) { ctx = null; }
    }
    function tone(freq, freqEnd, start, dur, vol, type) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, start);
      if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, start + dur);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(vol, start + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      o.connect(g); g.connect(ctx.destination);
      o.start(start); o.stop(start + dur + 0.02);
    }
    function knock(start, vol, cutoff) {
      var len = Math.floor(ctx.sampleRate * 0.05);
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
      var src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = buf;
      f.type = 'lowpass'; f.frequency.value = cutoff;
      g.gain.value = vol;
      src.connect(f); f.connect(g); g.connect(ctx.destination);
      src.start(start);
    }
    function play(kind) {
      if (!settings.sound) return;
      unlock();
      if (!ctx || ctx.state !== 'running') return;
      var t = ctx.currentTime + 0.01;
      if (kind === 'move') { knock(t, 0.9, 2200); tone(330, 180, t, 0.07, 0.12, 'triangle'); }
      else if (kind === 'castle') { knock(t, 0.8, 2200); knock(t + 0.09, 0.8, 2200); }
      else if (kind === 'capture') { knock(t, 1.2, 1400); tone(240, 90, t, 0.14, 0.22, 'triangle'); }
      else if (kind === 'check') { knock(t, 0.8, 2200); tone(880, null, t + 0.02, 0.1, 0.14); tone(660, null, t + 0.13, 0.14, 0.14); }
      else if (kind === 'end') { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, null, t + i * 0.11, 0.35, 0.12); }); }
    }
    return { play: play, unlock: unlock };
  })();

  /* ---------- Export / Import (PGN & FEN) ---------- */
  function pgnDate() {
    var d = new Date();
    return d.getFullYear() + '.' + ('0' + (d.getMonth() + 1)).slice(-2) + '.' + ('0' + d.getDate()).slice(-2);
  }

  function playerName(color) {
    return isComputer(color) ? 'Computer (' + LEVEL_NAME[settings.opponent] + ')' : 'Mensch';
  }

  function buildPgn() {
    var h = game.history();
    var res = outcome().result;
    var tags = [
      ['Event', 'Freie Partie'], ['Site', 'Schach-App'], ['Date', pgnDate()], ['Round', '-'],
      ['White', playerName('w')], ['Black', playerName('b')], ['Result', res]
    ];
    if (startFen !== START_FEN) tags.push(['SetUp', '1'], ['FEN', startFen]);
    if (clock) tags.push(['TimeControl', (clock.base / 1000) + '+' + (clock.inc / 1000)]);
    if (timeout) tags.push(['Termination', 'time forfeit']);
    var out = tags.map(function (t) { return '[' + t[0] + ' "' + t[1] + '"]'; }).join('\n') + '\n\n';
    var line = '';
    for (var i = 0; i < h.length; i++) {
      if (h[i].color === 'w') line += h[i].number + '. ';
      else if (i === 0) line += h[i].number + '... ';
      line += h[i].san + ' ';
    }
    line += res;
    // Zeilen auf ca. 80 Zeichen umbrechen
    var words = line.split(' '), lines = [], cur = '';
    words.forEach(function (w) {
      if (cur && (cur + ' ' + w).length > 80) { lines.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w;
    });
    if (cur) lines.push(cur);
    return out + lines.join('\n') + '\n';
  }

  // Gibt eine Fehlermeldung zurück oder null, wenn die FEN gültig ist
  function validateFen(fen) {
    var parts = fen.trim().split(/\s+/);
    if (parts.length < 2) return 'Unvollständige FEN (Brett und Seite am Zug nötig).';
    var rows = parts[0].split('/');
    if (rows.length !== 8) return 'Die FEN braucht 8 Reihen.';
    for (var r = 0; r < 8; r++) {
      var n = 0;
      for (var c = 0; c < rows[r].length; c++) {
        var ch = rows[r][c];
        if (/[1-8]/.test(ch)) n += parseInt(ch, 10);
        else if (/[pnbrqkPNBRQK]/.test(ch)) {
          n++;
          if ((r === 0 || r === 7) && /[pP]/.test(ch)) return 'Bauern dürfen nicht auf der 1. oder 8. Reihe stehen.';
        } else return 'Ungültiges Zeichen in der FEN: „' + ch + '“';
      }
      if (n !== 8) return 'Reihe ' + (8 - r) + ' hat nicht 8 Felder.';
    }
    if (!/^[wb]$/.test(parts[1])) return 'Seite am Zug muss „w“ oder „b“ sein.';
    if ((parts[0].match(/K/g) || []).length !== 1 || (parts[0].match(/k/g) || []).length !== 1) {
      return 'Jede Seite braucht genau einen König.';
    }
    var st = E.parseFen(fen);
    var notToMove = other(st.turn);
    if (E.isAttacked(st.board, E.findKing(st.board, notToMove), st.turn)) {
      return 'Die Seite, die nicht am Zug ist, steht im Schach – unmögliche Stellung.';
    }
    return null;
  }

  function normSan(s) {
    return s.replace(/[+#!?]/g, '').replace(/e\.p\./g, '').replace(/0/g, 'O').replace(/=/g, '');
  }

  // Liefert {fen, moves} oder {error}
  function parseImport(text) {
    text = text.trim();
    if (!text) return { error: 'Bitte eine PGN-Partie oder eine FEN-Stellung einfügen.' };
    if (/^[pnbrqkPNBRQK1-8]+(\/[pnbrqkPNBRQK1-8]+){7}\s+[wb]\b/.test(text)) {
      var e = validateFen(text);
      return e ? { error: e } : { fen: text.split(/\s+/).slice(0, 6).join(' '), moves: [] };
    }
    var fen = START_FEN;
    var fm = text.match(/\[FEN\s+"([^"]+)"\]/);
    if (fm) {
      var fe = validateFen(fm[1]);
      if (fe) return { error: 'FEN in der PGN: ' + fe };
      fen = fm[1];
    }
    var body = text.replace(/\[[^\]]*\]/g, ' ').replace(/\{[^}]*\}/g, ' ').replace(/;[^\n]*/g, ' ');
    var prev;
    do { prev = body; body = body.replace(/\([^()]*\)/g, ' '); } while (body !== prev);
    body = body.replace(/\$\d+/g, ' ').replace(/\d+\.(\.\.)?/g, ' ').replace(/…/g, ' ')
      .replace(/(1-0|0-1|1\/2-1\/2|½-½|\*)\s*$/, ' ');
    var tokens = body.split(/\s+/).filter(function (t) { return t && t !== '..'; });
    var g = E.createGame();
    g.loadFen(fen);
    var moves = [];
    for (var i = 0; i < tokens.length; i++) {
      var want = normSan(tokens[i]);
      var found = null;
      var legal = g.moves();
      for (var j = 0; j < legal.length && !found; j++) {
        var rec = g.move({ from: legal[j].from, to: legal[j].to, promotion: legal[j].promotion || undefined });
        if (rec && normSan(rec.san) === want) found = { from: rec.from, to: rec.to, promotion: rec.promotion || undefined };
        if (rec) g.undo();
      }
      if (!found) return { error: 'Zug ' + (i + 1) + ' („' + tokens[i] + '“) ist in dieser Stellung nicht möglich.' };
      g.move(found);
      moves.push(found);
    }
    if (!moves.length && !fm) return { error: 'Keine Züge erkannt. Erwartet wird PGN (z. B. „1. e4 e5 2. Nf3“) oder eine FEN.' };
    return { fen: fen, moves: moves };
  }

  function copyText(text, what) {
    function fallback() {
      var ta = $('ioText');
      ta.value = text;
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
      ioMessage(ok ? what + ' kopiert.' : 'Kopieren nicht möglich – bitte den Text oben markieren und kopieren.', !ok);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { ioMessage(what + ' in die Zwischenablage kopiert.'); }, fallback);
    } else fallback();
  }

  function ioMessage(msg, isError) {
    var el = $('ioMsg');
    el.textContent = msg;
    el.classList.toggle('error', !!isError);
  }

  function openIo() {
    $('ioText').value = buildPgn();
    ioMessage('Oben steht die aktuelle Partie als PGN. Zum Laden eine PGN oder FEN einfügen und „Laden“ klicken.');
    $('ioModal').classList.remove('hidden');
  }
  function closeIo() { $('ioModal').classList.add('hidden'); }

  $('btnIo').addEventListener('click', openIo);
  $('btnIoClose').addEventListener('click', closeIo);
  $('btnCopyPgn').addEventListener('click', function () { copyText(buildPgn(), 'PGN'); });
  $('btnCopyFen').addEventListener('click', function () { copyText(shownGame().fen(), 'FEN'); });
  $('btnIoLoad').addEventListener('click', function () {
    var r = parseImport($('ioText').value);
    if (r.error) { ioMessage(r.error, true); return; }
    if (gameInProgress() && !confirm('Laufende Partie durch die eingefügte ersetzen?')) return;
    closeIo();
    startGame(r.fen, r.moves);
  });
  $('ioModal').addEventListener('click', function (e) { if (e.target === this) closeIo(); });

  /* ---------- Knöpfe & Tasten ---------- */
  $('tab2d').addEventListener('click', function () { setView('2d'); });
  $('tab3d').addEventListener('click', function () { setView('3d'); });
  $('btnNew').addEventListener('click', newGame);
  $('btnBannerNew').addEventListener('click', function () { startGame(START_FEN); });
  $('btnBannerClose').addEventListener('click', function () { bannerDismissed = true; refresh(); });
  $('btnUndo').addEventListener('click', undo);
  $('btnFlip').addEventListener('click', flip);
  document.addEventListener('pointerdown', function () { Sound.unlock(); }, { once: true });

  document.addEventListener('keydown', function (e) {
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (!$('ioModal').classList.contains('hidden')) {
      if (e.key === 'Escape') closeIo();
      return;
    }
    Sound.unlock();
    if (e.key === 'Escape') {
      if (!$('promoModal').classList.contains('hidden')) hidePromotion();
      clearSelection();
      refresh();
    } else if (e.key === 'f' || e.key === 'F') {
      flip();
    } else if (e.key === 'u' || e.key === 'U') {
      undo();
    } else if ((e.key === 'r' || e.key === 'R') && view3d) {
      view3d.resetCamera();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault(); goToPly(shownPly() - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault(); goToPly(shownPly() + 1);
    } else if (e.key === 'Home') {
      e.preventDefault(); goToPly(0);
    } else if (e.key === 'End') {
      e.preventDefault(); goToPly(game.history().length);
    }
  });

  /* ---------- Start ---------- */
  setupClock();
  syncSettingsUI();
  restore();
  applyOrientation();
  if (view3d) view3d.setBoard(game.state());
  setView(view3d ? settings.view : '2d');
  maybeComputerMove();

  // Hook für Tests/Debugging (z.B. aus der Konsole oder Automatisierung)
  window.__chess = {
    game: game,
    getView3d: function () { return view3d; },
    onSquareClick: onSquareClick,
    squareToScreen: function (sq) { return view3d ? view3d.squareToScreen(sq) : null; },
    setView: setView,
    goToPly: goToPly,
    buildPgn: buildPgn,
    parseImport: parseImport,
    validateFen: validateFen
  };
})();
