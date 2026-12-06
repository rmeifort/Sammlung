/* Schultaschenrechner – Rechenlogik (DOM-frei, Node + Browser) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Rechner = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const FUNKTIONEN = ['asin', 'acos', 'atan', 'sin', 'cos', 'tan', 'sqrt', 'cbrt', 'log', 'ln', 'abs'];
  const KONSTANTEN = { 'π': Math.PI, 'pi': Math.PI, 'e': Math.E };

  class RechenFehler extends Error {}

  // ---------- Tokenizer ----------
  function tokenize(src) {
    const s = src
      .replace(/×|·/g, '*')
      .replace(/÷|:/g, '/')
      .replace(/−/g, '-')
      .replace(/,/g, '.')
      .replace(/√/g, 'sqrt')
      .replace(/∛/g, 'cbrt');
    const tokens = [];
    let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (c === ' ') { i++; continue; }
      if (/[0-9.]/.test(c)) {
        let j = i;
        while (j < s.length && /[0-9.]/.test(s[j])) j++;
        // Exponent-Schreibweise 1.5E3 / 2E-4
        if (s[j] === 'E' && /[0-9+\-]/.test(s[j + 1] || '')) {
          j++;
          if (s[j] === '+' || s[j] === '-') j++;
          while (j < s.length && /[0-9]/.test(s[j])) j++;
        }
        const txt = s.slice(i, j);
        if ((txt.match(/\./g) || []).length > 1 || txt === '.') throw new RechenFehler('Syntaxfehler');
        tokens.push({ t: 'zahl', v: parseFloat(txt) });
        i = j; continue;
      }
      if ('+-*/^()!%²³'.includes(c)) { tokens.push({ t: 'op', v: c }); i++; continue; }
      if (c === 'π') { tokens.push({ t: 'konst', v: 'π' }); i++; continue; }
      if (/[a-zA-Z]/.test(c)) {
        let j = i;
        while (j < s.length && /[a-zA-Z]/.test(s[j])) j++;
        let wort = s.slice(i, j);
        // Wort kann zusammengesetzt sein, z. B. "Ansπ" oder "esin" – gierig zerlegen
        while (wort.length) {
          const f = FUNKTIONEN.find(fn => wort.startsWith(fn));
          if (f) { tokens.push({ t: 'fn', v: f }); wort = wort.slice(f.length); continue; }
          if (wort.startsWith('Ans')) { tokens.push({ t: 'ans' }); wort = wort.slice(3); continue; }
          if (wort.startsWith('pi')) { tokens.push({ t: 'konst', v: 'π' }); wort = wort.slice(2); continue; }
          if (wort.startsWith('e')) { tokens.push({ t: 'konst', v: 'e' }); wort = wort.slice(1); continue; }
          throw new RechenFehler('Unbekannt: ' + wort);
        }
        i = j; continue;
      }
      throw new RechenFehler('Syntaxfehler');
    }
    return tokens;
  }

  // ---------- Hilfsfunktionen ----------
  function fakultaet(n) {
    if (!Number.isInteger(n) || n < 0) throw new RechenFehler('Mathe-Fehler');
    if (n > 170) throw new RechenFehler('Überlauf');
    let r = 1;
    for (let k = 2; k <= n; k++) r *= k;
    return r;
  }

  function trig(fn, x, modus) {
    if (modus === 'DEG') {
      // exakte Werte bei Vielfachen von 90° (sin 180° = 0, cos 90° = 0 …)
      const m = ((x % 360) + 360) % 360;
      if (fn === 'sin') { if (m === 0 || m === 180) return 0; if (m === 90) return 1; if (m === 270) return -1; }
      if (fn === 'cos') { if (m === 90 || m === 270) return 0; if (m === 0) return 1; if (m === 180) return -1; }
      if (fn === 'tan') { if (m === 0 || m === 180) return 0; if (m === 90 || m === 270) throw new RechenFehler('Mathe-Fehler'); }
      if (fn === 'sin' && (m === 30 || m === 150)) return 0.5;
      if (fn === 'sin' && (m === 210 || m === 330)) return -0.5;
      if (fn === 'cos' && (m === 60 || m === 300)) return 0.5;
      if (fn === 'cos' && (m === 120 || m === 240)) return -0.5;
      if (fn === 'tan' && (m === 45 || m === 225)) return 1;
      if (fn === 'tan' && (m === 135 || m === 315)) return -1;
      x = x * Math.PI / 180;
    } else if (modus === 'GRAD') {
      return trig(fn, x * 0.9, 'DEG');
    }
    return Math[fn](x);
  }

  function arkus(fn, x, modus) {
    if ((fn === 'asin' || fn === 'acos') && (x < -1 || x > 1)) throw new RechenFehler('Mathe-Fehler');
    const r = Math[fn](x);
    if (modus === 'DEG') return r * 180 / Math.PI;
    if (modus === 'GRAD') return r * 200 / Math.PI;
    return r;
  }

  function wendeAn(fn, x, modus) {
    switch (fn) {
      case 'sin': case 'cos': case 'tan': return trig(fn, x, modus);
      case 'asin': case 'acos': case 'atan': return arkus(fn, x, modus);
      case 'sqrt': if (x < 0) throw new RechenFehler('Mathe-Fehler'); return Math.sqrt(x);
      case 'cbrt': return Math.cbrt(x);
      case 'log': if (x <= 0) throw new RechenFehler('Mathe-Fehler'); return Math.log10(x);
      case 'ln': if (x <= 0) throw new RechenFehler('Mathe-Fehler'); return Math.log(x);
      case 'abs': return Math.abs(x);
    }
    throw new RechenFehler('Unbekannt: ' + fn);
  }

  function potenz(a, b) {
    if (a < 0 && !Number.isInteger(b)) {
      // ungerade Wurzeln negativer Zahlen zulassen, z. B. (-8)^(1/3)
      const inv = 1 / b;
      if (Math.abs(inv - Math.round(inv)) < 1e-9 && Math.round(inv) % 2 !== 0) return -Math.pow(-a, b);
      throw new RechenFehler('Mathe-Fehler');
    }
    if (a === 0 && b < 0) throw new RechenFehler('Division durch 0');
    return Math.pow(a, b);
  }

  // ---------- Parser (rekursiver Abstieg) ----------
  // ausdruck := term (('+'|'-') term)*
  // term     := vorzeichen (('*'|'/') vorzeichen | implizit)*
  // vorzeichen := ('+'|'-') vorzeichen | potenzAusdr
  // potenzAusdr := postfix ('^' vorzeichen)?      (rechtsassoziativ, -2^2 = -4)
  // postfix  := primaer ('!' | '²' | '³' | '%')*
  // primaer  := zahl | konst | Ans | fn primaerOderVorzeichen | '(' ausdruck ')'
  function auswerten(src, opt) {
    opt = opt || {};
    const modus = opt.modus || 'DEG';
    const ans = opt.ans || 0;
    const tokens = tokenize(src);
    if (!tokens.length) throw new RechenFehler('Leere Eingabe');
    let pos = 0;
    const blick = () => tokens[pos];
    const istOp = (v) => blick() && blick().t === 'op' && blick().v === v;

    function ausdruck() {
      let w = term();
      while (istOp('+') || istOp('-')) {
        const op = tokens[pos++].v;
        const r = term();
        w = op === '+' ? w + r : w - r;
      }
      return w;
    }

    function beginntPrimaer(tk) {
      return tk && (tk.t === 'zahl' || tk.t === 'konst' || tk.t === 'ans' || tk.t === 'fn' || (tk.t === 'op' && tk.v === '('));
    }

    function term() {
      let w = vorzeichen();
      for (;;) {
        if (istOp('*') || istOp('/')) {
          const op = tokens[pos++].v;
          const r = vorzeichen();
          if (op === '/') {
            if (r === 0) throw new RechenFehler('Division durch 0');
            w = w / r;
          } else w = w * r;
        } else if (beginntPrimaer(blick())) {
          w = w * potenzAusdr(); // implizite Multiplikation: 2π, 3(4+1), 2sin(30)
        } else break;
      }
      return w;
    }

    function vorzeichen() {
      if (istOp('-')) { pos++; return -vorzeichen(); }
      if (istOp('+')) { pos++; return vorzeichen(); }
      return potenzAusdr();
    }

    function potenzAusdr() {
      const basis = postfix();
      if (istOp('^')) { pos++; return potenz(basis, vorzeichen()); }
      return basis;
    }

    function postfix() {
      let w = primaer();
      for (;;) {
        if (istOp('!')) { pos++; w = fakultaet(w); }
        else if (istOp('²')) { pos++; w = w * w; }
        else if (istOp('³')) { pos++; w = w * w * w; }
        else if (istOp('%')) { pos++; w = w / 100; }
        else break;
      }
      return w;
    }

    function primaer() {
      const tk = tokens[pos];
      if (!tk) throw new RechenFehler('Syntaxfehler');
      if (tk.t === 'zahl') { pos++; return tk.v; }
      if (tk.t === 'konst') { pos++; return KONSTANTEN[tk.v]; }
      if (tk.t === 'ans') { pos++; return ans; }
      if (tk.t === 'fn') {
        pos++;
        let arg;
        if (istOp('(')) {
          pos++;
          arg = ausdruck();
          if (istOp(')')) pos++; // fehlende schließende Klammer am Ende tolerieren
          else if (pos < tokens.length) throw new RechenFehler('Syntaxfehler');
        } else {
          arg = vorzeichen();
        }
        return wendeAn(tk.v, arg, modus);
      }
      if (tk.t === 'op' && tk.v === '(') {
        pos++;
        const w = ausdruck();
        if (istOp(')')) pos++;
        else if (pos < tokens.length) throw new RechenFehler('Syntaxfehler');
        return w;
      }
      throw new RechenFehler('Syntaxfehler');
    }

    const ergebnis = ausdruck();
    if (pos < tokens.length) throw new RechenFehler('Syntaxfehler');
    if (!Number.isFinite(ergebnis)) throw new RechenFehler(Number.isNaN(ergebnis) ? 'Mathe-Fehler' : 'Überlauf');
    return runden(ergebnis);
  }

  // Gleitkomma-Artefakte entfernen (0,1+0,2 = 0,3)
  function runden(x) {
    if (x === 0) return 0;
    const r = parseFloat(x.toPrecision(12));
    return Object.is(r, -0) ? 0 : r;
  }

  // ---------- Ausgabe ----------
  function formatieren(x) {
    if (!Number.isFinite(x)) return 'Fehler';
    const abs = Math.abs(x);
    let txt;
    if (abs !== 0 && (abs >= 1e10 || abs < 1e-9)) {
      const [m, e] = x.toExponential(9).split('e');
      txt = parseFloat(m).toString() + '×10^' + parseInt(e, 10);
    } else {
      txt = parseFloat(x.toPrecision(10)).toString();
    }
    return txt.replace('.', ',').replace(/^-/, '−');
  }

  // Dezimalzahl → Bruch (Kettenbruch). Gibt null zurück, wenn kein "schöner" Bruch.
  function alsBruch(x, maxNenner) {
    maxNenner = maxNenner || 10000;
    if (!Number.isFinite(x) || Number.isInteger(x)) return null;
    const vz = x < 0 ? -1 : 1;
    let y = Math.abs(x);
    let h1 = 1, h0 = 0, k1 = 0, k0 = 1;
    for (let i = 0; i < 40; i++) {
      const a = Math.floor(y);
      const h2 = a * h1 + h0, k2 = a * k1 + k0;
      if (k2 > maxNenner) break;
      h0 = h1; h1 = h2; k0 = k1; k1 = k2;
      if (Math.abs(Math.abs(x) - h1 / k1) < 1e-10 * Math.max(1, Math.abs(x))) {
        return { zaehler: vz * h1, nenner: k1 };
      }
      const rest = y - a;
      if (rest < 1e-12) break;
      y = 1 / rest;
    }
    return null;
  }

  function bruchText(b) {
    const z = Math.abs(b.zaehler), n = b.nenner, vz = b.zaehler < 0 ? '−' : '';
    return vz + z + '⁄' + n;
  }

  function gemischt(b) {
    const z = Math.abs(b.zaehler), n = b.nenner, vz = b.zaehler < 0 ? '−' : '';
    const ganz = Math.floor(z / n), rest = z % n;
    if (ganz === 0) return bruchText(b);
    return vz + ganz + ' ' + rest + '⁄' + n;
  }

  return { auswerten, formatieren, alsBruch, bruchText, gemischt, tokenize, RechenFehler };
});
