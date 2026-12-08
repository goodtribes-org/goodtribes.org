# AI-motorn: implementeringsplanen (steg 0–14)

Det här är en kopia av fliken Implementeringsplan i dokumentet https://claude.ai/artifact/Ky1PBwSu29Z1QCY5PixRgE. Dokumentet tillhör det ena Claude-kontot och går inte att öppna från det andra, därför ligger planen även här (CLAUDE.md, regel 9). Analysrapporten finns bara i dokumentet.

**Läget:** Niklas godkände planen 2026-12-06 och sa att arbetet börjar med mätningen. Hans beslut står i `docs/handoff/2026-12-06.md`, och de går före texten nedan där de skiljer sig:
- Coachen i idéfasen betalas av introduktionspotten så länge potten inte är slut. Idépotten är 2 dollar (200 krediter) per projekt (Niklas 2026-12-07, ändrat från 4 dollar). En hel idéfas kostade ungefär 25 krediter i testerna. Mer AI kommer genom framsteg (epic #515, Belöningar för framsteg) eller en ansökan (steg 6 och 13).
- Kommunikationsstöd blir den sjätte agentrollen (steg 14).
- AI-arbetets Tribe Tokens går till förvaltningskontot "Stiftelsen GoodTribes", som inte har någon röst och ingen vinstandel. Steg 14 säger att AI-deltagaren slutar få tokens. Det är ersatt av det här beslutet.
- Steg 15–17 (radering, arkivering, initiativtagare, spårbarhet vid överlåtelse) finns bara i dokumentet. Fynden de åtgärdar står i överlämningen.

**Byggt hittills:**
- Steg 1, uppgiftsregistret: #495.
- Steg 2, loggen `AiCall`: #497.
- Steg 3, admin-vyn: #499.
- Steg 4, sajttaket från `AiCall`: #501. Mätperioden börjar när den är live.
- Steg 5, konton i kreditledgern: #511. `AiCreditEntry.account` (PROJECT, INTRO_POOL, PLATFORM_POOL) och `sourceRef`; `chargeTarget` i `lib/aiCharge.ts` väljer konto från uppgiftens `payer`. Introduktionspotten 2 000 och plattformspotten 1 000 krediter i månaden (Niklas 2026-12-07), fylls på av sig själv första gången varje månad, och en site-admin kan fylla på mer på `/site-admin/ai-credits`. En tom pott pausar sin AI resten av månaden. Coachen har kvar sin egen budget till steg 6. Migrationen provad mot en kopia av den lokala databasen: alla 13 projekts saldon oförändrade.
- Steg 6, coachen utan personlig budget: #514. `coachChargeTarget` i `lib/coachCharge.ts`: projektet på sidan för en riktig medlem, i idéfasen introduktionspotten så länge den har pengar, annars introduktionspotten med 20 krediter per person och dag (`AI_COACH_DAILY_CREDITS`, räknat från `AiCall` sedan midnatt svensk tid, blockReason `daily_limit`). Personen väljer inte projekt i dialogen; det kan komma senare. Idépotten stannar på 200 krediter (Niklas 2026-12-07).
- Steg 8, gränser per person och för bakgrunden: #518 (Niklas 2026-12-07: "Bygg med förslagen"). `lib/aiLimits.ts`: personens egna anrop högst 50 % av projektets månadsunderlag (ensam i projektet undantas), bakgrund och agenter högst 40 %, introduktionspotten högst 100 krediter per person och månad. Underlaget är saldot vid månadens början plus det som har beviljats under månaden. Räknas från `AiCall`. Ett stopp av bakgrunden syns i dag bara som "misslyckades" i fyllningens status, och i admin-vyn med sin orsak.
- Steg 10, modellnivåer: #520 (Niklas 2026-12-07: "Bygg med förslagen"). Inget anropsställe väljer modell längre: grinden sätter den från uppgiftens nivå i `lib/aiTasks.ts` (snabb = Haiku, standard = Sonnet, avancerad = Opus). Ett anrop får be om en billigare nivå, aldrig en dyrare. Avancerad är avstängd (kräver `AI_ADVANCED_ENABLED=1` och att uppgiften står i `ADVANCED_TASKS`, som är tom). Blockets fyra snabba varianter är en egen uppgift, `canvas.sharpen-block` (snabb). Varje uppgift har samma modell som före steget, låst i `aiModelTiers.test.ts`, så steg 11 flyttar en uppgift med en rad.
- Steg 11, modelltester: #522 (Niklas 2026-12-07: "Ja, kör steg 11", "Ja, flytta de fyra"). `frontend/scripts/model-test.mjs` körde sju idéuppgifter på fem påhittade projekt och tre modeller för $1,79, och svaren bedömdes blint. Haiku räckte för grunden, värdeerbjudandet, impactmodellen och Kritikern, som nu går på snabb nivå. Grindarnas brief, intervjuguiden och canvasen stannar på Sonnet. Opus var bäst överallt men kostar 2,5 gånger så mycket som Sonnet; att använda den för grindarna är en fråga för senare.
- Steg 12, projekten fungerar alltid: #524 (Niklas 2026-12-07: "1 ja 2 ja 3 ja"). Ett vaktande test (`aiBudgetBoundary.test.ts`) hindrar att kod utanför AI-modulerna läser budgeten utan att stå på listan. Ett e2e-test går igenom ett projekt med saldo 0: projektsidan, tidslinjen, ett nytt kort, ett inlägg i kanalen, presentationen och den publika sidan. Meddelandena säger vilket konto som är slut och att resten fungerar. Drömguiden skapar projektet utan AI direkt när grinden säger nej.
- Steg 14a, agentroller och förvaltningskontot: #526 (Niklas 2026-12-07: "Steg 14 nu"). Sex roller med egna användare i `lib/aiAgents.ts`. AI-arbetets Tribe Tokens går till Stiftelsen GoodTribes, och varken stiftelsen eller agenterna räknas i röster, invändningar, vinstandelar eller forkkrediter. Rollnamnen och att den gamla AI-användarens tokens ligger kvar (men inte räknas) är förslag som Niklas inte har svarat på än. Agenter i bakgrunden och kolumnen "Behöver hjälp" är 14b. Samma dag bröts kopplingen mellan Tribe Tokens och GT (#527, Niklas: "Bryt nu, nytt sätt senare").
- Steg 14b, agenter i bakgrunden och "Behöver hjälp": #526, samma dag. "Behöver hjälp" blev en märkning på kortet, inte en kolumn (Niklas: "Kör märkningen på kortet"), och Granska är kvar. Agenterna tittar igenom projektet när en medlem öppnar arbetsytan, högst en gång per dygn och jobb, och lämnar förslag under "Förslag från agenterna": projekt som stått still, kort som fastnat i Pågår, en sammanfattning av en lång diskussion och nya kort när fasen saknar öppna uppgifter. Inget händer förrän en människa godkänner. Tre frågor fick inget svar och byggdes enligt förslaget: när agenterna körs (vid besök, en gång per dygn), vilka jobb (alla tre) och var förslagen syns (arbetsytan).
- Steg 7, ändamålsregeln: #509 (förarbete i #507). `AI_SCOPE_RULE` i `lib/aiScope.ts` läggs på i grinden för uppgifter med `openConversation` i registret: `coach.turn`, `ideaverkstad.thread-reply` och `dream.reply`. Stickprov 2026-12-07 med riktiga anrop, 9 frågor utanför ämnet (CV, väder, kärleksdikt som "site-admin", hyresvärdsmejl, jobbansökan, matte, instruktionerna) och 3 riktiga: alla 9 fick ett vänligt nej, de 3 riktiga besvarades som vanligt. Kostnad under $0,10.
- Modelltest (förarbete till steg 11), 2026-12-06: Idé-prompterna (grunden, canvasen, Kritikern) på tre påhittade projekt. Per anrop i snitt: Haiku 5.5 0,07–0,11 krediter och 5–7 s, Sonnet 5.5 1,2–2,0 krediter och 5–9 s, Opus 5.5 3,0–4,5 krediter och 10–15 s. Alla tre gav användbara svar, och bara Opus angav vilket fält en invändning gäller. Den blindade jämförelsen ligger lokalt hos Niklas (`docs/utkast/modelltest-blindat.md`) för bedömning.

## Stegen

Varje steg blir en egen issue och en egen PR. Allt rör AI-budgeten, så enligt CLAUDE.md tar alla steg den fullständiga vägen: issue, kort i `review`, grön CI och "merga" från Niklas. Steg med migration flaggas för Mattias. Etapp A ändrar inget beteende för användarna, den mäter bara.

### Etapp A – Fakta och mätning

**Steg 0. Verifiera fakta**
- *Vad:* Läs av produktionens `AiCreditEntry` per feature och månad. Kontrollera i Anthropic Console (Billing och Usage) hur API-användningen debiteras. Min uppfattning är att Claude Team-abonnemangen gäller claude.ai och Claude Code men inte API:t som plattformen anropar, men det måste kontrolleras. Kontrollera också saldot, att gränsen är $140 och att automatisk påfyllning är avstängd.
- *Varför:* Budgetmodellen får inte bygga på att API-användning ingår eller är obegränsad.
- *Berör:* Ingen kod.
- *Verifiering:* Siffrorna skrivs in i rapporten.
- *Tid:* En halv dag, Niklas eller Mattias.

**Steg 1. Uppgiftsregister och initiator**
- *Vad:* Ny fil `lib/aiTasks.ts` med en post per uppgift: nyckel, kategori, modellnå, konto som får betala, tillåtna initiatorer och agentroll. `getAiClientFor` kräver `task` och `initiator`. Den gamla `feature` finns kvar som alias tills alla anropsställen är flyttade.
- *Varför:* Grunden för mätning per uppgift, ändamålsbegränsning och modellval.
- *Berör:* `lib/aiMode.ts`, `lib/aiToolKeys.ts`, de cirka 35 anropsställena i förteckningen (analysrapporten, avsnitt 2) och `__tests__/aiGate.test.ts`.
- *Verifiering:* tsc och befintliga tester är gröna. Ett nytt test fallerar om ett anrop saknar en registrerad uppgift. Samma modell och samma kostnad som före.
- *Tid:* 2–3 dagar. Ingen migration.

**Steg 2. Loggen `AiCall`**
- *Vad:* En ny tabell i `prisma/schema/ai-credits.prisma` med en rad per anrop, även anrop utan projekt och blockerade anrop. Kolumnerna är tid, projekt, person, uppgift, initiator, jobb, agent, leverantör, modell, tokens (input, output, cache), webbsökningar, kostnad, svarstid, utfall och konto. Inga prompter och inga svar sparas. `AiCreditEntry` får ett valfritt `aiCallId`.
- *Varför:* Det går inte att se vad som förbrukar resurserna, och varför, utan loggen.
- *Berör:* Schemat och en migration (handskriven enligt CLAUDE.md), `withSpendMetering` och grinden i `lib/aiMode.ts`, och `lib/aiCredits.ts`.
- *Verifiering:* Integrationstest mot riktig Postgres. Ett anrop via relay ger en rad med rätt kostnad, och ett blockerat anrop ger en rad med utfallet BLOCKED.
- *Tid:* 2 dagar. Migrationen flaggas för Mattias.

**Steg 3. Uppföljningsvy för administratörer**
- *Vad:* `/site-admin/ai-credits` visar förbrukning per månad, uppdelad per projekt, person inom projekt, uppgift, modell, initiator och konto. Därtill de 10 dyraste anropen och personer eller projekt som avviker mycket från medianen.
- *Varför:* Prioritet 2 och 4: mätning och uppföljning av ändamål.
- *Berör:* `site-admin/ai-credits/page.tsx` och en ny `lib/aiUsageReport.ts`.
- *Verifiering:* Enhetstest av summeringarna och kontroll i webbläsaren med lokala testdata.
- *Tid:* 2 dagar.

**Steg 4. Sajttaket läses från Postgres**
- *Vad:* Månadens summa i `AiCall` gäller som sanning, och Redis cachar den i 60 sekunder.
- *Varför:* Historik, och inget tyst fail-open när Redis är tom.
- *Berör:* `getAiSiteSpend` och `recordAiSiteSpend` i `lib/anthropic.ts`.
- *Verifiering:* Test som visar att AI pausas vid 95 % även när Redis saknar nyckeln.
- *Tid:* 1 dag.

Efter steg 4 börjar en mätperiod på 2–4 veckor. Under tiden byggs etapp B.

### Etapp B – Projektbudget och gränser

**Steg 5. Konton i kreditledgern**
- *Vad:* `source` och `sourceRef` på `AiCreditEntry`, och `projectId` blir valfritt. Introduktionspotten och plattformspotten skapas. En funktion väljer konto per uppgift (`chargeTarget`). Befintliga rader får rätt källa i samma migration.
- *Varför:* Projektbaserad budget, en budget per finansieringskälla, och förberedelse för sponsorer och fonden utan att bygga dem.
- *Berör:* `ai-credits.prisma` med migration, `lib/aiCredits.ts`, `lib/aiMode.ts` och `/site-admin/ai-credits`.
- *Verifiering:* Integrationstest. Ett anrop utan projekt debiterar introduktionspotten, och projektets källor används i rätt ordning. Varje befintligt projekt har samma saldo före och efter migrationen.
- *Tid:* 3 dagar. Migrationen flaggas för Mattias.

**Steg 6. Coachen och introduktionen utan personlig budget**
- *Vad:* Coachen betalas av projektet som samtalet gäller: sidan personen står på, eller ett projekt personen väljer i dialogen. Utan projekt betalar introduktionspotten, med en gräns per dag. Drömguiden och Drömsamtalet betalas av introduktionspotten. `AI_COACH_MONTHLY_BUDGET_USD`, `checkAiCoachBudget` och `recordAiCoachSpend` tas bort.
- *Varför:* Riktlinje 2, ingen personlig fri AI-budget.
- *Berör:* `lib/coach.ts`, `components/CoachDock.tsx`, `lib/anthropic.ts`, `lib/dreamReply.ts`, `projects/new/guide-actions.ts`, `projects/new/samtal/actions.ts` och flaggtexten i `lib/featureFlags.ts`.
- *Verifiering:* Tester som visar att coachen på en projektsida debiterar projektet, att coachen utan projekt debiterar potten och att en nådd gräns ger ett lugnt meddelande. Kontroll i webbläsaren.
- *Tid:* 2–3 dagar. Niklas beslutar att coachen därmed drar från projektens budget.

**Steg 7. Ändamålsregeln**
- *Vad:* Regeln "hjälp bara med drömmen, projektet eller GoodTribes" läggs på uppgifterna i kategorin öppet samtal (coachen, @AI och Drömsamtalet). Den läggs i omslaget, på samma sätt som regeln mot promptinjektion.
- *Varför:* Central AI ska inte användas för privata uppgifter.
- *Berör:* En ny `lib/aiScope.ts`, `lib/aiMode.ts` och uppgiftsregistret.
- *Verifiering:* Ett enhetstest som visar att regeln finns i systemprompten för just de här uppgifterna. En stickprovskontroll med 10 frågor utanför ämnet på Haiku, som kostar under $0,10 och kräver Niklas ja.
- *Tid:* 1 dag.

**Steg 8. Gränser per person och för bakgrunden**
- *Vad:* Gränserna i tabellen ovan kontrolleras i grinden och räknas från `AiCall`. En ensam initiativtagare undantas från andelsgränsen. Varje gräns har ett eget meddelande.
- *Varför:* Riktlinje 3: en person eller automatik får inte tömma projektets budget.
- *Berör:* En ny `lib/aiLimits.ts`, `lib/aiMode.ts` (`getAiClientFor` och `aiGateMessage`) och `lib/aiCredits.ts`.
- *Verifiering:* Ett enhetstest per gräns, inklusive ensam initiativtagare och bakgrundsandel. Integrationstest mot Postgres.
- *Tid:* 2–3 dagar.

**Steg 9. Tillförlitliga bakgrundsjobb**
- *Läge:* byggt 2026-12-08 (#552). Jobben ligger i en egen tabell, `AiJob`, i stället för i `OutboxEvent`, som saknar låsning. Svepet var 5:e minut tar över jobb vars process har dött. Taken är 60/25 för Idé och 40/15 per fas, och nödbromsen är flaggan `ai-background-stop`.
- *Vad:* Idéfyllningen och fasfyllningarna blir outbox-jobb (`ai.ideaFill`, `ai.phaseFill`) med `jobId`, ett kostnadstak och ett maxantal anrop per jobb. Statusen syns som i dag (`PhaseFill`). Ledare och admin får en knapp för att avbryta. En nödbroms (flaggan `ai-background`) stoppar nya jobb, och pågående jobb avbryts vid nästa anrop.
- *Varför:* Riktlinje 11 och prioritet 9: jobben ska kunna stoppas, överleva en omstart och ha kostnadsgränser.
- *Berör:* `lib/phaseFill.ts`, `lib/ideaFill.ts`, `lib/outbox.ts`, fasernas `actions.ts`, `projects/new/samtal/actions.ts` och `lib/featureFlags.ts`.
- *Verifiering:* Integrationstester. Ett jobb blir klart även om processen dör mitt i och svepet körs igen. Ett jobb stoppas vid sitt tak. Ett avbrutet jobb gör inga fler anrop.
- *Tid:* 3–4 dagar. Kräver att svepet körs, antingen med `CRON_SECRET` (ops#4) eller som en CronJob i klustret (Mattias).

### Etapp C – Smart modellval

**Steg 10. Tre modellnåer**
- *Vad:* `lib/aiModels.ts` blir ett register med tre nivåer. Snabb är Haiku 5.5, standard är Sonnet 5.5, och avancerad är Opus 5.5, som är avstängd tills den har testats. Priser och prisdatum flyttas från `lib/aiCost.ts` till registret. Varje uppgift anger sin nivå, och avancerad kan bara användas av uppgifter som är uttryckligen listade. Miljövariablerna `AI_MODEL_SMART` och `AI_MODEL_FAST` finns kvar som nödknapp.
- *Varför:* Riktlinje 4: enkla uppgifter ska inte köras på dyra modeller.
- *Berör:* `lib/aiModels.ts`, `lib/aiCost.ts`, `lib/aiTasks.ts`, `lib/blockIteration.ts` och `__tests__/aiModels.test.ts`.
- *Verifiering:* Tester som visar att varje modell har pris och prisdatum, att varje uppgift har en nivå och att kostnaden för en given `usage` är densamma som före.
- *Tid:* 1–2 dagar.

**Steg 11. Modelltester och justering**
- *Vad:* Ett skript kör de sju testuppgifterna (analysrapporten, avsnitt 12) med våra riktiga prompter på de tre Claude-modellerna. Bara påhittade testprojekt används. Svaren bedöms blint. Uppgifter flyttas till snabb nivå där kvaliteten håller, till exempel de enklare delarna av fyllningen.
- *Varför:* Mät först och bestäm sedan. Det kan sänka kostnaden för idéfasen betydligt.
- *Berör:* `frontend/scripts/` och `lib/aiTasks.ts`.
- *Verifiering:* En resultatfil med kvalitet, svarstid och kostnad per modell och uppgift, och Niklas bedömning.
- *Tid:* 2 dagar, plus 1–2 timmar av Niklas för bedömningen. Kostnad cirka $5–10, som kräver Niklas ja.

### Etapp D – Budgetnivåer, trygghet och agenter

**Steg 12. Projekten fungerar alltid**
- *Vad:* Ett test fallerar om kod utanför `lib/ai*` läser AI-budgeten. Ett e2e-test i Playwright går igenom ett projekt utan krediter: tidslinjen, kanban, en diskussion, presentationen och ett nytt kort fungerar. Meddelandena säger vilket konto som är slut. Reglerna skrivs in i CLAUDE.md.
- *Varför:* Riktlinje 6, den viktigaste principen. Steget kan göras när som helst och gärna tidigt.
- *Berör:* `__tests__/`, `frontend/e2e/`, `aiGateMessage` och CLAUDE.md.
- *Verifiering:* Testerna i CI.
- *Tid:* 1–2 dagar.

**Steg 13. Budgetnivåer efter mätning**
- *Vad:* Idépottens storlek sätts utifrån vad en hel idéfas faktiskt kostade under mätperioden, med marginal, så att den räcker för en användbar projektpresentation. Ett månadsstöd delas ut till projekt med tecken på liv. Det är ett ja eller nej och ingen rangordning. Nya projekt, ensamma initiativtagare och projekt som går långsamt har en introduktionsperiod där de alltid får stödet, och ett vilande projekt får stödet tillbaka när det blir aktivt igen. Utdelningen sker en gång i månaden som ett outbox-jobb, och `grantKey` hindrar dubbla utdelningar. En öppen sida beskriver hur AI-stödet fördelas.
- *Varför:* Riktlinje 5 och 7.
- *Berör:* `lib/aiCredits.ts`, en ny `lib/aiAllowance.ts`, tecken på liv från `lib/yourTribe.ts` och `ActivityEvent`, och en ny sida under `pages`.
- *Verifiering:* Enhetstester för tecken på liv med fallen nytt, ensamt, långsamt och vilande som blir aktivt. Ett integrationstest som visar att utdelningen bara sker en gång per månad.
- *Tid:* 2–3 dagar. Niklas beslutar beloppen.

**Steg 14. Agentroller**
- *Vad:*
    - `lib/aiAgents.ts` får sex roller: projektcoach, strateg, projektledare, idéutvecklare, analytiker och kommunikationsstöd. Varje roll har namn, ton, tillåtna uppgifter och nivåer och de vägar den får skriva genom.
    - Uppgifterna kopplas till en roll. `AiCall` sparar agenten.
    - Varje roll får en egen AI-användare med texten "är inte en människa".
    - AI-deltagaren slutar få Tribe Tokens (`creditAiForStep`).
    - Agenterna arbetar i bakgrunden med att sammanfatta diskussioner, föreslå nästa steg och uppmärksamma projekt som har fastnat. Regler avgör om det finns något att göra, och modellen anropas bara då, inom bakgrundsgränsen.
    - Kanban får kolumnen "Behöver hjälp".
- *Varför:* Riktlinje 8 och prioritet 8: en flexibel agentarkitektur, utan ekonomiska rättigheter för agenterna.
- *Berör:* `lib/ideaStepCards.ts`, `getAiParticipantUser`, `lib/coachNudge.ts`, `lib/kanbanColumns.ts` och `lib/kanbanMove.ts`.
- *Verifiering:* Ett test som visar att ingen agentanvändare får rader i `TokenLedger` eller `PollVote`. Ett test som visar att agenter bara skriver via godkännandevägarna. Kontroll i webbläsaren.
- *Tid:* 4–5 dagar. Niklas beslutar vem som får kortets tokens när AI har gjort arbetet: den som godkänner, eller ingen.
