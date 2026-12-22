# GoodTribes Blueprint – kärnan

**Version:** utkast till v1.0, 21 december 2026 (#719)
**Ansvarig för innehållet:** Niklas Gunnäs, grundare, inom övergångsordningen
**Bygger på:** *GoodTribes – Product Architecture & Ecosystem Blueprint* v1.0-rc.2 (19–20 december 2026, 6 277 rader). Den finns tills vidare på Codex arbetsgren i `gt-natt-codex/docs/GOODTRIBES_ECOSYSTEM_BLUEPRINT.md`, tillsammans med granskningsrapporten (`BLUEPRINT_REVIEW.md`) och versionshistoriken.
**Status:** förslag. Godkänns av Niklas.

## 0. Hur dokumentet ska läsas

Det fullständiga Blueprint-dokumentet är en målbild för hela ekosystemet, med 24 konceptområden, 142 designprinciper och omkring 1 000 acceptansrader. Det här dokumentet är kärnan: det som ska gälla för allt vi bygger, kort nog att läsas i sin helhet.

Texten har tre nivåer:

1. **Bindande:** grundvärdena (avsnitt 1), principerna (2), begreppen (3) och beslutsregistret (13). Det som byggs får inte gå emot dem.
2. **Riktning:** strukturen, metoden och regelverken (avsnitt 4–12). De beskriver hur produkten ska fungera. Detaljerna avgörs när något byggs, via ett ärende på GitHub.
3. **Målbild:** allt i det fullständiga Blueprint-dokumentet som inte står här. Det är underlag och inspiration, inte en beställning.

Avsnitt 14 visar vad som är byggt, delvis byggt eller bara målbild. Ingen ska behöva tro att en funktion finns för att den står i Blueprint.

**Vid motsägelse** gäller ordningen beslutsregistret (13), sedan den här kärnan, sedan det fullständiga dokumentet. Kända motsägelser i det fullständiga dokumentet står i avsnitt 15.

---

## 1. Vision och grundvärden

**Vi gör goda drömmar verkliga.** GoodTribes hjälper människor att gå från en dröm om en bättre värld till något som faktiskt fungerar. Det går att göra ensam, tillsammans med andra eller med stöd av AI, och resultatet följs upp ärligt.

En människa kan börja från flera håll: med en egen dröm, med ett bidrag till någon annans dröm, eller som företrädare för en organisation som har resurser. Alla vägarna har samma plats i strategin.

**De fyra grundvärdena** är likvärdiga möjligheter för människan. De är aldrig steg i en trappa och blandas aldrig ihop med projektets faser.

| Värde | Betydelse |
| --- | --- |
| Leva gott | Ekonomiska möjligheter och hållbar försörjning. En del av visionen, inte ett löfte om ersättning. |
| Må gott | Välbefinnande, gemenskap och personlig utveckling. |
| Göra gott | Bidra till positiv förändring för andra och för samhället. |
| Dröm gott/stort | Utforska och förverkliga goda drömmar. På engelska *Dream good/big*. |

*Namnet på det fjärde värdet beslutades som "Dröm gott" den 19 december och ändrades på startsidan till "Dröm gott/stort" den 21 december (se 13).*

**Globalt genom möjligheterna, lokalt genom människorna.** Ett ekosystem, utan nationella versioner. Grundvärden, skyddsregler och struktur är gemensamma. Språk, exempel, arbetssätt, valutor och tillgängliga funktioner anpassas lokalt.

---

## 2. Principer

Det fullständiga dokumentet har 142 principer. De här 32 bär resten.

**Människan**
1. **Vi bedömer arbete, inte människor.** Inga betyg, rankingar eller dolda pålitlighetspoäng på personer, någonstans.
2. **Människans möjlighet, inte hennes skyldighet.** Inget optimeras för engagemang. Tillgänglig tid är en ram, inte ett mål.
3. **Frivillighet innebär rätten att säga nej.** Även att avböja, lämna och avstå ska vara enkelt.
4. **Människan agerar, organisationen företräds.** Det syns alltid vem som agerar och i vilken egenskap, och varje betydelsefull handling kan härledas till en människa och ett mandat.
5. **Fråga människor i stället för att övervaka dem.** Upplevelse och belastning undersöks med frivilliga frågor, inte genom att mäta aktivitet.

**Handlingar och information**
6. **Allt sparas automatiskt, men inget görs automatiskt.** Att bekräfta, publicera, skicka en invändning, attestera och rösta kräver alltid en aktiv handling.
7. **Ny information blir inte offentlig utan godkännande**, och information som inte längre får visas slutar visas i alla kanaler.
8. **En datamodell, flera vyer.** Samma sak lagras en gång och visas där den behövs. Status räknas fram och sätts aldrig för hand.
9. **Fråga aldrig efter det systemet redan vet.**
10. **Människan bestämmer över sin uppmärksamhet.** Det enda räknetalet i gränssnittet är "Väntar på mig". Notiser leder alltid till det bakomliggande objektet och skapar aldrig egna uppgifter.

**AI**
11. **AI förstärker människan men tar inte över hennes självbestämmande.**
12. **AI-text märks tills en människa har godkänt den.** Hur innehållet kom till (människa eller AI) är en sak, vad vi vet (Utkast, Antagande, Testat) är en annan.
13. **Regler först, AI när den tillför verklig nytta.**
14. **GoodTribes fungerar fullt ut utan AI.** Ingen funktion får förutsätta AI eller AI-krediter.
15. **AI:s självständighet bygger på tydliga, avgränsade och återkallningsbara mandat.** AI kan utföra arbete men tar aldrig över människans beslutanderätt.
16. **AI:s kostnader ska vara begripliga och möjliga att kontrollera.** Rätten att använda AI är inte automatiskt rätten att använda gemensamma pengar.

**Kunskap och resultat**
17. **En ambition är inte ett resultat**, och en leverans är inte automatiskt en förändring. Språket skiljer det vi vill göra från det vi har gjort.
18. **Ett resultat räknas en gång**, även om det visas från flera håll.
19. **Fasen Impact är inget bevis på samhällsnytta.**
20. **Det som inte fungerade är lika värdefullt att lära av som det som fungerade.**
21. **Kunskap behåller sitt ursprung, sitt sammanhang och sina begränsningar.** Ett testresultat hör till den version och det sammanhang som testades.
22. **Vi gör inte godhet till en tävling.**

**Ekonomi**
23. **Bidrag, erkännande, inflytande, ekonomisk rättighet och juridiskt ägande är fem skilda saker.** Ett bidrag ger inte automatiskt någon av de andra.
24. **Att vilja försörja sig genom att göra gott är inte mindre gott än att arbeta ideellt.**
25. **Människan ska förstå de ekonomiska villkoren innan hon åtar sig arbetet.**
26. **Vi visar inte ekonomiskt värde som ännu inte finns eller inte tillhör människan.**
27. **Ekonomisk styrka ska inte kunna köpa kontroll över den gemensamma styrningen.**

**Trygghet och styrning**
28. **Skyddet står i proportion till handlingens konsekvenser.** Ingen ska behöva be den som orsakar problemet om lov för att få hjälp.
29. **Även den som förvaltar ekosystemet ska kunna granskas.**
30. **Stiftelsen förvaltar ekosystemet för människorna**, inte människorna för ekosystemet.
31. **Beslut fattas så nära arbetet som möjligt** (subsidiaritet).
32. **Tillfällig maktkoncentration under uppbyggnaden ska vara dokumenterad, avgränsad och möjlig att avveckla.** GoodTribes ska kunna leva vidare när grundare och förvaltare byts ut.

---

## 3. Begrepp

Ett begrepp har samma betydelse i gränssnittet, hos AI:n, i dokumentationen och i reglerna. Den fullständiga ordlistan har drygt 90 begrepp. Här är de som används överallt.

| Begrepp | Betydelse |
| --- | --- |
| Dröm | En önskad förändring som någon vill förverkliga. |
| Öppen dröm | En dröm som är publicerad och söker någon som vill ta den vidare. |
| Projekt | Det organiserade sammanhang där en dröm förverkligas. |
| Fas | Ett steg i projektets utvecklingsresa: Dröm, Uppstart, Lansering, Etablera, Skala, Impact. |
| Ruta | Ett fält i Social Lean Canvas, som utvecklas genom Resan. |
| Arbetskort | Gemensamt objekt för en uppgift, en avstämning eller ett beslut. |
| Avstämning | Gemensam granskning och förankring av ett underlag. |
| Beslut | Ett ställningstagande enligt gällande mandat och beslutsregler. |
| Mandat | Befogenhet att handla inom definierade gränser. |
| Behov / Erbjudande | Något ett projekt behöver / något någon är villig att ge. En träff bokar inget. |
| Åtagande | En accepterad överenskommelse om en konkret insats. |
| Bidrag | En faktiskt genomförd insats. Den som bidrar är **medskapare**. Deltagande ger i sig inget ägande. |
| Antagande | Något vi tror men ännu inte har prövat. |
| AI-utkast | Innehåll som AI har formulerat och som ingen människa har bekräftat än. |
| Testutfall | Stödjer, motsäger, blandat eller otillräckligt underlag. Hör till den testade versionen. |
| Resultat | Något som faktiskt har åstadkommits eller observerats. |
| Förändring / Samhällsnytta | Något som blivit annorlunda för människor, samhälle eller miljö / positiv förändring som verksamheten bidrar till. |
| Verifierat resultat | Ett avgränsat resultatpåstående med en dokumenterad verifiering. |
| Syfte och önskad förändring | Canvasrutan med projektets ambition (i koden fortfarande `purpose` och `impact`). |
| Tribe Tokens (TT) | Projektets egna tokens för godkända insatser. Se avsnitt 9. |
| GoodTribes Tokens (GT) | Plattformsgemensamma tokens. Se avsnitt 9. |
| Stiftelsen GoodTribes | Förvaltare av ekosystemet. Inte en central projektledning. |
| GoodTribes.org | Projektet som utvecklar plattformen, med samma rum och metod som andra projekt. |

**Språkregler:** "Donera" används om pengar och "bidrag" om insatser. "Inlägg" skrivs i gemensamma diskussioner och "meddelande" i direktsamtal. "Pilot" används inte som fasnamn (fasen heter Lansering). AI kallas inte produkten: texterna handlar om vad människan får gjort.

---

## 4. Strukturen

**Fyra globala ingångar**

| Ingång | Vad den är till för |
| --- | --- |
| Upptäck | Hitta projekt, öppna drömmar, utmaningar, utlysningar och första uppgifter. En mötesplats åt båda hållen, utan popularitetstävling. |
| Förverkliga | Börja med en egen dröm: Drömguiden, privat eller öppen dröm, eller ett projekt. Fungerar utan konto och utan AI. |
| Organisationer | Organisationer som ställer utmaningar, ingår partnerskap och bidrar med resurser via sina företrädare. |
| Mitt GT | Människans egen arbetsyta: Att göra, Väntar på mig, mina projekt och mina bidrag. Den starkaste integritetsgränsen. |

**Fem projektrum:** Hem, Resan, Arbetet, Teamet, Pengar och beslut. Projektinställningar är en administrativ plats, inte ett rum.

- **Hem** är projektets utgångspunkt utan egen data. Det visar ett regelbaserat nästa steg och vad som väntar.
- **Resan** följer metoden fas för fas.
- **Arbetet** är användarstyrt (tavla, lista, tidslinje) med samma arbetskort som Resan.
- **Teamet** visar människor, kompetenser och behov. AI är en resurs men aldrig medlem och röstar aldrig.
- **Pengar och beslut** samlar beslut, ekonomi och finansiering. GoodTribes är ingen bokföring.

**Tre kolumner:** meny, arbetsyta och kontextpanel. Arbetsytan är alltid bredast, och panelen visar aldrig samma lista som arbetsytan.

**Den publika ytan** är startsidan, en väg in och ingen arbetsyta, samt publika projektsidor med separat arbetsversion och publicerad version. Om GoodTribes är stiftelsens publika förvaltningsyta och ingen femte ingång.

**Gemenskaper** är ett fjärde sammanhang vid sidan av projekt, organisationer och Mitt GT. De är frivilliga och har ingen fas. *Målbild.*

**Elva gemensamma "motorer"** är logiska förmågor, inte tekniska tjänster: projektmetodik, arbetskort, AI och coachning, behov och erbjudanden, åtaganden och bidrag, beslut och mandat, publicering, kunskap och resultat, identitet och behörighet, förtroende och skydd, samt ekonomiska relationer och värdeflöden. De delas av alla sammanhang i stället för att byggas parallellt.

**Mobilen** är en fullvärdig arbetsyta, inte en förenklad vy.

---

## 5. Metoden: Resan och canvasen

**Sex faser:** Dröm → Uppstart → Lansering → Etablera → Skala → Impact. Varje fas har steg och avslutas med en **grind** där projektet väljer att fortsätta, justera, byta riktning eller pausa. Kriterierna visas och beslutet registreras, men ingenting tvingas fram. I koden heter Dröm fortfarande `IDEA` och Lansering `PRODUCTION`.

**Social Lean Canvas** (socialleancanvas.com, CC BY-SA, där attributionen ska stå kvar) är kärnan. Fälten i Resan *är* canvasrutorna, så det finns ingen separat projektbeskrivning som kan glida isär.

**Status per ruta räknas fram, den sätts aldrig för hand:**

| Status | Betydelse |
| --- | --- |
| Ingen | Inget innehåll. |
| Utkast | Påbörjad men inte bekräftad. |
| Antagande | Bekräftad av teamet, eller av grundaren när hon är ensam. Fortfarande inte prövad. |
| Testat | Prövad mot verkligheten, med utfall och underlag. |
| Valt | Ett val, till exempel globala mål, inte ett antagande. |

- **En ensam grundare kan alltid gå vidare.** Samarbete uppmuntras men är aldrig ett villkor. Hennes bekräftelse ger Antagande, aldrig "vi vet".
- **Ändras innehållet** går rutan tillbaka till Utkast. Testresultatet stannar hos den version som testades.
- **AI-text är aldrig ett antagande** förrän en människa har bekräftat den.

**Arbetet bakom en fas är synligt:** varje kort hör till en fas och ett steg, och grindarna visar vad som är gjort och vad som återstår. Det visas och registreras, men det **tvingas aldrig fram**.

---

## 6. Arbete, beslut och mandat

- **Arbetskort** är det gemensamma objektet för uppgifter, avstämningar och beslut. Kolumnen "Granska" och markeringen "Behöver hjälp" finns i Arbetet.
- **Väntar på mig** är en gemensam lista för det personen behöver ta ställning till: avstämningar, beslut, granskningar och förfrågningar. Förfrågningar märks "Förfrågan till dig", är frivilliga och visas aldrig som försummade (P1-1).
- **Fyra beslutsformer:** eget initiativ, delegerat mandat, avstämning och formellt beslut. Ett beslut gäller från det att det fattas, och teamet reagerar efteråt. Arbetet stannar aldrig för att alla ska rösta om allt. När invändningarna väger tillräckligt tungt (en tredjedel av projektets TT) blir det en omröstning, och grundaren kan driva igenom beslutet om hen valt veto när projektet startade: inget, så länge hen gjort mest av arbetet (förvalt) eller alltid. Valet syns för alla och kan bara lättas senare (Niklas, 22 december; inte byggt, #917). Tystnad räknas inte som ett ja, så det finns ingen tidsgräns för godkännande.
- **Mandat kan inte härledas ur en roll av sig självt.** Vem som får besluta om vad står i en beslutsordning, som aldrig ändras retroaktivt.
- **Projektets beslutsordning är TT-viktad:** de som bidragit med godkända insatser väger tyngre i projektets omröstningar (Niklas, 22 december). Utöver det ger ett bidrag ingen beslutanderätt, och AI-agenternas tokens väger inte.

---

## 7. AI

AI är ett verktyg i projektet, aldrig ett villkor för det.

- **Coachen** är en och samma AI-identitet i flera sammanhang, men med olika åtkomst. Ett samtal i Mitt GT når aldrig projektet. Tipsen styrs av regler, och modellen anropas först när någon ber om hjälp. Coachen talar om att den inte är en människa.
- **AI-agenter** arbetar i namngivna roller. De föreslår, skriver utkast i tomma fält och lägger kort i Granska. De publicerar, raderar, bjuder in, röstar, flyttar pengar eller tokens och fattar beslut aldrig på egen hand.
- **Enda undantaget från "inget automatiskt":** importerade utlysningar får publiceras automatiskt, med en ansvarig person, källkontroll, logg och möjlighet att återkalla. Automatiken stoppas vid varje bortfall (P1-3).
- **Kostnaden:** AI betalas av projektets krediter, av gemensamma pooler med månadstak och av ett tak för hela sajten. Det finns **ingen personlig AI-budget** (beslut 6 december). Krediter ger aldrig mandat.
- **Allt fungerar utan AI.** Ett projekt utan krediter är fullt användbart.

---

## 8. Resultat och impact

- **En resultatkedja:** ambition → aktivitet → leverans → resultat → förändring. Varje led är något annat än nästa.
- **Inga summor som dubbelräknar.** Kumulativa uppgifter läggs aldrig till periodens. Vi visar siffror som de rapporterades och låter läsaren räkna.
- **Verifiering gäller ett specifikt påstående**, inte en människa eller en hel verksamhet. Det finns en gemensam sanningskälla.
- **Stöd in är inte effekt ut.** Bidrag, sponsring och erbjudna resurser redovisas separat från levererad nytta. Det gäller även en organisations resurser: erbjudet, mottaget och utdelat hålls isär och kallas aldrig effekt.
- **Negativa och oväntade resultat** dokumenteras och är värdefulla.

---

## 9. Ekonomi och tokens

**Gäller i dag:**
- **Tribe Tokens (TT)** ges för godkända insatser i ett projekt. De väger i projektets omröstningar, och i kommersiella projekt kan de ge en andel av vinsten enligt projektets villkor. AI-agenternas tokens förvaltas av Stiftelsen GoodTribes, utan röst och utan vinstandel.
- **GoodTribes Tokens (GT)** präglas inte längre automatiskt av TT (beslut 7 december, #527). Befintliga GT finns kvar. Hur GT tjänas in framöver är inte beslutat.
- **Inget köp av tokens** förrän frågan om röstmakt är utredd (beslut 19 december, ops#9).
- **Inga riktiga betalningar** går genom plattformen förrän Stripe är driftsatt (ops#9). Insamlingar hanteras som manuella löften.

**Riktning:**
- Inflytande ska inte bygga på vinst, och de som bidrar ska ha en röst (Niklas ställningstagande 7 december, inte formellt beslut).
- Människan ska förstå de ekonomiska villkoren innan hon åtar sig något. Ideellt och betalt arbete är likvärdigt.
- TT och GT får inga nya ekonomiska egenskaper innan juridiken är utredd.

**Målbild som kräver utredning:** Impact-fonden, personligt framtidskapital, fördelning av överskott och bolagsstruktur (grind C).

---

## 10. Förtroende, säkerhet och integritet

- **Inga personbetyg.** Skyddet riktas mot handlingen, inte mot människans hela tillvaro.
- **Rapportering** av regelbrott och missbruk ska vara möjlig, och skyddade ärenden hålls skyddade. Granskningsrådet finns. Rapportering utan konto är målbild.
- **Ett utkast är privat** tills grundaren publicerar det. Det som inte får visas slutar visas överallt.
- **Integritetsgränser mellan sammanhang:** en organisations företrädare ser organisationens erbjudanden men aldrig teamets interna underlag. Coachsamtal i Mitt GT når aldrig projektet. En inloggningsnyckel lämnar aldrig servern.
- **Barn och personer i utsatta situationer** har särskilt skydd. Frågan om eget konto och vårdnadshavares samtycke utreds (grind A, se 13 och 15).

---

## 11. Styrning och stiftelsen

- **Stiftelsen GoodTribes förvaltar ekosystemet.** Den är ingen central projektledning.
- **Tre styrningslager:** människan och projektet, gemensamma beslutsramar, och stiftelsens formella förvaltning. Beslut fattas så nära arbetet som möjligt.
- **Deltagarbeslut** sker inom en beslutsram som ett behörigt organ har fastställt i förväg. De binder inte stiftelsen av egen kraft.
- **Övergångsordning:** under uppbyggnaden leder grundaren konceptutvecklingen, behöriga organ fattar formella beslut och användarnas synpunkter är rådgivande. Ordningen ska vara dokumenterad, ha villkor för avveckling och avslutas genom beslut av ett behörigt organ. Stadgarna är godkända av myndigheten och svåra att ändra, och enligt dem utser Niklas styrelsen.
- **GoodTribes.org** utvecklas som ett eget projekt med samma metod som andra.

---

## 12. Juridiska grindar

Det fullständiga dokumentet har en samlad lista med omkring 40 juridiska frågor i tre grindar:

| Grind | När frågan måste vara löst | Exempel |
| --- | --- | --- |
| **A** | "Före första publika lansering" | stiftelsens ändamål och skattestatus, ansvarig juridisk person för pengar, gränsen mellan ideellt arbete och anställning, personuppgifter och barn, rapportering och oberoende prövning, AI-leverantörernas villkor, e-postutskick, ägande av plattform och data, teknisk kontinuitet |
| **B** | Före den berörda funktionen aktiveras | betaltjänster och insamling, TT och GT, fördelning av gemensamma medel, fysiska aktiviteter, mentorskap, mötesinspelning, ersättning och skatt, internationell verksamhet |
| **C** | Före den långsiktiga ekonomiska visionen | bolagsstruktur, ägande och inflytande, överskott, finansiell reglering av framtida värde, personligt framtidskapital, Impact-fondens konstruktion |

**Utgångspunkten (Niklas, 22 december):** "Vi ska utgå från vilken lösning som är bäst för att nå vårt mål och inte juridiken. Om svensk juridik är ett hinder får vi hitta en annan lösning." Målet är världens bästa och effektivaste lösning för att hjälpa människor att göra världen bättre, öppen för alla. Juridiken styr alltså inte hur lösningen utformas. Grindarna är en lista över vad som behöver lösas för att lösningen ska kunna användas lagligt, och där svensk rätt hindrar söks en annan väg, till exempel en annan juridisk konstruktion. Grind A är därmed ingen spärr för att bygga eller visa plattformen.

---

## 13. Beslutsregister

Det här är de beslut som är fattade. De går före allt annat i Blueprint.

| Datum | Beslut |
| --- | --- |
| 2026-12-06 | AI-resurser: ingen personlig AI-budget. Stiftelsen förvaltar och projektet bestämmer. AI-agenter är en del av GoodTribe utan röst. |
| 2026-12-07 | Ställningstagande, inte formellt beslut: inflytande ska inte bygga på vinst, och de som bidrar ska ha en röst. Fakta ur stadgarna: de är godkända av myndigheten och svåra att ändra, och Niklas utser styrelsen. GT:s roll är inte beslutad. |
| 2026-12-07 | TT präglar inte längre GT (#527). |
| 2026-12-09 | Fas 1 heter Dröm ("Från dröm till verksamhetsidé"). Idéflödet går upp i Drömfasen som öppna drömmar. |
| 2026-12-11 | Översynens beslut 1–10. Beslut 6: kärnan är från dröm till förverkligat som gör världen bättre, och en person kan göra det ensam eller med AI, så vi bygger aldrig som om ett team krävs. Mätetal: antal dagar ut ur Drömfasen och antal dagar till första verifierade levererade resultat. |
| 2026-12-19 | P1-1: Väntar på mig är en gemensam lista med märkta, frivilliga förfrågningar. |
| 2026-12-19 | P1-2: Gemenskap är huvudregelverk för aktiviteter, idéverkstaden och gemenskapen som sammanhang. Kommunikation äger diskussionskomponenten. |
| 2026-12-19 | P1-3: importerade utlysningar får publiceras automatiskt med ansvarig, källkontroll, logg och återkallelse. Inget annat får det. |
| 2026-12-19 | Grundarens bekräftelse av Syfte ger Antagande, inte "vi vet". |
| 2026-12-19 | Ingen generell åldersgräns för eget konto i målbilden. Användarvillkorens "minst 16 år" gäller tills Niklas tagit ställning till vårdnadshavares samtycke under 13 år. |
| 2026-12-19 | Köp av Tribe Tokens utreds innan Stripe slås på (ops#9). |
| 2026-12-19 | Demoprojektet på eventet den 27 januari är GoodTribes.org. Inga testprojekt avpubliceras. |
| 2026-12-19 / 21 | Det fjärde värdet: "Dröm gott" (19 december), "Dröm gott/stort" och "Dream good/big" på startsidan (21 december). |
| 2026-12-20 | Arbetsytan i tre kolumner är på för alla. |
| 2026-12-22 | Statusen per ruta: en bekräftad eller testad ruta blir Utkast igen när texten ändras, och AI-text är Utkast tills en människa bekräftar den. Teamet får en notis när en bekräftad ruta ändras (#909, #914). |
| 2026-12-22 | Lösningen styrs av målet, inte av juridiken. Där svensk rätt hindrar söks en annan lösning (se 12). |
| 2026-12-22 | Projektets omröstningar är TT-viktade, och det är projektets beslutsordning. |
| 2026-12-22 | Beslut gäller direkt. Tillräckliga invändningar leder till omröstning. Ingen tidsgräns där tystnad räknas som ja. Grundaren väljer vid starten om hen har veto: inget, så länge hen gjort mest av arbetet (förvalt) eller alltid. Valet syns för alla och kan bara lättas senare (#917). |
| 2026-12-22 | Det fjärde värdet heter "Dröm gott/stort" ("Dream good/big") överallt (#916). |
| 2026-12-22 | Åldersgränsen för eget konto är 13 år (#916). |

---

## 14. Byggt, delvis byggt eller målbild

Läget den 21 december 2026 (produktionen kör `main`). **Byggt** betyder att funktionen finns och används. **Delvis** betyder att ett väsentligt steg återstår. **Målbild** betyder att besökaren inte ska förvänta sig funktionen.

| Område | Läge | Kommentar |
| --- | --- | --- |
| Startsida, Drömguiden och privat eller öppen dröm | Byggt | Drömguiden sparar det man skrivit och fortsätter där man slutade. |
| Resan med sex faser, steg, grindar och grindbeslut | Byggt | |
| Social Lean Canvas, Kundmodell och Impactmodell | Byggt | Statusen per ruta följer en äldre modell. Utkast, Antagande, Testat och Valt per version är **delvis**. |
| Arbetsytan i tre kolumner, Hem och stöd i steget | Byggt | |
| Arbetet: tavla, lista och tidslinje, Granska och Behöver hjälp | Byggt | |
| Väntar på mig, Mitt GoodTribes och Att göra | Byggt | |
| Beslut med reaktioner och invändningar som blir omröstning | Byggt | |
| Första uppgifter, behov, utmaningar, utlysningar och partnerskap | Byggt | |
| Organisationers företrädare följer sina resurser (L6) | Byggt | Organisationens egna fem rum är **målbild**. |
| Coachen och AI-agenter med krediter, pooler och sajttak | Byggt | Agenterna har sex roller, och Blueprint beskriver fem funktionella roller. |
| Publikt API, webhooks och egen assistent via MCP | Byggt | |
| Impactrapporter med verifiering, utan summor | Byggt | En samlad resultatmotor med återkoppling är **målbild**. |
| TT, fasbonus och omröstningar viktade efter TT | Byggt | TT-viktning är projektets beslutsordning (22 december). Grundarens veto är inte byggt (#917). |
| Betalningar via Stripe | Målbild | ops#9 |
| Impact-fonden och personligt framtidskapital | Målbild | Grind C |
| Gemenskaper, aktiviteter och mentorskap som eget sammanhang | Målbild | |
| Rapportering utan konto och oberoende prövning | Målbild | Grind A |
| Lokal etablering i flera länder | Målbild | |

---

## 15. Att avgöra före v1.0

Niklas tog ställning till de sju motsägelserna den 22 december (se 13):

1. **Åldersgräns:** 13 år.
2. **Personlig AI-budget:** ingen (beslutet 6 december).
3. **Avstämningens tidsgräns:** ingen. Beslut gäller direkt, invändningar kan leda till omröstning, och grundaren väljer vid starten hur mycket veto hen har.
4. **Coachen och AI-anrop:** som byggt. En regelbaserad mening i hörnet, och modellen anropas först när dialogen öppnas.
5. **Det fjärde värdets namn:** "Dröm gott/stort" överallt.
6. **TT och inflytande:** TT-viktade omröstningar är projektets beslutsordning.
7. **Grind A:** målet styr, inte juridiken (se 12).

Kvar att göra: rätta det fullständiga dokumentet efter besluten, och bygga grundarens veto (#917).

---

## 16. Hur dokumentet hålls aktuellt

- **Ändringar** görs via PR med ett ärende, som allt annat. Beslutsregistret (13) uppdateras samma dag som ett beslut fattas.
- **Avsnitt 14** uppdateras när en funktion går från målbild till byggd.
- **Det fullständiga Blueprint-dokumentet** ändras bara när ett nytt beslut kräver det. Det är underlag och ska inte hållas i takt rad för rad.
- **Ansvar:** Niklas äger innehållet. Claude håller avsnitt 13 och 14 i takt med koden. Codex granskar produkt, språk och design.
