# Målbild för sajten, december 2026

**Läge: beslutad 2026-12-11** (se Beslutslogg sist). Gjord 2026-12-10 på Niklas begäran: "ta fram ett förslag på hur det bör se ut", sett med en erfaren verksamhetsutvecklares ögon. Bygger på översynen i [`oversyn-2026-12.md`](oversyn-2026-12.md).

Tre sidor hör ihop:
- [`docs/arkitektur/sa-hanger-det-ihop.html`](../arkitektur/sa-hanger-det-ihop.html): skissen över hur sajten hänger ihop i dag. Delarna är klickbara, och dubbletterna kan visas sida vid sida. Den publicerade kopian är https://claude.ai/artifact/8jjdij2Z3qq69iMP4p6NbQ.
- [`docs/arkitektur/malbild.html`](../arkitektur/malbild.html): målbilden. Varje rum visar vilka av dagens sidor som hamnar där. Den publicerade kopian är https://claude.ai/artifact/HRkAKq9VkdNdqMGBHE5woC.
- Översynskartan med alla 232 delar och Niklas sparade val: https://claude.ai/artifact/LdCj8VGuvopjpvxpCXNPnR. Valen läses med `db_list` på slug `9eeba30b-1aa9-4b96-bebe-797f112368aa`, samlingarna `beslut`, `fragor` och `saknas`.

**Granskning 2026-12-11:** ChatGPT:s och Googles förslag är genomgångna i [`malbild-granskning-2026-12.md`](malbild-granskning-2026-12.md). Granskningen föreslog att vägen från en person till två skulle bli kärnan. Niklas valde i stället (beslut 6): kärnan är att gå från dröm till något förverkligat som gör världen bättre, ensam, med andra eller med AI.

Sidorna byggs från skripten i [`docs/arkitektur/skiss/`](../arkitektur/skiss/). Se README där.

## Kärnan

GoodTribes har redan nästan allt en grundare behöver, från dröm till verifierad impact. Det som saknas är en enda tydlig väg. Målbilden har tre delar:
- **Fyra dörrar:** Startsidan, Upptäck, Organisationer och finansiärer, samt Inbjudningar och länkar.
- **En tröskel:** allt som startar något går genom Drömguiden.
- **Fem rum i varje projekt:** Hem, Resan (sex fassidor), Arbetet, Teamet samt Pengar och beslut.

Runt projekten finns Mitt GoodTribes, Gemenskap, Förtroende och Site-admin. Det som inte bär resan parkeras: det göms och skickar vidare, men datan ligger kvar.

| Före | Efter |
|---|---|
| 9 ingångar | 4 dörrar, alla mot Drömguiden eller in i ett projekt |
| 8 menyval och 12 äldre sidor i projektet | 5 rum |
| 4 sätt att planera arbete | 1: korten |
| 4 ställen att skriva en dröm | 1: Drömguiden |
| 4 synliga GT-sidor | 0, tills det är bestämt hur GT tjänas |

Av dagens sidor blir 137 kvar som i dag, 26 slås ihop eller flyttas in och 25 göms eller tas bort.

## Sju principer

1. **En väg, ett nästa steg.** Varje sida svarar först på frågan vad jag ska göra nu. Verktygen visas i steget där de behövs, inte i menyer. Hem är den enda sida en medlem behöver öppna varje vecka.
2. **Kärnloopen är produkten.** Dröm, projekt, första medskapare, första klara kort, bevis, grind. Det som inte stärker loopen parkeras. North Star ligger fast: publicerade projekt med minst två aktiva personer i veckan.
3. **Två sidor av samma marknad.** Grundare behöver hjälp, och medskapare vill hjälpa. Upptäck är lika viktig som Drömguiden.
4. **Bevis före bygge.** Grinden visar bevisen: intervjuer i Dröm, pilotdata i Lansering och verifierade rapporter i Impact. Bevisen visas men tvingas inte.
5. **Ett begrepp, en modell.** Kortet för arbete, idén för idéer, rummet för samtal och Tribe Token för bidrag.
6. **Förtroende är det som skalar.** Verifierad impact och Granskningsrådet är vad finansiärer och partner litar på.
7. **Mät innan mer byggs.** Inga nya ytor förrän mätningen visat vad som används.

## Ett mätetal per steg

| Steg | Frågan | Mätetal | Finns i dag |
|---|---|---|---|
| Dörrarna | Hittar folk in? | Andel besökare som börjar Drömguiden eller öppnar en uppgift | Nej, kräver mätning |
| Dröm | Blir drömmen ett projekt? | Andel utkast som publiceras, och dagar till första medskapare | Delvis |
| Drömgrinden | Finns problemet på riktigt? | Intervjuer per projekt innan grinden | Ja |
| Uppstart och Lansering | Fungerar lösningen? | Andel projekt med pilotdata vid grinden | Delvis |
| Etablera och Skala | Håller verksamheten? | Veckor i rad med minst två aktiva (North Star) | Ja |
| Impact | Gör det skillnad? | Verifierade impactrapporter per projekt | Ja |

## Vägen dit

**A. Före eventet i januari.** Småfixar enligt "How we work", utan databasändringar:
- Ta bort död kod.
- Göm det som parkeras ur menyerna, med omdirigering.
- Låt de äldre plansidorna skicka vidare till sina fassidor.
- Ordna projektmenyn i fem rum.

Fassidorna sparar redan samma tabeller som plansidorna: `uppstart`, `lansering`, `etablera`, `skala` och `impactfasen` har egna actions mot `ProjectPlan`, `LaunchPlan`, `PilotEvaluation`, `EstablishmentPlan`, `ScalingPlan` och `ImpactFollowup`. Kontrollera fält för fält att fassidan har allt innan en adress skickas vidare.

**B. Januari och februari.** Full väg, med en plan som Mattias ser:
- Upptäck som en sida med flikar.
- En Att göra som också tar in projektets inkorg.
- Bevis vid grindarna.
- Mätning av besök per sida i en ny tabell.
- Instanser och granskningsbegäran in i sina fassidor.
- /work in i /org.

**C. När mätningen visat vad som används:**
- Radera de parkerade modellerna, med backup och Mattias.
- Stripe i produktionen (ops#9).
- Beslut om GT.

## Nytt i målbilden

- **Upptäck:** Upptäck-sidan. En sida med flikarna Projekt, Uppgifter, Idéer, Utmaningar, Utlysningar och Avslutade. De nuvarande listorna blir flikar.
- **Hem:** Nästa steg överst. Hem svarar alltid först på frågan vad jag ska göra nu.
- **Dröm:** Bevis vid grinden. Grinden visar antal intervjuer och vilka antaganden som prövats. Visas, tvingas inte.
- **Lansering:** Bevis vid grinden. Grinden visar pilotens mätetal.
- **Impact:** Bevis vid grinden. Grinden visar verifierade impactrapporter.
- **Mitt GoodTribes:** En Att göra. Allt som väntar på dig, i alla projekt, med ledarvyn från inkorgen.
- **Mätning:** Besök per sida och dag. Ingen cookie, inga personuppgifter. En tabell, en rad per sida och dag.
- **Betalning:** Stripe i produktionen. Insamlingar och köp av AI-krediter. Hemligheterna läggs in av Mattias (ops#9).

## Steg A, justerat 2026-12-11

Niklas förtydligade grundidén: GoodTribes hjälper människor att förverkliga goda idéer på egen hand, tillsammans med andra eller med AI. Att få med en andra person är inget mål, ingen obligatorisk aktivitet och inget mått på framgång. Resan är dröm, utforska, planera, förverkliga, hitta medskapare (när man vill) och skapa impact.

**Prioritering i steg A** (inga schemaändringar, inga nya modeller, bara det som finns återanvänds):
1. **Dröm till konkret plan.** Hem visar vad du vill åstadkomma och ditt nästa steg. AI hjälper till att ta fram planen.
2. **Från plan till handling.** Uppgifterna går att göra på egen hand, och AI hjälper till under arbetet.
3. **Möjlighet att få hjälp.** Att bjuda in, öppna en uppgift för alla eller fråga mentorer är frivilligt och hopfällt. Projektstartaren väljer hur förfrågan syns.
4. **Upptäck och bidra.** Det är en egen ingång, inte ett sätt att fylla projekt med folk.

**Kontroll av det som var planerat:**
- *Byggde på en andra person:* "Vem vill du bolla med?" direkt efter Drömguiden; frågan om en första uppgift för andra överst; "Startar du projektet tillsammans med någon?"; coachens "Du är ensam i projektet"; North Star (projekt med minst två aktiva) i `/site-admin/metrics`; mognadspoängen, där antal medlemmar ger upp till 20 av 100.
- *Ändras så att man kommer långt själv:* Hem visar mål och nästa steg först (leverans 1, #653). Uppgifterna i Idé är gjorda för en person; intervjuerna kräver samtal med målgruppen, inte medlemmar.
- *Upptäck och bidra hålls tydligt:* Första uppgifter, Upptäck och "Öppen för hjälp" (#619) finns kvar oförändrade.
- *Projektstartaren väljer:* "Öppen för hjälp", gästlänken och frågan om en uppgift för andra är alla projektstartarens val. Mentorerna i beslut 9 blir ett kryss när man markerar "Behöver hjälp".

**Redovisas separat (större än steg A):** byt North Star i `lib/funnelMetrics.ts` mot de beslutade mätetalen, och ta bort eller vikta om medlemspoängen i `lib/projectMaturity.ts`.

## Beslut som behövs

1. Ska varje projekt ha fem rum: Hem, Resan, Arbetet, Teamet samt Pengar och beslut?
2. Ska Idéverkstaden, Drömväggen, /feed och Academy parkeras?
3. Ska korten vara det enda sättet att planera, så att sprintar och roadmap går upp i tidslinjen?
4. Ska GT-ekonomin gömmas tills det är bestämt hur GT tjänas?
5. Får vi räkna besök per sida och dag, utan cookies och personuppgifter?

Utanför förslaget: hur plattformen ska finansieras. Det är Niklas beslut och påverkar inte sidornas struktur.

## Var varje sida hamnar

Genererad från `docs/arkitektur/skiss/malbild.json`.

| Målbild | Sida | I dag | Vad som händer |
|---|---|---|---|
| Startsidan | `/` | Startsidan | Som i dag |
| Startsidan | `/how-it-works` | Startsidan | Som i dag |
| Startsidan | `/about` | Startsidan | Som i dag |
| Startsidan | `/privacy` | Startsidan | Som i dag |
| Startsidan | `/terms` | Startsidan | Som i dag |
| Startsidan | `/code-of-conduct` | Startsidan | Som i dag |
| Startsidan | `/participant-agreement` | Startsidan | Som i dag |
| Startsidan | `/pages/[slug]` | Startsidan | Som i dag |
| Upptäck | `/ideas` | Idéflödet | Som i dag |
| Upptäck | `/ideas/[id]` | Idéflödet | Som i dag |
| Upptäck | `/challenges` | Utmaningar | Som i dag |
| Upptäck | `/challenges/[slug]` | Utmaningar | Som i dag |
| Upptäck | `/challenges/[slug]/edit` | Utmaningar | Som i dag |
| Upptäck | `/utlysningar` | Utlysningar | Som i dag |
| Upptäck | `/utlysningar/[slug]` | Utlysningar | Som i dag |
| Upptäck | `/projects` | Hitta projekt och småuppgifter | Som i dag |
| Upptäck | `/micro-tasks` | Hitta projekt och småuppgifter | Som i dag |
| Upptäck | `/search` | Gemenskap | Sökrutan ligger överst i Upptäck. |
| Upptäck | `/hall-of-impact` | GT-ekonomin | Blir fliken Avslutade projekt, utan GT-topplista. |
| Upptäck | `/search` | Sök | Sökrutan ligger överst i Upptäck. |
| Organisationer och finansiärer | `/org/[slug]/challenges/new` | Utmaningar | Som i dag |
| Organisationer och finansiärer | `/org` | Gemenskap | Som i dag |
| Organisationer och finansiärer | `/org/new` | Gemenskap | Som i dag |
| Organisationer och finansiärer | `/org/[slug]` | Gemenskap | Blir organisationens enda sida, med flikarna från /work. |
| Organisationer och finansiärer | `/org/[slug]/edit` | Gemenskap | Som i dag |
| Organisationer och finansiärer | `/org/[slug]/partnerships` | Gemenskap | Som i dag |
| Organisationer och finansiärer | `/work` | Gemenskap | Slås ihop med /org. |
| Organisationer och finansiärer | `/work/[slug]/tasks` | Gemenskap | Slås ihop: organisationens uppgifter blir kort. |
| Organisationer och finansiärer | `/work/[slug]/admin` | Gemenskap | Slås ihop med /org/[slug]/edit. |
| Organisationer och finansiärer | `/org/[slug]/webhooks` | Kopplingar utåt | Som i dag |
| Inbjudningar, event och länkar | `/e/[code]` | Event med QR-kod | Som i dag |
| Inbjudningar, event och länkar | `/e/[code]/skarm` | Event med QR-kod | Som i dag |
| Inbjudningar, event och länkar | `/bekrafta/[token]` | Fas: Impact | Som i dag |
| Inbjudningar, event och länkar | `/f/[formSlug]` | Publika sidan | Som i dag |
| Inbjudningar, event och länkar | `/f/[formSlug]/ta-bort` | Publika sidan | Som i dag |
| Inbjudningar, event och länkar | `/gast/[token]` | Publika sidan | Som i dag |
| Inbjudningar, event och länkar | `/shared-profile/[token]` | Personligt | Som i dag |
| Inbjudningar, event och länkar | `/invite/[token]` | Personligt | Som i dag |
| Inbjudningar, event och länkar | `/invite/org/[token]` | Personligt | Som i dag |
| Drömguiden | `/ideas/new` | Idéflödet | Slås ihop med Drömguiden: att dela som idé blir ett val i sammanfattningen. |
| Drömguiden | `/ideaverkstad/new` | Idéverkstaden | Ersätts av Drömguiden. |
| Drömguiden | `/projects/new` | Drömguiden | Som i dag |
| Drömguiden | `/projects/new/samtal/[roomId]` | Drömguiden | Göms när de påbörjade samtalen är klara. |
| Drömguiden | `/fork/new` | Drömguiden | Som i dag |
| Hem | `/projects/[slug]/changes` | Förslag och kommentarer | Väntande förslag syns på Hem och vid fälten. Listan finns kvar för ledare. |
| Hem | `/projects/[slug]/arbetsyta` | Arbetsytan | Som i dag |
| Hem | `/projects/[slug]/activity` | Arbetsytan | Blir ett filter i Hems flöde. |
| Hem | `/projects/[slug]/puls` | Dokument | Som i dag |
| Dröm | `/projects/[slug]/ide` | Fas: Dröm (Idé) | Som i dag |
| Dröm | `/projects/[slug]/guide` | Fas: Dröm (Idé) | Skickar vidare, som i dag. |
| Dröm | `/projects/[slug]/lean-canvas` | Verktyg i fasen | Som i dag |
| Dröm | `/projects/[slug]/customer-model` | Verktyg i fasen | Som i dag |
| Dröm | `/projects/[slug]/interviews` | Verktyg i fasen | Som i dag |
| Dröm | `/projects/[slug]/market-scan` | Verktyg i fasen | Som i dag |
| Dröm | `/projects/[slug]/idea-sessions` | Verktyg i fasen | Brainstorm blir en del av Drömfasen, inte en egen sida. |
| Dröm | `/projects/[slug]/guide/[phase]` | Gamla guiden och sprintar | Tas bort. Fassidorna har ersatt den. |
| Uppstart | `/projects/[slug]/uppstart` | Fas: Uppstart | Som i dag |
| Uppstart | `/projects/[slug]/value-proposition` | Verktyg i fasen | Som i dag |
| Uppstart | `/projects/[slug]/impact-model` | Verktyg i fasen | Som i dag |
| Uppstart | `/projects/[slug]/project-plan` | Projektplan | Flyttas in i fassidan. Gamla adressen skickar vidare. |
| Lansering | `/projects/[slug]/lansering` | Fas: Lansering | Som i dag |
| Lansering | `/projects/[slug]/launch-plan` | Lanseringsplan och pilot | Flyttas in i fassidan. Gamla adressen skickar vidare. |
| Lansering | `/projects/[slug]/pilot-evaluation` | Lanseringsplan och pilot | Flyttas in i fassidan. Gamla adressen skickar vidare. |
| Etablera | `/projects/[slug]/etablera` | Fas: Etablera | Som i dag |
| Etablera | `/projects/[slug]/establishment-plan` | Etableringsplan och granskning | Flyttas in i fassidan. Gamla adressen skickar vidare. |
| Etablera | `/projects/[slug]/review-request` | Etableringsplan och granskning | Flyttas in som ett steg i Etablera. |
| Skala | `/projects/[slug]/skala` | Fas: Skala | Som i dag |
| Skala | `/projects/[slug]/scaling-plan` | Skalningsplan och instanser | Flyttas in i fassidan. Gamla adressen skickar vidare. |
| Skala | `/projects/[slug]/scale` | Skalningsplan och instanser | Instanserna flyttas in i Skala. Mognadspoängen tas bort, grinden gör jobbet. |
| Impact | `/projects/[slug]/impactfasen` | Fas: Impact | Som i dag |
| Impact | `/projects/[slug]/impact` | Verktyg i fasen | Byter namn till Mätning och rapporter. |
| Impact | `/projects/[slug]/impact-followup` | Impactuppföljning | Flyttas in i fassidan. Gamla adressen skickar vidare. |
| Arbetet | `/projects/[slug]/sprints` | Gamla guiden och sprintar | Slås ihop med tidslinjen. En sprint blir en period av kort. |
| Arbetet | `/projects/[slug]/sprints/[sprintId]` | Gamla guiden och sprintar | Slås ihop med tidslinjen. |
| Arbetet | `/projects/[slug]/tasks` | Att göra | Som i dag |
| Arbetet | `/projects/[slug]/tidslinje` | Att göra | Som i dag |
| Arbetet | `/projects/[slug]/moten` | Att göra | Som i dag |
| Arbetet | `/projects/[slug]/calendar` | Att göra | Som i dag |
| Arbetet | `/projects/[slug]/calendar/new` | Att göra | Som i dag |
| Arbetet | `/projects/[slug]/roadmap` | Att göra | Slås ihop med tidslinjen. |
| Arbetet | `/projects/[slug]/kanban` | Att göra | Skickar vidare, som i dag. |
| Teamet | `/projects/[slug]/wiki` | Dokument | Som i dag |
| Teamet | `/projects/[slug]/files` | Dokument | Som i dag |
| Teamet | `/projects/[slug]/updates` | Dokument | Som i dag |
| Teamet | `/projects/[slug]/formular` | Dokument | Som i dag |
| Teamet | `/messages` | Chatt och inkorg | Som i dag |
| Teamet | `/messages/[roomId]` | Chatt och inkorg | Som i dag |
| Teamet | `/kanaler` | Chatt och inkorg | Slås ihop med Meddelanden. |
| Teamet | `/projects/[slug]/kanaler` | Chatt och inkorg | Skickar vidare, som i dag. |
| Teamet | `/projects/[slug]/edit` | Inställningar | Som i dag |
| Teamet | `/projects/[slug]/members` | Inställningar | Som i dag |
| Teamet | `/projects/[slug]/alumni` | Inställningar | Som i dag |
| Teamet | `/projects/[slug]/partnerships` | Inställningar | Som i dag |
| Pengar och beslut | `/projects/[slug]/polls` | Pengar och beslut | Som i dag |
| Pengar och beslut | `/projects/[slug]/tokens` | Pengar och beslut | Som i dag |
| Pengar och beslut | `/projects/[slug]/funding` | Pengar och beslut | Som i dag |
| Pengar och beslut | `/projects/[slug]/funding/recurring` | Pengar och beslut | Som i dag |
| Pengar och beslut | `/projects/[slug]/funding-applications` | Pengar och beslut | Som i dag |
| Pengar och beslut | `/projects/[slug]/profit-distribution` | Pengar och beslut | Som i dag |
| Pengar och beslut | `/projects/[slug]/legal-type` | Inställningar | Som i dag |
| Pengar och beslut | `/projects/[slug]/ai-review` | Inställningar | Som i dag |
| Publika sidan | `/projects/[slug]/presentation` | Dokument | Som i dag |
| Publika sidan | `/projects/[slug]` | Publika sidan | Som i dag |
| Publika sidan | `/projects/[slug]/teamet` | Publika sidan | Som i dag |
| Publika sidan | `/projects/[slug]/uppdateringar` | Publika sidan | Som i dag |
| Publika sidan | `/projects/[slug]/stod` | Publika sidan | Som i dag |
| Publika sidan | `/projects/[slug]/faq` | Publika sidan | Som i dag |
| Publika sidan | `/projects/[slug]/kommentarer` | Publika sidan | Som i dag |
| Mitt GoodTribes | `/projects/[slug]/inkorg` | Chatt och inkorg | Slås ihop med Att göra, som får en ledarvy per projekt. |
| Mitt GoodTribes | `/my-goodtribes` | Personligt | Som i dag |
| Mitt GoodTribes | `/notifications` | Personligt | Som i dag |
| Mitt GoodTribes | `/profile` | Personligt | Som i dag |
| Mitt GoodTribes | `/profile/setup` | Personligt | Som i dag |
| Mitt GoodTribes | `/settings` | Personligt | Som i dag |
| Mitt GoodTribes | `/suggestions` | Personligt | Som i dag |
| Mitt GoodTribes | `/welcome` | Personligt | Som i dag |
| Mitt GoodTribes | `/onboarding` | Personligt | Tas bort. /welcome har ersatt den. |
| Mitt GoodTribes | `/login` | Personligt | Som i dag |
| Mitt GoodTribes | `/signup` | Personligt | Som i dag |
| Mitt GoodTribes | `/oauth/authorize` | Personligt | Som i dag |
| Mitt GoodTribes | `/workplace` | Personligt | Skickar vidare, som i dag. |
| Mitt GoodTribes | `/dashboard` | Personligt | Skickar vidare, som i dag. |
| Gemenskap | `/members` | Gemenskap | Som i dag |
| Gemenskap | `/members/[id]` | Gemenskap | Som i dag |
| Gemenskap | `/mentors` | Gemenskap | Som i dag |
| Gemenskap | `/mentors/apply` | Gemenskap | Som i dag |
| Gemenskap | `/mentors/[userId]` | Gemenskap | Som i dag |
| Gemenskap | `/skill` | Gemenskap | Som i dag |
| Gemenskap | `/skill/[slug]` | Gemenskap | Som i dag |
| Förtroende | `/granskningsradet` | Granskningsrådet | Som i dag |
| Förtroende | `/granskningsradet/anmal` | Granskningsrådet | Som i dag |
| Förtroende | `/granskningsradet/arenden` | Granskningsrådet | Som i dag |
| Förtroende | `/granskningsradet/arenden/[caseId]` | Granskningsrådet | Som i dag |
| Förtroende | `/granskningsradet/arenden/[caseId]/svara` | Granskningsrådet | Som i dag |
| Förtroende | `/granskningsradet/etik` | Granskningsrådet | Som i dag |
| Förtroende | `/granskningsradet/forfragningar` | Granskningsrådet | Som i dag |
| Site-admin | `/site-admin` | Site-admin | Som i dag |
| Site-admin | `/site-admin/projects` | Site-admin | Som i dag |
| Site-admin | `/site-admin/users` | Site-admin | Som i dag |
| Site-admin | `/site-admin/organisations` | Site-admin | Som i dag |
| Site-admin | `/site-admin/applications` | Site-admin | Som i dag |
| Site-admin | `/site-admin/ai-credits` | Site-admin | Som i dag |
| Site-admin | `/site-admin/feature-flags` | Site-admin | Som i dag |
| Site-admin | `/site-admin/metrics` | Site-admin | Som i dag |
| Site-admin | `/site-admin/content-flags` | Site-admin | Som i dag |
| Site-admin | `/site-admin/suggestions` | Site-admin | Som i dag |
| Site-admin | `/site-admin/impact-reports` | Site-admin | Som i dag |
| Site-admin | `/site-admin/invoicing` | Site-admin | Som i dag |
| Site-admin | `/site-admin/entities` | Site-admin | Som i dag |
| Site-admin | `/site-admin/legal-type` | Site-admin | Som i dag |
| Site-admin | `/site-admin/profit-distribution` | Site-admin | Som i dag |
| Site-admin | `/site-admin/council` | Site-admin | Som i dag |
| Site-admin | `/site-admin/ethics` | Site-admin | Som i dag |
| Site-admin | `/site-admin/events` | Site-admin | Som i dag |
| Site-admin | `/site-admin/funding-calls` | Site-admin | Som i dag |
| Site-admin | `/site-admin/funding-sources` | Site-admin | Som i dag |
| Site-admin | `/site-admin/site-copy` | Site-admin | Som i dag |
| Site-admin | `/site-admin/hero-carousel` | Site-admin | Som i dag |
| Site-admin | `/site-admin/about-pillars` | Site-admin | Som i dag |
| Site-admin | `/site-admin/api-keys` | Site-admin | Som i dag |
| Site-admin | `/site-admin/token-backfill` | Site-admin | Som i dag |
| Parkerat | `/ideaverkstad` | Idéverkstaden | Göms. Pågående trådar går att läsa. |
| Parkerat | `/ideaverkstad/[roomId]` | Idéverkstaden | Göms. Pågående trådar går att läsa. |
| Parkerat | `/ideaverkstad/[roomId]/plan` | Idéverkstaden | Göms. |
| Parkerat | `/dream-wall` | Drömväggen | Göms. Korta drömmar skrivs i drömrutan på startsidan. |
| Parkerat | `/feed` | Flödet /feed | Göms. Startsidans gemenskap och projektens Hem visar samma händelser. |
| Parkerat | `/lean-canvas` | Verktyg utanför projekt | Göms, data kvar. |
| Parkerat | `/lean-canvas/new` | Verktyg utanför projekt | Göms, data kvar. |
| Parkerat | `/lean-canvas/[draftId]` | Verktyg utanför projekt | Göms, data kvar. |
| Parkerat | `/value-proposition` | Verktyg utanför projekt | Göms, data kvar. |
| Parkerat | `/value-proposition/new` | Verktyg utanför projekt | Göms, data kvar. |
| Parkerat | `/value-proposition/[draftId]` | Verktyg utanför projekt | Göms, data kvar. |
| Parkerat | `/whiteboard` | Verktyg utanför projekt | Göms, data kvar. |
| Parkerat | `/whiteboard/new` | Verktyg utanför projekt | Göms, data kvar. |
| Parkerat | `/whiteboard/[draftId]` | Verktyg utanför projekt | Göms, data kvar. |
| Parkerat | `/academy` | Gemenskap | Göms. Guiderna flyttas till coachens flik Hjälp och guider. |
| Parkerat | `/academy/[id]` | Gemenskap | Göms. |
| Parkerat | `/academy/new` | Gemenskap | Göms. |
| Parkerat | `/shop` | GT-ekonomin | Göms, data kvar. |
| Parkerat | `/impact-fond` | GT-ekonomin | Göms, data kvar. |
| Parkerat | `/impact-fond/mina-fordelningar` | GT-ekonomin | Göms, data kvar. |
| Parkerat | `/site-admin/shop` | GT-ekonomin | Göms med GT-ekonomin. |
| Parkerat | `/site-admin/impact-fund` | GT-ekonomin | Göms med GT-ekonomin. |
| Kopplingar utåt | `/mcp` | Kopplingar utåt | Som i dag |
| Kopplingar utåt | `/api/v1` | Kopplingar utåt | Som i dag |
| Kopplingar utåt | `/api/admin/ops` | Kopplingar utåt | Som i dag |
| Notiser och outbox | `/api/cron/process-outbox` | Notiser och outbox | Som i dag |
| Moderering | `/site-admin/content-flags` | Moderering | Som i dag |

## Beslutslogg

| Datum | Vem | Beslut |
|---|---|---|
| 2026-12-11 | Niklas | 1. Ja: fem rum i varje projekt (Hem, Resan, Arbetet, Teamet, Pengar och beslut). |
| 2026-12-11 | Niklas | 2. Ja: Idéverkstaden, Drömväggen, /feed och Academy parkeras (göms, datan ligger kvar). |
| 2026-12-11 | Niklas | 3. Ja: korten är det enda sättet att planera; sprintar och roadmap går upp i tidslinjen. |
| 2026-12-11 | Niklas | 4. Ja: GT-ekonomin göms tills det är bestämt hur GT tjänas. |
| 2026-12-11 | Niklas | 5. Ja: besök räknas per sida och dag, utan cookies och personuppgifter. |
| 2026-12-11 | Niklas | 6. Nej till "från en person till två". Kärnan är att gå från dröm till något förverkligat som gör världen bättre; en person kan genomföra ett projekt själv eller tillsammans med AI. Mätetal: dagar från skapat projekt till grindbeslutet "fortsätt" ut ur Dröm (och andelen inom 60 dagar) som tidig signal, och dagar till första verifierade rapporten om levererad impact som det långa måttet. |
| 2026-12-11 | Niklas | 7. Ja: menyn efter avsikt, Upptäck, Förverkliga, Organisationer och Mitt GoodTribes. |
| 2026-12-11 | Niklas | 8. Ja, som val: Drömguiden föreslår en öppen mikrouppgift, och projektet kan välja bort den. |
| 2026-12-11 | Niklas | 9. Ja, om projektet vill: den som markerar "Behöver hjälp" kan välja att också fråga mentorer med matchande kompetens. |
| 2026-12-11 | Niklas | 10. Importerade utlysningar ska publiceras automatiskt av AI. Stiftelsen GoodTribes ställer utmaningen till eventet. |
| 2026-12-12 | Niklas | Organisationer är med genom projekt, utmaningar och partnerskap (spår 1). GoodTribes regler (tokens, röst, vinstandel i kommersiella projekt) gäller i projekten, aldrig i organisationen själv. Organisationernas egen uppgiftslista parkeras och `/work` går upp i `/org`. "Uppdrag åt organisation" utan tokens byggs inte nu. |
| 2026-12-13 | Niklas | Impact är båda: en tråd genom alla faser (mätetal och rapporter från början) och fas 6, där resultatet följs upp och verifieras. |
| 2026-12-13 | Niklas | Det som är kvar av steg A och B byggs: bekräftelsen på Hem, behov med form och tid, veckobrevet med uppgifter och "varför den passar dig", och mätetalen som saknas. |
| 2026-12-13 | Niklas | Veckobrevet med uppgifter: nya användare får frågan om de vill ha det, och det skickas bara till dem som svarat ja. |
| 2026-12-13 | Niklas | En ensam grundare får godkänna det egna assistentens kort (och få Tribe Tokens för det). Med fler riktiga ledare måste en annan ledare godkänna, som i dag. |
