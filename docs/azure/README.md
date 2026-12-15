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

## När krediten förnyas

Bidraget söks om varje år. Uppdatera `AZURE_AI_CREDIT_STARTS`, `_ENDS` och `_USD` och budgetens slutdatum. Gör det bara när den nya krediten syns under Azure-krediter. Annars stängs Azure av på slutdatumet, som det ska.
