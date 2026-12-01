# AI-modellerna: gammal mot ny (2026-12-01, #372)

Samma funktioner som sajten använder, körda mot fyra lokala projekt i Idé-fasen med båda modellparen: **Sonnet 4.6 + Haiku 4.5** (gammalt) mot **Sonnet 5.5 + Haiku 5.5** (nytt). Kostnaderna är mätta i loggen (`ai call`, `costMicroUsd`).

## Sammanfattning

| | Gammalt | Nytt |
|---|---|---|
| Fasgrindens underlag (`runGateBrief`, Idé → Uppstart) | 2,1 cent och 15–24 s per projekt | **1,6 cent och 7–10 s per projekt** |
| Målförslag (`suggestSdgGoals`) | **inget svar i 4 av 4** (svaret gick inte att läsa som JSON) | rimliga mål med svensk motivering i 4 av 4, 0,02 cent |
| Coachen med läsverktyg (#402), en fråga i förhandsvisningen | cirka 3,5 cent och 3 anrop | cirka 3,9 cent och 4 anrop, med sökning på sajten |

- **Målförslagen fungerade inte med Haiku 4.5.** Inget av de fyra projekten fick något förslag. Med Haiku 5.5 fungerar de.
- **Grindarna** har samma rekommendation i 3 av 4 projekt. I det fjärde (Utrustningsbiblioteket, där inga intervjuer är gjorda och canvasen är tom) säger den gamla modellen *pausa* och den nya *justera*. Den nya är kortare och mer konkret i nästa steg, och den är 2–3 gånger snabbare.
- Sonnet 5.5 avvisar tvingade verktygsanrop (`tool_choice: tool/any` ger 400, kontrollerat mot API:t). `withModelCompat` skickar dem som `auto` med en instruktion. I jämförelsen kom verktygsanropet på första försöket varje gång.

## Per projekt

### Utrustningsbiblioteket Gottsunda

**Gammalt** – grinden rekommenderar *pause* (16 s)
- Skäl: Inga intervjuer har genomförts och inga canvasfält är ifyllda — projektets hela grund vilar på oprövade antaganden. · Det saknas bevis för att målgruppen upplever problemet, vill ha lösningen eller skulle använda ett lånebibliotek. · Utan detta underlag riskerar Uppstart att designa och pilota en lösning som ingen efterfrågar. · Projektet behöver först genomföra minst 5–10 intervjuer med familjer och eventuellt lokala aktörer i Gottsunda innan en fasgrind är meningsfull.
- Nästa fokus: Genomför intervjuer med föräldrar och barn i Gottsunda för att bekräfta att utrustningsbrist är ett verkligt och upplevt hinder för idrottsdeltagande. · Undersök om det finns lokala organisationer, skolor eller föreningar som kan vara partners i förvaltning och distribution. · Kartlägg om liknande initiativ redan finns i området och vad som i så fall saknas eller kan förbättras.
- Mål: *inget svar*

**Nytt** – grinden rekommenderar *adjust* (7 s)
- Skäl: Inga intervjuer är gjorda, så behovet i Gottsunda är obekräftat. · Canvasfälten är tomma, så det går inte att se vilka antaganden som håller eller har fallit. · Det är billigare att testa behovet nu än att förbereda en pilot på ett antagande. · Idén är konkret och avgränsad, så det är rimligt att ta nästa steg när behovet är prövat.
- Nästa fokus: Intervjua barn, föräldrar och lokala aktörer (t.ex. skola, fritidsgård, föreningar) om hur de får tag på sportutrustning i dag. · Fyll i canvasen och märk varje fält som VET eller ANTAR. · Be Kritikern granska idén och formulera vilka öppna frågor som ska besvaras innan Uppstart.
- Mål: 10, 4, 3, 11, 17 – Projektet syftar till att minska ekonomiska hinder så att barn i Gottsunda kan delta i idrott oavsett familjens inkomst, vilket främst handlar om att minska ojämlikheter (SDG 10), men det bidrar även till inkluderande fritidsaktiviteter och lärande (SDG 4), hälsa genom idrott (SDG 3), tillgängliga lokala samhällsresurser (SDG 11) och samverkan mellan klubbar och fritidsgård (SDG 17).

### Lunch i Sjöstan

**Gammalt** – grinden rekommenderar *adjust* (23 s)
- Skäl: Noll intervjuer genomförda – behov, intresse och betalningsvilja hos äldre, volontärer och kommunen är helt obekräftade. · Den kritiska förutsättningen – formellt godkännande från kommunens måltidsservice för mattransport ut ur skolköket – saknas och kan fälla hela konceptet om den inte löses. · Ansvarsfrågorna kring livsmedelssäkerhet och försäkring behöver svar innan en pilot ens kan planeras. · Utan dessa svar är risken stor att en design sprint i Uppstart bygger på ett fundament som rasar vid första kontakten med kommunen.
- Nästa fokus: Hämta in skriftligt besked från kommunens måltidschef om mattransport är tillåtet och under vilka villkor – detta är go/no-go för hela konceptet. · Genomför 5–8 korta intervjuer med ensamboende äldre (via hemtjänst, pensionärsförening och grannar utanför föreningslivet) för att bekräfta att behovet och intresset är reellt. · Kartlägg livsmedelshygienregler, ansvarsförsäkring och möjliga finansieringskällor (stadsdel, fonder) så att kostnadsbilden är klar innan piloten sätts upp.
- Mål: *inget svar*

**Nytt** – grinden rekommenderar *adjust* (10 s)
- Skäl: Inga intervjuer är gjorda, så varken behov, betalningsvilja eller lösning är prövade med verkliga människor. · Hela matflödet beror på ett godkännande från skolkök och kommun som inte är undersökt och som kan stoppa projektet. · Det är oklart varför projektet behövs jämfört med befintliga initiativ, och hur de mest isolerade nås. · Starka förutsättningar finns: lokal, relationer och målgruppskunskap. Därför bör man testa det oklara först i stället för att stoppa.
- Nästa fokus: Fråga kommunens måltidschef och rektorn om matutlämning är tillåten, med krav, ansvar och skriftligt besked, innan något annat byggs. · Intervjua 8–10 ensamboende äldre, helst några utan hemtjänst eller föreningskontakt, om behov, lunch och hur de skulle hitta dit. · Kartlägg befintliga initiativ i Sjöstan och på stadsdelsförvaltningen och avgör om man samarbetar eller gör något eget.
- Mål: 11, 3, 12, 10, 17 – Projektet kombinerar matsvinnsminskning i skolkök (SDG 12), social isolering bland ensamma äldre (SDG 3 om psykisk hälsa och välbefinnande), lokal gemenskap och inkludering i stadsdelen (SDG 11), minskad ojämlikhet genom att nå de mest utsatta (SDG 10) samt samverkan mellan skola, kommun, föreningar och volontärer (SDG 17).

### Läxhjälp i Gottsunda – pensionerade lärare och nyanlända barn

**Gammalt** – grinden rekommenderar *adjust* (21 s)
- Skäl: Inga intervjuer har genomförts – projektet saknar bekräftelse på att målgruppen faktiskt vill och kan delta under de former som planeras. · Kapaciteten (initiativtagaren + två kollegor som 'nog' vill) är inte säkrad och räcker troligen inte om fler barn tillkommer. · Lokal, finansiering och eventuella samverkanspartners är helt oklara – grundförutsättningarna för Uppstart är inte på plats. · Det positiva: problemet och behovet är välgrundat, och det lilla pilotfallet med grannens barn visar att kärnan i idén håller – projektet är nära continue men behöver ett par veckors fältarbete först.
- Nästa fokus: Intervjua minst tre familjer och bekräfta: Skulle ni komma till läxhjälp i en lokal i närheten? Vad gör att det känns tryggt eller otryggt? · Prata med de två kollegorna och befäst deras åtagande, och undersök om kyrkan eller studieförbundet kan låna ut lokal. · Ta kontakt med bibliotekets läxhjälp för att kartlägga om det finns andra aktörer i Gottsunda – möjliga partners snarare än konkurrenter.
- Mål: *inget svar*

**Nytt** – grinden rekommenderar *adjust* (8 s)
- Skäl: Inga intervjuer är gjorda, så det är okänt om fler barn och familjer vill komma. Det är idéns viktigaste förutsättning. · Lärarbasen är tunn: kollegorna är inte tillfrågade och det finns ingen plan för bortfall. · Det är inte undersökt om det finns andra läxhjälpsaktörer eller om biblioteket kan vara partner. · Behovet och initiativtagarens motivation är tydliga och ett första test är billigt, så det finns skäl att fortsätta efter några intervjuer.
- Nästa fokus: Intervjua 5–8 familjer och barn: varför vill barnen inte gå till biblioteket, och skulle de komma till en ny plats? · Fråga de två kollegorna om de vill och kan delta, och hur ofta. · Prata med bibliotekets läxhjälp och kartlägg andra aktörer. Fråga kyrkan eller studieförbundet om lokal.
- Mål: 4, 10, 11, 3 – Projektet syftar främst till att ge nyanlända barn läxhjälp och stödja deras lärande (SDG 4), samtidigt som det minskar ojämlikhet för nyanlända (SDG 10), bidrar till inkluderande lokalsamhällen i Gottsunda (SDG 11) och motverkar ensamhet bland pensionärer (SDG 3).

### Promenadkompis Hässelby

**Gammalt** – grinden rekommenderar *adjust* (24 s)
- Skäl: Bara en intervju är gjord – det räcker inte för att gå vidare till design sprint och pilot med nuvarande lösningsbeskrivning. · Det bärande antagandet – att äldre vill ha en volontär hem till sig – är direkt ifrågasatt och behöver testas i minst fyra till fem fler intervjuer. · Det är oklart om projektet löser ett gap som Röda Korset inte redan täcker; det måste utredas innan ett eget projekt byggs. · Volontärsidan är helt outforskad – utan bekräftad tillgång till volontärer är matchningsmodellen en öppen risk.
- Nästa fokus: Genomför minst fyra till fem intervjuer med ensamma äldre – fråga öppet hur de ser på att träffa en ny person, och var de helst möts, innan lösningen beskrivs. · Prata med två till tre möjliga volontärer för att förstå vad som motiverar dem och hur mycket tid de realistiskt kan lägga. · Ta reda på varför Röda Korsets kö är lång – saknas volontärer eller kännedom? Svaret avgör om projektet ska byggas fristående eller i samarbete med dem.
- Mål: *inget svar*

**Nytt** – grinden rekommenderar *adjust* (9 s)
- Skäl: Bara en intervju är gjord, och den ifrågasätter kärnan i erbjudandet (främling hemma). · Ingen volontär har intervjuats, så utbudssidan är helt obekräftad. · Det är oklart varför Röda korsets kö finns, och svaret avgör om ni ska bygga något eget. · Problemet (ensamhet, sällan ute) och idén med fast promenadkompis har inte vederlagts, så det finns inget skäl att pivotera eller pausa.
- Nästa fokus: Intervjua minst 4–5 äldre till och fråga hur de skulle känna inför en regelbunden promenadkompis, utan att beskriva lösningen. Testa hem eller träffa ute, till exempel vid kyrkan. · Prata med två möjliga volontärer och undersök vem som matchar dem och hur mycket tid det tar. · Fråga Röda korset varför det är kö, för att se om ni ska bygga eget eller hjälpa dem.
- Mål: 3, 10, 11, 17 – Projektet syftar till att motverka ensamhet bland äldre i Hässelby genom volontärbaserade promenadvänner, vilket främst bidrar till hälsa och välbefinnande (SDG 3), till att minska ojämlikhet och utanförskap för äldre (SDG 10), till inkluderande lokalsamhällen (SDG 11) och till samverkan mellan föreningar, kyrka och kommun (SDG 17).

