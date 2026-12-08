# AI-motorn: plan för steg 13 och 15–17 (förslag, 2026-12-08)

**Läget:** förslag som väntar på Niklas godkännande. Inget av detta byggs förrän han har sagt till. Allt rör AI-budget, tokens eller data som försvinner, så varje steg tar den fulla vägen: en egen issue, ett kort i `review`, grön CI och "merga". Steg med migration flaggas för Mattias.

Steg 15–17 är bara beskrivna i originaldokumentet (https://claude.ai/artifact/Ky1PBwSu29Z1QCY5PixRgE), och det går inte att öppna från det här kontot. Planen nedan bygger på fynden i `docs/handoff/2026-12-06.md` och på koden som den ser ut 2026-12-08. Säger dokumentet något annat är det dokumentet som gäller, och då rättas den här filen.

## Steg 13. Budgetnivåer efter mätning

- **Vad:**
  - Idépottens storlek sätts utifrån vad en hel idéfas faktiskt kostade under mätperioden, med marginal. Mätperioden började med steg 4 (#501).
  - Ett månadsstöd delas ut till projekt med tecken på liv. Det är ett ja eller nej, ingen rangordning.
  - Nya projekt, ensamma initiativtagare och projekt som går långsamt har en introduktionsperiod där de alltid får stödet. Ett vilande projekt får stödet tillbaka när det blir aktivt igen.
  - Utdelningen görs i cron-svepet `process-outbox`, som nu körs var 5:e minut i klustret (#547). Det är samma mönster som fasbonusen i #556, och `grantKey` = `allowance:<YYYY-MM>` gör en utdelning per projekt och månad.
  - En öppen sida under `pages` beskriver hur AI-stödet fördelas.
- **Berör:**
  - en ny `lib/aiAllowance.ts`, med rena regler i `lib/aiAllowanceRules.ts`
  - `lib/aiCredits.ts` (ny `sourceRef`: `allowance:<YYYY-MM>`)
  - tecken på liv från `ActivityEvent`, kanalinlägg och kort (samma källor som pulsen i `lib/yourTribe.ts`)
  - `app/api/cron/process-outbox/route.ts`
  - en `SitePage`-rad för den öppna sidan
- **Ingen migration:** `AiCreditEntry` har redan `grantKey` och `sourceRef`.
- **Verifiering:**
  - Enhetstester för tecken på liv i fallen nytt, ensamt, långsamt och vilande som blir aktivt.
  - Ett integrationstest som visar att utdelningen sker en gång per månad, också när två svep körs samtidigt.
  - Admin-vyn "Förbrukning" visar utdelningarna.
- **Niklas beslutar:**
  1. Månadsstödets storlek. Förslag: 100 krediter. En idéfas kostade ungefär 25 krediter i testerna.
  2. Vad som räknas som tecken på liv. Förslag: minst en aktivitet från en riktig medlem, inte en agent, de senaste 30 dagarna.
  3. Introduktionsperiodens längd. Förslag: 60 dagar från att projektet skapades.
  4. Om idépotten ska ändras nu eller efter en månads data. Förslag: vänta, och läsa siffrorna i admin-vyn i januari.

## Steg 15. Arkivera i stället för att radera

- **Fynd:** `deleteProject` (`projects/[slug]/leave-actions.ts`) och `deleteProjectAsAdmin` (`site-admin/projects/actions.ts`) gör `prisma.project.delete`. Kort, beslut, wiki, tokenhistorik och andras arbete försvinner med en knapptryckning.
- **Vad:**
  - Att ta bort ett projekt blir att arkivera det. `Project.archivedAt` finns redan och filtreras bort publikt.
  - Ett arkiverat projekt syns bara för medlemmarna och site-admins, är skrivskyddat och kan återställas.
  - Riktig radering finns kvar bara för ett utkast där ingen annan än ägaren är medlem och som saknar rader i `TokenLedger`.
  - En site-admin måste skriva ett skäl.
- **Berör:**
  - de två actions ovan
  - `lib/projectVisibility.ts`
  - en ny `lib/projectArchive.ts`
  - inställningssidan (knappen och texten)
  - Meilisearch: dokumentet tas bort vid arkivering och läggs tillbaka vid återställning
- **Migration:** troligen ingen, eftersom `archivedAt` finns. Skälet sparas i steg 17:s logg.
- **Verifiering:**
  - Ett integrationstest: att arkivera behåller kort och ledger, att återställa ger allt tillbaka, och ett utkast med bara ägaren kan raderas.
  - Kontroll i webbläsaren.

## Steg 16. Initiativtagaren och raderade konton

- **Fynd:** `Project.owner` har `onDelete: Cascade`, och `deleteAccount` (`settings/actions.ts`) gör `prisma.user.delete`. Raderar någon sitt konto försvinner alla projekt personen äger, med alla andras arbete.
- **Vad:**
  - Att radera ett konto raderar aldrig ett projekt där andra är medlemmar eller har tokens. Projektet går till den medlem som har flest Tribe Tokens, och därefter till den som gick med först. Finns ingen sådan medlem märks projektet som övergivet (`abandonedAt`, flödet för att ta över finns redan).
  - Utkast med bara ägaren arkiveras enligt steg 15.
  - Initiativtagaren bevaras som en uppgift om vem som startade projektet, även efter att ägarskapet har gått vidare. Förslag: ett nytt fält `Project.initiatorId` med `SetNull` och ett visat namn.
  - Relationen ändras till `onDelete: Restrict`, så att databasen stoppar en kaskad om koden glömmer.
- **Berör:**
  - `prisma/schema/project-core.prisma`
  - `settings/actions.ts`
  - en ny `lib/accountDeletion.ts`
  - texten på inställningssidan: vad som händer med dina projekt
- **Migration:** ja, `initiatorId` (fylls från `ownerId`) och `Restrict`. Flaggas för Mattias.
- **Verifiering:**
  - Ett integrationstest: ett raderat konto med ett delat projekt ger projektet en ny ägare; utan andra medlemmar blir det övergivet; ett ensamt utkast arkiveras; att radera användaren direkt i databasen stoppas av `Restrict`.

## Steg 17. Spårbarhet när ägarskap går vidare

- **Fynd:** `transferOwnership` och `deleteProjectAsAdmin` saknar både skäl och spårbarhet. Den tidigare ägaren får ingen notis, och ingenting sparas om vem som gjorde vad.
- **Vad:**
  - En logg, `ProjectStewardshipEvent`, får en rad per händelse. Händelserna är överlåtelse, arkivering, återställning, radering, övergivet och övertaget. Varje rad har vem, när, från vem, till vem och ett skäl. Skälet krävs när en site-admin agerar.
  - Den tidigare ägaren och den nya får en notis.
  - Händelserna syns i tidslinjen och på site-admins projektsida.
  - Överlåtelse kräver att mottagaren redan är riktig medlem. I dag kan vilket användar-id som helst skickas.
- **Berör:**
  - `ownership-actions.ts`
  - steg 15:s och 16:s nya moduler
  - `lib/projectTimeline.ts`
  - `site-admin/projects`
- **Migration:** ja, den nya tabellen. Flaggas för Mattias.
- **Verifiering:**
  - Ett integrationstest för varje händelse.
  - Ett test som visar att överlåtelse till en icke-medlem nekas.

## Redan åtgärdat

"AI-användarens tokens räknas i omröstningar och vinstandelar" är åtgärdat i steg 14a (#526): `votingHolders` i `lib/tokens.ts` räknar inte med agenterna eller stiftelsen.

## Ordning

Förslaget är 15 → 17 → 16 → 13:

- Steg 15 och 17 tar bort risken att data försvinner och kan byggas utan att vänta på något beslut.
- Steg 16 behöver steg 15:s arkivering och steg 17:s logg.
- Steg 13 behöver en månads mätdata och Niklas belopp, så det passar bäst i januari.
