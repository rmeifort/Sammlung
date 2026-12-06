/*
 * Schach-Engine (vollständige Regeln: Rochade, en passant, Umwandlung,
 * Schach/Matt/Patt, 50-Züge-Regel, dreifache Stellungswiederholung,
 * unzureichendes Material). Kein DOM, läuft im Browser und in Node.
 *
 * Brettdarstellung: board[64], Index 0 = a8 ... 63 = h1 (FEN-Reihenfolge).
 * Figuren: Großbuchstabe = weiß (P N B R Q K), Kleinbuchstabe = schwarz.
 */
(function (root, factory) {
  if (typeof module === 'object' && typeof module.exports === 'object') {
    module.exports = factory();
  } else {
    root.ChessEngine = factory();
    root.ChessEngineFactory = factory; // für den KI-Worker (Quelltext wird übernommen)
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var FILES = 'abcdefgh';

  function fileOf(sq) { return sq & 7; }
  function rankOf(sq) { return 7 - (sq >> 3); }          // 0 = Rang 1
  function idx(f, r) { return (7 - r) * 8 + f; }          // f: 0-7, r: 0-7 (Rang 1-8)
  function sqName(sq) { return FILES[fileOf(sq)] + (rankOf(sq) + 1); }
  function nameToIdx(name) {
    var f = FILES.indexOf(name[0]);
    var r = parseInt(name[1], 10) - 1;
    return (f >= 0 && r >= 0 && r <= 7) ? idx(f, r) : -1;
  }
  function colorOf(p) { return p === p.toUpperCase() ? 'w' : 'b'; }
  function typeOf(p) { return p.toLowerCase(); }

  var KNIGHT_D = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
  var KING_D = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  var ROOK_D = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  var BISHOP_D = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

  // Eckfelder für Rochaderechte
  var H1 = idx(7, 0), A1 = idx(0, 0), H8 = idx(7, 7), A8 = idx(0, 7);
  var KE1 = idx(4, 0), KE8 = idx(4, 7);

  function initialState() {
    var b = new Array(64).fill(null);
    var back = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
    for (var f = 0; f < 8; f++) {
      b[idx(f, 0)] = back[f].toUpperCase();
      b[idx(f, 1)] = 'P';
      b[idx(f, 6)] = 'p';
      b[idx(f, 7)] = back[f];
    }
    return {
      board: b,
      turn: 'w',
      castling: { K: true, Q: true, k: true, q: true },
      ep: -1,
      halfmove: 0,
      fullmove: 1
    };
  }

  function cloneState(s) {
    return {
      board: s.board.slice(),
      turn: s.turn,
      castling: { K: s.castling.K, Q: s.castling.Q, k: s.castling.k, q: s.castling.q },
      ep: s.ep,
      halfmove: s.halfmove,
      fullmove: s.fullmove
    };
  }

  function parseFen(fen) {
    var parts = fen.trim().split(/\s+/);
    var board = new Array(64).fill(null);
    var i = 0;
    for (var c = 0; c < parts[0].length; c++) {
      var ch = parts[0][c];
      if (ch === '/') continue;
      if (ch >= '1' && ch <= '8') { i += parseInt(ch, 10); }
      else { board[i++] = ch; }
    }
    var cs = parts[2] || '-';
    return {
      board: board,
      turn: parts[1] === 'b' ? 'b' : 'w',
      castling: { K: cs.indexOf('K') >= 0, Q: cs.indexOf('Q') >= 0, k: cs.indexOf('k') >= 0, q: cs.indexOf('q') >= 0 },
      ep: parts[3] && parts[3] !== '-' ? nameToIdx(parts[3]) : -1,
      halfmove: parseInt(parts[4] || '0', 10) || 0,
      fullmove: parseInt(parts[5] || '1', 10) || 1
    };
  }

  function toFen(s) {
    var out = '';
    for (var r = 7; r >= 0; r--) {
      var empty = 0;
      for (var f = 0; f < 8; f++) {
        var p = s.board[idx(f, r)];
        if (!p) { empty++; }
        else { if (empty) { out += empty; empty = 0; } out += p; }
      }
      if (empty) out += empty;
      if (r > 0) out += '/';
    }
    var c = s.castling;
    var cast = (c.K ? 'K' : '') + (c.Q ? 'Q' : '') + (c.k ? 'k' : '') + (c.q ? 'q' : '') || '-';
    return out + ' ' + s.turn + ' ' + cast + ' ' +
      (s.ep >= 0 ? sqName(s.ep) : '-') + ' ' + s.halfmove + ' ' + s.fullmove;
  }

  function findKing(board, color) {
    var k = color === 'w' ? 'K' : 'k';
    for (var i = 0; i < 64; i++) if (board[i] === k) return i;
    return -1;
  }

  // Wird Feld sq von der Farbe by angegriffen?
  function isAttacked(board, sq, by) {
    var f = fileOf(sq), r = rankOf(sq);
    var nf, nr, p;
    // Bauern
    var pr = by === 'w' ? r - 1 : r + 1;
    var pawn = by === 'w' ? 'P' : 'p';
    if (pr >= 0 && pr <= 7) {
      for (var s = -1; s <= 1; s += 2) {
        nf = f + s;
        if (nf >= 0 && nf <= 7 && board[idx(nf, pr)] === pawn) return true;
      }
    }
    // Springer
    var kn = by === 'w' ? 'N' : 'n';
    for (var i = 0; i < 8; i++) {
      nf = f + KNIGHT_D[i][0]; nr = r + KNIGHT_D[i][1];
      if (nf >= 0 && nf <= 7 && nr >= 0 && nr <= 7 && board[idx(nf, nr)] === kn) return true;
    }
    // König
    var kg = by === 'w' ? 'K' : 'k';
    for (var i = 0; i < 8; i++) {
      nf = f + KING_D[i][0]; nr = r + KING_D[i][1];
      if (nf >= 0 && nf <= 7 && nr >= 0 && nr <= 7 && board[idx(nf, nr)] === kg) return true;
    }
    // Turm/Dame (gerade Linien)
    var rq1 = by === 'w' ? 'R' : 'r', rq2 = by === 'w' ? 'Q' : 'q';
    for (var d = 0; d < 4; d++) {
      var df = ROOK_D[d][0], dr = ROOK_D[d][1];
      nf = f + df; nr = r + dr;
      while (nf >= 0 && nf <= 7 && nr >= 0 && nr <= 7) {
        p = board[idx(nf, nr)];
        if (p) { if (p === rq1 || p === rq2) return true; break; }
        nf += df; nr += dr;
      }
    }
    // Läufer/Dame (diagonale Linien)
    var bQ1 = by === 'w' ? 'B' : 'b', bQ2 = by === 'w' ? 'Q' : 'q';
    for (var d = 0; d < 4; d++) {
      var df2 = BISHOP_D[d][0], dr2 = BISHOP_D[d][1];
      nf = f + df2; nr = r + dr2;
      while (nf >= 0 && nf <= 7 && nr >= 0 && nr <= 7) {
        p = board[idx(nf, nr)];
        if (p) { if (p === bQ1 || p === bQ2) return true; break; }
        nf += df2; nr += dr2;
      }
    }
    return false;
  }

  function addPawnMove(moves, from, to, piece, captured, isPromo) {
    if (isPromo) {
      var promos = ['q', 'r', 'b', 'n'];
      for (var i = 0; i < 4; i++) {
        moves.push({ from: from, to: to, piece: piece, captured: captured, promotion: promos[i], flags: {} });
      }
    } else {
      moves.push({ from: from, to: to, piece: piece, captured: captured, flags: {} });
    }
  }

  // Pseudo-legale Zuggenerierung für die Farbe am Zug
  function generatePseudoLegal(st) {
    var moves = [];
    var board = st.board;
    var us = st.turn;
    var enemy = us === 'w' ? 'b' : 'w';

    for (var i = 0; i < 64; i++) {
      var p = board[i];
      if (!p || colorOf(p) !== us) continue;
      var t = typeOf(p);
      var f = fileOf(i), r = rankOf(i);
      var nf, nr, to, target, d;

      if (t === 'p') {
        var dir = us === 'w' ? 1 : -1;
        var startR = us === 'w' ? 1 : 6;
        var lastR = us === 'w' ? 7 : 0;
        nr = r + dir;
        if (nr >= 0 && nr <= 7 && !board[idx(f, nr)]) {
          addPawnMove(moves, i, idx(f, nr), p, null, nr === lastR);
          var nr2 = r + 2 * dir;
          if (r === startR && !board[idx(f, nr2)]) {
            moves.push({ from: i, to: idx(f, nr2), piece: p, captured: null, flags: { double: true } });
          }
        }
        for (var s = -1; s <= 1; s += 2) {
          nf = f + s; nr = r + dir;
          if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
          to = idx(nf, nr);
          target = board[to];
          if (target && colorOf(target) !== us) {
            addPawnMove(moves, i, to, p, target, nr === lastR);
          } else if (!target && to === st.ep) {
            moves.push({ from: i, to: to, piece: p, captured: us === 'w' ? 'p' : 'P', flags: { ep: true } });
          }
        }
      } else if (t === 'n' || t === 'k') {
        var deltas = t === 'n' ? KNIGHT_D : KING_D;
        for (d = 0; d < deltas.length; d++) {
          nf = f + deltas[d][0]; nr = r + deltas[d][1];
          if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
          to = idx(nf, nr);
          target = board[to];
          if (!target || colorOf(target) !== us) {
            moves.push({ from: i, to: to, piece: p, captured: target || null, flags: {} });
          }
        }
        if (t === 'k') {
          // Rochade: Rechte, freie Felder, King darf nicht im Schach oder
          // über ein angegriffenes Feld ziehen
          var home = us === 'w' ? KE1 : KE8;
          if (i === home) {
            if (us === 'w') {
              if (st.castling.K && board[H1] === 'R' && !board[idx(5, 0)] && !board[idx(6, 0)] &&
                !isAttacked(board, KE1, enemy) && !isAttacked(board, idx(5, 0), enemy) && !isAttacked(board, idx(6, 0), enemy)) {
                moves.push({ from: i, to: idx(6, 0), piece: p, captured: null, flags: { castle: 'K' } });
              }
              if (st.castling.Q && board[A1] === 'R' && !board[idx(3, 0)] && !board[idx(2, 0)] && !board[idx(1, 0)] &&
                !isAttacked(board, KE1, enemy) && !isAttacked(board, idx(3, 0), enemy) && !isAttacked(board, idx(2, 0), enemy)) {
                moves.push({ from: i, to: idx(2, 0), piece: p, captured: null, flags: { castle: 'Q' } });
              }
            } else {
              if (st.castling.k && board[H8] === 'r' && !board[idx(5, 7)] && !board[idx(6, 7)] &&
                !isAttacked(board, KE8, enemy) && !isAttacked(board, idx(5, 7), enemy) && !isAttacked(board, idx(6, 7), enemy)) {
                moves.push({ from: i, to: idx(6, 7), piece: p, captured: null, flags: { castle: 'K' } });
              }
              if (st.castling.q && board[A8] === 'r' && !board[idx(3, 7)] && !board[idx(2, 7)] && !board[idx(1, 7)] &&
                !isAttacked(board, KE8, enemy) && !isAttacked(board, idx(3, 7), enemy) && !isAttacked(board, idx(2, 7), enemy)) {
                moves.push({ from: i, to: idx(2, 7), piece: p, captured: null, flags: { castle: 'Q' } });
              }
            }
          }
        }
      } else {
        // Läufer, Turm, Dame: gleitend
        var dirs = t === 'b' ? BISHOP_D : t === 'r' ? ROOK_D : ROOK_D.concat(BISHOP_D);
        for (d = 0; d < dirs.length; d++) {
          nf = f; nr = r;
          while (true) {
            nf += dirs[d][0]; nr += dirs[d][1];
            if (nf < 0 || nf > 7 || nr < 0 || nr > 7) break;
            to = idx(nf, nr);
            target = board[to];
            if (!target) {
              moves.push({ from: i, to: to, piece: p, captured: null, flags: {} });
            } else {
              if (colorOf(target) !== us) moves.push({ from: i, to: to, piece: p, captured: target, flags: {} });
              break;
            }
          }
        }
      }
    }
    return moves;
  }

  // Zug ausführen; gibt Undo-Datensatz zurück
  function applyMove(st, m) {
    var board = st.board;
    var piece = board[m.from];
    var us = colorOf(piece);
    var undo = {
      m: m,
      piece: piece,
      castling: { K: st.castling.K, Q: st.castling.Q, k: st.castling.k, q: st.castling.q },
      ep: st.ep,
      halfmove: st.halfmove,
      fullmove: st.fullmove,
      capturedSq: -1
    };

    board[m.to] = m.promotion ? (us === 'w' ? m.promotion.toUpperCase() : m.promotion) : piece;
    board[m.from] = null;

    if (m.flags.ep) {
      var capSq = m.to + (us === 'w' ? 8 : -8);
      undo.capturedSq = capSq;
      board[capSq] = null;
    }

    if (m.flags.castle) {
      if (m.flags.castle === 'K') {
        if (us === 'w') { board[idx(5, 0)] = board[H1]; board[H1] = null; }
        else { board[idx(5, 7)] = board[H8]; board[H8] = null; }
      } else {
        if (us === 'w') { board[idx(3, 0)] = board[A1]; board[A1] = null; }
        else { board[idx(3, 7)] = board[A8]; board[A8] = null; }
      }
    }

    // Rochaderechte aktualisieren
    if (typeOf(piece) === 'k') {
      if (us === 'w') { st.castling.K = false; st.castling.Q = false; }
      else { st.castling.k = false; st.castling.q = false; }
    }
    if (m.from === H1 || m.to === H1) st.castling.K = false;
    if (m.from === A1 || m.to === A1) st.castling.Q = false;
    if (m.from === H8 || m.to === H8) st.castling.k = false;
    if (m.from === A8 || m.to === A8) st.castling.q = false;

    // En-passant-Feld: hinter dem Zielfeld (weiß: Index kleiner, schwarz: größer)
    st.ep = m.flags.double ? (m.to + (us === 'w' ? 8 : -8)) : -1;
    st.halfmove = (typeOf(piece) === 'p' || m.captured) ? 0 : st.halfmove + 1;
    if (us === 'b') st.fullmove++;
    st.turn = us === 'w' ? 'b' : 'w';
    return undo;
  }

  function unapplyMove(st, u) {
    var m = u.m;
    var board = st.board;
    st.turn = st.turn === 'w' ? 'b' : 'w';
    if (colorOf(u.piece) === 'b') st.fullmove--;
    st.castling = u.castling;
    st.ep = u.ep;
    st.halfmove = u.halfmove;

    board[m.from] = u.piece;
    board[m.to] = (m.captured && !m.flags.ep) ? m.captured : null;
    if (m.flags.ep) board[u.capturedSq] = m.captured;

    if (m.flags.castle) {
      var us = colorOf(u.piece);
      if (m.flags.castle === 'K') {
        if (us === 'w') { board[H1] = board[idx(5, 0)]; board[idx(5, 0)] = null; }
        else { board[H8] = board[idx(5, 7)]; board[idx(5, 7)] = null; }
      } else {
        if (us === 'w') { board[A1] = board[idx(3, 0)]; board[idx(3, 0)] = null; }
        else { board[A8] = board[idx(3, 7)]; board[idx(3, 7)] = null; }
      }
    }
  }

  // Nur legitime Züge
  function generateLegal(st) {
    var pseudo = generatePseudoLegal(st);
    var legal = [];
    var us = st.turn;
    var enemy = us === 'w' ? 'b' : 'w';
    for (var i = 0; i < pseudo.length; i++) {
      var m = pseudo[i];
      var u = applyMove(st, m);
      var kSq = findKing(st.board, us);
      var ok = kSq >= 0 && !isAttacked(st.board, kSq, enemy);
      unapplyMove(st, u);
      if (ok) legal.push(m);
    }
    return legal;
  }

  function insufficientMaterial(board) {
    var pieces = [];
    for (var i = 0; i < 64; i++) if (board[i]) pieces.push(board[i]);
    if (pieces.length <= 2) return true; // K gegen K
    var nonKings = pieces.filter(function (p) { return typeOf(p) !== 'k'; });
    if (nonKings.length === 1 && (typeOf(nonKings[0]) === 'b' || typeOf(nonKings[0]) === 'n')) {
      return true; // Läufer oder Springer gegen bloßen König
    }
    return false;
  }

  function moveToSan(st, m) {
    var base, dis = '';
    if (m.flags.castle) {
      base = m.flags.castle === 'K' ? 'O-O' : 'O-O-O';
    } else {
      var t = typeOf(m.piece);
      if (t === 'p') {
        base = m.captured ? FILES[fileOf(m.from)] + 'x' + sqName(m.to) : sqName(m.to);
        if (m.promotion) base += '=' + m.promotion.toUpperCase();
      } else {
        var others = generateLegal(st).filter(function (x) {
          return x.piece === m.piece && x.to === m.to && x.from !== m.from;
        });
        if (others.length) {
          var sameFile = others.some(function (x) { return fileOf(x.from) === fileOf(m.from); });
          var sameRank = others.some(function (x) { return rankOf(x.from) === rankOf(m.from); });
          if (!sameFile) dis = FILES[fileOf(m.from)];
          else if (!sameRank) dis = String(rankOf(m.from) + 1);
          else dis = sqName(m.from);
        }
        base = t.toUpperCase() + dis + (m.captured ? 'x' : '') + sqName(m.to);
      }
    }
    var us = colorOf(m.piece);
    var u = applyMove(st, m);
    var kSq = findKing(st.board, st.turn);
    var check = isAttacked(st.board, kSq, us);
    var hasMoves = generateLegal(st).length > 0;
    unapplyMove(st, u);
    return base + (check ? (hasMoves ? '+' : '#') : '');
  }

  function createGame() {
    var st = initialState();
    var history = [];   // Einträge: {rec, undo}
    var posCounts = new Map();

    function keyOf(s) {
      var c = s.castling;
      return s.board.map(function (p) { return p || '.'; }).join('') +
        s.turn + (c.K ? 'K' : '') + (c.Q ? 'Q' : '') + (c.k ? 'k' : '') + (c.q ? 'q' : '') +
        '|' + s.ep;
    }
    function countKey(delta) {
      var k = keyOf(st);
      var n = (posCounts.get(k) || 0) + delta;
      if (n <= 0) posCounts.delete(k); else posCounts.set(k, n);
      return n;
    }
    countKey(1);

    var api = {
      state: function () { return cloneState(st); },
      fen: function () { return toFen(st); },
      loadFen: function (fen) {
        st = parseFen(fen);
        history = [];
        posCounts = new Map();
        countKey(1);
      },
      reset: function () {
        api.loadFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
      },
      moves: function () { return generateLegal(st); },
      movesFrom: function (sq) {
        return generateLegal(st).filter(function (m) { return m.from === sq; });
      },
      // input: {from, to, promotion?} – Felder als Indizes oder Namen
      move: function (input) {
        var from = typeof input.from === 'string' ? nameToIdx(input.from) : input.from;
        var to = typeof input.to === 'string' ? nameToIdx(input.to) : input.to;
        var cands = generateLegal(st).filter(function (m) { return m.from === from && m.to === to; });
        if (!cands.length) return null;
        var m = cands[0];
        if (cands.length > 1) {
          var pr = (input.promotion || 'q').toLowerCase();
          m = cands.filter(function (x) { return x.promotion === pr; })[0] ||
              cands.filter(function (x) { return x.promotion === 'q'; })[0] || cands[0];
        }
        var san = moveToSan(st, m);
        var number = st.fullmove;
        var u = applyMove(st, m);
        countKey(1);
        var rec = {
          from: from, to: to, san: san,
          piece: m.piece, captured: m.captured || null,
          promotion: m.promotion || null,
          castle: m.flags.castle || null,
          ep: !!m.flags.ep,
          color: colorOf(m.piece),
          number: number
        };
        history.push({ rec: rec, undo: u });
        return rec;
      },
      undo: function () {
        if (!history.length) return null;
        var entry = history.pop();
        countKey(-1);
        unapplyMove(st, entry.undo);
        return entry.rec;
      },
      history: function () { return history.map(function (h) { return h.rec; }); },
      status: function () {
        var legal = generateLegal(st);
        var kSq = findKing(st.board, st.turn);
        var check = kSq >= 0 && isAttacked(st.board, kSq, st.turn === 'w' ? 'b' : 'w');
        var checkmate = legal.length === 0 && check;
        var stalemate = legal.length === 0 && !check;
        var drawReason = null;
        if (!checkmate && !stalemate) {
          if (st.halfmove >= 100) drawReason = '50-Züge-Regel';
          else if (insufficientMaterial(st.board)) drawReason = 'unzureichendes Material';
          else if ((posCounts.get(keyOf(st)) || 0) >= 3) drawReason = 'Stellungswiederholung';
        }
        return {
          turn: st.turn,
          check: check,
          checkmate: checkmate,
          stalemate: stalemate,
          draw: !!drawReason,
          drawReason: drawReason,
          winner: checkmate ? (st.turn === 'w' ? 'b' : 'w') : null,
          legalCount: legal.length
        };
      },
      perft: function (depth) {
        if (depth <= 0) return 1;
        var moves = generateLegal(st);
        if (depth === 1) return moves.length;
        var n = 0;
        for (var i = 0; i < moves.length; i++) {
          var u = applyMove(st, moves[i]);
          n += api.perft(depth - 1);
          unapplyMove(st, u);
        }
        return n;
      }
    };

    return api;
  }

  return {
    createGame: createGame,
    parseFen: parseFen,
    toFen: toFen,
    initialState: initialState,
    idx: idx,
    fileOf: fileOf,
    rankOf: rankOf,
    sqName: sqName,
    nameToIdx: nameToIdx,
    colorOf: colorOf,
    typeOf: typeOf,
    isAttacked: isAttacked,
    findKing: findKing,
    // Low-Level-Zugriff für die KI-Suche
    generatePseudoLegal: generatePseudoLegal,
    generateLegal: generateLegal,
    applyMove: applyMove,
    unapplyMove: unapplyMove,
    insufficientMaterial: insufficientMaterial
  };
});