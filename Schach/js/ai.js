/*
 * Computergegner: Alpha-Beta-Suche mit iterativer Vertiefung,
 * Ruhesuche (Schlagzüge), Schach-Verlängerung, MVV-LVA/Killer-Sortierung
 * und Figuren-Feld-Tabellen. Läuft bevorzugt in einem Web Worker
 * (UI bleibt flüssig), sonst als Rückfall im Haupt-Thread.
 *
 * AIFactory muss eigenständig sein (keine Bezüge nach außen), weil ihr
 * Quelltext in den Worker kopiert wird.
 */
(function (root) {
  'use strict';

  function AIFactory(E) {
    'use strict';
    var VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
    var MATE = 100000;

    // Tabellen aus Sicht von Weiß, Index 0 = a8 (wie das Brett der Engine)
    var PST = {
      p: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10,
        5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5,
        5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
      n: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40,
        -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30,
        -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30,
        -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
      b: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10,
        -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10,
        -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10,
        -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
      r: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5,
        -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5,
        -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
      q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10,
        -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5,
        -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
      k: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30,
        -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30,
        -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10,
        20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
      kEnd: [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30,
        -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30,
        -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30,
        -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50]
    };

    function centerDist(sq) {
      var f = sq & 7, r = sq >> 3;
      return Math.max(3 - f, f - 4) + Math.max(3 - r, r - 4);
    }

    // Bewertung aus Sicht der Seite am Zug
    function evaluate(st) {
      var b = st.board;
      var mg = 0, npW = 0, npB = 0, wK = -1, bK = -1;
      for (var i = 0; i < 64; i++) {
        var p = b[i];
        if (!p) continue;
        var t = p.toLowerCase();
        if (p === t) { // schwarz
          if (t === 'k') { bK = i; continue; }
          mg -= VAL[t] + PST[t][i ^ 56];
          if (t !== 'p') npB += VAL[t];
        } else {
          if (t === 'k') { wK = i; continue; }
          mg += VAL[t] + PST[t][i];
          if (t !== 'p') npW += VAL[t];
        }
      }
      var endgame = npW <= 1300 && npB <= 1300;
      var kt = endgame ? PST.kEnd : PST.k;
      if (wK >= 0) mg += kt[wK];
      if (bK >= 0) mg -= kt[bK ^ 56];
      // Endspiel-Hilfe: gegnerischen König an den Rand drängen, eigenen heranführen
      if (endgame && wK >= 0 && bK >= 0 && Math.abs(mg) > 300) {
        var kd = Math.abs((wK & 7) - (bK & 7)) + Math.abs((wK >> 3) - (bK >> 3));
        if (mg > 0) mg += centerDist(bK) * 12 + (14 - kd) * 4;
        else mg -= centerDist(wK) * 12 + (14 - kd) * 4;
      }
      return st.turn === 'w' ? mg : -mg;
    }

    function inCheck(st, color) {
      var k = E.findKing(st.board, color);
      return k >= 0 && E.isAttacked(st.board, k, color === 'w' ? 'b' : 'w');
    }

    function search(req) {
      var st = E.parseFen(req.fen);
      var maxDepth = req.maxDepth || 4;
      var deadline = Date.now() + (req.timeMs || 1000);
      var noise = req.noise || 0;
      var seen = {};
      (req.seenKeys || []).forEach(function (k) { seen[k] = true; });
      var nodes = 0;
      var ABORT = {};
      var killers = [];

      function orderScore(m, ply) {
        if (m.captured) return 100000 + 10 * VAL[m.captured.toLowerCase()] - VAL[m.piece.toLowerCase()];
        if (m.promotion) return 90000 + VAL[m.promotion];
        var k = killers[ply];
        if (k && k.from === m.from && k.to === m.to) return 80000;
        return 0;
      }
      function sortMoves(moves, ply) {
        for (var i = 0; i < moves.length; i++) moves[i]._s = orderScore(moves[i], ply);
        moves.sort(function (a, b) { return b._s - a._s; });
        return moves;
      }

      function tick() {
        if ((++nodes & 1023) === 0 && Date.now() > deadline) throw ABORT;
      }

      function quiesce(alpha, beta, ply) {
        tick();
        var stand = evaluate(st);
        if (stand >= beta) return beta;
        if (stand > alpha) alpha = stand;
        if (ply > 40) return alpha;
        var us = st.turn;
        var moves = E.generatePseudoLegal(st).filter(function (m) {
          return m.captured || m.promotion === 'q';
        });
        sortMoves(moves, ply);
        for (var i = 0; i < moves.length; i++) {
          var m = moves[i];
          if (m.captured && stand + VAL[m.captured.toLowerCase()] + 200 < alpha && !m.promotion) continue;
          var u = E.applyMove(st, m);
          if (inCheck(st, us)) { E.unapplyMove(st, u); continue; }
          var sc = -quiesce(-beta, -alpha, ply + 1);
          E.unapplyMove(st, u);
          if (sc >= beta) return beta;
          if (sc > alpha) alpha = sc;
        }
        return alpha;
      }

      function negamax(depth, alpha, beta, ply) {
        tick();
        if (st.halfmove >= 100) return 0;
        var us = st.turn;
        var check = inCheck(st, us);
        if (check && ply < 12) depth++;
        if (depth <= 0) return quiesce(alpha, beta, ply);
        var moves = sortMoves(E.generatePseudoLegal(st), ply);
        var legal = 0;
        for (var i = 0; i < moves.length; i++) {
          var m = moves[i];
          var u = E.applyMove(st, m);
          if (inCheck(st, us)) { E.unapplyMove(st, u); continue; }
          legal++;
          var sc = -negamax(depth - 1, -beta, -alpha, ply + 1);
          E.unapplyMove(st, u);
          if (sc >= beta) {
            if (!m.captured) killers[ply] = m;
            return beta;
          }
          if (sc > alpha) alpha = sc;
        }
        if (!legal) return check ? -MATE + ply : 0;
        return alpha;
      }

      function keyOf(s) {
        return s.board.map(function (p) { return p || '.'; }).join('') + s.turn;
      }

      var rootMoves = E.generateLegal(st);
      if (!rootMoves.length) return { move: null, score: 0, depth: 0, nodes: 0 };
      sortMoves(rootMoves, 0);
      rootMoves.forEach(function (m) {
        m._noise = noise ? Math.round((Math.random() * 2 - 1) * noise) : 0;
        var u = E.applyMove(st, m);
        m._rep = seen[keyOf(st)] ? 1 : 0;
        E.unapplyMove(st, u);
      });

      var best = rootMoves[0], bestScore = -Infinity, doneDepth = 0;
      if (rootMoves.length > 1) {
        for (var depth = 1; depth <= maxDepth; depth++) {
          var alpha = -Infinity, iterBest = null, iterScore = -Infinity;
          try {
            for (var i = 0; i < rootMoves.length; i++) {
              var m = rootMoves[i];
              var u = E.applyMove(st, m);
              // Mit Rauschen braucht jeder Zug einen exakten Wert -> volles Fenster
              var sc = -negamax(depth - 1, -MATE - 1, noise ? MATE + 1 : -alpha, 1);
              E.unapplyMove(st, u);
              // Wiederholung meiden, wenn man vorn liegt
              if (m._rep && sc > 0) sc = -1;
              if (sc > alpha) alpha = sc;
              sc += m._noise; // Zufallsrauschen für Abwechslung (nur Auswahl, nicht Grenze)
              m._s = sc;
              if (sc > iterScore) { iterScore = sc; iterBest = m; }
            }
          } catch (e) {
            if (e !== ABORT) throw e;
            // Abbruch: Teilergebnis nur übernehmen, wenn es den bisherigen Besten schlägt
            if (iterBest && iterBest === rootMoves[0] && iterScore >= bestScore) best = iterBest;
            break;
          }
          best = iterBest; bestScore = iterScore; doneDepth = depth;
          // Bester Zug zuerst für die nächste Iteration
          rootMoves.sort(function (a, b) { return b._s - a._s; });
          if (Math.abs(bestScore) > MATE - 1000) break;
          if (Date.now() > deadline) break;
        }
      }
      return {
        move: { from: best.from, to: best.to, promotion: best.promotion || null },
        score: bestScore, depth: doneDepth, nodes: nodes
      };
    }

    return { search: search, evaluate: evaluate };
  }

  /* ---------- Browser-Anbindung (Worker mit Rückfall) ---------- */
  if (typeof window === 'undefined') {
    if (typeof module === 'object' && module.exports) module.exports = AIFactory;
    else root.AIFactory = AIFactory;
    return;
  }

  var LEVELS = {
    easy: { maxDepth: 1, timeMs: 400, noise: 160 },
    medium: { maxDepth: 4, timeMs: 900, noise: 15 },
    hard: { maxDepth: 12, timeMs: 2500, noise: 0 }
  };

  var local = AIFactory(root.ChessEngine);
  var worker = null, workerFailed = false, pending = null, nextId = 1;

  function getWorker() {
    if (worker || workerFailed) return worker;
    try {
      var src = 'var ChessEngine=(' + root.ChessEngineFactory.toString() + ')();\n' +
        'var AI=(' + AIFactory.toString() + ')(ChessEngine);\n' +
        'onmessage=function(e){var r=AI.search(e.data);r.id=e.data.id;postMessage(r);};';
      var url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      worker = new Worker(url);
      worker.onmessage = function (e) {
        if (!pending || e.data.id !== pending.id) return;
        var p = pending; pending = null;
        p.cb(e.data);
      };
      worker.onerror = function (e) {
        if (e && e.preventDefault) e.preventDefault();
        workerFailed = true;
        worker = null;
        var p = pending; pending = null;
        if (p) runLocal(p);
      };
    } catch (err) {
      workerFailed = true;
      worker = null;
    }
    return worker;
  }

  function runLocal(p) {
    setTimeout(function () {
      if (p.cancelled) return;
      var r = local.search(p.req);
      if (p.cancelled) return;
      if (pending === p) pending = null;
      p.cb(r);
    }, 30);
  }

  root.ChessAI = {
    LEVELS: LEVELS,
    // req: {fen, level, seenKeys, maxTimeMs}; cb(result)
    think: function (req, cb) {
      root.ChessAI.cancel();
      var lv = LEVELS[req.level] || LEVELS.medium;
      var timeMs = lv.timeMs;
      if (req.maxTimeMs) timeMs = Math.max(150, Math.min(timeMs, req.maxTimeMs));
      var full = { id: nextId++, fen: req.fen, seenKeys: req.seenKeys, maxDepth: lv.maxDepth, timeMs: timeMs, noise: lv.noise };
      pending = { id: full.id, req: full, cb: cb };
      var w = getWorker();
      if (w) w.postMessage(full);
      else runLocal(pending);
    },
    cancel: function () {
      if (pending) pending.cancelled = true;
      pending = null;
    },
    isThinking: function () { return !!pending; }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
