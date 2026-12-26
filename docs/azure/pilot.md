# Använd Azure där det frigör Claude-krediter

Förslag den 26 december 2026. Inget har aktiverats. Mät hur många Claude-dollar som frigörs per månad för svar som projektledarna faktiskt kan använda.

## Mät före flytt

På `/site-admin/ai-credits` syns kostnader per uppgift. För att skilja webbsökningar och batch från vanliga anrop kan den som har läsbehörighet använda frågan nedan. Den summerar de senaste 30 dagarna utan att hämta personuppgifter eller projekttexter. För en exakt jämförelse med Claude-taket, välj i stället samma start- och slutdatum som kreditperioden.

```sql
SELECT task, model, "viaBatch", ("webSearches" > 0) AS web,
       count(*) AS calls, round(sum("costMicroUsd") / 1000000.0, 4) AS usd
FROM "AiCall"
WHERE provider = 'anthropic' AND outcome = 'OK'
  AND "createdAt" >= (now() AT TIME ZONE 'UTC') - interval '30 days'
GROUP BY task, model, "viaBatch", ("webSearches" > 0)
ORDER BY sum("costMicroUsd") DESC;
```

Räkna bara den del av en uppgift som verkligen går att flytta. Exempelvis frigör 80 procent flyttade anrop av liknande storlek från en uppgift som kostar 20 USD cirka 16 USD. Mät hur ofta Claude tar över vid fel. Följ också projektens egna krediter eftersom de debiteras även för Azure.

| Prioritet | Underlag från GoodTribes | Beslut |
|---|---|---|
| Omvärldsbevakning | [Tre testprojekt](../plans/modelltest-2026-12-14/omvarldsbevakning/basic-3-16000.md) kostade i snitt 0,152 USD per bevakning. 100 sådana kostar 15,20 USD. | Om detta dominerar i drift, återanvänd aktuella källor inom samma projekt vid oförändrat underlag. Pröva separat om Azure kan sortera källutdrag med bibehållna källhänvisningar. Dagens sökverktyg kräver Claude. |
| Intervjuguiden på begäran | [25 testprojekt](../plans/modelltest-2026-12-14/25-projekt/ide-kostnad.md) gav 0,0213 USD per Sonnet-guide i idékedjan. | Testa `idea.interview-guide` separat. Den har eget anrop när någon ber om frågor. En flytt av den påverkar inte guiden som ingår i `idea.fill`. Flytta inte hela kedjan på detta underlag. |
| Globala mål, projektuppdatering, mötesförslag | [Test 3 och 4](README.md) gav lovande resultat på delar av arbetet. Haiku kostade i snitt 0,26–0,27 USD per 1 000 anrop över åtta uppgifter. | Börja med `idea.sdg-suggestion`. Prova sedan `project-update.draft` och `meeting.suggest` om fakta och citat håller. |
| Översättning och sökning | `project.translation` använder standardmodellen. [Produktplanen](../PRD.md) tar upp sökning efter betydelse. | Testa översättning om volymen motiverar det. För bättre sökning kan Azure skapa sökvektorer av publicerade projekt vid ändring. Det tillför funktionalitet men ger ingen direkt Claude-besparing idag. |

## Kör ett avgränsat modelltest

Från `frontend/`. Kommandot räknar på 20 anrop till en enda modell och gör inga nätverksanrop. Priset och namnet är exempel från test 3. Kontrollera tillgänglighet, fakturering, region och dagens priser innan en betald körning.

```sh
DRY_RUN=1 SUITE=simple SIMPLE_TASKS=sdg,update,meeting,interviewGuide \
MODELS=azure:DeepSeek-V4-Flash@0.19/0.51 MAX_USD=1 CONCURRENCY=1 \
node scripts/model-test.mjs /tmp/goodtribes-azure-pilot
```

För en godkänd testkörning med en aktiv driftsättning används dess namn, priser, slutpunkt och nyckel enligt [Azure-guiden](README.md). Utelämna då `DRY_RUN=1`. Verktyget går utanför sajtens kostnadsspärrar och logg. `MAX_USD` hindrar nya anrop när redovisad kostnad når gränsen. Ett påbörjat anrop kan gå över den. Stäm av mot Azure efteråt. Med enbart `azure:` i modellistan gör testet inga Claude-anrop.

- Granska `blinded.md` mot underlaget före `key.json`. För en blind jämförelse behövs flera modeller. Jämför först medan svaren är anonyma. `summary.md` visar formfel, svarstid och kostnad.
- Förkasta påhittade beslut, citat och resultat. Se särskilt upp med skillnaden mellan att ha sökt ett tillstånd och att ha fått det. Läs intervjufrågorna själv. De ska vara öppna och handla om faktiska erfarenheter. Sifferkontrollen kan inte avgöra det.
- Fem påhittade projekt räcker för att sålla. Innan en flytt föreslår vi ytterligare 20 varierade fall per uppgift med minst 18 användbara svar, inga påhittade fakta och minst samma användbarhet som dagens modell. Ta med projekt med listade antaganden, som saknas i det lilla guidetestet.
- Det gamla testet för Drömguidens borttagna följdfråga har utgått. `SUITE=simple` utan urval kör sju uppgifter. Intervjuguiden väljs uttryckligen. Jämför uppgift för uppgift med tidigare tester.

## Innan användartrafik

1. Kontrollera bidraget i rätt faktureringsprofil, modellens debitering och godkänd region. [Microsofts villkor för ideella organisationer](https://www.microsoft.com/en-us/nonprofits/faq) och [informationen om partnermodeller](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/models-from-partners) är utgångspunkten. Räkna inte Claude via Marketplace som täckt. Använd bara påhittat material vid globala testkörningar.
2. Behåll nuvarande marginaler. Med standardvärden pausar appen vid 142,50 USD per kalendermånad eller 1 800 USD totalt. Andra Azure-tjänster och tester måste också rymmas inom bidraget. [Azure-kvoter](https://learn.microsoft.com/azure/foundry/openai/how-to/quota) styr genomströmning. Se dem inte som en garanti mot kortdebitering. Kontrollera budgetlarm, automatisk avstängning och kostnadsvakten före start.
3. För öppna modeller måste appen först stödja det anropsformat som testverktyget använder. Kontrollera i loggen att en lyckad begäran hamnar på Azure. Mät även uteblivna eller felaktiga svar. Ett tekniskt lyckat anrop kan ge oanvändbart innehåll.
4. I dag pausar `isAiTemporarilyUnavailable` i `anthropic.ts` alla vanliga anrop innan `azureRouteFor` i `aiMode.ts` väljs. Med standardinställningarna sker det vid 133 av 140 USD. För fortsatt drift efter Claude-stopp krävs att godkända Azure-uppgifter kan köras med egna spärrar och att de då aldrig faller tillbaka på Claude. Behåll projektens behörigheter, egna budgetar, AI-lägen och säkerhetsregler.
