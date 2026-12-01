# Åtgärdsrapport GoodTribes.org – mål: världsklass 14 december

*Sidgranskning 2026-12-01: 84 sidor på dator (1440 px) och mobil (390 px), granskade av Claude Opus 5.5 mot skärmbilder, sidtext och automatiska kontroller. Lokalt med testdata, publika sidor utloggad, arbetsyta och admin inloggad som site-admin. Kostnad cirka $9.*

## 1. Läget i tre meningar

83 sidor har granskats och fått snittbetyget 5,3. Ingen sida når över 7, och granskningen gav cirka 860 fynd, varav 13 kritiska. Grunden är stark: tonen är varm, fasmodellen Idé → Impact är tydlig, den verifierade impacten är förtroendeskapande och drömguiden är bra. Men samma fel upprepas på nästan varje sida, främst sidfoten, den fasta bottenmenyn, avklippta titlar och rå HTML, engelska rester, grå småtext och tomma lägen utan nästa steg. Därför försvinner de flesta fynden med ett fåtal komponentfixar. Börja med de kritiska punkterna (avsnitt 3) och ta sedan mönstren i ordning (avsnitt 2).

---

## 2. Genomgående mönster (sorterade efter effekt per arbetsinsats)

### 1. Sidfoten – en komponent, rättas på ett ställe · **S**
- **Fel:** Namnet stavas ”Goodtribes”/”Goodtribes.org” och e-postadressen skrivs ”Info@goodtribes.org”. En pennikon ✎ läcker ut vid ”TJÄNSTER”. ”Hall of Impact” och ”Academy” står på engelska. Texten är ljusgrå 12–13 px med för låg kontrast, och länkarna har för små tryckytor på mobil. Länken heter ”Ge förbättringsförslag” fast sidan heter ”Ge förslag”. Språkväljaren finns dubbelt, och på mobil finns ett tomrum där logotypen borde vara.
- **Åtgärd i Footer-komponenten:**
  - Texten blir ”GoodTribes är en ideell stiftelse … Stiftelsen driver GoodTribes.org …” och adressen ”info@goodtribes.org”.
  - Pennikonen visas bara i redigeringsläge för admin, med aria-label ”Redigera länkar”.
  - Ge tjänsterna svenska namn, till exempel ”Akademin” och ett svenskt namn för Hall of Impact. Fynden föreslår ”Impactgalleriet”, ”Impactväggen” och ”Våra resultat”, så välj ett.
  - Textfärg minst #5f6b66 (4,5:1) i 14 px, och länkar minst 44 px höga på mobil.
  - Länken byter namn till ”Ge förslag”, och språkväljaren finns bara på ett ställe.
- **Omfattning:** 101 fynd på cirka 75 sidor: about#9, about#11, academy#7, activity#9, arbetsyta#12, arbetsyta#13, calendar#9, challenge#8, challenges#7, code-of-conduct#9, #10, #11, customer-model#9, dashboard#11, dream-wall#8, #9, etablera#8, #9, feed#13, funding#11, #12, granskningsradet#7, #8, hall-of-impact#12, how-it-works#6, #7, ide#11, idea#10, ideas-new#9, ideas#11, ideaverkstad#6, #7, impact-fond#6, #7, impact-model#11, impact#13, impactfasen#10, interviews#8, #9, lansering#12, lean-canvas#9, login#6, #7, member#11, members-admin#8, #9, members#6, mentors#6, messages#10, micro-tasks#10, my-goodtribes#15, not-found#5, #6, #7, notifications#12, org#9, polls#8, privacy#6, #10, #11, profile#9, project-en#13, project-faq#10, project-in#13, project-kommentarer#6, project-stod#11, project-teamet#7, project-uppdateringar#8, #9, project#11, projects-new-out#9, projects-new#8, #9, projects#12, search#6, #7, #8, settings#10, shop#7, #8, site-admin-funding-calls#12, site-admin-projects#10, site-admin#9, #10, skala#8, #9, skill#9, sprints#9, suggestions#2, #6, #7, terms#3, #8, tidslinje#10, tokens#8, #9, uppstart#13, utlysning#10, utlysningar#11, wiki-page#12, wiki#9.

### 2. Fasta och flytande element täcker innehåll · **S**
- **Fel:** Bottenmenyn (Att göra/Mina projekt/Kalender/Coachen) och den fasta raden ”Hjälp till” täcker innehåll, knappar, Spara och sidfot. De flytande knapparna Coachen och Hjälp täcker ”Klar”, färgförklaringen och ”Öppna tavlan”.
- **Åtgärd i app-skalet:**
  - Lägg `padding-bottom: calc(<menyhöjd> + env(safe-area-inset-bottom))` på allt innehåll.
  - Ge bottenmenyn en tydlig överkant eller skugga, och dölj den när tangentbordet är öppet.
  - Ge innehållet bottenmarginal motsvarande flytknappen, så att den aldrig täcker text.
  - Fäst projektets fasta rad i skärmens nederkant i stället för under flikarna.
  - Låt alla fyra flikar rymmas inom 390 px.
- **Omfattning:** 30 fynd: activity#8, calendar#2, edit#10, feed#12, files#5, ideas-new#4, impact-model#10, impactfasen#1, #11, interviews#5, legal-type#9, market-scan#4, members-admin#10, messages#6, my-goodtribes#12, notifications#11, polls#5, project-en#2, project#5, roadmap#4, settings#9, shop#6, site-admin-projects#2, site-admin-users#5, site-admin#3, start-in#1, tasks#4, ide#1, lean-canvas#1, uppstart#9.

### 3. Datum, belopp och tal – en formateringshjälpare · **S**
- **Fel:** Datum visas som ISO (2026-09-05), ”04 Oct”, ”9/5/2026”, ”107d”, ”1 dec.” och ”juni 2026”. Belopp visas som ”500 tkr”, ”3 mkr”, ”5%”, ”50000”, ”ca 147 515 528 kr”, och ”1 000” bryts mellan siffrorna.
- **Åtgärd i `formatDate`/`formatNumber`:**
  - Datum skrivs ”1 december 2026”. I tabeller räcker ”10 okt. 2026” med hela datumet i title.
  - Relativ tid används upp till 7 dagar och därefter datum.
  - Belopp skrivs ”500 000 kr”, ”3 miljoner kr” och ”5 %”, med hårt mellanslag i tusental och före ”kr”.
  - Avrunda med ”ca”, till exempel ”ca 147,5 miljoner kr”.
  - På engelska skrivs ”5 Sep 2026”.
  - Juridiska sidor anger ”Senast uppdaterad: 1 juni 2026”.
- **Omfattning:** 25 fynd: challenge#3, edit#5, impact#3, project#6, project#10, project-in#3, #6, project-en#5, site-admin-users#2, site-admin#1, site-admin-funding-calls#9, tasks#5, idea#5, notifications#10, project-stod-in#9, project-stod#9, privacy#8, terms#7, code-of-conduct#4, roadmap#8, utlysningar#5, #10, funding#8, #9, lansering#7.

### 4. Råa titlar och utdrag – en render- och utdragsfunktion · **M**
- **Fel:** Titlar kapas mitt i meningen utan ellips (”… så att barn i Vällingby kan”). Etiketter klistras ihop med texten (”Drömmen Jag vill …”). Rå HTML (`<p>`, `<h3>`) och rå markdown (`**…**`) syns, och beskrivningar är identiska med titeln.
- **Åtgärd:**
  - Bygg en gemensam `excerpt()` som strippar HTML, tar bort fältetiketterna Drömmen/Problemet/Öppna frågor, kapar vid ordgräns med ”…” och klarar line-clamp på 2–3 hela rader.
  - Dölj beskrivningen när den är lika med titeln.
  - Rendera markdown i wikin.
  - Långsiktigt: be om ett kort projektnamn när projektet skapas, med knappen ”Föreslå titel”, och sluta kapa titlar när de sparas.
- **Omfattning:** 18 fynd, varav 2 kritiska: profile#1, skill#1, dashboard#1, #2, feed#2, #3, ideas#1, member#4, notifications#4, profile#3, projects#4, site-admin-projects#5, start-en#3, start-in#2, start#3, wiki-page#2, wiki#2, challenge#2.

### 5. Mobilhuvudet i projekten · **S**
- **Fel:** Två identiska pratbubblor, sju ikoner utan text och inget projektnamn eller fas. På dator saknas tooltips på huvudets ikoner.
- **Åtgärd i ProjectTopbar (mobil):**
  - Ta bort den dubbla pratbubblan, eller ge ikonerna olika utseende och etiketterna ”Projektchatt” och ”Meddelanden”.
  - Visa högst 4 ikoner med tryckyta 44×44 och aria-label. Resten flyttas till ☰.
  - Visa projektet som ”Testprojekt Stegkort · Idé 1/5”.
  - På dator: tooltips och aria (”Sök”, ”Meddelanden”, ”Mitt GoodTribes”), och ta bort den dubbla hem-ikonen.
- **Omfattning:** 24 fynd: activity#4, customer-model#4, #5, etablera#5, files#8, ide#8, impact-model#7, impact#11, impactfasen#8, interviews#10, lansering#8, lean-canvas#4, market-scan#5, members-admin#5, polls#6, skala#6, sprints#7, tasks#11, tidslinje#9, tokens#7, uppstart#10, wiki-page#9, dashboard#12, my-goodtribes#16.

### 6. Projekthuvudet och SDG-märket · **M**
- **Fel:** Citatet i gradientbilden upprepar beskrivningen ordagrant. Agenda 2030 visas som 17 oläsliga, mest grå rutor, och olika mål visas på olika ställen. ”Arbetsyta” och ”Din fasresa” syns för utloggade. Teamet visas bara som ”T”. Flikraden kapas utan att det syns att den går att scrolla, knapparna är 38 px och ”✓ Medskapare” är trång. På kort och uppgifter visas SDG som nakna siffror eller med engelsk text.
- **Åtgärd:**
  - **ProjectHeader:**
    - Visa citatet bara om det skiljer sig från beskrivningen. Annars visas projektbild, initial eller nyckeltal, och huvudet görs lägre på undersidorna.
    - Visa ”Arbetsyta”, ”Din fasresa” och checklistan bara för teamet. Besökare ser ”Fas: Impact” med en kort förklaring.
    - Visa teamets namn och roll.
    - Ge flikraden toning i kanterna och scrolla den aktiva fliken in med luft.
    - Gilla/Följ/Dela får 44 px och SVG-ikoner, och knappen skrivs ”✓ Du är medskapare” med padding.
  - **SdgBadge:**
    - Visa bara projektets valda mål, samma uppsättning överallt.
    - Använd svenska ikoner med namn, till exempel ”4 God utbildning”, med aria-label ”Mål 10: Minskad ojämlikhet”.
    - Rubriken blir ”Agenda 2030” utan kolon.
- **Omfattning:** 57 fynd: project#2, #3, #4, #8; project-en#3, #4, #7, #9, #10, #11, #12; project-faq#3, #5, #6, #7, #8, #9; project-in#2, #8, #9, #12; project-kommentarer#1, #2, #3, #7, #8; project-stod-in#3, #4, #6, #7; project-stod#4, #5, #6, #7, #10; project-teamet#1, #5, #6, #8, #9; project-uppdateringar#2, #3, #4, #5, #6, #7; micro-tasks#2, start#9, start-in#9, start-in#10, start-en#9, ideas#6, utlysning#6, utlysningar#9, impact#9, hall-of-impact#11, projects#11.

### 7. Drömflödet: startsidans hjälte och guiden · **S**
- **Fel i guiden:** Rubriken frågar efter problemet medan hjälptexten frågar efter visionen. Introt säger ”fem frågor” men räknaren visar 7 steg. ”DIN DRÖM” och ”DRÖMMEN” staplas, och ingen h1 finns. Utloggade får inte veta om svaren sparas. ”Tillbaka” visas gråad i steg 1, citattecknen är raka och en skuggrand syns i högerkanten.
- **Fel i hjälten:** Samma fråga ställs två gånger, ”Starta ett projekt” konkurrerar med fältet, pilknappen ser inaktiv ut och liveflödet upprepar och klipper poster.
- **Åtgärd:**
  - **Guiden:**
    - Rubrik ”Hur ser världen ut om du lyckas?” och hjälptext ”Beskriv förändringen du drömmer om. Den får gärna vara stor.”
    - Introt blir ”Sju korta steg: fem frågor om din idé och två snabba val.”
    - h1 ”Starta din dröm” och en enda etikett ”Drömmen · 1 av 7”.
    - För utloggade: ”Du behöver inget konto för att börja …” (anpassa texten efter hur det faktiskt fungerar).
    - Dölj Tillbaka i steg 1 och skriv ”Vill du hellre fylla i allt på en sida? Gå till snabbstart”.
    - Använd svenska ”…”, en minimal sidfot (Villkor, Integritet, SV/EN) och ingen skugga när panelen är stängd.
  - **Hjälten:**
    - Ta bort ”Starta ett projekt”. Pilknappen blir ”Fortsätt →” i full orange.
    - Kortets rubrik blir etiketten ”Beskriv din dröm med en mening”, och ”Vill du hellre hjälpa till?” blir en textlänk.
    - Liveflödet: slå ihop dubbletter, tona kanterna med mask, lägg till paus och respektera prefers-reduced-motion.
    - Rätta ”Steg 1 av 6” (start#14).
- **Omfattning:** 28 fynd: ideas-new#1, #2, #3, #6, #7, #8; projects-new-out#1, #2, #3, #4, #5, #8; projects-new#1, #2, #3, #5, #6, #7; skala#7; start#1, #2, #4, #13, #14; start-in#3; start-en#1, #2, #8.

### 8. Canvasrutan: neutralt tomt läge och synlig hjälp · **S**
- **Fel:** Tomma rutor har röd ram, så sidan ser ut som valideringsfel. Hjälpen gömmer sig i den grå raden ”Vill du ha hjälp? Byt till Ge oss förslag”. Platshållaren ”Tomt — klicka här för att fylla i.” är 11 px, ljusgrå och kursiv, och förklaringen bryts så att ”Tomt” hamnar ensamt på en rad.
- **Åtgärd i CanvasCell och CanvasHeader:**
  - Tomma rutor får streckad grå ram och plustecken. Rött används bara för riktiga fel, och förklaringen heter ”Inte ifyllt än”.
  - Placera förklaringen överst och vänsterställd.
  - Lägg en knapp vid rubriken, ”Föreslå innehåll”, med undertexten ”Vi gör ett utkast som du sedan kan ändra”.
  - Platshållaren blir rutspecifik, till exempel ”Vilket problem vill ni lösa?”, eller ”Fyll i …”, utan ordet ”klicka”. Text minst 13 px med 4,5:1.
- **Omfattning:** 19 fynd: customer-model#1, #3, #6, #8; ide#2, #4, #9; impact-model#2, #3, #5, #9; lean-canvas#2, #3, #6, #7; uppstart#2, #3, #7, #12.

### 9. Språk: ordlista, i18n-kontroll och inget AI-prat · **M**
- **Fel:** Oöversatta nycklar och engelska ord: ”Delete project”, FN-målen och kategorierna på engelska, Tokens, Todo, Deadline, Kanban, Gantt, Next, FAQ, Shop, Design Sprints, Jobs to be done, Swimlanes, Showstopper, SDG, Community och kudos. ”Bidragsgivare” och ”volontärer” används i stället för medskapare. Texterna gör dessutom AI till produkten: ”AI-guiden”, ”AI-krediter”, ”(Förslag från AI:n …)”, ”Framtagen av AI:n”, AI-märket på korten och ”skriv @AI”.
- **Åtgärd:**
  - **Ordlista:**
    - Todo → Att göra, Deadline → Slutdatum, Kanban → Tavla, Gantt → Tidsplan, Next → Nästa.
    - FAQ → Vanliga frågor, Shop → Belöningar, Design Sprints → Designsprintar, Jobs to be done → Kundens behov.
    - Swimlanes → Gruppera efter område, Showstopper → Blockerande, SDG → globala mål, Community → Gemenskap.
    - Delete project → ”Ta bort projektet”.
    - Kategorierna Teknik/Miljö/Utbildning/Kultur/Samhälle/Hälsa/Annat och FN-målen med svenska namn och nummer.
    - bidragsgivare/volontärer → medskapare.
    - Tokens: fynden föreslår både ”Poäng” och ”Krediter”. Grundaren väljer ett ord som används överallt.
  - **CI:** En saknad sv-nyckel ska ge byggfel och inte falla tillbaka till engelska.
  - **AI-prat:**
    - ”AI-guiden” → ”Hjälp med utkast”.
    - ”200 AI-krediter” → ”200 krediter för förslag och utkast”.
    - Ta bort AI-märket på korten, eller ersätt det med ”Förslag”.
    - Wikin får texten ”Utkast – ändra fritt.” och ideaverkstan ”Be om en sammanfattning när du vill sortera tankarna.”
    - Märk enskilda påståenden med ”Antagande”.
- **Omfattning:** 49 fynd, varav 1 kritiskt (settings#1):
  - **Språk:** academy#3, arbetsyta#3, #5, calendar#3, customer-model#2, dashboard#3, #7, edit#1, #2, #3, #6, feed#6, funding#10, hall-of-impact#4, #6, ide#5, idea#4, lean-canvas#5, login#2, my-goodtribes#6, polls#7, projects#2, project-faq#4, settings#1, shop#3, sprints#1, tasks#6, tokens#1, #4, start#8, start-in#8, micro-tasks#4, code-of-conduct#2, #6, ideas#10, dream-wall#7, project-en#6, tidslinje#5, about#7, terms#1, skill#7.
  - **AI-prat:** how-it-works#1, ideaverkstad#1, lansering#1, my-goodtribes#5, notifications#5, tasks#1, wiki#3, wiki-page#3.

### 10. Underflikraden i projekt och inställningar · **S–M**
- **Fel:** Versaletiketterna ”ATT GÖRA”, ”INSTÄLLNINGAR” och ”PENGAR OCH BESLUT” ser ut som inaktiva flikar och dubblerar fliknamnen. Raden bryts över 2–3 rader på mobil. H1 klistras mot linjen, ligger inte i linje med flikarna och upprepar den aktiva fliken. Flik och rubrik har olika namn (Bidrag/Finansiering), och det finns två vynivåer (Tidslinje kontra Kalender/Gantt).
- **Åtgärd i SubnavTabs:**
  - Ta bort versaletiketten, eller gör den till en brödsmula i normal versalisering.
  - Lägg flikarna på en rad som går att scrolla i sidled, med toning och den aktiva fliken i bild.
  - 24–32 px luft till H1 och samma vänsterkant för flikar och innehåll.
  - Ingen H1 som upprepar fliken, och samma ord i flik och rubrik.
  - Slå ihop Gantt med Tidslinje.
- **Omfattning:** 29 fynd: calendar#4, #5, edit#8, #9, files#4, #7, funding#2, #4, #5, legal-type#5, #6, members-admin#2, #3, #4, polls#1, #2, #3, roadmap#5, #6, #11, tasks#7, tidslinje#4, tokens#3, #5, #6, wiki#6, wiki-page#8, dashboard#8, my-goodtribes#10.

### 11. Kontrast, tryckytor och ikoner – designtoken och knappregler · **M**
- **Fel:** Sekundär text är ljusgrå på 10–12 px, ofta kursiv och i versaler. Knappar, chips, flikar och pilar är 20–38 px. Ikonknappar saknar text (⤴, ?, ‹ ›). Inaktiva knappar har oläslig kontrast utan förklaring. Emoji blandas med linjeikoner.
- **Åtgärd:**
  - `--text-secondary` minst 4,5:1 (till exempel #5f6b66), minst 13 px, ingen kursiv i hjälptext och etiketter i normal versalisering.
  - Alla interaktiva element minst 44×44 på mobil.
  - Ikonknappar får text eller aria-label: ⤴ blir knappen ”Dela”, ? blir ”Om steget” och pilarna ”Föregående/Nästa steg”.
  - Inaktiva knappar döljs eller får en förklaring bredvid.
  - Emoji (📷 💬 ⏱ 💰 📦 📊 🔍) byts mot sajtens linjeikoner.
- **Omfattning:** 78 fynd: about#3, academy#4, #5, activity#5, #6, calendar#7, #8, challenge#7, challenges#4, #6, dashboard#9, dream-wall#5, #6, edit#13, etablera#4, feed#10, #11, granskningsradet#5, hall-of-impact#13, idea#6, #7, ideas#7, #9, impact#7, #10, impact-model#6, #12, lansering#5, #9, legal-type#7, #8, login#3, market-scan#6, members#5, #7, messages#3, #5, #7, micro-tasks#7, #11, my-goodtribes#11, not-found#4, org#10, profile#5, project-in#4, project#7, project-stod#8, #12, project-stod-in#8, roadmap#10, #12, search#2, settings#6, shop#5, site-admin#8, site-admin-users#7, skill#3, #6, sprints#6, suggestions#4, tasks#8, #10, utlysning#7, #11, utlysningar#8, #12, impactfasen#3, #6, interviews#6, member#5, #8, projects-new-out#6, #7, projects-new#4, ideas-new#5, skala#5, wiki-page#5, tidslinje#8.

### 12. Projekt- och idékortet samt nollregeln · **M**
- **Fel:** Det finns två hjärtan per kort, och på ett kort en portföljikon. ”Aktivt” och ”Idéfas” visas som fas. ”av Okänd” visas som länk. Etiketterna kapas (”Medl…”), och beskrivningar visas som halva rader. Bildytorna är tomma eller felbeskurna (ett lösryckt ”d”), och idékorten har dubbla titlar. Nollor är framlyfta överallt: ”♥ 0”, ”0 drivs vidare”, ”+0” i grönt, ”💡 0 idéer” och ”0 följer det”.
- **Åtgärd i ProjectCard och IdeaCard:**
  - En gillaknapp ”♥ 3” med aria-label ”Gilla projektet”.
  - Fas med exakt fasnamn och i fasens färg.
  - Dölj byline när initiativtagaren saknas.
  - Korta etiketter (”medskapare”, ”uppgifter”) och line-clamp på hela rader.
  - Bildyta utan bild: initialer eller kategoriikon i lägre höjd.
  - Idékort: märket ”Söker initiativtagare” och knapparna ”▲ Rösta” och ”Jag vill hjälpa till”.
  - En kolumn under 480 px.
  - **Nollregel:** räknare som är 0 döljs eller blir en uppmaning (”Bli först att rösta”, ”Inga nya senaste veckan” i grått).
- **Omfattning:** 24 fynd: projects#3, #5, #6, #7, #10, start#6, #7, start-in#5, #6, #7, start-en#4, #6, #7, ideas#3, #5, #8, dashboard#4, member#2, #3, hall-of-impact#2, #9, utlysning#4, project-teamet#3, site-admin#4.

### 13. Faskomponenten: en sanning om var projektet är · **M**
- **Fel:** På dator saknar faserna 2–6 namn. Dator och mobil markerar olika aktuell fas (Etablera, Lansering, Skala och Uppstart ser aktuella ut fast projektet är i Idé). Bannern ”Till fasgrinden →” förklarar inget. ”Steg X av Y” saknas. Fasnamnen är inkonsekventa (”Aktivt”, ”Idéfas”, Pilot, Produktion), och fasstaplarna saknar etiketter.
- **Åtgärd i PhaseStepper och PhaseBanner:**
  - Visa alla sex namn på dator: Idé, Uppstart, Lansering, Etablera, Skala, Impact. På mobil räcker aria-label.
  - Den fas projektet är i får fylld markering och texten ”Ni är här”. Den fas man tittar på får kontur. Samma logik på dator och mobil.
  - Bannern: ”Det här steget hör till fas 4, Etablera. Projektet är i fas 1, Idé. Du kan börja skriva redan nu.” med länken ”Fortsätt med Idé →”.
  - Stegnavigering: ”Steg 1 av 4 · Nästa: Pengar som räcker →”.
  - Fasstapeln fylls fram till aktuell fas och får aria-label ”Fas 1 av 6: Idé”.
  - Bara de sex fasnamnen används överallt.
- **Omfattning:** 26 fynd: arbetsyta#6, etablera#1, #2, #3, ide#10, impact-model#8, lansering#3, #4, #10, lean-canvas#10, members-admin#6, skala#1, #4, sprints#10, uppstart#1, #4, #5, #11, tidslinje#7, impactfasen#7, my-goodtribes#7, code-of-conduct#1, projects#1, start-in#4, start#5, start-en#5.

### 14. Tomma lägen – en EmptyState-komponent · **L** (komponenten S, texterna per sida)
- **Fel:** Tomma lägen består av en grå kursiv rad utan förklaring eller nästa steg. Filter, räknare och tomma rubriker visas trots att det inte finns något, och knappen uppe i hörnet konkurrerar med länken i tomläget.
- **Åtgärd i EmptyState:**
  - Varje tomt läge får ikon, rubrik, en mening om vad som hamnar här, en primärknapp och eventuellt en sekundär knapp.
  - Mörk text som inte är kursiv.
  - Dölj filter, räknare och tomma sektioner när det inte finns innehåll.
  - Dölj huvudknappen i sidhuvudet så länge listan är tom.
  - Ge ytan en minsta höjd så att sidfoten inte tar över.
  - Exempel ur fynden: ”De första guiderna är på väg” (academy#1), ”Låt medskaparna rösta om viktiga beslut, som budget, namn eller nästa steg.” (polls#4), ”Inga filer ännu” (files#1) och ”Inga uppdateringar än. Följ projektet …” (project-uppdateringar#1).
- **Omfattning:** 45 fynd: academy#1, #2, #8, activity#2, challenges#1, dream-wall#2, files#1, #2, #3, granskningsradet#3, ideaverkstad#2, #3, interviews#1, #2, #7, market-scan#1, #2, #7, mentors#1, #4, #5, messages#2, polls#4, project-faq#1, project-stod-in#1, project-stod#1, project-uppdateringar#1, project-kommentarer#4, roadmap#1, #2, shop#1, calendar#6, utlysning#3, wiki#5, wiki-page#7, members#2, impact#1, idea#3, #8, project-in#7, tasks#9, search#5, skill#4, impact-fond#5, hall-of-impact#5.

---

## 3. Kritiska och trasiga saker (fixas oavsett)

### Säkerhet
- ~~**login#1:** Utvecklargenvägen ”Log in as …” på inloggningssidan.~~ **Inte ett fel.** Genvägen visas bara när `NODE_ENV=development`, och `/api/dev-login` svarar 404 i produktion (kontrollerat 2026-12-01). Granskningen kördes mot den lokala dev-servern.

### Kritiska (13)

| Fynd | Problem | Åtgärd |
|---|---|---|
| profile#1, skill#1 | Rå HTML i projektutdrag | `excerpt()` strippar taggar (mönster 4) |
| project-in#1 | Mobilbilden tog för lång tid (timeout 60 s) | Troligen inte ett fel på sajten: dev-servern kompilerade om just då. Ta om bilden innan något åtgärdas |
| idea#1 | Innehållskolumnen klipps på mobil | Under 768 px tas röstpanelen bort och innehållet får full bredd (`min-width: 0`) |
| notifications#1 | Notislistan klipps på mobil | `min-width: 0`, `overflow-wrap: anywhere` och tidsstämpeln på egen rad |
| wiki#1, wiki-page#1 | Textspalt på 110 px, ord bryts mitt i | Under 768 px läggs sidmenyn som rullgardin ovanför texten och `word-break: break-all` tas bort |
| site-admin-projects#1 | Namn ritas ovanpå knappar på mobil | Stapla raden: namn överst, status och knappar under |
| calendar#1 | Kalenderhuvudet överlappar på mobil | Tre rader: rubrik och vyväxlare, ‹ December 2026 ›, ”Ny händelse” i full bredd |
| settings#1 | Inställningarna på engelska på /sv | Texterna i settings#1 (”Veckobrev”, ”Radera mitt konto” …) |
| impact-fond#1 | ”(PRD 4a, Utvecklingsfas 2.96)” syns publikt | Ta bort den, och sök igenom hela sajten efter ”PRD” |
| utlysning#1 | ”Stängd” fast sista dag ligger långt fram | Räkna status från öppnings- och stängningsdatum |

### Siffror som inte stämmer (förtroende)
- **arbetsyta#2 och tidslinje#2:** Ett bockat steg visar ”0/1 kort” och ”0 av 20 ✦”. Låt bock, räknare och uppgiftsstatus bygga på samma data.
- **member#1:** ”3 idéer, 0 drivs vidare” krockar med 10 grundade projekt. Räkna från samma data som listan, eller ta bort märket.
- **my-goodtribes#4:** Brickan visar 8 men listan har 7 punkter. Räkna från samma källa.
- **site-admin-funding-calls#4:** ”25 utlysningar” men 8 + 11 visas. Visa uppdelningen inklusive stängda.
- **impact#2:** Väntande rapporter ligger under ”Verifierade resultat”. Dela upp i ”7 verifierade · 3 väntar på granskning”.
- **tasks#2:** ”Att göra (9) (0)”. Visa bara antalet kort.
- **project#4 och project-en#4:** Olika globala mål i huvudet och i impactblocket. Använd en uppsättning.
- **utlysningar#2:** Beloppet visas som ”–” fast det står i texten. Visa ”300 000 €” under etiketten ”Högst”.
- **project-teamet#4:** ”Med sedan januari 2005”. Dölj orimliga datum.

### Dubbletter och laddningsfel
- **my-goodtribes#1:** Fastnar på ”Laddar…”. Visa skelettrader och, vid fel, ”Kunde inte hämta … Försök igen”.
- **my-goodtribes#3:** Två identiska ”Lunch i Sjöstan”. Kontrollera om det är samma projekt, annars visa skapandedatum.
- **notifications#3:** Samma notis visas två gånger. Ta bort dubbletter av samma händelse.
- **hall-of-impact#1:** ”6 familjer familjer”. Skriv ut enheten bara en gång.
- **members#1:** Etiketten ”Filtrera efter kompetens” står utan kontroll. Visa chips eller dölj raden.

### Interna referenser
- **legal-type#1:** Ta bort ”Se PRD 4c”.
- **granskningsradet#1:** Ta bort ”(PRD 5.53)” och ”GT-valda”.
- **site-admin-funding-calls#6:** Ett rått variabelnamn visas som grå text. Visa en varningsetikett med instruktion.

### Destruktiva åtgärder och beslut
- **settings#2:** ”Radera konto” får sekundär röd stil och en dialog där man skriver e-post eller RADERA. Förklara vad som händer med projekten.
- **site-admin-projects#4, sprints#5 och project-stod-in#5:** Flytta ”Ta bort” och ”Radera” till en ⋯-meny med bekräftelse.
- **legal-type#4 och #2:** Inget förval, och en bekräftelsedialog innan omröstningen startar.
- **impact#8:** ”Dra tillbaka rapporten” som knapp med bekräftelse.
- **ide#3:** ”Klar” är sekundär tills Syfte, Lösning och Kundsegment är ifyllda, och kryssrutan är tom som standard.

### Juridik och förtroende
- **privacy#1 och #2:** Ange personuppgiftsansvarig med org.nr, rättslig grund, lagringstid, alla rättigheter inklusive IMY, och alla mottagare med land och skyddsåtgärder (bland annat Resend).
- **granskningsradet#2:** Rådet har 0 ledamöter men tar emot anmälningar. Skriv vem som hanterar anmälningarna under tiden.
- **project#1 och project-en#1:** Projektet beskrivs i dåtid men ber om hjälp. Visa status (”Avslutat projekt · 2005–2008”) och anpassa knapparna efter den.
- **start#10, start-in#11 och start-en#10:** Ange källa och period för Infos-siffrorna.

---

## 4. Sidor att tänka om helt

| Sida (betyg) | Ska vara till för | Skiss |
|---|---|---|
| **academy (3)** | Lova ärligt vad som kommer och leda vidare | Rubrik ”De första guiderna är på väg” och en mening om att guiderna tar ett projekt från idé till impact. Visa planerade ämnen som förhandsvisningar som inte går att klicka. Knappar: ”Starta din dröm” (primär), ”Så fungerar GoodTribes” och ”Få besked när vi publicerar”. Underrubriken tonas ner. |
| **mentors (3)** | Rekrytera mentorer och ge den som söker hjälp en väg | Kort med ”Mentorerna är på väg” och knapparna ”Bli mentor” och ”Meddela mig/Fråga coachen”. Sektion ”Vill du bli mentor?” som förklarar verifieringen. ”Så fungerar en session” i tre steg. Ingressen lovar ingen bokning förrän mentorer finns. |
| **impact-fond (4)** | Publik förklaring och transparent redovisning | Ingress utan jargong, ”Så fungerar fonden” (vinst in → beslut → startkapital ut) och knappen ”Starta ett projekt”. Under det saldo och nyckeltal i en rad, och en transaktionslista med ärligt tomläge. |
| **dream-wall (4)** | Få besökaren att dela sin första dröm | Ingress som förklarar vad väggen är och vad som händer med en dröm. En sektion med 2–3 exempeldrömmar, tydligt märkta som exempel, och den orange knappen ”Logga in och dela din dröm”. Dela-knappen döljs och kolumnen centreras. |
| **granskningsradet (4)** | Göra det tryggt att anmäla | Mänsklig ingress utan PRD. Tre punkter om vad som händer: konfidentiellt, den anmälda får inte veta vem du är, och svarstid (bara löften som stämmer). Vem som hanterar anmälningar nu. Hur rådet väljs, och ingen ”(0)”. |
| **members (4)** | Visa vem som kan bidra med vad | Rutnät med tre kolumner där korten visar roll eller ort, upp till tre kompetenstaggar och antal projekt, och hela kortet länkar till profilen. Fungerande kompetensfilter eller ingen filterrad. Antal ovanför listan. Knappen ”Gå med och synas i nätverket”. |
| **notifications (4)** | En inkorg som visar vad som kräver åtgärd | Grupperna ”Behöver din åtgärd / Idag / Den här veckan / Äldre”. Oläst-prick och fet rubrik, en ikon per typ och ›. Knappar direkt på raden (”Granska ansökan”, ”Välj medskapare”, ”Bjud in”) och ”Markera alla som lästa”. |
| **settings (4)** | En riktig inställningssida | Sidomeny med Profil, Konto, Aviseringar, Språk och Integritet. Kontot visar e-post med ”Ändra”. Aviseringar med veckobrev och ”Sparat”-bekräftelse. Export av data. ”Radera konto” sist med en dialog. Allt på svenska. |
| **shop (4)** | Förklara GT och visa hur man tjänar dem | Rubriken ”Belöningar”, ”GoodTribes-poäng (GT)” utskrivet och länken ”Så tjänar du GT”. Saldot i ett kort i normal innehållsbredd. Tomläget säger att belöningar kommer snart och har knappen ”Hitta projekt att hjälpa till i”. |
| **site-admin-projects (4)** | Underlag för beslut | Raden visar namnet som länk, projektledare, fas, ”Skapat 3 mars 2026” och en färgad statusbricka. Räknaren ”22 projekt” och filter för status och fas. Dölj och Ta bort ligger under ”Hantera” med bekräftelse och motivering. Raden staplas på mobil. |
| **idea (4)** | En idé, ett huvudsteg | Full bredd på mobil med röster, ”vill hjälpa till” och följare som en rad. En samlad uppmaning: ”Logga in för att rösta, anmäla att du vill hjälpa till eller kommentera.” ”Jag vill driva den här” som andraval. Tomma sektioner döljs. |
| **profile (4)** | Profilöversikt som går att göra klar | Namn och ”Redigera profil” först, en mindre rund avatar med ”Lägg till bild” och rutan ”2 av 4 klara”. Projekten i ren text med roll, fas och senaste aktivitet. Tydligt vad som syns för andra, till exempel ”Din e-post syns bara för dig”. |

*Login, wiki och wiki-page (betyg 3–4) behöver inte tänkas om. De räddas av fixarna i avsnitt 3 och mönster 4.*

---

## 5. Snabba vinster (under 15 minuter var)

1. **Sidfotens texter:** ”GoodTribes” och ”info@goodtribes.org” i komponenten. Det rättar cirka 75 sidor (mönster 1).
2. **”Next →” → ”Nästa →”** (feed#6, projects#2).
3. **”Delete project” → ”Ta bort projektet”** (edit#1).
4. **Ta bort PRD-hänvisningar** (impact-fond#1, legal-type#1, granskningsradet#1).
5. **Ta bort AI-raderna i innehållet:** ”(Förslag från AI:n — justera nivåerna.)” (lansering#1) och ”Framtagen av AI:n …” → ”Utkast – ändra fritt.” (wiki#3, wiki-page#3).
6. **Rätta faserna i uppförandekoden:** Pilot och Produktion → Uppstart, Lansering (code-of-conduct#1).
7. **”6 familjer familjer” → ”6 familjer har genomfört hämtning”** (hall-of-impact#1).
8. **”# ideer” → ”# idéer”** (arbetsyta#4), **”Rädda barnen” → ”Rädda Barnen”** (start-in#12), **”Vill du hjälpa till?”** (start-in#13, start#11).
9. **Ny platshållare i skrivrutan:** ”Vad vill du dela med plattformen?” → ”Dela en uppdatering med projektets medskapare …” (activity#1, arbetsyta#9, feed#8).
10. **”Inga resurser ännu.” → ”Inga filer ännu.”** (files#2) och **”postat” → ”delat”** (dream-wall#7).
11. **Ta bort ”Starta ett projekt” i startsidans hjälte** (start#2, start-in#1, start-en#1).
12. **Login:** platshållaren ”namn@exempel.se” och dölj ”Logga in” i sidhuvudet på /login (login#2, login#5).
13. **Dölj fliken ”Arbetsyta” för den som inte är med i teamet** (project-faq#6, project-kommentarer#3, project-stod#10, project-teamet#9, project-uppdateringar#5, project-en#12).
14. **Dölj den ensamma filteretiketten** på /members när listan är tom (members#1) och **böj ”1 medlem”, ”1 projekt”** (org#7).
15. **”Design Sprints” → ”Designsprintar”** (sprints#1) och **”Shop” → ”Belöningar”** (shop#3).

---

## 6. Sidtabell

Tabellen är sorterad på betyg, lägst först. K = kritisk, H = hög, M = medel, L = låg.

| Sida | Betyg | K | H | M | L | Viktigaste förändring |
|---|---|---|---|---|---|---|
| academy | 3 | 0 | 1 | 3 | 4 | Tomläge med förklaring och ”Starta din dröm”, dölj filter |
| login | 3 | 1 | 0 | 2 | 4 | Ta bort dev-genvägen i produktion |
| mentors | 3 | 0 | 2 | 2 | 2 | Tomläge med ”Bli mentor”, ärlig ingress |
| dream-wall | 4 | 0 | 2 | 3 | 4 | Förklarande ingress och en knapp ”Logga in och dela din dröm” |
| granskningsradet | 4 | 0 | 2 | 3 | 3 | Ta bort PRD, säg vem som läser anmälan |
| idea | 4 | 1 | 3 | 4 | 3 | Fixa mobilklippning, en samlad inloggningsuppmaning |
| impact-fond | 4 | 1 | 3 | 1 | 3 | Ta bort PRD, ”Så fungerar fonden” och knapp |
| members | 4 | 0 | 2 | 2 | 3 | Riktiga medlemskort och fungerande filter |
| notifications | 4 | 1 | 2 | 5 | 4 | Fixa mobilbredd, oläst-läge och åtgärdsknappar |
| profile | 4 | 1 | 1 | 5 | 2 | Strippa HTML, namn först på mobil |
| settings | 4 | 1 | 1 | 4 | 4 | Översätt allt, säker radering |
| shop | 4 | 0 | 2 | 3 | 3 | Förklara GT, tomläge med väg vidare |
| site-admin-projects | 4 | 1 | 3 | 4 | 3 | Stapla rader på mobil, Ta bort i meny med bekräftelse |
| wiki-page | 4 | 1 | 3 | 5 | 3 | Responsiv wikimeny, rendera markdown, knappen ”Redigera” |
| wiki | 4 | 1 | 2 | 3 | 3 | Responsiv wikimeny och markdown |
| about | 5 | 0 | 2 | 6 | 3 | Ingress om vad GoodTribes gör och avslutande CTA |
| activity | 5 | 0 | 2 | 4 | 3 | Ny platshållare och vägledande tomläge, ”Flöde” i menyn |
| calendar | 5 | 1 | 2 | 3 | 3 | Bygg om kalenderhuvudet för mobil |
| challenges | 5 | 0 | 1 | 3 | 4 | Tomläge med ”Starta en utmaning” och ”Dela din dröm” |
| dashboard | 5 | 0 | 3 | 6 | 3 | Rena titlar, kompetens-chips och fas på korten |
| edit | 5 | 0 | 4 | 7 | 3 | Sektioner, tydligt sparbeteende, svenska fältvärden |
| feed | 5 | 0 | 3 | 7 | 3 | Händelser som meningar med personen först, slå ihop dubbletter |
| files | 5 | 0 | 1 | 4 | 3 | Tomläge med dra-och-släpp och tillåtna format |
| hall-of-impact | 5 | 0 | 4 | 5 | 4 | Ärliga impactberättelser, förklara eller ta bort ”15/100” |
| ideas | 5 | 0 | 3 | 5 | 3 | Knappen ”Dela din idé”, rena utdrag |
| ideaverkstad | 5 | 0 | 2 | 3 | 2 | Ingress utan @AI, tomläge i tre steg |
| impact-model | 5 | 0 | 3 | 5 | 4 | Visa som kedja med pilar, neutrala tomma rutor |
| interviews | 5 | 0 | 1 | 4 | 5 | Tomläge som guide, in i projektmenyn |
| legal-type | 5 | 0 | 2 | 4 | 3 | Radiokort med förklaring, bekräfta omröstning |
| market-scan | 5 | 0 | 2 | 3 | 3 | Guidande tomläge, in i projektmenyn |
| member | 5 | 0 | 2 | 5 | 4 | Siffror som stämmer, bort med ”Inga klara uppgifter än” |
| messages | 5 | 0 | 3 | 4 | 3 | Rubrik och ”Nytt meddelande”, full höjd på mobil |
| org | 5 | 0 | 3 | 4 | 3 | Sammanfattning ovanför vecket, bort med tomt omslag och kort |
| polls | 5 | 0 | 4 | 2 | 3 | Flikraden fixad, förklarande tomläge |
| projects | 5 | 0 | 4 | 6 | 2 | Nytt projektkort, inledning och ”Starta ett projekt” |
| roadmap | 5 | 0 | 3 | 5 | 4 | Guidad start med ”Sätt datum för faserna” |
| search | 5 | 0 | 1 | 4 | 3 | Rubrik och förklaring, tomläge med förslag |
| skala | 5 | 0 | 2 | 5 | 3 | Entydig fasvisning, omskrivna texter |
| skill | 5 | 1 | 1 | 3 | 4 | Strippa HTML, knappen ”Jag kan det här” |
| tasks | 5 | 0 | 4 | 5 | 2 | Bort med AI-märket och dubbelräknaren, mobil kolumn för kolumn |
| tidslinje | 5 | 0 | 2 | 7 | 2 | Syfte i ingressen, ”Fortsätt”-knapp, rätt status |
| tokens | 5 | 0 | 3 | 4 | 3 | Förklara vad tokens är, ”medskapare” |
| utlysning | 5 | 1 | 2 | 5 | 3 | Rätt status, knappen ”Dela en idé” |
| arbetsyta | 6 | 0 | 2 | 5 | 7 | Ett huvudsteg överst, framstegssiffror som stämmer |
| challenge | 6 | 0 | 2 | 4 | 3 | Statusrad och ”Driv en idé” |
| code-of-conduct | 6 | 0 | 3 | 4 | 5 | Rätta faser och ord, knappen ”Anmäl ett problem” |
| customer-model | 6 | 0 | 1 | 4 | 4 | Knappen ”Föreslå svar”, neutrala tomma rutor |
| etablera | 6 | 0 | 2 | 3 | 4 | Entydig fasvisning och ”Steg 1 av 4” |
| funding | 6 | 0 | 1 | 4 | 7 | Visa fält efter kampanjtyp |
| ide | 6 | 0 | 3 | 5 | 3 | Neutrala rutor, ”Klar” sekundär tills kärnrutorna är ifyllda |
| impact | 6 | 0 | 3 | 6 | 4 | Resultat först, verifierade och väntande separat |
| impactfasen | 6 | 0 | 3 | 5 | 3 | Formuläret som huvudsteg, Spara synlig på mobil |
| lansering | 6 | 0 | 2 | 3 | 8 | Redigeringsknappar, bort med AI-raden |
| lean-canvas | 6 | 0 | 3 | 4 | 3 | Neutrala rutor, knappen ”Föreslå innehåll” |
| members-admin | 6 | 0 | 2 | 5 | 3 | Kortet ”Bjud in medskapare”, åtgärder per medlem |
| micro-tasks | 6 | 0 | 2 | 5 | 4 | En kolumn på mobil, SDG med namn |
| my-goodtribes | 6 | 0 | 2 | 9 | 5 | Fokuskortet ”Gör det här nu”, fixa ”Laddar…” |
| privacy | 6 | 0 | 2 | 4 | 6 | Komplett GDPR-text |
| project-en | 6 | 0 | 2 | 5 | 6 | Statusmärke, CTA som följer status |
| project-faq | 6 | 0 | 2 | 5 | 4 | Ett tomläge med tydlig knapp |
| project-in | 6 | 1 | 2 | 7 | 3 | Fixa mobil-timeout, verifierad impact som hjälte |
| project-kommentarer | 6 | 0 | 0 | 3 | 5 | Kommentarsruta som inbjudan |
| project-stod-in | 6 | 0 | 2 | 4 | 3 | Behov först, tomläge med ”+ Lägg till en uppgift” |
| project-stod | 6 | 0 | 1 | 5 | 6 | Tomma spår som inbjudningar, spår med innehåll först |
| project-teamet | 6 | 0 | 2 | 4 | 4 | Ett ord för att gå med, rimliga datum |
| project-uppdateringar | 6 | 0 | 1 | 4 | 4 | Tomläge med ”Följ projektet” |
| project | 6 | 0 | 3 | 5 | 4 | Bestäm status, dölj teamverktyg för besökare |
| site-admin-funding-calls | 6 | 0 | 2 | 5 | 5 | Hela titlar på mobil, åtgärd per rad |
| site-admin-users | 6 | 0 | 1 | 3 | 3 | Kort på mobil, svenska datum |
| site-admin | 6 | 0 | 0 | 4 | 6 | Arbetskö med handling och ålder per kort |
| sprints | 6 | 0 | 3 | 4 | 3 | Svensk text, sprintkort med läge, Radera i meny |
| start-en | 6 | 0 | 2 | 8 | 5 | Ett huvudsteg i hjälten, hela titlar |
| start-in | 6 | 0 | 2 | 9 | 3 | Knappen fri från bottenmenyn, hela titlar, rätt faser |
| start | 6 | 0 | 3 | 7 | 4 | En fråga och en knapp i hjälten |
| suggestions | 6 | 0 | 1 | 3 | 3 | Säg vad som händer med förslaget |
| terms | 6 | 0 | 1 | 5 | 3 | Medskapare, ett juridiskt namn, länkar till andra avtal |
| uppstart | 6 | 0 | 3 | 7 | 3 | Entydig fas, neutrala rutor, ”Föreslå ett utkast” |
| utlysningar | 6 | 0 | 2 | 6 | 4 | Bredare kort, visa belopp, knapp per kort |
| how-it-works | 7 | 0 | 1 | 5 | 4 | ”AI-guiden” → ”Hjälp med utkast”, CTA överst |
| ideas-new | 7 | 0 | 1 | 4 | 4 | Fråga och hjälptext om samma sak |
| not-found | 7 | 0 | 0 | 4 | 3 | Sökfält och ”Till startsidan” |
| projects-new-out | 7 | 0 | 2 | 3 | 4 | Fråga och hjälptext om samma sak, säg att svaren sparas |
| projects-new | 7 | 0 | 1 | 4 | 4 | Fråga och hjälptext om samma sak, minimal sidfot |