# Modelltest med 25 projekt: Sonnet mot Opus (2026-12-14, #727)

Uppföljning av testet med fem projekt (`../README.md`, #721). Det testet visade att Haiku inte räcker efter Idé-fasen och att Opus ofta var bäst, men med fem projekt och Opus som enda bedömare var det en fingervisning. Det här testet kördes för att API-krediten gick ut kl. 21:04 samma kväll.

## Hur

- **25 påhittade projekt.** Det är de 5 gamla plus 20 nya som Opus skrev: `frontend/scripts/model-test/projects-25.json`, skapade med `generate-projects.mjs`. De är medvetet olika: glesbygd och förort, förening och aktiebolag, vaga och tydliga svar. Några har en svaghet som en bra rådgivare bör se.
- **Idé-kedjan** (`model-test.mjs`, 7 uppgifter) och **de senare faserna** (`model-test-phases.mjs`, 21 uppgifter) kördes på Sonnet 5.5 och Opus 5.5, en gång per projekt. Högst 3 projekt kördes samtidigt, och inga anrop fick 429.
- **Två blinda bedömare.**
  - Sonnet bedömde allt.
  - Opus bedömde Idé och Uppstart.
  - En bedömare kan gynna sin egen modell. Därför räknas bara det som båda bedömarna är överens om som säkert.

Kostnad: Idé 10,02 $, senare faser 45,67 $, Sonnet-bedömningarna cirka 15 $, Opus-bedömningarna 10,56 $. Totalt ungefär 82 $.

## Resultat

Siffrorna anger hur ofta modellens svar var bäst, Opus–Sonnet.

| Uppgift | Sonnet bedömer | Opus bedömer | Slutsats |
|---|---|---|---|
| Intervjuguiden (Idé) | 23–2 | 22–3 | **Opus.** 5 av Sonnets 25 svar bedömdes oanvändbara av Opus, 2 av Sonnet själv |
| Idé-grindens beslutsunderlag | 19–5 | 24–1 | **Opus** |
| Uppstart: hypotesen | 19–3 | 23–2 | **Opus** |
| Uppstart: MVP | 19–6 | 18–7 | **Opus** |
| Uppstart: MVP-alternativ | 18–6 | 21–4 | **Opus** |
| Uppstart: testmanus | 15–8 | 16–9 | **Opus** |
| Uppstart: pilotplan | 12–12 | 17–8 | troligen Opus |
| Kritikern | 12–13 | 23–2 | oklart: bara Opus-bedömaren ser en skillnad |
| Värdeerbjudandet | 11–13 | 21–4 | oklart |
| Impactmodellen | 6–17 | 19–6 | oklart: bedömarna gynnar var sin modell |
| Grunden | 11–13 | 17–8 | oklart |
| Social Lean Canvas | 3–20 | 11–14 | **Sonnet**, även enligt Opus-bedömaren |

Senare faser (bara Sonnet som bedömare): Opus vann arbetssätt, partnerskap, kärnan och mätetalen. Sonnet vann skalningsplanen klart (21–3). Resten var jämnt. Det räcker inte för något beslut om de faserna.

## Förslag (beslut för Niklas)

1. **Opus för intervjuguiden, Idé-grindens beslutsunderlag och Uppstart-fyllningens MVP och pilotplan.** Här är båda bedömarna överens. Det är just de delar som ska hjälpa användaren att pröva sin idé.
2. **Canvasen stannar på Sonnet.**
3. **Grunden, värdeerbjudandet, impactmodellen och Kritikern** går i dag på Haiku (steg 11). Det här testet jämförde Sonnet mot Opus och säger inget om Haiku. De stannar där de är.

**Kostnad per nytt projekt:** cirka +8–9 krediter med förslag 1, från ungefär 35 till ungefär 44 krediter (0,44 $). Det ryms i Idé-potten på 200 krediter.

**Så görs det:** advanced-nivån är avstängd i dag. Den kräver `AI_ADVANCED_ENABLED=1` i produktionens miljö (Mattias) och uppgifterna i `ADVANCED_TASKS` i `frontend/src/lib/aiModels.ts`, plus att tabellen i `__tests__/aiModelTiers.test.ts` uppdateras. Uppstart-fyllningens sektioner delar uppgiften `uppstart.draft`. Att bara MVP och pilotplanen får Opus kräver att sektionen ber om nivån, på samma sätt som Idé-fyllningens `tier: "fast"`.

## Filer

- `ide-kostnad.md`, `faser-kostnad.md`: kostnad, tid och formkontroller per modell och uppgift
- `ide-bedomning-sonnet.md`, `ide-bedomning-opus.md`, `faser-bedomning-sonnet.md`, `uppstart-bedomning-opus.md`: bedömningarna
