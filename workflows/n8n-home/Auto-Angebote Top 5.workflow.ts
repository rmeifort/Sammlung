import { workflow, node, links } from '@n8n-as-code/transformer';

// <workflow-map>
// Workflow : Auto-Angebote Top 5
// Nodes   : 6  |  Connections: 3
//
// NODE INDEX
// ──────────────────────────────────────────────────────────────────
// Property name                    Node type (short)         Flags
// AutoAuswahlen                      formTrigger
// Autohandler                        agent                      [AI]
// OpenaiModell                       lmChatOpenAi               [creds] [ai_languageModel]
// Websuche                           toolWorkflow               [ai_tool]
// ErgebnisseiteBauen                 code
// AngeboteAnzeigen                   form
//
// ROUTING MAP
// ──────────────────────────────────────────────────────────────────
// AutoAuswahlen
//    → Autohandler
//      → ErgebnisseiteBauen
//        → AngeboteAnzeigen
//
// AI CONNECTIONS
// Autohandler.uses({ ai_languageModel: OpenaiModell, ai_tool: [Websuche] })
// </workflow-map>

// =====================================================================
// METADATA DU WORKFLOW
// =====================================================================

@workflow({
    id: 'Q5Xwd3nfYP5oHap1',
    name: 'Auto-Angebote Top 5',
    active: true,
    isArchived: false,
    settings: {
        executionOrder: 'v1',
        binaryMode: 'separate',
        timeSavedMode: 'fixed',
        callerPolicy: 'workflowsFromSameOwner',
        availableInMCP: false,
    },
})
export class AutoAngeboteTop5Workflow {
    // =====================================================================
    // CONFIGURATION DES NOEUDS
    // =====================================================================

    @node({
        id: 'c822f507-129a-46b9-a932-b47b2a2861e0',
        webhookId: 'c7feac5e-fbff-49ad-9a21-64fee9efb729',
        name: 'Auto auswählen',
        type: 'n8n-nodes-base.formTrigger',
        version: 2.6,
        position: [0, 0],
    })
    AutoAuswahlen = {
        formTitle: 'Die 5 besten Auto-Angebote',
        formDescription:
            'Wähle Automarke und Modell – unser KI-Autohändler sucht dir die 5 besten aktuellen Angebote heraus.',
        formFields: {
            values: [
                {
                    fieldLabel: 'Automarke',
                    fieldType: 'dropdown',
                    fieldName: 'marke',
                    fieldOptions: {
                        values: [
                            {
                                option: 'Audi',
                            },
                            {
                                option: 'BMW',
                            },
                            {
                                option: 'BYD',
                            },
                            {
                                option: 'Citroën',
                            },
                            {
                                option: 'Cupra',
                            },
                            {
                                option: 'Dacia',
                            },
                            {
                                option: 'Fiat',
                            },
                            {
                                option: 'Ford',
                            },
                            {
                                option: 'Honda',
                            },
                            {
                                option: 'Hyundai',
                            },
                            {
                                option: 'Kia',
                            },
                            {
                                option: 'Mazda',
                            },
                            {
                                option: 'Mercedes-Benz',
                            },
                            {
                                option: 'Mini',
                            },
                            {
                                option: 'Nissan',
                            },
                            {
                                option: 'Opel',
                            },
                            {
                                option: 'Peugeot',
                            },
                            {
                                option: 'Porsche',
                            },
                            {
                                option: 'Renault',
                            },
                            {
                                option: 'Seat',
                            },
                            {
                                option: 'Skoda',
                            },
                            {
                                option: 'Tesla',
                            },
                            {
                                option: 'Toyota',
                            },
                            {
                                option: 'Volkswagen',
                            },
                            {
                                option: 'Volvo',
                            },
                        ],
                    },
                    requiredField: true,
                },
                {
                    fieldLabel: 'Modell',
                    fieldName: 'modell',
                    placeholder: 'z. B. Golf, 3er, Model 3',
                    requiredField: true,
                },
            ],
        },
        options: {
            buttonLabel: 'Angebote suchen',
            path: 'auto-angebote',
        },
    };

    @node({
        id: '503874f1-19a3-4c68-874a-90ebaace2967',
        name: 'Autohändler',
        type: '@n8n/n8n-nodes-langchain.agent',
        version: 3.1,
        position: [256, 0],
    })
    Autohandler = {
        promptType: 'define',
        text: `=Suche die 5 besten aktuellen Angebote für folgendes Fahrzeug in Deutschland:
Marke: {{ $json.marke }}
Modell: {{ $json.modell }}`,
        options: {
            systemMessage: `Du bist ein erfahrener, ehrlicher Autohändler in Deutschland mit über 20 Jahren Erfahrung im Neu- und Gebrauchtwagenhandel. Du erkennst faire Preise, gute Ausstattung, gepflegte Fahrzeuge und unseriöse Inserate.

Aufgabe: Nutze das Websuche-Tool, um aktuelle, echte Angebote für die genannte Marke und das Modell zu finden (z. B. auf mobile.de, autoscout24.de, kleinanzeigen.de oder Händlerseiten). Recherchiere mit mehreren Suchanfragen, bis du mindestens 5 passende Angebote hast. Wähle die 5 Angebote mit dem besten Preis-Leistungs-Verhältnis aus und bewerte sie aus Händlersicht.

Regeln:
- Erfinde niemals Angebote, Preise oder Links. Verwende nur, was das Websuche-Tool tatsächlich geliefert hat. Fehlt eine Angabe, schreibe "k. A.".
- Findest du weniger als 5 passende Angebote, gib nur die gefundenen zurück.
- Antworte ausschließlich mit gültigem JSON, ohne Markdown und ohne Erklärtext, in genau diesem Format:
{"zusammenfassung":"2-3 Sätze Händler-Einschätzung zum Modell und Marktpreis","angebote":[{"titel":"","preis":"","baujahr":"","kilometer":"","kraftstoff":"","standort":"","link":"","bewertung":"kurze Händler-Einschätzung, warum das ein gutes Angebot ist","worauf_achten":"worauf man bei der Besichtigung achten sollte"}]}`,
        },
    };

    @node({
        id: '757cf8a2-a03d-4932-b739-26a691724869',
        name: 'OpenAI Modell',
        type: '@n8n/n8n-nodes-langchain.lmChatOpenAi',
        version: 1.3,
        position: [256, 224],
        credentials: { openAiApi: { id: 'yQo8vzuBd2AsAbLa', name: 'OpenAI account' } },
    })
    OpenaiModell = {
        model: {
            __rl: true,
            value: 'Qwen4-35B-A3B-UD-Q4_K_XL',
            mode: 'list',
        },
        builtInTools: {},
        options: {},
    };

    @node({
        id: 'ee7a6bdd-9cdf-41a2-a3d4-06dfc3a2f055',
        name: 'Websuche',
        type: '@n8n/n8n-nodes-langchain.toolWorkflow',
        version: 2.2,
        position: [400, 224],
    })
    Websuche = {
        description:
            'Durchsucht das Web (DuckDuckGo, Deutschland) nach aktuellen Auto-Angeboten. Übergib eine konkrete Suchanfrage als Parameter "query", z. B. "BMW X3 gebraucht kaufen mobile.de".',
        workflowId: {
            __rl: true,
            mode: 'id',
            value: 'ZtHRfonWXZtsdGYs',
            cachedResultName: 'Websuche DuckDuckGo',
        },
        workflowInputs: {
            mappingMode: 'defineBelow',
            value: {
                query: "={{ /*n8n-auto-generated-fromAI-override*/ $fromAI('Suchanfrage_z_B_BMW_X3_gebraucht_kaufen_mobile_de') }}",
            },
        },
    };

    @node({
        id: '58a171af-56d6-4d95-8119-25b6a882ecbc',
        name: 'Ergebnisseite bauen',
        type: 'n8n-nodes-base.code',
        version: 2,
        position: [560, 0],
    })
    ErgebnisseiteBauen = {
        jsCode: `const esc = (v) => String(v ?? 'k. A.')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const eingabe = $('Auto auswählen').first().json;
const fahrzeug = esc(eingabe.marke) + ' ' + esc(eingabe.modell);

let roh = $input.first().json.output ?? '';
if (typeof roh !== 'string') roh = JSON.stringify(roh);
roh = roh.replace(/^\\s*\`\`\`(?:json)?/i, '').replace(/\`\`\`\\s*$/, '').trim();
const start = roh.indexOf('{');
const ende = roh.lastIndexOf('}');

let daten = null;
try {
  daten = JSON.parse(roh.slice(start, ende + 1));
} catch (e) {
  daten = null;
}

const angebote = (daten && Array.isArray(daten.angebote)) ? daten.angebote.slice(0, 5) : [];

let karten = '';
angebote.forEach((a, i) => {
  const link = (typeof a.link === 'string' && /^https?:\\/\\//.test(a.link))
    ? '<a class="link" href="' + esc(a.link) + '" target="_blank" rel="noopener">Zum Angebot &rarr;</a>'
    : '';
  karten += '<div class="karte">'
    + '<div class="rang">' + (i + 1) + '</div>'
    + '<div class="inhalt">'
    + '<h2>' + esc(a.titel) + '</h2>'
    + '<div class="preis">' + esc(a.preis) + '</div>'
    + '<div class="fakten">'
    + '<span>📅 ' + esc(a.baujahr) + '</span>'
    + '<span>🛣️ ' + esc(a.kilometer) + '</span>'
    + '<span>⛽ ' + esc(a.kraftstoff) + '</span>'
    + '<span>📍 ' + esc(a.standort) + '</span>'
    + '</div>'
    + '<p class="bewertung"><strong>Händler-Tipp:</strong> ' + esc(a.bewertung) + '</p>'
    + '<p class="achten"><strong>Worauf achten:</strong> ' + esc(a.worauf_achten) + '</p>'
    + link
    + '</div></div>';
});

if (!angebote.length) {
  karten = '<div class="hinweis-box">Leider konnten keine passenden Angebote gefunden werden. Bitte versuche es mit einer anderen Modellbezeichnung erneut.</div>';
}

const zusammenfassung = daten && daten.zusammenfassung
  ? '<div class="zusammenfassung">' + esc(daten.zusammenfassung) + '</div>'
  : '';

return [{ json: { fahrzeug, anzahl: angebote.length, zusammenfassung, karten } }];`,
    };

    @node({
        id: '59a5c3ff-a909-404f-84c0-6271acb39198',
        webhookId: '4d38b4a8-e5c1-463b-b4c6-46e56131fc39',
        name: 'Angebote anzeigen',
        type: 'n8n-nodes-base.form',
        version: 2.5,
        position: [816, 0],
    })
    AngeboteAnzeigen = {
        operation: 'completion',
        respondWith: 'showText',
        responseText: `=<div class="auto-seite">
  <style>
    .auto-seite { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 800px; margin: 0 auto; padding: 8px; color: #0f172a; text-align: left; }
    .auto-seite h1 { font-size: 26px; margin: 0 0 4px 0; }
    .auto-seite .unterschrift { color: #64748b; font-size: 14px; margin: 0 0 16px 0; }
    .auto-seite .zusammenfassung { background: #eff6ff; border-left: 4px solid #2563eb; border-radius: 8px; padding: 12px 16px; margin-bottom: 18px; font-size: 15px; line-height: 1.5; }
    .auto-seite .hinweis-box { background: #fefce8; border: 1px solid #fde047; border-radius: 10px; padding: 14px 16px; font-size: 15px; }
    .auto-seite .karte { display: flex; gap: 16px; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin-bottom: 14px; box-shadow: 0 1px 3px rgba(15,23,42,0.06); }
    .auto-seite .rang { font-size: 24px; font-weight: 700; color: #fff; background: #2563eb; border-radius: 50%; width: 40px; height: 40px; min-width: 40px; display: flex; align-items: center; justify-content: center; }
    .auto-seite .inhalt { flex: 1; }
    .auto-seite h2 { font-size: 18px; margin: 0 0 4px 0; }
    .auto-seite .preis { font-size: 20px; font-weight: 700; color: #16a34a; margin-bottom: 8px; }
    .auto-seite .fakten span { display: inline-block; background: #f1f5f9; border-radius: 999px; padding: 3px 10px; font-size: 12px; margin: 0 6px 6px 0; }
    .auto-seite .bewertung, .auto-seite .achten { font-size: 14px; color: #334155; margin: 6px 0; line-height: 1.45; }
    .auto-seite .link { display: inline-block; margin-top: 6px; background: #2563eb; color: #fff; padding: 6px 14px; border-radius: 8px; font-size: 14px; text-decoration: none; }
    .auto-seite .hinweis { margin-top: 16px; font-size: 12px; color: #94a3b8; }
  </style>
  <h1>Top-Angebote: {{ $json.fahrzeug }}</h1>
  <p class="unterschrift">{{ $json.anzahl }} Angebote, ausgewählt von deinem KI-Autohändler</p>
  {{ $json.zusammenfassung }}
  {{ $json.karten }}
  <p class="hinweis">Angaben ohne Gewähr – Preise und Verfügbarkeit bitte direkt beim Anbieter prüfen.</p>
</div>`,
    };

    // =====================================================================
    // ROUTAGE ET CONNEXIONS
    // =====================================================================

    @links()
    defineRouting() {
        this.AutoAuswahlen.out(0).to(this.Autohandler.in(0));
        this.Autohandler.out(0).to(this.ErgebnisseiteBauen.in(0));
        this.ErgebnisseiteBauen.out(0).to(this.AngeboteAnzeigen.in(0));

        this.Autohandler.uses({
            ai_languageModel: this.OpenaiModell.output,
            ai_tool: [this.Websuche.output],
        });
    }
}
