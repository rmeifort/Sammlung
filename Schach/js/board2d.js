/*
 * 2D-Schachbrett-Ansicht (DOM + Unicode-Figuren).
 * Reines Presentationsteil: bekommt Brettzustand + Highlights zurück,
 * meldet Klicks über onSquare(feldIndex).
 */
(function () {
  'use strict';
  var E = window.ChessEngine;
  var GLYPH = { k: '\u265A\uFE0E', q: '\u265B\uFE0E', r: '\u265C\uFE0E', b: '\u265D\uFE0E', n: '\u265E\uFE0E', p: '\u265F\uFE0E' };

  function Board2D(container, onSquare) {
    this.container = container;
    this.onSquare = onSquare;
    this.flipped = false;
    this.state = null;
    this.hl = { selected: -1, legal: [], lastMove: null, checkSq: -1 };

    this.el = document.createElement('div');
    this.el.className = 'board2d';
    container.appendChild(this.el);

    var self = this;
    this.el.addEventListener('click', function (e) {
      var sqEl = e.target.closest('[data-sq]');
      if (sqEl) self.onSquare(parseInt(sqEl.dataset.sq, 10));
    });
  }

  Board2D.prototype.setBoard = function (state) {
    this.state = state;
    this.render();
  };

  Board2D.prototype.setHighlights = function (hl) {
    this.hl = hl;
    this.render();
  };

  Board2D.prototype.flip = function () {
    this.flipped = !this.flipped;
    this.render();
  };

  Board2D.prototype.resize = function () { /* CSS erledigt das */ };

  Board2D.prototype.render = function () {
    if (!this.state) return;
    var board = this.state.board;
    var hl = this.hl;
    var last = hl.lastMove;

    var legalByTarget = {};
    (hl.legal || []).forEach(function (m) { legalByTarget[m.to] = m; });

    var html = '';
    for (var dr = 0; dr < 8; dr++) {
      for (var dc = 0; dc < 8; dc++) {
        var f = this.flipped ? 7 - dc : dc;
        var r = this.flipped ? dr : 7 - dr;
        var sq = E.idx(f, r);
        var isLight = (f + r) % 2 === 1; // a1 (f0,r0) ist dunkel
        var cls = 'sq ' + (isLight ? 'light' : 'dark');
        if (last && (last.from === sq || last.to === sq)) cls += ' last';
        if (hl.selected === sq) cls += ' sel';
        if (hl.checkSq === sq) cls += ' checksq';
        var mv = legalByTarget[sq];
        if (mv) cls += ' legal' + (mv.captured ? ' capture' : '');

        html += '<div class="' + cls + '" data-sq="' + sq + '">';
        if (dr === 7) html += '<span class="coord file">' + 'abcdefgh'[f] + '</span>';
        if (dc === 0) html += '<span class="coord rank">' + (r + 1) + '</span>';
        var p = board[sq];
        if (p) {
          var t = E.typeOf(p);
          html += '<span class="piece ' + (E.colorOf(p) === 'w' ? 'w' : 'b') + '">' + GLYPH[t] + '</span>';
        }
        html += '</div>';
      }
    }
    this.el.innerHTML = html;
  };

  window.Board2D = Board2D;
})();