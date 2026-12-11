# Vad vi tar från ChatGPT:s och Googles granskning av målbilden

**Läge: beslutad 2026-12-11.** Niklas beslut står i beslutsloggen i [`malbild-2026-12.md`](malbild-2026-12.md). Viktigast: beslut 6 sa nej till kärnan nedan. Kärnan är i stället från dröm till förverkligat, ensam, med andra eller med AI, och mätetalen är dagar ut ur Drömfasen och dagar till första levererade resultat. Gjord 2026-12-11 på Niklas begäran: gå igenom ChatGPT:s brief ("Målbild 2.0") och Googles feedback på [`malbild-2026-12.md`](malbild-2026-12.md), och se vad som är rimligt att använda. Bedömningen är gjord med en verksamhetsutvecklares, IT-arkitekts och grundares ögon, och varje påstående om koden är kontrollerat mot repot.

## Kort sagt

Båda granskningarna stärker målbilden, på olika sätt:
- **ChatGPT** ger räcken: arbetssätt, skyddsregler, att hålla isär pengar och tokens, acceptanskriterier. Men briefen är skriven utan att ha sett koden, så ungefär hälften av det den kallar nytt finns redan.
- **Google** ger den viktigaste insikten: målbilden ordnar strukturen men säger inget om varför projekten stannar. Det stämmer, och det är där vi ska lägga kraften.

**Slutsatsen:** behåll strukturen (fyra dörrar, en tröskel, fem rum), men gör **vägen från en person till två personer** till målbildens kärna. Resten av förslagen är bra men kommer i rätt ordning, efter det.

## Läget i siffror (publika API:t, 2026-12-11)

| | Antal |
|---|---|
| Publika projekt | 36 |
| varav i Drömfasen | 34 |
| varav skapade i december | 21 |
| Projekt som söker hjälp (`openForHelp`) | 4 |
| Publicerade idéer | 4 |
| Publicerade utmaningar | 0 |
| Publicerade utlysningar | 0 |
| Verifierade impactrapporter | 7 (alla Infos) |

Det här är inte en plattform med ett navigeringsproblem. Det är en plattform före sin kalla start: få användare, nästan inga öppna sätt att hjälpa till, och utbudet från organisationer (utmaningar, utlysningar) är byggt men inte publicerat. Utlysningarna importeras som utkast och väntar på att en site-admin publicerar dem.

## Förslag för förslag

**Bedömningarna:** TA IN = gör det nu. ANPASSA = rätt idé, annan form än föreslaget. SENARE = rätt men fel tid. AVSTÅ = gör det inte.

### Struktur och navigation

| Förslag | Källa | Bedömning | Varför |
|---|---|---|---|
| Navigering efter avsikt: Upptäck, Förverkliga, Organisationer + Mitt GoodTribes | ChatGPT | **TA IN** | Bättre än mina fyra dörrar. "Inbjudningar och länkar" är ingen meny, och "Förverkliga" gör Drömguiden lätt att hitta. |
| Fem rum, publik sida som visningsyta och inte ett sjätte rum | båda | **TA IN** | Samma som målbilden. |
| Drömguiden är en väg in, ingen spärr; spara utkast | ChatGPT | **TA IN** (finns) | Fungerar redan: inget konto förrän "Skapa mitt projekt", svaren sparas i webbläsaren. |
| Drömguiden i fyra steg i stället för fem | ChatGPT | **AVSTÅ** | De fem frågorna är prövade på riktigt (Drömsamtalets områden). Att ändra dem är förändring för förändringens skull. |
| Slå ihop `/org` och `/work` efter kartläggning | båda | **TA IN** | Står redan i målbilden. |
| Hem som kontrollcenter med nästa steg först | båda | **TA IN** | Blir landningen efter Drömguiden (se Första vinsten nedan). |

### Att få igång användarna

| Förslag | Källa | Bedömning | Varför |
|---|---|---|---|
| **Första vinsten** inom fem minuter | Google | **TA IN, ANPASSAD** | Tavlan är inte tom (sju kort per nytt projekt, `lib/ideaStepCards.ts`), men korten är stora och ingen möter personen efter Drömguiden. Gör landningen till Hem med "Din beskrivning är klar. Stämmer den?", och därefter "Vem vill du bolla med?". **Ingen token för vinsten:** AI:n gjorde texten, och tokens betyder röst och vinstandel. Framsteget är belöningen. |
| **En öppen mikrouppgift i varje nytt projekt** | (följer av Google) | **TA IN** | Den viktigaste enskilda ändringen. Drömstegens kort är interna, så den som vill hjälpa har nästan inget att ta. Ett kort som "15 min: läs och tyck till om målgruppen", öppet för alla (`openToPublic` finns), är det A och B möts kring. |
| **Aktiv matchning**: föreslå uppgifter till personer | Google, ChatGPT | **TA IN, I LITEN FORM** | Kompetenser, intressen och "Hitta" i Mitt GoodTribes finns. Push saknas. Börja med veckobrevet (finns, avstängt) med "tre uppgifter som passar dig", efter regler, med samtycke och förklaring. Inte en matchningsmotor: med en handfull öppna uppgifter finns inget att optimera. |
| **Veckovis avstämning** ("vad gör du i veckan / hur gick det") | Google | **SENARE** | Kräver minst två personer för att ge grupptryck. Med ett team på en person blir det coachen igen, och den finns. Bygg när North Star-måttet visar team med två eller fler. |
| **Signalen "jag kör fast" når utanför teamet** | Google | **TA IN** | "Behöver hjälp" finns på korten (`lib/cardHelp.ts`) men meddelar bara ledarna. Låt den också nå mentorer (`Mentor` finns) och synas i Upptäck. Ingen schemaändring. |
| **Playbooks** från lyckade projekt | Google | **SENARE, ETT TEST** | Kortmallar, fassidornas wikimallar och fork finns. En playbook ska komma från projekt som lyckats, och vi har ett: Infos. Skriv en för hand, "Insamling av datorer", och se om någon använder den. |
| **Bryggan till verkligheten**: träffar, checklistor, bildbevis | Google | **ANPASSA, SENARE** | Möten, eventläge och direktintervjuer finns, och Drömfasens kärnarbete (intervjuerna) sker redan utanför skärmen. Kort saknar bilagor (bara chattmeddelanden har filer), så bildbevis är ett nytt fält. Gör det när Lansering börjar användas. |

### Tjänster och modeller

| Förslag | Källa | Bedömning | Varför |
|---|---|---|---|
| Resursmotor: ResourceNeed, ResourceOffer, matchning åt båda hållen | ChatGPT | **ANPASSA** | Behov ja, marknadsplats nej. Bygg ut `neededSkills` till behov med form och tid ("ekonom, 2 tim/mån"), visa dem på projektkorten i Upptäck. Erbjudanden och matchning åt båda hållen först när det finns trafik på båda sidor. En tvåsidig marknad utan likviditet är en tom anslagstavla. |
| Tre nivåer av belägg: självrapporterat, dokumenterat, oberoende verifierat | ChatGPT | **TA IN** | I dag finns två (`ImpactMetric` och verifierad `ImpactReport`). Mellannivån (underlag bifogat, inte granskat) är ärlig och värdefull. Full väg: schemaändring. |
| Hålla isär pengar, budget, Tribe Tokens, GT, AI-krediter | ChatGPT | **TA IN** (finns) | Redan separata ledgers, och krediter visas aldrig i kronor. Behåll som princip. |
| AIProposal, Decision, Evidence som nya modeller | ChatGPT | **AVSTÅ** | Finns: `ProjectRevision` med agent som författare, `ProjectDecision`, `ImpactReport`. Inga parallella modeller. |
| Matchningsmotor som egen tjänst | ChatGPT | **SENARE** | Regelmatchning finns för utlysningar (`fundingMatching.ts`) och partners (`partnershipMatching.ts`). Samma mönster för uppgifter räcker länge. |
| Integritetsvänlig mätning: aggregerat per dag, inga cookies | båda | **TA IN** | Beslut 5 i målbilden. Viktigare nu än innan: vi måste se var folk faller bort. |
| Händelser i resan: första medskapare, första klara uppgift osv. | ChatGPT | **TA IN** | De flesta kan räknas ur data som finns (medlemskap, kort, ActivityEvent) utan ny spårning. |
| Ny färgpalett och formspråk från skisserna | ChatGPT | **AVSTÅ** | Briefen tog artifactens stil för produktens design. Sajten har sitt eget formspråk. |
| Läs hela kodbasen, gap-tabell, prototyper före bygge | ChatGPT | **ANPASSA** | Kartan och skissen täcker nuläget. Prototyperna av Upptäck, Hem och Drömguiden är det värdefulla som återstår, som lokala förhandsvisningar. |
| Sex utvecklingsfaser | ChatGPT | **AVSTÅ som plan** | En plan för ett till två år. Vi behöver en plan till eventet i januari och en efter. |

## Det båda missar

1. **Kall start.** Ingen av dem säger hur plattformen får sina första hundra aktiva människor. Ett digitalt flöde löser inte det. Det gör ett tätt nätverk: ett tema eller en ort där tillräckligt många känner varandra. **Eventet i januari är den chansen**, och eventläget finns. Planera kvällen som ett test av flödet nedan, mät det och gör om.
2. **Organisationer är distributionen.** En organisation som publicerar en utmaning tar med sig sina medlemmar. I dag är noll utmaningar och noll utlysningar publicerade, fast funktionerna finns. Att få en eller två organisationer att publicera en riktig utmaning före eller på eventet ger mer än vilken funktion som helst.
3. **Infos som förebild.** Det enda projektet med verifierad impact. Gör det till exemplet överallt: på startsidan, i Upptäck, som första playbook.
4. **Kostnaden per aktivt projekt.** AI-budgeten ($140/månad) räcker till ett begränsat antal Drömfaser. Om aktiveringen lyckas blir AI-kostnaden nästa flaskhals, och då behövs Stripe och påfyllning av krediter.
5. **Ett mätetal som styr allt.** Tid från skapat projekt till andra människan. Det är det mått alla förslag ovan ska flytta.

## Den kritiska vägen, första tio minuterna

**A, den som skapar en dröm:**
1. Svarar på de fem frågorna i startsidans drömruta, loggar in med länk. Finns.
2. Landar på projektets **Hem**: "Din beskrivning är klar. Stämmer den?" Godkänner eller ändrar. Steg 1 bockas av. *Ny landning.*
3. "Vem vill du bolla drömmen med?" Bjuder in med länk eller mejl. Inbjudan finns, rutan är ny.
4. En öppen mikrouppgift skapas automatiskt och syns i Upptäck. *Nytt kort i `ideaStepCards`.*
5. "Boka första intervjun", med intervjuformulärets länk klar att dela. Finns (#616).

**B, den som vill hjälpa:**
1. Ser mikrouppgiften i Upptäck, i veckobrevet eller på eventets storskärm, med en förklaring: "Du har markerat utbildning."
2. Tar den utan att bli medlem. Finns.
3. Gör klart den, får ett tack från ledaren. Tack (Kudos) finns.
4. Erbjuds att följa projektet eller gå med. **Där får projektet sin andra människa.**

## Ny ordning

**Före eventet i januari, småfixar utan schemaändring:**
1. Drömguiden landar på Hem med "Stämmer beskrivningen?" och "Vem vill du bolla med?".
2. En öppen mikrouppgift i varje nytt projekt.
3. "Behöver hjälp" når också mentorer och syns i Upptäck.
4. Navigeringen efter avsikt (Upptäck, Förverkliga, Organisationer) och att gömma det parkerade, enligt målbildens steg A.
5. Publicera de utlysningar som redan importerats, och få minst en organisation att publicera en utmaning. (Inte kod.)

**Januari–februari, full väg:**
- Mätning per dag utan cookies, och North Star-måttet med tid till andra människan.
- Veckobrevet med uppgifter som passar, med samtycke.
- Behov med form och tid på projekten.
- Prototyperna av Upptäck, Hem och Drömguiden, sedan bygge.

**När mätningen visar att team med två eller fler finns:**
- Veckoavstämning, belägg i tre nivåer, en första playbook, bildbevis på kort, erbjudanden av resurser.

## Beslut för Niklas

Utöver de fem i målbilden:
6. Ska vägen från en till två personer vara målbildens kärna, och tid till andra människan vara mätetalet?
7. Navigeringen efter avsikt: Upptäck, Förverkliga, Organisationer och Mitt GoodTribes?
8. Ska varje nytt projekt få en mikrouppgift som är öppen för alla?
9. Får "Behöver hjälp" nå mentorer utanför projektet?
10. Vem publicerar de importerade utlysningarna, och vilken organisation frågar vi om en utmaning till eventet?
