/* Schultaschenrechner – Bedienoberfläche */
(function () {
  'use strict';
  const R = window.Rechner;

  const el = {
    rechner: document.querySelector('.rechner'),
    eingabe: document.getElementById('eingabe'),
    ergebnis: document.getElementById('ergebnis'),
    indShift: document.getElementById('ind-shift'),
    indModus: document.getElementById('ind-modus'),
    indMem: document.getElementById('ind-mem'),
    liste: document.getElementById('verlauf-liste'),
  };

  const MODI = ['DEG', 'RAD', 'GRAD'];
  const SPEICHER_KEY = 'schultaschenrechner-v1';

  const z = {
    stuecke: [],      // Eingabe als Liste von Bausteinen (z. B. "sin(", "3", "0")
    cursor: 0,        // Position zwischen den Bausteinen
    ans: 0,
    speicher: 0,
    modus: 'DEG',
    shift: false,
    fertig: false,    // true direkt nach "="
    wert: 0,          // zuletzt angezeigter Zahlenwert
    bruchAnsicht: false,
    verlauf: [],
  };

  // ---------- Persistenz ----------
  function laden() {
    try {
      const d = JSON.parse(localStorage.getItem(SPEICHER_KEY) || '{}');
      if (typeof d.ans === 'number') z.ans = d.ans;
      if (typeof d.speicher === 'number') z.speicher = d.speicher;
      if (MODI.includes(d.modus)) z.modus = d.modus;
      if (Array.isArray(d.verlauf)) z.verlauf = d.verlauf.slice(0, 50);
    } catch (_) { /* ignorieren */ }
  }
  function sichern() {
    try {
      localStorage.setItem(SPEICHER_KEY, JSON.stringify({
        ans: z.ans, speicher: z.speicher, modus: z.modus, verlauf: z.verlauf,
      }));
    } catch (_) { /* ignorieren */ }
  }

  // ---------- Anzeige ----------
  function escape(s) {
    return s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  }
  function anzeigeText(st) {
    return st.replace(/\*/g, '×').replace(/\//g, '÷').replace(/(^|[^a-z])-/g, '$1−').replace(/\./g, ',');
  }

  function zeichneEingabe() {
    const vor = z.stuecke.slice(0, z.cursor).map(anzeigeText).join('');
    const nach = z.stuecke.slice(z.cursor).map(anzeigeText).join('');
    el.eingabe.innerHTML = escape(vor) + (z.fertig ? '' : '<span class="cursor"></span>') + escape(nach);
    el.eingabe.scrollLeft = el.eingabe.scrollWidth;
  }

  function zeigeWert(x) {
    z.wert = x;
    z.bruchAnsicht = false;
    el.ergebnis.classList.remove('fehler', 'bruch');
    // Schulrechner-Verhalten: Brüche als Bruch anzeigen, wenn exakt darstellbar
    el.ergebnis.textContent = R.formatieren(x);
  }

  function zeigeFehler(msg) {
    el.ergebnis.classList.add('fehler');
    el.ergebnis.classList.remove('bruch');
    el.ergebnis.textContent = msg;
  }

  function zeichneStatus() {
    el.indShift.classList.toggle('an', z.shift);
    el.indModus.textContent = z.modus;
    el.indMem.classList.toggle('an', z.speicher !== 0);
    el.rechner.classList.toggle('shift-aktiv', z.shift);
  }

  function zeichneVerlauf() {
    el.liste.innerHTML = '';
    if (!z.verlauf.length) {
      const li = document.createElement('li');
      li.className = 'leer';
      li.textContent = 'Noch keine Rechnungen.';
      el.liste.appendChild(li);
      return;
    }
    z.verlauf.forEach((v, i) => {
      const li = document.createElement('li');
      li.dataset.index = i;
      li.innerHTML = '<div class="v-aus">' + escape(v.ausdruck) + '</div>' +
                     '<div class="v-erg">= ' + escape(v.ergebnis) + '</div>';
      li.title = 'Rechnung übernehmen';
      li.addEventListener('click', () => {
        z.stuecke = zerlege(v.roh);
        z.cursor = z.stuecke.length;
        z.fertig = false;
        zeichneEingabe();
      });
      el.liste.appendChild(li);
    });
  }

  // Rohtext in Bausteine zerlegen (für Übernahme aus dem Verlauf)
  function zerlege(text) {
    const teile = [];
    const muster = /(asin\(|acos\(|atan\(|sin\(|cos\(|tan\(|log\(|ln\(|√\(|∛\(|Ans|×10\^\(|\^\(|.)/g;
    let m;
    while ((m = muster.exec(text))) teile.push(m[1]);
    return teile;
  }

  // ---------- Eingabe ----------
  const OPERATOREN = ['+', '−', '×', '÷', '^(', '²', '³', '!', '%', '^(-1)', '×10^('];

  function eingeben(stueck) {
    if (z.fertig) {
      // Nach "=": Operator rechnet mit Ans weiter, alles andere beginnt neu
      z.stuecke = OPERATOREN.includes(stueck) ? ['Ans'] : [];
      z.cursor = z.stuecke.length;
      z.fertig = false;
    }
    z.stuecke.splice(z.cursor, 0, stueck);
    z.cursor++;
    if (z.shift) { z.shift = false; zeichneStatus(); }
    zeichneEingabe();
  }

  function loeschen() {
    if (z.fertig) { z.fertig = false; z.cursor = z.stuecke.length; zeichneEingabe(); return; }
    if (z.cursor > 0) {
      z.stuecke.splice(z.cursor - 1, 1);
      z.cursor--;
    }
    zeichneEingabe();
  }

  function allesLoeschen() {
    z.stuecke = [];
    z.cursor = 0;
    z.fertig = false;
    z.shift = false;
    zeigeWert(0);
    zeichneEingabe();
    zeichneStatus();
  }

  function rechnen() {
    const roh = z.stuecke.join('');
    if (!roh.trim()) return;
    try {
      const x = R.auswerten(roh, { modus: z.modus, ans: z.ans });
      z.ans = x;
      zeigeWert(x);
      z.verlauf.unshift({ roh, ausdruck: anzeigeText(roh), ergebnis: R.formatieren(x) });
      if (z.verlauf.length > 50) z.verlauf.pop();
      zeichneVerlauf();
      z.fertig = true;
      sichern();
    } catch (e) {
      zeigeFehler(e instanceof R.RechenFehler ? e.message : 'Fehler');
    }
    zeichneEingabe();
  }

  // Aktuellen Wert ermitteln (für M+, M−): nach "=" das Ergebnis, sonst Eingabe auswerten
  function aktuellerWert() {
    if (z.fertig || !z.stuecke.length) return z.wert;
    try {
      const x = R.auswerten(z.stuecke.join(''), { modus: z.modus, ans: z.ans });
      z.ans = x;
      zeigeWert(x);
      z.fertig = true;
      zeichneEingabe();
      return x;
    } catch (e) {
      zeigeFehler(e.message);
      return null;
    }
  }

  function bruchUmschalten() {
    if (el.ergebnis.classList.contains('fehler')) return;
    if (z.bruchAnsicht) {
      z.bruchAnsicht = false;
      el.ergebnis.classList.remove('bruch');
      el.ergebnis.textContent = R.formatieren(z.wert);
      return;
    }
    const b = R.alsBruch(z.wert);
    if (!b) return; // kein darstellbarer Bruch – Anzeige bleibt dezimal
    z.bruchAnsicht = true;
    el.ergebnis.classList.add('bruch');
    const g = R.gemischt(b), e = R.bruchText(b);
    el.ergebnis.textContent = g === e ? e : e + '  =  ' + g;
  }

  // Zahl als parserfeste Eingabe (1e-7 → 1E-7, negative Werte geklammert)
  function zahlText(x) {
    const t = String(x).replace('e', 'E');
    return x < 0 ? '(' + t + ')' : t;
  }

  function aktion(name) {
    switch (name) {
      case 'shift': z.shift = !z.shift; zeichneStatus(); break;
      case 'modus':
        z.modus = MODI[(MODI.indexOf(z.modus) + 1) % MODI.length];
        zeichneStatus(); sichern(); break;
      case 'sd': bruchUmschalten(); break;
      case 'links':
        if (z.fertig) { z.fertig = false; z.cursor = z.stuecke.length; }
        z.cursor = Math.max(0, z.cursor - 1); zeichneEingabe(); break;
      case 'rechts':
        if (z.fertig) { z.fertig = false; z.cursor = z.stuecke.length; }
        z.cursor = Math.min(z.stuecke.length, z.cursor + 1); zeichneEingabe(); break;
      case 'del': loeschen(); break;
      case 'ac': allesLoeschen(); break;
      case 'gleich': rechnen(); break;
      case 'mc': z.speicher = 0; zeichneStatus(); sichern(); break;
      case 'mr': eingeben(zahlText(z.speicher)); break;
      case 'mplus': case 'mminus': {
        const x = aktuellerWert();
        if (x !== null) {
          z.speicher = R.auswerten(zahlText(z.speicher) + (name === 'mplus' ? '+' : '-') + zahlText(x));
          zeichneStatus(); sichern();
        }
        break;
      }
    }
  }

  // ---------- Ereignisse ----------
  document.querySelectorAll('.rechner button').forEach(b => {
    b.addEventListener('click', () => {
      if (b.dataset.aktion) aktion(b.dataset.aktion);
      else if (b.dataset.ein) eingeben(z.shift && b.dataset.shift ? b.dataset.shift : b.dataset.ein);
    });
  });

  document.getElementById('verlauf-leeren').addEventListener('click', () => {
    z.verlauf = []; zeichneVerlauf(); sichern();
  });

  const TASTEN = {
    '+': '+', '-': '−', '*': '×', '/': '÷', ':': '÷', '^': '^(', '(': '(', ')': ')',
    '!': '!', '%': '%', ',': ',', '.': ',', 'p': 'π', 'e': 'e', 's': 'sin(', 'c': 'cos(',
    't': 'tan(', 'r': '√(', 'l': 'ln(', 'g': 'log(', 'a': 'Ans', '²': '²',
  };

  function blinkTaste(sel) {
    const b = document.querySelector(sel);
    if (!b) return;
    b.classList.add('gedrueckt');
    setTimeout(() => b.classList.remove('gedrueckt'), 110);
  }

  document.addEventListener('keydown', ev => {
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    const k = ev.key;
    if (/^[0-9]$/.test(k)) { eingeben(k); blinkTaste('[data-ein="' + k + '"]'); }
    else if (k === 'Enter' || k === '=') { aktion('gleich'); blinkTaste('[data-aktion="gleich"]'); }
    else if (k === 'Backspace' || k === 'Delete') { aktion('del'); blinkTaste('[data-aktion="del"]'); }
    else if (k === 'Escape') { aktion('ac'); blinkTaste('[data-aktion="ac"]'); }
    else if (k === 'ArrowLeft') aktion('links');
    else if (k === 'ArrowRight') aktion('rechts');
    else if (TASTEN[k]) { eingeben(TASTEN[k]); blinkTaste('[data-ein="' + TASTEN[k] + '"]'); }
    else return;
    ev.preventDefault();
  });

  // ---------- Start ----------
  laden();
  zeigeWert(z.ans && z.verlauf.length ? z.ans : 0);
  zeichneStatus();
  zeichneEingabe();
  zeichneVerlauf();

  // Für Tests zugänglich machen
  window.__rechnerZustand = z;
})();
