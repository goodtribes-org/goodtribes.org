# Azure som extra AI-leverantör (#732)

Microsoft for Nonprofits gav GoodTribes 2 000 USD i Azure-kredit, giltig 2026-12-15 till 2027-12-15. Krediten ligger på faktureringsprofilen i katalogen *Stiftelsen GoodTribes* (goodtribes2.onmicrosoft.com), under Kostnadshantering → Betalningsmetoder → Azure-krediter.

Krediten betalar modeller som Microsoft själv fakturerar, alltså GPT, Mistral, Llama och Phi. I modellkatalogen syns de med Microsoft som utgivare eller märkta "Direct from Azure". **Krediten betalar inte Claude** och inte heller något annat från Marketplace.

## Varför det finns tre spärrar

Faktureringskontot har Niklas privata kort, och stiftelsen har inget eget. Azure har ingen utgiftsgräns för den här kontotypen. Därför dras allt som krediten inte täcker från hans kort.

Niklas, 2026-12-15: inget får dras från kortet. Därför används Azure aldrig förrän han har sagt till, och då bara bakom tre lager av spärrar:

| Lager | Var | Vad det gör |
|---|---|---|
| 1 | Koden: `lib/aiAzureRules.ts` | Har ett månadstak (standard 150 USD) och ett tak för hela kreditperioden (90 % av 2 000 USD). Båda räknas från `AiCall`. Azure används aldrig före 2026-12-15 eller efter 2027-12-15. |
| 2 | Azure: driftsättningens TPM-kvot | Kvoten måste anges i `AZURE_AI_TPM`. Koden vägrar använda Azure om fullt utnyttjande av kvoten varje minut i en hel månad skulle gå över månadstaket. Azure självt släpper aldrig igenom mer än kvoten, så taket håller även om koden har ett fel. |
| 3 | Azure: `setup-budget.sh` | Sätter en månadsbudget på prenumerationen och skickar e-post vid 50 % och vid prognos 100 %. Vid 100 % tar en runbook bort modellens driftsättning. Kostnadsdatan i Azure kommer med upp till ett dygns fördröjning, så det här är det sista skyddet, inte det första. |

Redan gjort 2026-12-15 på faktureringsprofilen (Inställningar → Principer): **reservationer Nej, besparingsplaner Nej, Marketplace bara kostnadsfritt.** Krediten täcker aldrig något av det, så det skulle alltid ha gått direkt på kortet.

## Vad appen gör

- Bara uppgifter som är listade i `AZURE_AI_TASKS` går till Azure. Allt annat går till Claude som förut.
- Webbsökning, bilder, strömning och batch-kön går alltid till Claude. Det gör också varje anrop när Azure svarar med fel, når sin kvot (429) eller när ett tak är nått. Användaren ser aldrig något Azure-fel.
- Varje anrop loggas i `AiCall` med `provider = "azure"` och `model = "azure:<driftsättning>"`. Projektens krediter debiteras som vanligt.
- Azure räknas inte in i Claude-taket på 140 USD i månaden.
- Regeln om promptinjektion (#291) och regeln om syfte (steg 7) gäller även för Azure.

## Slå på det, i den här ordningen

Gör det först när Niklas har sagt till.

1. **Skapa resursen.** Skapa en Azure OpenAI- eller AI Foundry-resurs i Sweden Central, i prenumerationen *Azure subscription 1*. Driftsätt en modell som Microsoft fakturerar, till exempel en liten GPT-modell. Välj typen *Data Zone Standard (EU)* så att datan stannar i EU.
2. **Sätt TPM-kvoten.** Sätt driftsättningens tokens per minut till högst vad månadstaket tillåter: `maxSafeTpm` i `lib/aiAzureRules.ts`, alltså månadstak ÷ (44 640 minuter × det dyraste priset per token). Med 150 USD och 1,60 USD per miljon tokens blir det ungefär 2 100 TPM. Blir det trångt svarar Azure 429, och då svarar Claude i stället.
3. **Kör `setup-budget.sh`** med kontoägarens `az login`.
4. **Testa kvaliteten.** Kör `frontend/scripts/model-test.mjs` med blind läsning, bara på påhittade projekt, innan några uppgifter flyttas. Börja med `fast`-uppgifterna och agenternas bakgrundsjobb, inte med grindarna eller canvasen.
5. **Lägg in hemligheterna** i `goodtribes-secret` (det gör Mattias) och starta om frontend:

   ```
   AZURE_AI_ENDPOINT=https://<resurs>.openai.azure.com/openai/v1
   AZURE_AI_API_KEY=<nyckel>
   AZURE_AI_DEPLOYMENT=<driftsättningens namn>
   AZURE_AI_PRICE_INPUT_USD=<$ per miljon tokens in, från Azures prislista>
   AZURE_AI_PRICE_OUTPUT_USD=<$ per miljon tokens ut>
   AZURE_AI_TPM=<kvoten från steg 2>
   AZURE_AI_TASKS=idea.critique,kanban.task-estimate
   # Valfria, med standardvärden:
   AZURE_AI_MONTHLY_BUDGET_USD=150
   AZURE_AI_CREDIT_USD=2000
   AZURE_AI_CREDIT_STARTS=2026-12-15
   AZURE_AI_CREDIT_ENDS=2027-12-15
   ```

   Saknas något, eller är något fel, loggas `ai azure: not used, settings incomplete` och allt går till Claude.

## Vad som finns och vad som testats (2026-12-16)

**Läget i Azure:** Foundry-resursen `goodtribes-ai-se` (resursgrupp `gt-ai`, Sweden Central, projekt `gt-ai-proj`) finns, utan driftsättningar. Slutpunkten är `https://goodtribes-ai-se.services.ai.azure.com/openai/v1`.

**Kvot:**
- GPT-modellerna (gpt-6-luna, gpt-6.1-terra med flera) har kvoten 0 i alla omfång.
- Foundry vägrar kvotbegäran: "Prenumerationer på kostnadsfri nivå kan inte skicka kvotbegäranden".
- I portalen räknas ett supportärende om Azure OpenAI som teknisk support, och sådan kräver ett betalt supportavtal.
- **Ett kvotärende är gratis:** Support och felsökning → "Service and subscription limits (quotas)" → prenumerationen → Problem type "Cognitive Services" → Skapa en supportbegäran. Beskrivningen får inte innehålla tecknet `>`.
- Ärende **2612170050000244** skickades så 2026-12-17: gpt-6-luna 100 000 TPM och gpt-6.1-terra 50 000 TPM, Data Zone Standard (EU), Sweden Central. Svaret går till Niklas.
- Modeller från andra leverantörer har kvot: Mistral, Grok, DeepSeek och Kimi.

**Det som inte gick:**
- Llama 4 Maverick drogs tillbaka 2026-12-02.
- Phi-4 och gpt-oss kan inte driftsättas med betalning per anrop i projektet.
- Inloggning med kod (`az login --use-device-code`) spärras i katalogen, och Cloud Shell gav 504. Gör Azure-arbete i portalen.

**Öppna modeller kräver ett äldre format på anropet.** Mistral, Grok och liknande vill ha `max_tokens` i stället för `max_completion_tokens`, och `tool_choice` som strängen `"required"`. Annars svarar de 422. Testskriptet gör det i `forDeployment` (`scripts/model-test/providers.mjs`). Appens `lib/aiAzureFormat.ts` gör det inte än: det behövs innan en sådan modell kan användas i produktionen.

**Test 1, Idé-uppgifterna** (`node scripts/model-test.mjs`, 5 påhittade projekt, blind läsning):
- **Modellen:** Mistral Large 3 i EU-datazonen, 0,55 / 1,65 USD per miljon tokens.
- **Resultat:** den kom sist i ungefär 25 av 35 grupper.
- **Fel den gjorde:**
  - hittade på namn i Kritikern;
  - lämnade taggarna tomma;
  - skrev markdown inne i JSON;
  - listade i varje grind-brief alla obekräftade antaganden som fallna;
  - blev dyrare än Haiku, eftersom den skriver mer.
- **Slutsats:** duger inte, varken som huvudmodell eller som reserv för Kritikern och grindarna.

**Test 2, enkla uppgifter** (#742, `SUITE=simple`): sammanfattning av diskussion, förslag från möte, projektuppdatering, tidsuppskattning och Drömguidens följdfråga.
- **Modellen:** Grok 4.1 Fast utan resonerande läge, Global (det fanns ingen EU-zon i Sweden Central), 0,20 / 0,50 USD.
- **Resultat:** den kom sist i nästan alla grupper.
- **Fel den gjorde:**
  - sammanfattningar som bara var citat, ibland fler än 6 punkter, med citat från flera inlägg ihopslagna;
  - uppdateringar på svengelska ("joinat") och i tredje person;
  - en tidsuppskattning på 14 timmar för att byta 14 slangar.
- **Microsofts egen granskning:** modellkortet säger att modellen är mindre säker än andra modeller som säljs direkt av Azure.
- **Kostnaden:** Haiku kostade lika lite på samma uppgifter, 0,006 USD mot 0,005 USD för 25 anrop.

**Slutsats:**
- Att flytta fast-uppgifterna sparar nästan inga pengar, eftersom Haiku redan är billig.
- Claude-krediten går till Sonnet-uppgifterna, som kostar ungefär 20 gånger mer per anrop.
- Azure lönar sig därför först med en modell som klarar Sonnet-uppgifterna. GPT-6.1 Terra kostar ungefär hälften av Sonnet, men kräver kvot från Microsoft.
- Ingen uppgift har flyttats till Azure.

## När krediten förnyas

Bidraget söks om varje år. Uppdatera `AZURE_AI_CREDIT_STARTS`, `_ENDS` och `_USD` och budgetens slutdatum. Gör det bara när den nya krediten syns under Azure-krediter. Annars stängs Azure av på slutdatumet, som det ska.

## Kostnadsvakten (#734)

Vår logg (`AiCall`) räknar kostnaden själv från listpriser. Kostnadsvakten frågar en gång om dygnet leverantörerna vad de verkligen tagit betalt och jämför. En skillnad mot loggen är just det som skulle kunna dras från kortet hos Azure. Vakten körs som Analytikern, gör inga AI-anrop och kostar alltså inga krediter.

- **Vad den gör:** hämtar månadens dagar fram till i går (minst sju dagar bakåt) från Anthropic och Azure, jämför per dag med `AiCall` per `provider`, och räknar ut en prognos för månadens slut. Prognosen bygger på vår logg och räknas upp om leverantören tagit mer än loggen visar. Den jämförs med Claude-taket (`AI_SITE_MONTHLY_BUDGET_USD`) och med Azures månadstak (`AZURE_AI_MONTHLY_BUDGET_USD`). Reglerna finns i `lib/costWatchRules.ts` och körningen i `lib/aiCostWatch.ts`.
- **När den larmar:** när prognosen går över taket, när leverantörens siffra skiljer sig mer än 15 % från vår (dagar under 0,50 USD jämförs inte), när leverantören visar kostnad som vi inte har loggat, eller när hämtningen misslyckas. Då får site-admins en notis, en gång per larm.
- **Vad den gör vid fara (#736):** hos Azure slår den själv på flaggan `ai-azure-stop`, så att alla anrop går till Claude utan omstart och utan Mattias. Hos Claude slår den på bromsen `ai-background-stop`: bakgrundsjobben och agenterna stannar, det människor själva trycker på fungerar. Den slår bara på, aldrig av. En site-admin slår av under `/site-admin/feature-flags` när kostnaden är förstådd. Kostnad i Azure som inte kommer från våra anrop (till exempel runbooken) stoppas inte av flaggan; då återstår `stop-deployment.ps1`.
- **Var det syns:** under "Kostnadsvakten" i avsnittet Förbrukning på `/site-admin/ai-credits`, med knappen "Kör vakten nu".
- **När:** CronJobben `ai-cost-watch` i `chart/values.yaml`, klockan 07:15 svensk tid. Den är avstängd (`enabled: false`) tills Niklas säger till.

Kostnadsdatan hos Azure kommer med upp till ett dygns fördröjning, och Anthropic visar en dag först när den är slut. Vakten är alltså ett efterhandsskydd, och tak och TPM-kvot är fortfarande det första skyddet.

### Hemligheter som behövs

Alla är valfria. Saknas de visar vakten "inte uppsatt" för den leverantören och kraschar aldrig.

| Variabel | Vad | Vem |
|---|---|---|
| `ANTHROPIC_ADMIN_API_KEY` | En admin-nyckel (`sk-ant-admin…`) från Anthropic Console → Settings → Admin keys. Den används bara för att läsa kostnadsrapporten (`/v1/organizations/cost_report`), men en admin-nyckel kan mer än så, så den ska bara ligga i `goodtribes-secret`. | Niklas skapar, Mattias lägger in |
| `AZURE_COST_TENANT_ID` | Katalogens id (Stiftelsen GoodTribes). | Niklas |
| `AZURE_COST_CLIENT_ID`, `AZURE_COST_CLIENT_SECRET` | En tjänstehuvudman (appregistrering) med en klienthemlighet. Den ska bara ha rollen **Cost Management Reader** på prenumerationen och inget annat. | Niklas skapar, Mattias lägger in |
| `AZURE_COST_SUBSCRIPTION_ID` | Prenumerationen *Azure subscription 1*. | Niklas |
| `AZURE_COST_USD_RATE` | Bara om Azure fakturerar i en annan valuta än USD: hur många USD en enhet är. Utan den jämförs inte beloppen, men kostnad på en dag utan loggade anrop larmar ändå. | valfri |
| `AZURE_COST_API_VERSION` | Cost Managements API-version, standard `2025-03-01`. | valfri |

Tjänstehuvudmannen kan skapas med kontoägarens `az login`:

```
az ad sp create-for-rbac --name goodtribes-cost-watch \
  --role "Cost Management Reader" \
  --scopes /subscriptions/<prenumerationens id>
```

Svaret innehåller `appId` (= `AZURE_COST_CLIENT_ID`), `password` (= `AZURE_COST_CLIENT_SECRET`) och `tenant` (= `AZURE_COST_TENANT_ID`). Lösenordet visas bara en gång.

Vakten frågar om hela prenumerationens kostnad, inte bara AI-resursens, eftersom allt som krediten inte täcker hamnar på kortet. Kostnad för annat i prenumerationen, till exempel runbooken från `setup-budget.sh`, syns därför som kostnad vi inte loggat. Det är meningen. Om sådan kostnad blir vanlig och stör kan frågan begränsas till AI-resursens resursgrupp.

**Ej verifierat än:** om Azures `Usage`-kostnad visar det krediten betalat som kostnad (före krediten) eller som noll. Det syns först när det finns verklig förbrukning. Visar den noll fångar vakten bara det krediten inte täcker, och det är det som når kortet.
