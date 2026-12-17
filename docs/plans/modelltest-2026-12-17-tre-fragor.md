# Modelltest: Uppstart från tre frågor (2026-12-17)

**Frågan:** om drömrutan bara ställer tre frågor och personen går igenom fas 1, räcker Haiku för att fylla fas 2 (Uppstart), eller behövs Sonnet?

**De tre frågorna:**
1. Vad är din dröm?
2. För vem? Hjälptext: "Berätta om någon du har mött."
3. Varför? Hjälptext: "Vad har du sett som gör att det behövs?"

## Hur testet gjordes

- `START=three PHASES=uppstart MODELS=claude-haiku-5-5,claude-sonnet-5-5 node scripts/model-test-phases.mjs <utkatalog>` (från `frontend/`).
- De fem påhittade projekten fick tre svar var (`scripts/model-test/three-answers.json`), med bara sådant initiativtagaren själv säger i drömsamtalet (`projects.json`).
- Sonnet skrev fas 1 (grunden och canvasen) från de tre svaren. Varje fält märktes [VET] eller [ANTAR] så som appen gör: det personen själv sa är VET, resten ANTAR.
- Granskningen av fas 1 är **simulerad**: utkasten behölls som de var. En riktig person skulle ha ändrat och märkt om fält.
- Fas 2 fick bara läsa fas 1, i samma form som `buildContext` i `lib/uppstartFill.ts`, och inga intervjulärdomar.
- Sju uppgifter i Uppstart: värdeerbjudandet, impactmodellen, hypotesen, MVP, MVP-alternativ, testmanus och pilotplan.
- 70 anrop plus fas 1, 0,83 USD totalt.
- Bedömningen är en blind läsning gjord av en modell, inte av en människa: två svar per grupp i slumpad ordning, betyg 1–5.

## Fas 1 från tre svar

Sonnet höll sig ärlig med lite underlag. Fält som inte kom från personen blev antaganden eller öppna frågor, inte påhittade fakta.

| Projekt | VET | ANTAR |
|---|---|---|
| laxhjalp | 5 | 6 |
| cykelverkstad | 4 | 9 |
| ensamaldre | 3 | 10 |
| matsvinn | 3 | 10 |
| skogsskola | 2 | 2 |

## Fas 2: Haiku mot Sonnet

| Modell | Snittbetyg | Oanvändbara | Vann (av 35) | USD för fas 2, 5 projekt |
|---|---|---|---|---|
| Haiku | 3,74 | 1 | 6 | 0,026 |
| Sonnet | 3,77 | 3 | 7 | 0,503 |

| Uppgift | Haiku | Sonnet |
|---|---|---|
| Värdeerbjudandet | 3,4 | 3,4 |
| Impactmodellen | 4,0 | 3,6 (1 ✗) |
| Hypotesen | 3,6 | 4,4 |
| MVP | 4,0 | 4,0 |
| MVP-alternativ | 4,0 | 3,8 |
| Testmanus | 4,0 | 3,6 (1 ✗) |
| Pilotplan | 3,2 (1 ✗) | 3,6 (1 ✗) |

**Fel som återkom:**
- Läckt verktygsmarkering i ett fält (`</invoke>`, `<parameter name=...>`) i 3 svar, 2 från Sonnet och 1 från Haiku. Fältet blir trasigt eller saknas.
- Saknade fält: "why" i två av Haikus hypoteser, och fyra av sex fält i en av Sonnets impactmodeller.
- Ett tomt extrafält (`vpPainRelievers`) i tre värdeerbjudanden.
- Påhittade fakta var ovanliga och små, ungefär 4 fall, till exempel portioner per dag i en pilotplan.
- Inget svar låtsades att något var bekräftat av intervjuer.

## Slutsats

- **Haiku räcker för fas 2 när fas 1 är märkt.** Snittbetyget är detsamma som Sonnets, och Haiku kostar ungefär en tjugondel.
- **Undantaget är hypotesen** ("Vad testar vi?"). Där var Sonnet klart bättre: den pekade ut det mest riskabla antagandet och motiverade varför. Haiku missade fältet "why" två gånger. Det stämmer med att valet av vad som ska prövas är ett omdöme.
- **Med tre frågor blev fas 1 ärlig, inte påhittad.** Sonnet lämnade det personen inte sagt som antaganden eller öppna frågor.
- **Formfel finns hos båda modellerna.** Appen bör kontrollera att ett fält inte innehåller verktygsmarkering och att obligatoriska fält finns innan något sparas, oavsett modell.
- **Förbehåll:** fem projekt, en bedömare som är en modell, och en simulerad granskning av fas 1. Resultatet räcker för att välja modell för ett utkast som en människa sedan granskar, inte för mer.

I dag går Uppstart-fyllningens sektioner på standardnivån (`uppstart.draft` i `lib/aiTasks.ts`), utom impactmodellen som redan går på fast. Att flytta allt utom hypotesen till fast vore samma typ av ändring som steg 11 (#522) gjorde för Idé-fasen.

**Genomfört 2026-12-17** (Niklas: "Ja, flytta"): pilotplanen, MVP-alternativen och testmanuset går på fast. Hypotesen, fyllningens MVP-del (som skriver hypotesen), uppgiftskorten och testsammanfattningen ligger kvar på standard.
