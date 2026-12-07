import { workflow, node, links } from '@n8n-as-code/transformer';

// <workflow-map>
// Workflow : Rezepte Top 10 nach Zutaten
// Nodes   : 8  |  Connections: 7
//
// NODE INDEX
// ──────────────────────────────────────────────────────────────────
// Property name                    Node type (short)         Flags
// ZutatenEingeben                    formTrigger
// ZutatenlisteLaden                  httpRequest
// ZutatenVorbereiten                 code
// RezepteJeZutatLaden                httpRequest
// Top10Auswahlen                     code
// RezeptdetailsLaden                 httpRequest
// RezeptlisteBauen                   code
// RezeptlisteAnzeigen                form
//
// ROUTING MAP
// ──────────────────────────────────────────────────────────────────
// ZutatenEingeben
//    → ZutatenlisteLaden
//      → ZutatenVorbereiten
//        → RezepteJeZutatLaden
//          → Top10Auswahlen
//            → RezeptdetailsLaden
//              → RezeptlisteBauen
//                → RezeptlisteAnzeigen
// </workflow-map>

// =====================================================================
// METADATA DU WORKFLOW
// =====================================================================

@workflow({
    id: 'I3K2BcEY8YiCXwq5',
    name: 'Rezepte Top 10 nach Zutaten',
    active: true,
    isArchived: false,
    projectId: 'qdA9AMzQpuU5fyC5',
    settings: { executionOrder: 'v1', binaryMode: 'separate' },
})
export class RezepteTop10NachZutatenWorkflow {
    // =====================================================================
    // CONFIGURATION DES NOEUDS
    // =====================================================================

    @node({
        id: '9529fc39-c2b6-4aed-86df-1ed0e2263280',
        webhookId: '61f370ff-deb5-45bd-ae66-63deaaabc2fd',
        name: 'Zutaten eingeben',
        type: 'n8n-nodes-base.formTrigger',
        version: 2.6,
        position: [0, 0],
    })
    ZutatenEingeben = {
        formTitle: 'Top-10 Kochrezepte nach Zutaten',
        formDescription:
            'Gib deine Zutaten kommagetrennt ein (z. B. Hähnchen, Käse, Tomate) – du erhältst die 10 passendsten Rezepte.',
        formFields: {
            values: [
                {
                    fieldLabel: 'Zutaten',
                    fieldName: 'zutaten',
                    placeholder: 'z. B. Hähnchen, Käse, Tomate',
                    requiredField: true,
                },
            ],
        },
        options: {
            buttonLabel: 'Rezepte finden',
            path: 'rezepte-top10',
        },
    };

    @node({
        id: 'b7c1e2a4-5d3f-4e8a-9c21-6f0d4a7b8e31',
        name: 'Zutatenliste laden',
        type: 'n8n-nodes-base.httpRequest',
        version: 4.5,
        position: [220, 0],
    })
    ZutatenlisteLaden = {
        url: 'https://www.themealdb.com/api/json/v1/1/list.php?i=list',
        options: {
            response: {
                response: {
                    responseFormat: 'json',
                    neverError: true,
                },
            },
        },
    };

    @node({
        id: '40ec4fa3-f1bf-49e0-9312-b8f7d03271bd',
        name: 'Zutaten vorbereiten',
        type: 'n8n-nodes-base.code',
        version: 2,
        position: [440, 0],
    })
    ZutatenVorbereiten = {
        jsCode: `// Deutsch → englische Suchbegriffe für TheMealDB.
// Jeder Begriff wird gegen die echte Zutatenliste von TheMealDB aufgelöst
// (z. B. "noodles" → egg_noodles, rice_noodles, udon_noodles …).
// Ein "=" vorne bedeutet: nur exakt diese Zutat, keine Varianten.
const deToEn = {
  'hähnchen': ['chicken', '=chicken_breast', '=chicken_breasts', '=chicken_thighs', '=chicken_legs', '=chicken_drumsticks', '=chicken_wings'], 'huhn': ['chicken', '=chicken_breast', '=chicken_breasts', '=chicken_thighs', '=chicken_legs', '=chicken_drumsticks', '=chicken_wings'],
  'hühnchen': ['chicken', '=chicken_breast', '=chicken_breasts', '=chicken_thighs', '=chicken_legs', '=chicken_drumsticks', '=chicken_wings'], 'poulet': ['chicken', '=chicken_breast', '=chicken_breasts', '=chicken_thighs', '=chicken_legs', '=chicken_drumsticks', '=chicken_wings'],
  'hähnchenbrust': ['chicken_breast', 'chicken_breasts'], 'hähnchenbrustfilet': ['chicken_breast', 'chicken_breasts'],
  'hühnerbrust': ['chicken_breast', 'chicken_breasts'], 'hühnerbrustfilet': ['chicken_breast', 'chicken_breasts'],
  'rindfleisch': ['beef', '=beef_brisket', '=beef_fillet', '=beef_shin', '=beef_tenderloin', '=beef_shoulder', '=beef_flank_steak'],
  'rind': ['beef', '=beef_brisket', '=beef_fillet', '=beef_shin', '=beef_tenderloin'], 'steak': ['steak'],
  'schweinefleisch': ['pork', '=pork_chops', '=pork_belly_slices', '=pork_tenderloin', '=pork_shoulder', '=pork_back_ribs'],
  'schwein': ['pork', '=pork_chops', '=pork_tenderloin', '=pork_shoulder'],
  'lamm': ['lamb', '=lamb_leg', '=lamb_shoulder', '=lamb_shanks', '=lamb_loin_chops'], 'lammfleisch': ['lamb', '=lamb_leg', '=lamb_shoulder', '=lamb_shanks'],
  'hackfleisch': ['mince', '=minced_beef', '=lean_minced_beef', '=minced_pork', '=ground_beef', '=ground_pork'],
  'hack': ['mince', '=minced_beef', '=lean_minced_beef', '=minced_pork', '=ground_beef', '=ground_pork'],
  'speck': ['bacon'], 'schinken': ['ham'], 'wurst': ['sausage', 'chorizo'], 'würstchen': ['sausage'],
  'lachs': ['salmon'], 'thunfisch': ['tuna'], 'garnelen': ['prawns', 'shrimp'], 'shrimps': ['prawns', 'shrimp'],
  'kabeljau': ['cod'], 'forelle': ['trout'], 'fisch': ['fish', 'cod', 'salmon', 'haddock', 'tuna'],
  'nudeln': ['pasta', 'spaghetti', 'macaroni', 'noodles', 'lasagne', 'penne', 'tagliatelle', 'linguine',
             'fusilli', 'farfalle', 'vermicelli', 'rigatoni', 'pappardelle', 'tortellini', 'ravioli', 'paccheri'],
  'pasta': ['pasta', 'spaghetti', 'macaroni', 'penne', 'tagliatelle', 'linguine', 'fusilli', 'farfalle', 'rigatoni', 'lasagne'],
  'spaghetti': ['spaghetti'], 'makkaroni': ['macaroni'], 'lasagne': ['lasagne'],
  'reis': ['rice'], 'kartoffel': ['potato', 'potatoes'], 'kartoffeln': ['potato', 'potatoes'],
  'tomate': ['tomato', 'tomatoes'], 'tomaten': ['tomato', 'tomatoes'],
  'zwiebel': ['onion', 'onions'], 'zwiebeln': ['onion', 'onions'],
  'knoblauch': ['garlic'], 'ingwer': ['ginger'],
  'karotte': ['carrots'], 'karotten': ['carrots'], 'möhre': ['carrots'], 'möhren': ['carrots'],
  'paprika': ['=red_pepper', '=green_pepper', '=yellow_pepper', '=bell_pepper', '=paprika'], 'chili': ['chilli', 'chili'],
  'gurke': ['cucumber'], 'zucchini': ['courgettes', 'zucchini'], 'aubergine': ['aubergine', 'eggplant'],
  'brokkoli': ['broccoli'], 'blumenkohl': ['cauliflower'], 'spinat': ['spinach'],
  'erbsen': ['peas'], 'bohnen': ['beans'], 'linsen': ['lentils'], 'mais': ['sweetcorn', 'corn'],
  'pilze': ['mushrooms'], 'pilz': ['mushrooms'], 'champignons': ['mushrooms'],
  'mehl': ['flour'], 'zucker': ['sugar'], 'salz': ['=salt', '=sea_salt'], 'pfeffer': ['=black_pepper', '=pepper'],
  'butter': ['butter'], 'sahne': ['cream'], 'milch': ['milk'], 'joghurt': ['yogurt', 'yoghurt'],
  'käse': ['cheese', 'cheddar', 'parmesan', 'mozzarella', 'feta', 'gruyere'], 'parmesan': ['parmesan'], 'mozzarella': ['mozzarella'],
  'ei': ['=egg', '=eggs'], 'eier': ['=egg', '=eggs'],
  'olivenöl': ['olive_oil'], 'öl': ['oil'], 'essig': ['vinegar'], 'senf': ['mustard'], 'honig': ['honey'],
  'schokolade': ['chocolate'], 'vanille': ['vanilla'], 'zimt': ['cinnamon'],
  'banane': ['banana', 'bananas'], 'apfel': ['apple', 'apples'], 'äpfel': ['apple', 'apples'],
  'zitrone': ['lemon'], 'limette': ['lime'], 'erdbeeren': ['strawberries'], 'himbeeren': ['raspberries'],
  'avocado': ['avocado'], 'kokosmilch': ['coconut_milk'], 'kokosnuss': ['coconut'],
  'sojasauce': ['soy_sauce'], 'sojasoße': ['soy_sauce'], 'sojasosse': ['soy_sauce'],
  'basilikum': ['basil'], 'oregano': ['oregano'], 'petersilie': ['parsley'], 'rosmarin': ['rosemary'],
  'thymian': ['thyme'], 'koriander': ['coriander'], 'brot': ['bread'], 'toast': ['bread'],
  'tofu': ['tofu'], 'kichererbsen': ['chickpeas'],
  'nüsse': ['nuts', 'walnuts', 'peanuts', 'almonds', 'cashew_nuts', 'hazelnuts'], 'mandeln': ['almonds'],
  'erdnüsse': ['peanuts'], 'walnüsse': ['walnuts'],
};
const MAX_VARIANTEN = 20;

const liste = ($input.first().json.meals || [])
  .map((m) => String(m.strIngredient || '').trim().toLowerCase().replace(/\\s+/g, '_'))
  .filter((n) => n.length > 0);
const vorhanden = new Set(liste);

function varianten(begriff) {
  if (begriff.startsWith('=')) {
    const b = begriff.slice(1);
    return liste.length === 0 || vorhanden.has(b) ? [b] : [];
  }
  if (liste.length === 0) return [begriff];
  const treffer = [];
  if (vorhanden.has(begriff)) treffer.push(begriff);
  const formen = [begriff, begriff + 's', begriff + 'es'];
  const mehrteilig = begriff.includes('_');
  for (const name of liste) {
    if (name === begriff) continue;
    if (mehrteilig) {
      if (('_' + name + '_').includes('_' + begriff + '_')) treffer.push(name);
    } else {
      const teile = name.split('_');
      // Hauptwort (letztes Wort) muss passen: "egg_noodles" ja, "noodle_soup_base" nein
      if (formen.includes(teile[teile.length - 1]) || name.endsWith('_' + begriff + '_pasta')) treffer.push(name);
    }
  }
  return treffer;
}

const roh = $('Zutaten eingeben').first().json.zutaten || '';
const zutaten = [...new Set(roh
  .split(/[,;\\n]/)
  .map((z) => z.trim().toLowerCase())
  .filter((z) => z.length > 0))];
if (zutaten.length === 0) {
  return [{ json: { zutat: '', deutscheZutat: '', keineZutaten: true } }];
}

const items = [];
for (const z of zutaten) {
  const fallback = z
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/\\s+/g, '_');
  const begriffe = deToEn[z] || [fallback];
  const alle = [];
  for (const b of begriffe) for (const v of varianten(b)) if (!alle.includes(v)) alle.push(v);
  if (alle.length === 0) alle.push(begriffe[0].replace(/^=/, ''));
  for (const v of alle.slice(0, MAX_VARIANTEN)) {
    items.push({ json: { zutat: v, deutscheZutat: z } });
  }
}
return items;`,
    };

    @node({
        id: 'e4e9bc56-b6ef-4668-ab42-69a5f8a10428',
        name: 'Rezepte je Zutat laden',
        type: 'n8n-nodes-base.httpRequest',
        version: 4.5,
        position: [660, 0],
    })
    RezepteJeZutatLaden = {
        url: '=https://www.themealdb.com/api/json/v1/1/filter.php?i={{ $json.zutat }}',
        options: {
            response: {
                response: {
                    responseFormat: 'json',
                    neverError: true,
                },
            },
        },
    };

    @node({
        id: '8058821f-9021-4928-8a86-3ec3847aa1d7',
        name: 'Top 10 auswählen',
        type: 'n8n-nodes-base.code',
        version: 2,
        position: [880, 0],
    })
    Top10Auswahlen = {
        jsCode: `const zutatenItems = $('Zutaten vorbereiten').all();
const trefferMap = new Map();
const eingabe = $input.all();
for (let i = 0; i < eingabe.length; i++) {
  const deutscheZutat = (zutatenItems[i] && zutatenItems[i].json.deutscheZutat) || '';
  const meals = eingabe[i].json.meals || [];
  for (const m of meals) {
    if (!m.idMeal) continue;
    if (!trefferMap.has(m.idMeal)) {
      trefferMap.set(m.idMeal, {
        idMeal: m.idMeal,
        strMeal: m.strMeal,
        strMealThumb: m.strMealThumb,
        zutaten: [],
        score: 0
      });
    }
    const eintrag = trefferMap.get(m.idMeal);
    if (deutscheZutat && !eintrag.zutaten.includes(deutscheZutat)) {
      eintrag.zutaten.push(deutscheZutat);
      eintrag.score += 1;
    }
  }
}
const liste = [...trefferMap.values()]
  .sort((a, b) => b.score - a.score || String(a.strMeal).localeCompare(String(b.strMeal)))
  .slice(0, 10);
if (liste.length === 0) {
  return [{ json: { idMeal: '', strMeal: 'Keine Treffer', zutaten: [], score: 0, keineTreffer: true } }];
}
return liste.map((e) => ({ json: e }));`,
    };

    @node({
        id: '2d6bb41e-a892-4b80-b348-15d38ad72e02',
        name: 'Rezeptdetails laden',
        type: 'n8n-nodes-base.httpRequest',
        version: 4.5,
        position: [1100, 0],
    })
    RezeptdetailsLaden = {
        url: '=https://www.themealdb.com/api/json/v1/1/lookup.php?i={{ $json.idMeal }}',
        options: {
            response: {
                response: {
                    responseFormat: 'json',
                    neverError: true,
                },
            },
        },
    };

    @node({
        id: 'ddaa5be6-c029-434c-8fc0-f24949ebc110',
        name: 'Rezeptliste bauen',
        type: 'n8n-nodes-base.code',
        version: 2,
        position: [1320, 0],
    })
    RezeptlisteBauen = {
        jsCode: `function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function lieserlich(zutat) {
  return esc(String(zutat).replace(/_/g, ' '));
}
const vorherItems = $('Top 10 auswählen').all();
const karten = [];
let keineTreffer = false;
for (let i = 0; i < $input.all().length; i++) {
  const vorher = vorherItems[i] ? vorherItems[i].json : {};
  if (vorher.keineTreffer) { keineTreffer = true; continue; }
  const meals = $input.all()[i].json.meals || [];
  const meal = meals[0] || null;
  if (!meal) continue;
  const rang = karten.length + 1;
  const zutatenText = (vorher.zutaten || []).map(lieserlich).join(', ');
  const kategorie = meal.strCategory ? '<span class="badge">' + esc(meal.strCategory) + '</span>' : '';
  const region = meal.strArea ? '<span class="badge region">' + esc(meal.strArea) + '</span>' : '';
  const bild = meal.strMealThumb
    ? '<img class="foto" src="' + esc(meal.strMealThumb) + '" alt="' + esc(meal.strMeal) + '">'
    : '';
  let zusatz = '';
  if (meal.strYoutube) {
    zusatz += '<a class="link" href="' + esc(meal.strYoutube) + '" target="_blank" rel="noopener">Zubereitung auf YouTube ansehen</a>';
  }
  if (meal.strInstructions) {
    const kurz = String(meal.strInstructions).slice(0, 220).trim();
    zusatz += '<p class="beschreibung">' + esc(kurz) + (String(meal.strInstructions).length > 220 ? ' …' : '') + '</p>';
  }
  karten.push(
    '<div class="karte">' +
      '<div class="rang">' + rang + '.</div>' +
      bild +
      '<div class="inhalt">' +
        '<h2>' + esc(meal.strMeal) + '</h2>' +
        '<div class="badges">' + kategorie + region + '</div>' +
        '<p class="treffer">Treffer mit deinen Zutaten: ' + zutatenText + '</p>' +
        zusatz +
      '</div>' +
    '</div>'
  );
}
const hinweis = keineTreffer || karten.length === 0
  ? '<div class="hinweis-box">Leider wurden keine Rezepte gefunden. Versuche es mit anderen Zutaten wie <b>Hähnchen</b>, <b>Rindfleisch</b>, <b>Lachs</b>, <b>Käse</b> oder <b>Tomate</b>.</div>'
  : '';
return [{
  json: {
    anzahl: karten.length,
    listeHtml: karten.join('') + hinweis
  }
}];`,
    };

    @node({
        id: 'e91d578e-8918-40c6-a380-dce95aac1437',
        webhookId: '5472e48a-0907-4898-bfca-abc2b97414d2',
        name: 'Rezeptliste anzeigen',
        type: 'n8n-nodes-base.form',
        version: 2.5,
        position: [1540, 0],
    })
    RezeptlisteAnzeigen = {
        operation: 'completion',
        respondWith: 'showText',
        responseText: `=<div class="rezept-card">
  <style>
    .rezept-card { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 780px; margin: 0 auto; padding: 8px; color: #0f172a; }
    .rezept-card h1 { font-size: 26px; margin: 0 0 4px 0; }
    .rezept-card .unterschrift { color: #64748b; font-size: 14px; margin: 0 0 18px 0; }
    .rezept-card .hinweis-box { background: #fefce8; border: 1px solid #fde047; border-radius: 10px; padding: 14px 16px; font-size: 15px; }
    .rezept-card .karte { display: flex; gap: 16px; align-items: flex-start; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px 16px; margin-bottom: 14px; box-shadow: 0 1px 2px rgba(15, 23, 42, 0.05); }
    .rezept-card .rang { font-size: 22px; font-weight: 700; color: #ea580c; min-width: 34px; }
    .rezept-card .foto { width: 110px; height: 110px; object-fit: cover; border-radius: 10px; flex-shrink: 0; }
    .rezept-card .inhalt { flex: 1; }
    .rezept-card h2 { font-size: 18px; margin: 0 0 6px 0; }
    .rezept-card .badges { margin-bottom: 6px; }
    .rezept-card .badge { display: inline-block; background: #ffedd5; color: #9a3412; border-radius: 999px; padding: 2px 10px; font-size: 12px; margin-right: 6px; }
    .rezept-card .badge.region { background: #e0f2fe; color: #075985; }
    .rezept-card .treffer { font-size: 13px; color: #16a34a; margin: 4px 0; }
    .rezept-card .beschreibung { font-size: 13px; color: #475569; margin: 6px 0 0 0; }
    .rezept-card .link { display: inline-block; font-size: 13px; color: #1d4ed8; margin-top: 6px; }
    .rezept-card .hinweis { margin-top: 16px; font-size: 12px; color: #94a3b8; }
  </style>
  <h1>Deine Top-Rezepte</h1>
  <p class="unterschrift">{{ $json.anzahl }} Rezepte gefunden &middot; Daten: TheMealDB</p>
  {{ $json.listeHtml }}
  <p class="hinweis">Rezepte und Bilder: TheMealDB (www.themealdb.com)</p>
</div>`,
    };

    // =====================================================================
    // ROUTAGE ET CONNEXIONS
    // =====================================================================

    @links()
    defineRouting() {
        this.ZutatenEingeben.out(0).to(this.ZutatenlisteLaden.in(0));
        this.ZutatenlisteLaden.out(0).to(this.ZutatenVorbereiten.in(0));
        this.ZutatenVorbereiten.out(0).to(this.RezepteJeZutatLaden.in(0));
        this.RezepteJeZutatLaden.out(0).to(this.Top10Auswahlen.in(0));
        this.Top10Auswahlen.out(0).to(this.RezeptdetailsLaden.in(0));
        this.RezeptdetailsLaden.out(0).to(this.RezeptlisteBauen.in(0));
        this.RezeptlisteBauen.out(0).to(this.RezeptlisteAnzeigen.in(0));
    }
}
