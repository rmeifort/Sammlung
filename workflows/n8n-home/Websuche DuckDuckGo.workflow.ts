import { workflow, node, links } from '@n8n-as-code/transformer';

// <workflow-map>
// Workflow : Websuche DuckDuckGo
// Nodes   : 3  |  Connections: 2
//
// NODE INDEX
// ──────────────────────────────────────────────────────────────────
// Property name                    Node type (short)         Flags
// SuchanfrageEmpfangen               executeWorkflowTrigger
// DuckduckgoDurchsuchen              httpRequest
// ErgebnisseExtrahieren              code
//
// ROUTING MAP
// ──────────────────────────────────────────────────────────────────
// SuchanfrageEmpfangen
//    → DuckduckgoDurchsuchen
//      → ErgebnisseExtrahieren
// </workflow-map>

// =====================================================================
// METADATA DU WORKFLOW
// =====================================================================

@workflow({
    id: 'ZtHRfonWXZtsdGYs',
    name: 'Websuche DuckDuckGo',
    active: true,
    isArchived: false,
    projectId: 'qdA9AMzQpuU5fyC5',
    settings: { executionOrder: 'v1' },
})
export class WebsucheDuckduckgoWorkflow {
    // =====================================================================
    // CONFIGURATION DES NOEUDS
    // =====================================================================

    @node({
        id: '9b669dc8-7965-4cdc-b108-619af5c337ea',
        name: 'Suchanfrage empfangen',
        type: 'n8n-nodes-base.executeWorkflowTrigger',
        version: 1.3,
        position: [0, 0],
    })
    SuchanfrageEmpfangen = {
        inputSource: 'workflowInputs',
        workflowInputs: {
            values: [
                {
                    name: 'query',
                    type: 'string',
                },
            ],
        },
    };

    @node({
        id: 'ce383130-3f2c-4859-97d4-7e70e21dd1a1',
        name: 'DuckDuckGo durchsuchen',
        type: 'n8n-nodes-base.httpRequest',
        version: 4.2,
        position: [224, 0],
    })
    DuckduckgoDurchsuchen = {
        method: 'GET',
        url: 'https://html.duckduckgo.com/html/',
        sendQuery: true,
        specifyQuery: 'keypair',
        queryParameters: {
            parameters: [
                {
                    name: 'q',
                    value: '={{ $json.query }}',
                },
                {
                    name: 'kl',
                    value: 'de-de',
                },
            ],
        },
        options: {
            timeout: 20000,
        },
    };

    @node({
        id: '364b7f83-841b-4756-b9b7-d6d2a197df11',
        name: 'Ergebnisse extrahieren',
        type: 'n8n-nodes-base.code',
        version: 2,
        position: [448, 0],
    })
    ErgebnisseExtrahieren = {
        jsCode: `const item = $input.first().json;
const roh = String(item.data ?? item.body ?? '');

const clean = (s) => String(s || '')
  .replace(/<[^>]*>/g, '')
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;/g, "'")
  .replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/\\s+/g, ' ').trim();

const decode = (u) => {
  const m = String(u).match(/uddg=([^&]+)/);
  try { return m ? decodeURIComponent(m[1]) : String(u); } catch (e) { return String(u); }
};

const treffer = [];
const bloecke = roh.split(/<div class="result results_links/).slice(1);
for (const b of bloecke) {
  if (b.indexOf('result--ad') !== -1) continue;
  const titelMatch = b.match(/class="result__a"[^>]*>([\\s\\S]*?)<\\/a>/);
  const linkMatch = b.match(/href="([^"]+)"/);
  const snipMatch = b.match(/class="result__snippet"[^>]*>([\\s\\S]*?)<\\/a>/);
  if (!linkMatch || !titelMatch) continue;
  treffer.push({
    titel: clean(titelMatch[1]),
    link: decode(linkMatch[1]),
    beschreibung: clean(snipMatch ? snipMatch[1] : '')
  });
  if (treffer.length >= 10) break;
}

if (!treffer.length) {
  return [{ json: { ergebnisse: 'Keine Suchergebnisse gefunden. Moeglicherweise hat DuckDuckGo die Anfrage blockiert - in einem Moment erneut versuchen.' } }];
}

return [{ json: { ergebnisse: JSON.stringify(treffer, null, 1) } }];`,
    };

    // =====================================================================
    // ROUTAGE ET CONNEXIONS
    // =====================================================================

    @links()
    defineRouting() {
        this.SuchanfrageEmpfangen.out(0).to(this.DuckduckgoDurchsuchen.in(0));
        this.DuckduckgoDurchsuchen.out(0).to(this.ErgebnisseExtrahieren.in(0));
    }
}
