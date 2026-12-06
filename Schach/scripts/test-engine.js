/*
 * Engine-Tests: Perft gegen bekannte Referenzwerte + Spielablauf/SAN.
 * Aufruf: node scripts/test-engine.js
 */
'use strict';
const E = require('../js/engine.js');

let failures = 0;
function check(name, got, want) {
  const ok = got === want;
  if (!ok) failures++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}: got=${got} want=${want}`);
}

// ---------- Perft (Referenzwerte aus der öffentlichen Perft-Suite) ----------
const positions = [
  ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    [20, 400, 8902, 197281]],
  ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',
    [48, 2039, 97862]],
  ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1',
    [14, 191, 2812, 43238]],
  ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1',
    [6, 264, 9467]],
  ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8',
    [44, 1486, 62379]],
  ['r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10',
    [46, 2079, 89890]],
];

for (const [fen, expected] of positions) {
  const g = E.createGame();
  g.loadFen(fen);
  for (let d = 1; d <= expected.length; d++) {
    const t0 = Date.now();
    const got = g.perft(d);
    const ms = Date.now() - t0;
    const ok = got === expected[d - 1];
    if (!ok) failures++;
    console.log(`${ok ? 'OK  ' : 'FAIL'} perft(${d}) ${fen.split(' ')[0].slice(0, 20)}…: got=${got} want=${expected[d - 1]} (${ms}ms)`);
  }
}

// ---------- SAN & Spielablauf ----------
// Bauernderm-Matt (Fool's Mate): 1.f3 e5 2.g4 Qh4#
let g = E.createGame();
const seq = [
  [{ from: 'f2', to: 'f3' }, 'f3'],
  [{ from: 'e7', to: 'e5' }, 'e5'],
  [{ from: 'g2', to: 'g4' }, 'g4'],
  [{ from: 'd8', to: 'h4' }, 'Qh4#'],
];
for (const [mv, san] of seq) {
  const rec = g.move(mv);
  check(`SAN ${JSON.stringify(mv)}`, rec && rec.san, san);
}
let st = g.status();
check('Fool\'s Mate: checkmate', st.checkmate, true);
check('Fool\'s Mate: winner=schwarz', st.winner, 'b');
check('Fool\'s Mate: kein Spielzug möglich', st.legalCount, 0);

// Undo stellt FEN wieder her
g = E.createGame();
const fen0 = g.fen();
g.move({ from: 'e2', to: 'e4' });
const fen1 = g.fen();
g.move({ from: 'e7', to: 'e5' });
g.move({ from: 'd1', to: 'h5' });
g.undo(); g.undo(); g.undo();
check('Undo: FEN nach 3 Rückgängig', g.fen() === fen0, true);
check('Undo: History leer', g.history().length, 0);
g.move({ from: 'e2', to: 'e4' });
g.undo();
check('Undo: FEN nach 1 Rückgängig', g.fen() === fen0, true);

// Rochade-SAN
g = E.createGame();
g.loadFen('r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1');
check('SAN O-O', g.move({ from: 'e1', to: 'g1' }).san, 'O-O');
check('SAN O-O-O (schwarz)', g.move({ from: 'e8', to: 'c8' }).san, 'O-O-O');
st = g.state();
check('Rochade: Turm f1', st.board[E.idx(5, 0)], 'R');
check('Rochade: Turm d8', st.board[E.idx(3, 7)], 'r');

// En passant
g = E.createGame();
g.loadFen('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1');
const epRec = g.move({ from: 'e5', to: 'd6' });
check('SAN en passant', epRec.san, 'exd6');
st = g.state();
check('EP: schwarze Bauernauf d5 weg', st.board[E.nameToIdx('d5')], null);
check('EP: weißer Bauer auf d6', st.board[E.nameToIdx('d6')], 'P');

// Umwandlung (inkl. Schlagumwandlung mit Unterpromotion)
g = E.createGame();
g.loadFen('1n6/P7/8/8/8/8/8/4K3 w - - 0 1');
check('SAN axb8=N', g.move({ from: 'a7', to: 'b8', promotion: 'n' }).san, 'axb8=N');
st = g.state();
check('Unterpromotion: Springer auf b8', st.board[E.nameToIdx('b8')], 'N');

g = E.createGame();
g.loadFen('4k3/P7/8/8/8/8/8/4K3 w - - 0 1');
check('SAN a8=Q (Default, gibt Schach)', g.move({ from: 'a7', to: 'a8' }).san, 'a8=Q+');

// Remis: unzureichendes Material (K+B vs K)
g = E.createGame();
g.loadFen('8/8/8/4k3/8/8/8/KB6 w - - 0 1');
st = g.status();
check('Remis: unzureichendes Material', st.draw && st.drawReason === 'unzureichendes Material', true);

// Schach-Erkennung + Pflichtrückerochade nicht im Schach
g = E.createGame();
g.loadFen('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3');
st = g.status();
check('Schach erkannt (Schwarz am Zug? nein, weiß am Zug im Schach)', st.check && st.turn === 'w', true);

// Patt
g = E.createGame();
g.loadFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
st = g.status();
check('Patt erkannt', st.stalemate, true);
check('Patt: kein Gewinner', st.winner, null);

// 50-Züge-Regel
g = E.createGame();
g.loadFen('8/8/8/4k3/8/8/8/R3K3 w - - 100 80');
st = g.status();
check('50-Züge-Remis', st.draw && st.drawReason === '50-Züge-Regel', true);

// Dreifache Stellungswiederholung: Springer hin und her (Ausgangsstellung 3x)
g = E.createGame();
const knightMoves = ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8'];
for (const mv of knightMoves) {
  const rec = g.move({ from: E.nameToIdx(mv.slice(0, 2)), to: E.nameToIdx(mv.slice(2, 4)) });
  if (!rec) { console.log('FAIL Wiederholung: Zug fehlgeschlagen ' + mv); failures++; }
}
st = g.status();
check('Dreifache Wiederholung erkannt', st.draw && st.drawReason === 'Stellungswiederholung', true);

console.log(failures === 0 ? '\nALLE TESTS BESTANDEN ✅' : `\n${failures} TEST(S) FEHLGESCHLAGEN ❌`);
process.exit(failures === 0 ? 0 : 1);