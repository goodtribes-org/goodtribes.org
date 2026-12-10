# Översyn av sajten, december 2026: inventering och förslag

**Läge: förslag, inte beslutat.** Gjord 2026-12-08 (#550) på Niklas begäran: "Känns som jag utvecklat en väldig massa funktioner och tjänster men behöver nu styra upp och rensa upp för att skapa ett mer effektivt flöde genom hela processen."

Ritningen och flödesschemat finns i [`docs/arkitektur/`](../arkitektur/README.md). Den här filen är inventeringen och förslagen. **Nästa steg efter den här (2026-12-10):** en klickbar skiss över hur allt hänger ihop och ett förslag till målbild, i [`malbild-2026-12.md`](malbild-2026-12.md). Underlaget är koden på `main` den 8 december, genomläst med sökningar, inte med körningar. Hur mycket varje sida används vet vi inte än.

Alla Claude-konton kan arbeta härifrån. Ändra märkningen här när Niklas har beslutat något, och skriv beslutet och datumet i loggen längst ner.

## Läget i korthet

- 190 sidor (72 i ett projekt, 29 i site-admin), 199 datamodeller, 234 filer i `lib/`, 54 API-vägar.
- **Kodkvaliteten är god:** 137 enhetstester och 5 e2e-filer, inga `@ts-ignore`, inget AI-anrop förbi grinden.
- **Problemet är bredden:**
  - åtta vägar in
  - dubbla sidor för varje fas
  - fyra uppgiftsmodeller
  - tre sätt att planera och tre sätt att posta
  - en GT-ekonomi utan sätt att tjäna GT sedan #527

## Föreslagen ordning

1. **Död kod (småfix, inget beslut behövs):** de 16 oanvända komponenterna, `lib/heroCardStyle.ts`, `lib/heroTint.ts` och `dismissProjectChecklist`. Ingen databas påverkas.
2. **Siffror före borttagning:** `/site-admin/metrics`, eller be Mattias (ops-issue) räkna rader. Det gäller `DreamWallPost`, `FeedPost`, `Sprint`, `WorkspaceTask`, `LeanCanvasDraft`, `ShopRedemption` och `AcademyGuide`.
3. **Niklas beslut** om raderna märkta *Beslut* nedan, och de fyra frågorna i nästa avsnitt.
4. **Göm före eventet i januari (småfixar i ett issue):** sidorna försvinner ur menyerna och skickar vidare till sin nya plats. Koden och datan ligger kvar. Att gömma GT-sidorna kräver Niklas ja.
5. **Slå ihop ett område i taget (full väg med plan):** först fassidorna, där de gamla fasverktygen flyttas in. Sedan uppgifterna och därefter idéytorna.
6. **Databasen sist:** när ingen har saknat något på några veckor görs en migration med Mattias och backup. Det gäller `TodoList`/`TodoItem`, `ProjectRoleNeed`, `HomeHeroSettings`, `OnboardingStep`, `Project.isSandbox`, `Idea.projectId`/`Project.ideaId` och Strapi-tabellerna. Om `TimeLog` beslutar Niklas.

## Frågorna som avgör förslaget

1. **Vilka vägar in ska finnas kvar?** Förslaget behåller startsidan, Idéflödet, Utmaningar och Utlysningar, som alla leder till Drömguiden. Idéverkstaden och Drömväggen går upp i Idéflödet.
2. **Ska kanbankortet vara den enda uppgiftsmodellen, och ska sprintsystemet bort?**
3. **Vad händer med butiken, Impact-fonden och Hall of Impact** så länge det är oklart hur GT tjänas in? Förslaget är att gömma dem.
4. **Ska det som tas bort gömmas en tid** (under "Fler verktyg" eller bakom en omdirigering) **eller försvinna direkt?**

## Bör inte synas i produktionen nu (förslag)

- **Butiken, Impact-fonden och Hall of Impact:** de visar en GT-ekonomi som inte går att delta i.
- **Canvas, värdeerbjudande och whiteboard utanför projekten:** utkasten hör inte till något projekt.
- **Drömväggen och `/feed`:** fler ytor där användare skriver, och var och en behöver moderering och omfattas av integritet och radering.
- **De gamla fassidorna och sprintarna:** samma sak fylls i på två ställen.

## Inventeringen

Märkningar: **Behåll** 137, **Slå ihop** 19, **Göm** 5, **Ta bort** 24, **Beslut** 30, **Omdirigering** 8.

### Vägar in

| Sida eller del | Märkning | Varför |
|---|---|---|
| `/` | Behåll | Startsidan med drömrutan |
| `/projects/new` | Behåll | Drömguiden, huvudvägen in i ett projekt |
| `/projects/new/samtal/[roomId]` | Göm | Drömsamtalet: bara påbörjade samtal kan avslutas, nya startar i guiden |
| `/ideas` | Behåll | Idéflödet: idéer som någon annan kan driva |
| `/ideas/[id]` | Behåll | En idé med revisioner och medskapare |
| `/ideas/new` | Beslut | Delning sker redan via Din dröm (#238); behövs sidan? |
| `/ideaverkstad` | Slå ihop | Idéverkstaden: chattbrainstorm som överlappar Idéflödet |
| `/ideaverkstad/new` | Slå ihop | Följer Idéverkstaden |
| `/ideaverkstad/[roomId]` | Slå ihop | Följer Idéverkstaden |
| `/ideaverkstad/[roomId]/plan` | Slå ihop | Följer Idéverkstaden |
| `/dream-wall` | Beslut | Drömväggen: tredje sättet att posta drömmar |
| `/challenges` | Behåll | Utmaningar från organisationer |
| `/challenges/[slug]` | Behåll | En utmaning med svar |
| `/challenges/[slug]/edit` | Behåll | Redigera utmaning |
| `/utlysningar` | Behåll | Utlysningar från finansiärer |
| `/utlysningar/[slug]` | Behåll | En utlysning med idéer |
| `/micro-tasks` | Behåll | Första uppgifter i alla projekt: ett sätt att hjälpa till |
| `/fork/new` | Göm | Fork: avancerat, nås från projektets Admin |
| `/e/[code]` | Behåll | Kvällens sida på event (QR) |
| `/e/[code]/skarm` | Behåll | Eventets storskärm |
| `/how-it-works` | Behåll | Hur det fungerar |

### Projektets faser

| Sida eller del | Märkning | Varför |
|---|---|---|
| `/projects/[slug]/ide` | Behåll | Idéfasen, ett steg i taget |
| `/projects/[slug]/uppstart` | Behåll | Uppstart, sex steg |
| `/projects/[slug]/lansering` | Behåll | Lansering (piloten bor här) |
| `/projects/[slug]/etablera` | Behåll | Etablera |
| `/projects/[slug]/skala` | Behåll | Skala |
| `/projects/[slug]/impactfasen` | Behåll | Impactfasen |
| `/projects/[slug]/guide` | Omdirigering | Skickar redan till /ide |
| `/projects/[slug]/guide/[phase]` | Ta bort | Gamla guiden per fas; bara via ?step=__legacy |
| `/projects/[slug]/project-plan` | Slå ihop | Projektplan: in i Uppstarts fassida |
| `/projects/[slug]/sprints` | Slå ihop | Designsprintar: in i tidslinjen eller bort med sprintsystemet |
| `/projects/[slug]/sprints/[sprintId]` | Slå ihop | Följer sprintarna |
| `/projects/[slug]/pilot-evaluation` | Slå ihop | Pilotutvärdering: in i Lansering |
| `/projects/[slug]/launch-plan` | Slå ihop | Lanseringsplan: in i Lansering |
| `/projects/[slug]/establishment-plan` | Slå ihop | Etableringsplan: in i Etablera |
| `/projects/[slug]/review-request` | Slå ihop | Granskningsbegäran: in i Etablera |
| `/projects/[slug]/scaling-plan` | Slå ihop | Skalningsplan: in i Skala |
| `/projects/[slug]/scale` | Slå ihop | Regionala instanser: in i Skala |
| `/projects/[slug]/impact-followup` | Slå ihop | Impactuppföljning: in i Impactfasen |
| `/projects/[slug]/impact` | Behåll | Impactverktyget (mätetal och rapporter). Byt namn, det förväxlas med Impactfasen |
| `/projects/[slug]/roadmap` | Slå ihop | Roadmap visar samma steg som tidslinjen |

### Fasernas verktyg

| Sida eller del | Märkning | Varför |
|---|---|---|
| `/projects/[slug]/lean-canvas` | Behåll | Social Lean Canvas, nås från stegen |
| `/projects/[slug]/customer-model` | Behåll | Kundmodell, vy av canvasen |
| `/projects/[slug]/impact-model` | Behåll | Impactmodell, Uppstart |
| `/projects/[slug]/value-proposition` | Behåll | Värdeerbjudande, Uppstart |
| `/projects/[slug]/interviews` | Behåll | Målgruppsintervjuer, Idé |
| `/projects/[slug]/market-scan` | Behåll | Omvärldsbevakning, Idé |
| `/projects/[slug]/idea-sessions` | Slå ihop | Idésessioner: samma sak som Idéverkstaden inne i projektet |

### Arbetet i projektet

| Sida eller del | Märkning | Varför |
|---|---|---|
| `/projects/[slug]/arbetsyta` | Behåll | Navet: agenternas förslag, vägen, nästa steg |
| `/projects/[slug]/tasks` | Behåll | Tavlan |
| `/projects/[slug]/kanban` | Omdirigering | Skickar till tavlan |
| `/projects/[slug]/tidslinje` | Behåll | Korten per fas och steg, besluten |
| `/projects/[slug]/moten` | Behåll | Möten som blir beslut och kort |
| `/projects/[slug]/moten/[meetingId]` | Behåll | Ett möte |
| `/projects/[slug]/calendar` | Behåll | Kalender |
| `/projects/[slug]/calendar/new` | Behåll | Ny händelse |
| `/projects/[slug]/inkorg` | Beslut | Inkorg för ledare: kan bli en del av Att göra |
| `/projects/[slug]/kanaler` | Omdirigering | Skickar till meddelanden |
| `/projects/[slug]/kanaler/[channelId]` | Omdirigering | Skickar till meddelanden |
| `/projects/[slug]/wiki` | Behåll | Wiki |
| `/projects/[slug]/wiki/[pageSlug]` | Behåll | Wikisida |
| `/projects/[slug]/files` | Behåll | Filer |
| `/projects/[slug]/formular` | Behåll | Formulär |
| `/projects/[slug]/formular/[formId]` | Behåll | Ett formulär och svaren |
| `/projects/[slug]/updates` | Behåll | Uppdateringar med läge |
| `/projects/[slug]/updates/new` | Behåll | Ny uppdatering |
| `/projects/[slug]/puls` | Behåll | Impactpuls varje månad |
| `/projects/[slug]/activity` | Beslut | Aktivitetslogg: kan bli ett filter på arbetsytan |
| `/projects/[slug]/changes` | Behåll | Föreslagna ändringar som ledarna granskar |
| `/projects/[slug]/presentation` | Behåll | Visa som presentation |

### Projektets publika sidor

| Sida eller del | Märkning | Varför |
|---|---|---|
| `/projects/[slug]` | Behåll | Projektsidan |
| `/projects/[slug]/teamet` | Behåll | Teamet |
| `/projects/[slug]/uppdateringar` | Behåll | Publika uppdateringar |
| `/projects/[slug]/stod` | Behåll | Stöd projektet |
| `/projects/[slug]/faq` | Behåll | Frågor och svar |
| `/projects/[slug]/kommentarer` | Behåll | Kommentarer |

### Projektets ekonomi och styrning

| Sida eller del | Märkning | Varför |
|---|---|---|
| `/projects/[slug]/polls` | Behåll | Omröstningar |
| `/projects/[slug]/polls/new` | Behåll | Ny omröstning |
| `/projects/[slug]/polls/[pollId]` | Behåll | En omröstning |
| `/projects/[slug]/tokens` | Behåll | Tribe Tokens |
| `/projects/[slug]/funding` | Behåll | Insamling (manuell tills Stripe finns) |
| `/projects/[slug]/funding/recurring` | Behåll | Månadsgivare |
| `/projects/[slug]/funding-applications` | Behåll | Ansökningar |
| `/projects/[slug]/profit-distribution` | Behåll | Vinstfördelning, kommersiella |
| `/projects/[slug]/legal-type` | Behåll | Juridisk form |
| `/projects/[slug]/ai-review` | Behåll | AI-inställningar och krediter |
| `/projects/[slug]/edit` | Behåll | Redigera projektet |
| `/projects/[slug]/members` | Behåll | Medlemmar |
| `/projects/[slug]/partnerships` | Behåll | Partnerskap |
| `/projects/[slug]/alumni` | Göm | Alumner: sällan relevant, kan ligga under Medlemmar |

### Plattformen

| Sida eller del | Märkning | Varför |
|---|---|---|
| `/projects` | Behåll | Alla projekt |
| `/members` | Behåll | Medlemmar |
| `/members/[id]` | Behåll | En medlem |
| `/mentors` | Behåll | Mentorer |
| `/mentors/apply` | Behåll | Bli mentor |
| `/mentors/[userId]` | Behåll | En mentor |
| `/skill` | Behåll | Kompetenser |
| `/skill/[slug]` | Behåll | En kompetens |
| `/org` | Behåll | Organisationer |
| `/org/new` | Behåll | Ny organisation |
| `/org/[slug]` | Behåll | Organisationssidan |
| `/org/[slug]/edit` | Behåll | Redigera organisation |
| `/org/[slug]/partnerships` | Behåll | Organisationens partnerskap |
| `/org/[slug]/challenges/new` | Behåll | Ny utmaning |
| `/work` | Slå ihop | Andra organisationsytan |
| `/work/[slug]` | Omdirigering | Skickar vidare |
| `/work/[slug]/tasks` | Slå ihop | WorkspaceTask: egen uppgiftsmodell, kan bli kort eller organisationssidan |
| `/work/[slug]/admin` | Slå ihop | Kan bli en flik på /org/[slug] |
| `/work/[slug]/messages` | Omdirigering | Skickar till meddelanden |
| `/feed` | Beslut | Globalt flöde: överlappar startsidans gemenskap och uppdateringarna |
| `/granskningsradet` | Behåll | Granskningsrådet |
| `/granskningsradet/anmal` | Behåll | Anmäl |
| `/granskningsradet/arenden` | Behåll | Ärenden |
| `/granskningsradet/arenden/[caseId]` | Behåll | Ett ärende |
| `/granskningsradet/arenden/[caseId]/svara` | Behåll | Svara |
| `/granskningsradet/etik` | Behåll | Etik |
| `/granskningsradet/forfragningar` | Behåll | Förfrågningar |
| `/impact-fond` | Beslut | Impact-fonden bygger på GT, som saknar intjäning sedan #527 |
| `/impact-fond/mina-fordelningar` | Beslut | Följer Impact-fonden |
| `/shop` | Beslut | Butiken: GT-utgifter, oklart efter #527 |
| `/hall-of-impact` | Beslut | Hall of Impact: GT-topplista? |
| `/academy` | Beslut | Academy: guider. Oklart vem som använder den |
| `/academy/[id]` | Beslut | Följer Academy |
| `/academy/new` | Beslut | Följer Academy |
| `/search` | Behåll | Sök |
| `/kanaler` | Beslut | Kanallista utanför projekt: överlappar meddelanden |

### Personligt

| Sida eller del | Märkning | Varför |
|---|---|---|
| `/my-goodtribes` | Behåll | Mitt GoodTribes |
| `/workplace` | Omdirigering | Skickar till Mitt GoodTribes |
| `/dashboard` | Omdirigering | Skickar vidare |
| `/notifications` | Behåll | Notiser |
| `/messages` | Behåll | Meddelanden |
| `/messages/[roomId]` | Behåll | En konversation |
| `/profile` | Behåll | Profil |
| `/profile/setup` | Behåll | Profilen första gången |
| `/settings` | Behåll | Inställningar |
| `/suggestions` | Behåll | Förslag till GoodTribes |
| `/shared-profile/[token]` | Behåll | Delad profil |
| `/welcome` | Behåll | Ett namn efter första inloggningen |
| `/onboarding` | Göm | Äldre introduktion, ersatt av /welcome |
| `/login` | Behåll | Logga in |
| `/signup` | Behåll | Bli medlem |
| `/invite/[token]` | Behåll | Inbjudan till projekt |
| `/invite/org/[token]` | Behåll | Inbjudan till organisation |
| `/bekrafta/[token]` | Behåll | Partner bekräftar resultat |
| `/f/[formSlug]` | Behåll | Publikt formulär |

### Fristående verktyg

| Sida eller del | Märkning | Varför |
|---|---|---|
| `/lean-canvas` | Ta bort | Canvas utanför projekt: dubblett |
| `/lean-canvas/new` | Ta bort | Följer |
| `/lean-canvas/[draftId]` | Ta bort | Följer, LeanCanvasDraft |
| `/value-proposition` | Ta bort | Värdeerbjudande utanför projekt: dubblett |
| `/value-proposition/new` | Ta bort | Följer |
| `/value-proposition/[draftId]` | Ta bort | Följer, ValuePropositionDraft |
| `/whiteboard` | Ta bort | Whiteboard utanför projekt |
| `/whiteboard/new` | Ta bort | Följer |
| `/whiteboard/[draftId]` | Ta bort | Följer, WhiteboardDraft |

### Information

| Sida eller del | Märkning | Varför |
|---|---|---|
| `/about` | Behåll | Om |
| `/privacy` | Behåll | Integritet |
| `/terms` | Behåll | Villkor |
| `/code-of-conduct` | Behåll | Uppförandekod |
| `/participant-agreement` | Behåll | Deltagaravtal |
| `/pages/[slug]` | Behåll | Egna sidfotssidor |
| `/[...rest]` | Behåll | 404 |

### Site-admin

| Sida eller del | Märkning | Varför |
|---|---|---|
| `/site-admin` | Behåll | Översikt |
| `/site-admin/projects` | Behåll | Projekt |
| `/site-admin/projects/[slug]` | Behåll | Ett projekt |
| `/site-admin/users` | Behåll | Användare |
| `/site-admin/users/[id]` | Behåll | En användare |
| `/site-admin/organisations` | Behåll | Organisationer |
| `/site-admin/applications` | Behåll | Ansökningar |
| `/site-admin/ai-credits` | Behåll | AI-krediter och förbrukning |
| `/site-admin/feature-flags` | Behåll | Flaggor |
| `/site-admin/metrics` | Behåll | Siffror: använd dem för den här översynen |
| `/site-admin/content-flags` | Behåll | Moderering |
| `/site-admin/suggestions` | Behåll | Förslag |
| `/site-admin/impact-reports` | Behåll | Impactrapporter |
| `/site-admin/invoicing` | Behåll | Fakturering |
| `/site-admin/entities` | Behåll | Paraplybolag |
| `/site-admin/legal-type` | Behåll | Byte av juridisk form |
| `/site-admin/profit-distribution` | Behåll | Vinstfördelning |
| `/site-admin/council` | Behåll | Granskningsrådet |
| `/site-admin/ethics` | Behåll | Etik |
| `/site-admin/events` | Behåll | Event |
| `/site-admin/funding-calls` | Behåll | Utlysningar |
| `/site-admin/funding-calls/[id]` | Behåll | En utlysning |
| `/site-admin/funding-sources` | Behåll | Finansiärer |
| `/site-admin/site-copy` | Behåll | Texter |
| `/site-admin/hero-carousel` | Behåll | Startsidans karusell |
| `/site-admin/about-pillars` | Behåll | Om-sidans fyra rutor |
| `/site-admin/impact-fund` | Beslut | Följer Impact-fonden |
| `/site-admin/shop` | Beslut | Följer butiken |
| `/site-admin/token-backfill` | Beslut | Engångsverktyg för tokens: behövs det kvar? |

### Kod: komponenter ingen använder

| Sida eller del | Märkning | Varför |
|---|---|---|
| `SearchInput, InstallPrompt, LeaderboardWidget, IdeaCardContainer` | Ta bort | Importeras inte någonstans |
| `OnboardingStepsBar, MaturityWidget, NewMembersWidget, HeroSlideshow` | Ta bort | Importeras inte någonstans |
| `HomeStatsWidget, MindMapCanvas, ActivityPulse, ImpactStatsWidget` | Ta bort | Importeras inte någonstans |
| `SkillManager, LeaveProjectButton, StreakBadge, SortToggleContainer` | Ta bort | Importeras inte någonstans |
| `lib/heroCardStyle.ts, lib/heroTint.ts` | Ta bort | Importeras inte någonstans |
| `dismissProjectChecklist (lib/tourActions.ts)` | Ta bort | Server action som ingen anropar |

### Kod: datamodeller och fält

| Sida eller del | Märkning | Varför |
|---|---|---|
| `TodoList, TodoItem` | Ta bort | Ingen kod skriver dem. Migration, Mattias |
| `ProjectRoleNeed` | Ta bort | Ingen kod läser eller skriver den |
| `HomeHeroSettings` | Ta bort | Ersatt av hero-karusellen |
| `OnboardingStep` | Ta bort | Oanvänd |
| `Project.isSandbox` | Ta bort | Läses inte; uppföljande migration aldrig gjord |
| `Idea.projectId / Project.ideaId` | Ta bort | Föråldrade sedan #233 |
| `TimeLog (tabell utan modell)` | Beslut | Gammal timdata: spara eller släpp? |
| `Strapi-tabellerna i produktionen` | Ta bort | Ingen läser dem; DROP efter backup, Mattias |
| `Account, VerificationToken` | Behåll | Används av inloggningen |
| `WorkspaceTask, PersonalTodo` | Beslut | Egna uppgiftsmodeller bredvid KanbanCard |
| `Milestone, PhaseTarget, Sprint m.fl.` | Beslut | Sprintsystemet: sju modeller bredvid tidslinjen |
| `ProjectMaturity` | Beslut | Mognadspoäng bredvid fasgrindarna |
| `FeedPost, DreamWallPost` | Beslut | Följer /feed och Drömväggen |
| `LeanCanvasDraft, ValuePropositionDraft, WhiteboardDraft` | Ta bort | Följer de fristående verktygen |
| `SandboxGraduationRequest, SandboxHeroSettings` | Beslut | Byt namn (fakturering, Om-pelare) när de ändå rörs |

### Kod: jobb, API och gränser

| Sida eller del | Märkning | Varför |
|---|---|---|
| `checkAiRateLimit (20 per timme)` | Beslut | Gammal gräns ovanpå krediterna: bara loopskydd eller bort? |
| `cron process-outbox` | Behåll | Påslaget i klustret |
| `cron sprint-phase-advance` | Beslut | Följer sprintsystemet; slå inte på innan beslut |
| `cron impact-fund-sweep` | Beslut | Följer Impact-fonden och GT |
| `cron digest` | Beslut | Veckobrevet går till alla medlemmar |
| `cron funding-calls-import, funding-deadline-check` | Behåll | Slå på när ops#11 är klart |
| `cron first-task-reminders, github-sync` | Behåll | Slå på ett i taget |
| `/api/maturity, /api/maturity/report` | Beslut | Följer ProjectMaturity |
| `/api/mindmap/generate` | Beslut | Tankekartor: används i Idéverkstaden |
| `/api/sprints/.../canvas-sse` | Beslut | Följer sprintsystemet |
| `/api/dream-wall/react` | Beslut | Följer Drömväggen |
| `/api/meili-sync` | Göm | Ingen anropar den; skyddad, behåll för omindexering |

## Beslutslogg

| Datum | Vem | Beslut |
|---|---|---|
| | | Inga beslut än |
