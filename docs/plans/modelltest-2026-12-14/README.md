# Modelltest för de senare faserna (2026-12-14, #721)

Steg 11 (#522) mätte sju uppgifter i Idé-fasen. Det här testet gör samma sak för fasfyllningarnas 21 verktygsuppgifter i Uppstart, Lansering, Etablera, Skala och Impact. Alla gick i dag på standard (Sonnet 5.5).

## Hur

- `frontend/scripts/model-test-phases.mjs` kör varje uppgift på Haiku 5.5, Sonnet 5.5 och Opus 5.5, tre gånger var, för de fem påhittade projekten i `scripts/model-test/projects.json`. Promptarna är appens egna. Underlaget är enklare än appens: samtalet plus Sonnets tidigare svar i kedjan. Alla modeller fick samma underlag för varje uppgift. Det blev 945 anrop för $23,50.
- `frontend/scripts/model-test-judge.mjs` lät Opus läsa varje projekts och uppgifts tre svar blint (A/B/C), mot uppgiftens regler och underlaget. Det kostade $5,61.
- Siffrorna finns i `summary.md` (kostnad, tid och formkontroller) och `judged.md` (bedömningen).

## Vad testet visade

- **Haiku räcker inte i de senare faserna.** Haiku fick lägst betyg i nästan varje uppgift och var oftast sämst. Svaren var mer allmänna, följde reglerna sämre och hittade oftare på detaljer. Ibland saknades ett obligatoriskt fält: i "Planen framåt" saknades `running_cost` i alla 15 svar. Det är tvärtom mot Idé-fasen, där Haiku klarade sig bra. **Förslag: låt de senare faserna ligga kvar på standard.**
- **Opus var oftast bäst**, särskilt i Uppstart (MVP, MVP-alternativ, testmanus), Etablera och Impactsammanfattningen. I Impactsammanfattningen hade Sonnet två oanvändbara svar av fem. Opus kostar ungefär dubbelt så mycket som Sonnet per anrop. En reservation: Opus bedömde också, och en modell kan gynna sina egna svar. Läs svaren i `impact.summary` och i Uppstart själv innan en uppgift flyttas till advanced. Advanced är avstängt (`AI_ADVANCED_ENABLED`, `ADVANCED_TASKS` tom), så att flytta en uppgift är ett beslut för Niklas.
- **Organisationens gräns för samtidiga anrop är låg.** 81 av 945 anrop fick 429 ("concurrent requests across all models"). De lokala jobben för omvärldsbevakning som kördes samtidigt fick samma fel, och fem av sju gav upp efter klientens två försök. Produktionen använder samma organisation, så ett tungt test eller många samtidiga fyllningar kan ge riktiga användare 429. Kör tester med låg samtidighet. Gränsen höjs när organisationen når en högre användningsnivå hos Anthropic.

## Annat som gjordes samma dag

- **Lokalt mot riktiga Claude via admin-API:t:** omvärldsbevakning och grindsammanfattning för sju lokala Idé-projekt. Det projekt som saknar krediter och det som står på MANUAL nekades som de ska. De andra fem fick en grindsammanfattning och 7–8 fynd i omvärldsbevakningen, när de kördes en i taget. Kostnad $0,75.
- **Utkast till engelska översättningar** av de 36 publicerade projekten och utmaningen, med appens egen översättningsprompt ($0,20). De ligger hos Niklas lokalt (`docs/utkast/`) och är inte inlagda. Det finns ingen väg att lägga in dem i produktionen utan att en ledare gör det på projektets redigeringssida.
