/*
 * 2D-Schachbrett-Ansicht (DOM + Unicode-Figuren).
 * Reines Präsentationsteil: bekommt Brettzustand + Highlights,
 * meldet Klicks/Ziehen über onSquare(feldIndex).
 * Bedienung: Figur anklicken und Zielfeld anklicken – oder Figur ziehen.
 */
(function () {
  'use strict';
  var E = window.ChessEngine;
  // U+FE0E erzwingt Textdarstellung (sonst zeichnet macOS/iOS ♟ als Emoji)
  var GLYPH = { k: '♚︎', q: '♛︎', r: '♜︎', b: '♝︎', n: '♞︎', p: '♟︎' };
  var DRAG_THRESHOLD = 5;

  function Board2D(container, onSquare) {
    this.container = container;
    this.onSquare = onSquare;
    this.flipped = false;
    this.interactive = true;
    this.state = null;
    this.hl = { selected: -1, legal: [], lastMove: null, checkSq: -1 };
    this.dragFrom = -1;   // Feld, dessen Figur gerade gezogen wird

    this.el = document.createElement('div');
    this.el.className = 'board2d';
    container.appendChild(this.el);

    this.ghost = document.createElement('span');
    this.ghost.className = 'dragGhost hidden';
    document.body.appendChild(this.ghost);

    this._initPointer();
  }

  Board2D.prototype._sqAt = function (x, y) {
    var el = document.elementFromPoint(x, y);
    var sqEl = el && el.closest ? el.closest('.board2d [data-sq]') : null;
    return sqEl ? parseInt(sqEl.dataset.sq, 10) : -1;
  };

  Board2D.prototype._initPointer = function () {
    var self = this;
    var press = null; // {sq, x, y, id, dragging}

    this.el.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 || press) return;
      var sqEl = e.target.closest('[data-sq]');
      if (!sqEl) return;
      e.preventDefault();
      press = { sq: parseInt(sqEl.dataset.sq, 10), x: e.clientX, y: e.clientY, id: e.pointerId, dragging: false };
      try { self.el.setPointerCapture(e.pointerId); } catch (err) { /* ignorieren */ }
    });

    this.el.addEventListener('pointermove', function (e) {
      if (!press || e.pointerId !== press.id) return;
      if (!press.dragging) {
        if (Math.abs(e.clientX - press.x) + Math.abs(e.clientY - press.y) < DRAG_THRESHOLD) return;
        if (!self._canDrag(press.sq)) return;
        press.dragging = true;
        // Figur auswählen (zeigt Zielfelder), falls noch nicht ausgewählt
        if (self.hl.selected !== press.sq) self.onSquare(press.sq);
        if (self.hl.selected !== press.sq) { press.dragging = false; return; }
        var p = self.state.board[press.sq];
        self.ghost.textContent = GLYPH[E.typeOf(p)];
        self.ghost.className = 'dragGhost piece ' + (E.colorOf(p) === 'w' ? 'w' : 'b');
        var cell = self.el.getBoundingClientRect().width / 8;
        self.ghost.style.fontSize = (cell * 0.84) + 'px';
        self.dragFrom = press.sq;
        self.render();
      }
      self.ghost.style.left = e.clientX + 'px';
      self.ghost.style.top = e.clientY + 'px';
    });

    function finish(e, cancelled) {
      if (!press || e.pointerId !== press.id) return;
      var p = press;
      press = null;
      if (p.dragging) {
        self.dragFrom = -1;
        self.ghost.className = 'dragGhost hidden';
        var target = cancelled ? -1 : self._sqAt(e.clientX, e.clientY);
        if (target >= 0 && target !== p.sq) self.onSquare(target);
        else self.render();
      } else if (!cancelled) {
        self.onSquare(p.sq); // normaler Klick
      }
    }
    this.el.addEventListener('pointerup', function (e) { finish(e, false); });
    this.el.addEventListener('pointercancel', function (e) { finish(e, true); });
  };

  Board2D.prototype._canDrag = function (sq) {
    if (!this.interactive || !this.state) return false;
    var p = this.state.board[sq];
    return !!p && E.colorOf(p) === this.state.turn;
  };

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

  Board2D.prototype.setInteractive = function (on) {
    this.interactive = !!on;
    this.el.classList.toggle('locked', !on);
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
          html += '<span class="piece ' + (E.colorOf(p) === 'w' ? 'w' : 'b') +
            (sq === this.dragFrom ? ' lifted' : '') + '">' + GLYPH[t] + '</span>';
        }
        html += '</div>';
      }
    }
    this.el.innerHTML = html;
  };

  Board2D.GLYPH = GLYPH;
  window.Board2D = Board2D;
})();
