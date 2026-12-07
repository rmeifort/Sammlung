import { workflow, node, links } from '@n8n-as-code/transformer';

// <workflow-map>
// Workflow : Wetter-Vorschau 5 Tage
// Nodes   : 7  |  Connections: 6
//
// NODE INDEX
// ──────────────────────────────────────────────────────────────────
// Property name                    Node type (short)         Flags
// OrtEingeben                        formTrigger
// OrtSuchen                          httpRequest
// OrtUbernehmen                      set
// OrtsbildLaden                      httpRequest
// WetterLaden                        httpRequest
// TabelleBauen                       code
// WetterseiteAnzeigen                form
//
// ROUTING MAP
// ──────────────────────────────────────────────────────────────────
// OrtEingeben
//    → OrtSuchen
//      → OrtUbernehmen
//        → OrtsbildLaden
//          → WetterLaden
//            → TabelleBauen
//              → WetterseiteAnzeigen
// </workflow-map>

// =====================================================================
// METADATA DU WORKFLOW
// =====================================================================

@workflow({
    id: 'ytUPwYmAgdA4a8NJ',
    name: 'Wetter-Vorschau 5 Tage',
    active: true,
    isArchived: false,
    projectId: 'qdA9AMzQpuU5fyC5',
    settings: { executionOrder: 'v1', binaryMode: 'separate', availableInMCP: true },
})
export class WetterVorschau5TageWorkflow {
    // =====================================================================
    // CONFIGURATION DES NOEUDS
    // =====================================================================

    @node({
        id: '8d0ab3c0-51b4-4dab-8941-f6ce64593cd6',
        webhookId: 'd5aebea1-7701-45e2-ae3c-2d7d34fa55d5',
        name: 'Ort eingeben',
        type: 'n8n-nodes-base.formTrigger',
        version: 2.7,
        position: [0, 0],
    })
    OrtEingeben = {
        formTitle: 'Wetter für die nächsten 5 Tage',
        formDescription: 'Ort eingeben und absenden – die Vorhersage wird direkt als übersichtliche Seite angezeigt.',
        formFields: {
            values: [
                {
                    fieldLabel: 'Ort',
                    fieldName: 'ort',
                    placeholder: 'z. B. Hamburg',
                    requiredField: true,
                },
            ],
        },
        options: {
            buttonLabel: 'Wetter anzeigen',
            path: 'wetter-5-tage',
        },
    };

    @node({
        id: 'befc7b88-66b6-46a0-8a55-5a820c1d17b4',
        name: 'Ort suchen',
        type: 'n8n-nodes-base.httpRequest',
        version: 4.5,
        position: [272, 128],
    })
    OrtSuchen = {
        url: 'https://geocoding-api.open-meteo.com/v1/search',
        sendQuery: true,
        queryParameters: {
            parameters: [
                {
                    name: 'name',
                    value: '={{ $json.ort }}',
                },
                {
                    name: 'count',
                    value: '1',
                },
                {
                    name: 'language',
                    value: 'de',
                },
                {
                    name: 'format',
                    value: 'json',
                },
            ],
        },
        options: {
            response: {
                response: {
                    responseFormat: 'json',
                },
            },
        },
    };

    @node({
        id: 'afbcfae2-1b74-4ec7-afa3-f356118e2352',
        name: 'Ort übernehmen',
        type: 'n8n-nodes-base.set',
        version: 3.5,
        position: [432, 128],
    })
    OrtUbernehmen = {
        assignments: {
            assignments: [
                {
                    id: 'name',
                    name: 'name',
                    value: '={{ $json.results[0].name }}',
                    type: 'string',
                },
                {
                    id: 'land',
                    name: 'land',
                    value: "={{ $json.results[0].country || '' }}",
                    type: 'string',
                },
                {
                    id: 'latitude',
                    name: 'latitude',
                    value: '={{ $json.results[0].latitude }}',
                    type: 'number',
                },
                {
                    id: 'longitude',
                    name: 'longitude',
                    value: '={{ $json.results[0].longitude }}',
                    type: 'number',
                },
                {
                    id: 'einwohner',
                    name: 'einwohner',
                    value: '={{ $json.results[0].population || 0 }}',
                    type: 'number',
                },
                {
                    id: 'hoehe',
                    name: 'hoehe',
                    value: '={{ $json.results[0].elevation || 0 }}',
                    type: 'number',
                },
                {
                    id: 'bundesland',
                    name: 'bundesland',
                    value: "={{ $json.results[0].admin1 || '' }}",
                    type: 'string',
                },
                {
                    id: 'landkreis',
                    name: 'landkreis',
                    value: "={{ $json.results[0].admin3 || '' }}",
                    type: 'string',
                },
            ],
        },
        options: {},
    };

    @node({
        id: '9f2c1a7e-3b6d-4e8a-9c1f-5d7e2a4b6c8d',
        name: 'Ortsbild laden',
        type: 'n8n-nodes-base.httpRequest',
        version: 4.5,
        position: [576, 128],
    })
    OrtsbildLaden = {
        url: "={{ 'https://de.wikipedia.org/w/api.php?action=query&format=json&prop=pageimages&pithumbsize=100&titles=' + encodeURIComponent($('Ort übernehmen').item.json.name) }}",
        options: {
            response: {
                response: {
                    neverError: true,
                    responseFormat: 'json',
                },
            },
        },
    };

    @node({
        id: 'bcd7f328-9082-4001-ba61-36956c255a46',
        name: 'Wetter laden',
        type: 'n8n-nodes-base.httpRequest',
        version: 4.5,
        position: [720, 128],
    })
    WetterLaden = {
        url: "={{ 'https://api.open-meteo.com/v1/forecast?latitude=' + $('Ort übernehmen').item.json.latitude + '&longitude=' + $('Ort übernehmen').item.json.longitude + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max&forecast_days=5&timezone=auto' }}",
        options: {
            response: {
                response: {
                    responseFormat: 'json',
                },
            },
        },
    };

    @node({
        id: '7d598d78-7561-4079-a729-984865a04f29',
        name: 'Tabelle bauen',
        type: 'n8n-nodes-base.code',
        version: 2,
        position: [800, 128],
    })
    TabelleBauen = {
        jsCode: `const input = $input.first().json;
const ort = $('Ort übernehmen').item.json;
const daily = input.daily || { time: [] };

const wochentage = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const texte = {
  0: 'Klarer Himmel',
  1: 'Überwiegend klar',
  2: 'Teilweise bewölkt',
  3: 'Bedeckt',
  45: 'Nebel',
  48: 'Reifnebel',
  51: 'Leichter Nieselregen',
  53: 'Nieselregen',
  55: 'Starker Nieselregen',
  56: 'Gefrierender Nieselregen',
  57: 'Starker gefrierender Nieselregen',
  61: 'Leichter Regen',
  63: 'Regen',
  65: 'Starker Regen',
  66: 'Gefrierender Regen',
  67: 'Starker gefrierender Regen',
  71: 'Leichter Schneefall',
  73: 'Schneefall',
  75: 'Starker Schneefall',
  77: 'Schneegriesel',
  80: 'Leichte Schauer',
  81: 'Schauer',
  82: 'Heftige Schauer',
  85: 'Schneeschauer',
  86: 'Starke Schneeschauer',
  95: 'Gewitter',
  96: 'Gewitter mit Hagel',
  99: 'Gewitter mit starkem Hagel'
};

const zeilen = [];
for (let i = 0; i < daily.time.length; i++) {
  const tag = new Date(daily.time[i] + 'T00:00:00');
  const code = daily.weather_code[i];
  const regenMm = daily.precipitation_sum && daily.precipitation_sum[i] !== null ? daily.precipitation_sum[i] : 0;
  const regenProb = daily.precipitation_probability_max && daily.precipitation_probability_max[i] !== null ? daily.precipitation_probability_max[i] : Math.round(regenMm);
  zeilen.push({
    label: i === 0 ? 'Heute' : wochentage[tag.getDay()],
    datum: ('0' + tag.getDate()).slice(-2) + '.' + ('0' + (tag.getMonth() + 1)).slice(-2) + '.' + tag.getFullYear(),
    min: Math.round(daily.temperature_2m_min[i]),
    max: Math.round(daily.temperature_2m_max[i]),
    zustand: texte[code] || 'Keine Angabe',
    regen: regenProb,
    regenMm: Math.round(regenMm * 10) / 10,
    wind: Math.round(daily.wind_speed_10m_max ? daily.wind_speed_10m_max[i] : 0)
  });
}

const regenFarbe = function (wert) {
  if (wert >= 60) return '#1d4ed8';
  if (wert >= 30) return '#0369a1';
  return '#64748b';
};

let zeilenHtml = '';
for (let i = 0; i < zeilen.length; i++) {
  const z = zeilen[i];
  zeilenHtml += '<tr class="' + (i === 0 ? 'heute' : '') + '">';
  zeilenHtml += '<td class="tag">' + z.label + '</td>';
  zeilenHtml += '<td>' + z.datum + '</td>';
  zeilenHtml += '<td class="temp">' + z.min + ' &deg;C <span class="pfeil">/</span> ' + z.max + ' &deg;C</td>';
  zeilenHtml += '<td>' + z.zustand + '</td>';
  zeilenHtml += '<td style="color:' + regenFarbe(z.regen) + '">' + z.regen + ' % <span class="mm">(' + String(z.regenMm).replace('.', ',') + ' mm)</span></td>';
  zeilenHtml += '<td>' + z.wind + ' km/h</td>';
  zeilenHtml += '</tr>';
}

const erster = zeilen[0];
const zusammenfassung = erster
  ? 'Heute ' + erster.min + ' bis ' + erster.max + ' &deg;C, ' + erster.zustand + '. Regenrisiko ' + erster.regen + ' %.'
  : 'Für diesen Ort sind keine Tageswerte verfügbar.';

const bildAntwort = $('Ortsbild laden').item.json;
const seiten = (bildAntwort.query && bildAntwort.query.pages) || {};
const seite = Object.values(seiten)[0] || {};
const wappenUrl = seite.original && seite.original.source
  ? seite.original.source
  : (seite.thumbnail && seite.thumbnail.source ? seite.thumbnail.source : '');
const wappenHtml = wappenUrl
  ? '<img class="wappen" src="' + wappenUrl + '" alt="Wappen von ' + ort.name + '">'
  : '';

const daten = [];
if (ort.einwohner) daten.push('Einwohner: ' + Number(ort.einwohner).toLocaleString('de-DE'));
if (ort.bundesland) daten.push(ort.bundesland);
if (ort.landkreis) daten.push(ort.landkreis);
if (ort.hoehe) daten.push('Höhe: ' + ort.hoehe + ' m ü. NN');
let datenZeilen = '';
for (let i = 0; i < daten.length; i++) {
  datenZeilen += '<div class="daten-zeile">' + daten[i] + '</div>';
}

let mapsLinkHtml = '';
if (ort.latitude) {
  mapsLinkHtml = '<a class="maps-link" href="https://www.google.com/maps/search/?api=1&query=' + ort.latitude + ',' + ort.longitude + '" target="_blank" rel="noopener">Auf Google Maps öffnen</a>';
}
const datenHtml = datenZeilen || mapsLinkHtml
  ? '<div class="daten">' + datenZeilen + mapsLinkHtml + '</div>'
  : '';

const kopfHtml = (wappenHtml || datenHtml)
  ? '<div class="ort-kopf">' + wappenHtml + datenHtml + '</div>'
  : '';

return [{
  json: {
    ort: ort.name,
    land: ort.land,
    zusammenfassung: zusammenfassung,
    zeilenHtml: zeilenHtml,
    tagesAnzahl: zeilen.length,
    kopfHtml: kopfHtml
  }
}];`,
    };

    @node({
        id: '01e36029-f770-4ef6-836f-c9f0cbbac069',
        webhookId: '1538ac73-725d-4f10-a86e-791090c3a44a',
        name: 'Wetterseite anzeigen',
        type: 'n8n-nodes-base.form',
        version: 2.6,
        position: [1024, 128],
    })
    WetterseiteAnzeigen = {
        operation: 'completion',
        respondWith: 'showText',
        responseText: `=<div class="wetter-card">
  <style>
    .wetter-card { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 760px; margin: 0 auto; padding: 8px; color: #0f172a; }
    .wetter-card h1 { font-size: 26px; margin: 0 0 4px 0; }
    .wetter-card .unterschrift { color: #64748b; font-size: 14px; margin: 0 0 18px 0; }
    .wetter-card .fazit { background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 10px; padding: 12px 16px; font-size: 15px; margin-bottom: 20px; }
    .wetter-card .ort-kopf { display: flex; align-items: center; gap: 18px; margin-bottom: 20px; flex-wrap: wrap; }
    .wetter-card .wappen { height: 50px; width: auto; flex-shrink: 0; }
    .wetter-card .daten { font-size: 14px; }
    .wetter-card .daten-zeile { margin: 2px 0; }
    .wetter-card .maps-link { color: #1d4ed8; font-size: 13px; display: inline-block; margin-top: 4px; }
    .wetter-card table { width: 100%; border-collapse: collapse; font-size: 15px; }
    .wetter-card th { text-align: left; font-size: 12px; text-transform: uppercase; letter-spacing: 0.04em; color: #64748b; border-bottom: 2px solid #e2e8f0; padding: 8px 10px; }
    .wetter-card td { padding: 11px 10px; border-bottom: 1px solid #eef2f7; }
    .wetter-card tr.heute td { background: #f8fafc; font-weight: 600; }
    .wetter-card td.tag { width: 110px; }
    .wetter-card td.temp { white-space: nowrap; font-variant-numeric: tabular-nums; }
    .wetter-card .pfeil { color: #cbd5e1; padding: 0 2px; }
    .wetter-card .mm { color: #94a3b8; font-weight: 400; font-size: 13px; }
    .wetter-card .hinweis { margin-top: 16px; font-size: 12px; color: #94a3b8; }
  </style>
  <h1>Wetter 5-Tage-Vorschau</h1>
  <p class="unterschrift">{{ $json.ort }}{{ $json.land ? ', ' + $json.land : '' }} &middot; {{ $json.tagesAnzahl }} Tage</p>
  {{ $json.kopfHtml }}
  <div class="fazit">{{ $json.zusammenfassung }}</div>
  <table>
    <thead>
      <tr>
        <th>Tag</th>
        <th>Datum</th>
        <th>Temperatur</th>
        <th>Wetter</th>
        <th>Regenrisiko</th>
        <th>Wind</th>
      </tr>
    </thead>
    <tbody>
      {{ $json.zeilenHtml }}
    </tbody>
  </table>
  <p class="hinweis">Daten und Vorhersage: Open-Meteo</p>
</div>`,
    };

    // =====================================================================
    // ROUTAGE ET CONNEXIONS
    // =====================================================================

    @links()
    defineRouting() {
        this.OrtEingeben.out(0).to(this.OrtSuchen.in(0));
        this.OrtSuchen.out(0).to(this.OrtUbernehmen.in(0));
        this.OrtUbernehmen.out(0).to(this.OrtsbildLaden.in(0));
        this.OrtsbildLaden.out(0).to(this.WetterLaden.in(0));
        this.WetterLaden.out(0).to(this.TabelleBauen.in(0));
        this.TabelleBauen.out(0).to(this.WetterseiteAnzeigen.in(0));
    }
}
