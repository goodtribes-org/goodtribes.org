# Ritning och flödesschema

Från översynen av sajten 2026-12-08 (#550). Siffrorna gäller `main` den dagen. Inventeringen av sidorna och förslagen om vad som ska behållas, slås ihop, gömmas eller tas bort finns i [`docs/plans/oversyn-2026-12.md`](../plans/oversyn-2026-12.md). Inget av det är beslutat än.

## Ritningen

![Systemritning: webbläsaren går via Traefik till Next.js, som använder Postgres, Redis, Meilisearch och MinIO. Alla AI-anrop går genom grinden till Claude API. CronJobs i klustret anropar appens cron-vägar.](ritning.svg)

- **En Next.js-app** (`frontend/`) med 190 sidor under `[locale]`, server actions och 54 API-vägar. Live-uppdateringar (chatt, tavla, närvaro) går över SSE med Redis pub/sub.
- **Fyra lagringar:**
  - **Postgres:** 199 modeller i 31 filer under `frontend/prisma/schema/`.
  - **Redis:** pub/sub, lås och sajtens AI-tak.
  - **Meilisearch:** sökningen, med en kö som speglas i Redis.
  - **MinIO:** filer och nattliga databasbackuper.
- **AI-grinden.** Varje AI-anrop går genom `getAiClientFor` (`lib/aiMode.ts`). Den väljer modell efter uppgiftens nivå, drar krediter från rätt konto och loggar i `AiCall`. Se "AI budget" i `CLAUDE.md`.
- **Bakgrundsarbete:**
  - Outboxen tar notiserna.
  - Agenterna körs när en medlem öppnar arbetsytan.
  - CronJobs i klustret anropar `/api/cron/*` (`chart/templates/app-cronjobs.yaml`). Bara `process-outbox` är påslaget.
- **Utrullning:** push till `main` → Docker Publish → Helm-rendering till `goodtribes-org/deploy` → ArgoCD. Klustret och `goodtribes-secret` sköts av Mattias.

### Datamodellerna per område

| Schemafil | Modeller | | Schemafil | Modeller |
|---|---:|---|---|---:|
| planning-tools | 23 | | organisations | 10 |
| project-workspace | 19 | | milestones-and-sprints | 7 |
| governance | 15 | | identity | 7 |
| scaling-and-partnerships | 13 | | site-content | 6 |
| ai | 12 | | tokens-and-ledger | 5 |
| community | 12 | | chat, moderation | 4 var |
| project-core | 12 | | ai-credits, coach, decisions, fork | 3 var |
| funding, ideas | 11 var | | övriga 11 filer | 16 |

### Dubbla system som översynen hittade

| Område | Vad som finns | Anmärkning |
|---|---|---|
| Uppgifter | `KanbanCard`, `WorkspaceTask` (organisationernas `/work`), `PersonalTodo` och `TodoList`/`TodoItem` | `TodoList`/`TodoItem` används inte |
| Planering | `Milestone`, `PhaseTarget` och sju `Sprint`-modeller | Ligger bredvid tidslinjen och fasgrindarna |
| Fasplaner | `ProjectPlan`, `LaunchPlan`, `PilotEvaluation`, `EstablishmentPlan`, `ScalingPlan` och `ImpactFollowup` | Visas både på egna sidor och på fassidorna |
| AI-gränser | `checkAiRateLimit` (20 anrop per person och timme) | Ligger kvar ovanpå krediterna och andelarna |
| Poster | `FeedPost`, `DreamWallPost` och `BlogPost`, plus `ActivityEvent` som logg | |
| Fasförslag | `ProjectMaturity` och `/api/maturity` | Föreslår nästa fas, liksom grindarna och Strategen |
| Utkast utanför projekt | `LeanCanvasDraft`, `ValuePropositionDraft` och `WhiteboardDraft` | |
| Gamla namn | `SandboxGraduationRequest` och `SandboxHeroSettings` | Är fakturering och Om-sidans pelare |

## Flödet i dag

![I dag: åtta vägar in leder till ett projekt, och varje fas har både en ny fassida och äldre egna sidor.](flode-idag.svg)

Åtta vägar leder in till ett projekt. Varje fas har en fassida (`/ide`, `/uppstart`, `/lansering`, `/etablera`, `/skala`, `/impactfasen`) och dessutom äldre egna sidor för samma sak (rött streckat). Vid sidan av resan finns ytor som inte hör till något steg.

## Förslaget (inte beslutat)

![Förslag: startsidan, idéer, utmaningar och utlysningar leder till Drömguiden; sex fassidor med verktygen inuti; arbetsytan som nav.](flode-forslag.svg)

- **Allt som startar ett projekt går genom Drömguiden:** startsidan, Idéflödet, Utmaningar och Utlysningar.
- **Varje fas har en sida, och fasens verktyg bor där.** Det gäller canvas, intervjuer, planer och utvärderingar.
- **Arbetsytan är navet genom hela resan:** tavla, tidslinje, möten, kanaler och uppdateringar.
- **Sidor som försvinner ur menyerna får en omdirigering**, så att gamla länkar fungerar. Ingen data raderas i det steget.

Det som avgör förslaget är Niklas beslut:
- vilka vägar in som ska finnas kvar
- om kanbankortet ska vara den enda uppgiftsmodellen och om sprintsystemet ska bort
- vad som händer med butiken, Impact-fonden och Hall of Impact så länge det är oklart hur GT tjänas in
- om det som tas bort ska gömmas en tid eller försvinna direkt

Uppdatera bilderna när flödet ändras. De är vanliga SVG-filer och kan redigeras direkt.

## Skissen och målbilden (2026-12-10)

Två klickbara sidor. Öppna dem i en webbläsare: de är fristående HTML-filer utan beroenden utom typsnitt.

- [`sa-hanger-det-ihop.html`](sa-hanger-det-ihop.html) visar hur sajten hänger ihop i dag. Den har 44 klickbara delar med sina sidor, funktioner och tjänster, och 16 grupper av sidor som gör samma sak, som kan visas sida vid sida.
- [`malbild.html`](malbild.html) är förslaget till hur sajten bör se ut. Varje rum visar vilka av dagens sidor som hamnar där. Texten och tabellen över alla sidor finns i [`docs/plans/malbild-2026-12.md`](../plans/malbild-2026-12.md).

Båda byggs från skripten i [`skiss/`](skiss/):

```bash
cd docs/arkitektur/skiss
python3 data.py && python3 gen.py && python3 malbild.py && python3 gen_malbild.py && python3 bygg.py
```

- `data.py` säger vilka sidor som hör till vilken del av skissen och vilka som är dubbletter. Det är där man ändrar när en sida tillkommer eller försvinner.
- `links.json` säger vilka filer som länkar till varje sida. Den togs fram med en sökning i `frontend/src` den 10 december.
- `malbild.py` säger var varje sida hamnar i målbilden och vad som händer med den.
- `gen.py` och `gen_malbild.py` ritar bilderna.
- `mall.html` och `mall_malbild.html` är sidorna som bilderna och datan läggs in i.
