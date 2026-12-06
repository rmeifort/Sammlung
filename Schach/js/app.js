/*
 * App-Steuerung: Spielzustand, Ansichts-Umschaltung (2D/3D),
 * Seitenleiste (Status, Zuege, geschlagene Figuren), Umwandlungs-Dialog,
 * Banner bei Spielende, Tastenkuerzel.
 */
(function () {
  'use strict';
  var E = window.ChessEngine;

  var game = E.createGame();
  var selected = -1;
  var legalForSelected = [];
  var lastMove = null;
  var view = '3d';
  var dirty3d = false;
  var pendingPromotion = null;

  function $(id) { return document.getElementById(id); }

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

  function kingSquareOf(state, color) {
    var k = color === 'w' ? 'K' : 'k';
    for (var i = 0; i < 64; i++) if (state.board[i] === k) return i;
    return -1;
  }

  function refresh() {
    var state = game.state();
    var status = game.status();
    var gameOver = status.checkmate || status.stalemate || status.draw;
    var checkSq = status.check ? kingSquareOf(state, status.turn) : -1;
    var hl = { selected: selected, legal: legalForSelected, lastMove: lastMove, checkSq: checkSq };

    view2d.setBoard(state);
    view2d.setHighlights(hl);
    if (view3d) view3d.setHighlights(hl);

    var txt;
    if (status.checkmate) txt = 'Schachmatt – ' + (status.winner === 'w' ? 'Weiß' : 'Schwarz') + ' gewinnt!';
    else if (status.stalemate) txt = 'Remis – Patt';
    else if (status.draw) txt = 'Remis – ' + status.drawReason;
    else txt = (status.turn === 'w' ? 'Weiß' : 'Schwarz') + ' ist am Zug' + (status.check ? ' – Schach!' : '');
    $('statusText').textContent = txt;
    $('turnDot').className = 'dot ' + (status.turn === 'w' ? 'w' : 'b');

    if (gameOver) {
      $('bannerText').textContent = txt;
      $('banner').classList.remove('hidden');
    } else {
      $('banner').classList.add('hidden');
    }

    updateMovelist();
    updateCaptures();
    $('btnUndo').disabled = game.history().length === 0;
  }

  function onSquareClick(sq) {
    var status = game.status();
    if (status.checkmate || status.stalemate || status.draw) return;
    if (!$('promoModal').classList.contains('hidden')) return;

    if (sq < 0) {
      if (selected >= 0) { selected = -1; legalForSelected = []; refresh(); }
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
      if (selected === sq) { selected = -1; legalForSelected = []; }
      else { selected = sq; legalForSelected = game.movesFrom(sq); }
    } else {
      selected = -1;
      legalForSelected = [];
    }
    refresh();
  }

  function doMove(mv) {
    var rec = game.move({ from: mv.from, to: mv.to, promotion: mv.promotion || undefined });
    if (!rec) return;
    lastMove = { from: rec.from, to: rec.to };
    selected = -1;
    legalForSelected = [];
    if (view3d) {
      if (view === '3d') view3d.playMove(rec);
      else dirty3d = true;
    }
    refresh();
  }

  /* ---------- Umwandlung ---------- */
  var PROMO_GLYPH = { q: '\u265B\uFE0E', r: '\u265C\uFE0E', b: '\u265D\uFE0E', n: '\u265E\uFE0E' };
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
      b.textContent = PROMO_GLYPH[t];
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
    selected = -1;
    legalForSelected = [];
    refresh();
  });

  /* ---------- Seitenleiste ---------- */
  function updateMovelist() {
    var h = game.history();
    var html = '<table>';
    for (var i = 0; i < h.length; i += 2) {
      html += '<tr><td class="no">' + (i / 2 + 1) + '.</td><td>' + h[i].san +
        '</td><td>' + (h[i + 1] ? h[i + 1].san : '') + '</td></tr>';
    }
    html += '</table>';
    var el = $('movelist');
    el.innerHTML = html;
    el.scrollTop = el.scrollHeight;
  }

  var CAP_GLYPH = { q: '\u265B\uFE0E', r: '\u265C\uFE0E', b: '\u265D\uFE0E', n: '\u265E\uFE0E', p: '\u265F\uFE0E', k: '\u265A\uFE0E' };
  var CAP_VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9 };

  function updateCaptures() {
    var h = game.history();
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
        var cls = capturedByWhite ? 'pb' : 'pw';
        html += '<span class="' + cls + '">' + CAP_GLYPH[E.typeOf(sorted[i])] + '</span>';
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

  /* ---------- Aktionen ---------- */
  function undo() {
    var rec = game.undo();
    if (!rec) return;
    var h = game.history();
    lastMove = h.length ? { from: h[h.length - 1].from, to: h[h.length - 1].to } : null;
    selected = -1;
    legalForSelected = [];
    if (view3d) view3d.setBoard(game.state());
    dirty3d = false;
    refresh();
  }

  function newGame() {
    game.reset();
    selected = -1;
    legalForSelected = [];
    lastMove = null;
    if (view3d) view3d.setBoard(game.state());
    dirty3d = false;
    refresh();
  }

  function flip() {
    view2d.flip();
    if (view3d) view3d.flip();
  }

  function setView(v) {
    if (v === '3d' && !view3d) v = '2d';
    view = v;
    $('tab2d').classList.toggle('active', v === '2d');
    $('tab3d').classList.toggle('active', v === '3d');
    $('view2d').classList.toggle('hidden', v !== '2d');
    $('view3d').classList.toggle('hidden', v !== '3d');
    if (v === '3d' && view3d) {
      if (dirty3d) { view3d.setBoard(game.state()); dirty3d = false; }
      view3d.resize();
    }
    refresh();
  }

  $('tab2d').addEventListener('click', function () { setView('2d'); });
  $('tab3d').addEventListener('click', function () { setView('3d'); });
  $('btnNew').addEventListener('click', newGame);
  $('btnBannerNew').addEventListener('click', newGame);
  $('btnUndo').addEventListener('click', undo);
  $('btnFlip').addEventListener('click', flip);

  document.addEventListener('keydown', function (e) {
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.key === 'Escape') {
      if (!$('promoModal').classList.contains('hidden')) hidePromotion();
      selected = -1;
      legalForSelected = [];
      refresh();
    } else if (e.key === 'f' || e.key === 'F') {
      flip();
    } else if (e.key === 'u' || e.key === 'U') {
      undo();
    }
  });

  /* ---------- Start ---------- */
  if (view3d) view3d.setBoard(game.state());
  setView(view3d ? '3d' : '2d');

  // Hook für Tests/Debugging (z.B. aus der Konsole oder Automatisierung)
  window.__chess = {
    game: game,
    getView3d: function () { return view3d; },
    onSquareClick: onSquareClick,
    squareToScreen: function (sq) { return view3d ? view3d.squareToScreen(sq) : null; },
    setView: setView
  };
})();