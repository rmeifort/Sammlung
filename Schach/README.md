# Schach – 2D & 3D

Eine vollständig spielbare Schach-Anwendung mit umschaltbarer **2D- und 3D-Ansicht**.
Kein Server, kein Internet, kein Build nötig: einfach `index.html` Doppelklicken.

## Starten

`index.html` im Browser öffnen (Doppelklick genügt). Die 3D-Bibliothek
(`libs/three.min.js`) liegt lokal im Ordner – die App läuft auch offline.

## Bedienung

| Aktion | 2D | 3D |
|---|---|---|
| Figur auswählen | Klick auf die Figur | Klick auf die Figur |
| Zug spielen | Klick auf ein markiertes Zielfeld | Klick auf ein markiertes Zielfeld |
| Ansicht drehen | „Brett drehen“ | Mit der Maus ziehen |
| Zoom | – | Mausrad / Pinch |
| Abwählen | `Esc` | `Esc` |
| Brett drehen | `F` oder Button | `F` oder Button |
| Zug zurücknehmen | `U` oder Button | `U` oder Button |

Grüne Punkte zeigen mögliche Zugziele, Ringe markieren Schlagfiguren,
gelb hinterlegte Felder den letzten Zug, das Königsfeld pulsiert rot im Schach.

## Features

- **Vollständige Schachregeln:** Rochade, en passant, Umwandlung (mit Figurenwahl),
  Schach, Schachmatt, Patt, 50-Züge-Regel, dreifache Stellungswiederholung,
  unzureichendes Material
- **Zugliste in Schachnotation (SAN)** mit Automatik-Scroll
- **Geschlagene Figuren** + Materialvorteil pro Seite
- **Rückgängig** (beliebig oft), **Neues Spiel**, **Brett drehen** (beide Seiten)
- 3D-Ansicht: frei dreh- und zoombare Kamera, weiche Schatten, Zug-Animationen,
  gedrechselte Figuren (der Springer mit gedrehtem Kopf, damit das Profil
  aus allen Winkeln lesbar bleibt)
- Enger Bildschirm: responsives Layout (Seitenleiste rutscht unter das Brett)

## Engine-Tests

Die Schach-Regel-Engine (`js/engine.js`) ist eigenständig (kein DOM) und wird
gegen die öffentliche Perft-Referenzsuite getestet:

```
node scripts/test-engine.js
```

Alle Tests (Perft bis Tiefe 4 aus 6 Startstellungen, SAN, Rochade, en passant,
Umwandlung, Undo, Remisregeln) müssen bestanden sein.

## Dateien

```
index.html          Einstiegspunkt
css/style.css       UI-Styles (dunkles Theme)
js/engine.js        Schachregeln (browser- + node-tauglich)
js/board2d.js       2D-Ansicht (DOM + Unicode-Figuren)
js/board3d.js       3D-Ansicht (Three.js: Brett, Figuren, Kamera, Animationen)
js/app.js           Spielzustand, Ansichtswechsel, Seitenleiste, Dialoge
libs/three.min.js   Three.js r159 (lokal, offline-fähig)
scripts/test-engine.js  Engine-Tests (node)
```

## Auf dem anderen Rechner / GitHub-Sync

```
git add Schach
git commit -m "..."
git push
```

Auf dem anderen Rechner einmalig `git pull` (bzw. `git clone`), danach auf
beiden Rechnungen vor dem Wechsel: **Commit & Push** (in VS Code über das
Quellcode-Verwaltung-Symbol oder `git push`), am anderen Rechner **Sync/Pull**.