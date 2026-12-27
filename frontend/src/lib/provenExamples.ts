import type { FirstTaskTime } from "@prisma/client";
import type { Locale } from "next-intl";

// Det fungerar redan (#1028, Niklas 2026-12-27): things that work in other
// countries, to start where you live. Few and well read beats many, so they
// live in code and are reviewed. Every figure has a source below; say what we
// don't know. Which ones the public sees: lib/provenOpen.ts.

type Text = { sv: string; en: string };
type Texts = { sv: string[]; en: string[] };
export type ProvenExample = {
  id: string;
  image: string;
  goals: number[];
  when: Text;
  figure: Text;
  figureText: Text;
  title: Text;
  what: Text;
  place: Text;
  how: Texts;
  keep: Text;
  change: Text;
  hard: Texts;
  /** Whom to ask here before anything is dug, closed or signed. */
  ask: Text;
  first: Text;
  tasks: { title: Text; how: Text; time: FirstTaskTime }[];
  stop: Text;
  sources: { label: Text; url: string }[];
};

export const PROVEN_EXAMPLES: ProvenExample[] = [
  {
    id: "dammar", image: "/img/fungerar/dammar.webp", goals: [15, 6], when: { sv: "sedan 1999", en: "since 1999" },
    figure: { sv: "10 av 12", en: "10 of 12" },
    figureText: { sv: "arter fanns i fler dammar efter 20 år", en: "species lived in more ponds after 20 years" },
    title: { sv: "Hundra dammar", en: "A hundred ponds" },
    what: { sv: "Nya småvatten nära varandra, så att grodor och salamandrar kommer tillbaka.", en: "New small ponds close together, so that frogs and newts come back." },
    place: { sv: "Aargau, Schweiz", en: "Aargau, Switzerland" },
    how: {
      sv: ["Kantonen Aargau såg grodorna försvinna och började gräva. Det blev hundratals nya dammar, många av dem små, på gårdar och i skogar.", "Över 300 frivilliga har hjälpt till att räkna djuren. Därför vet man i dag att det fungerade."],
      en: ["The canton of Aargau saw its frogs disappear and started digging. It became hundreds of new ponds, many of them small, on farms and in forests.", "More than 300 volunteers have helped count the animals. That is how we know it worked."],
    },
    keep: { sv: "Många dammar nära varandra, helst nära skog och långt från vägar. Och att någon räknar djuren varje vår.", en: "Many ponds close together, preferably near forest and far from roads. And someone counting the animals every spring." },
    change: { sv: "Vem som äger marken, vilka arter ni har och vilka regler som gäller där ni bor.", en: "Who owns the land, which species you have and which rules apply where you live." },
    hard: {
      sv: ["En av de tolv arterna minskade ändå.", "Torra marker och marker som ofta översvämmas är svåra.", "Små barn kan drunkna även i grunt vatten, så platsen måste väljas noga."],
      en: ["One of the twelve species declined anyway.", "Dry land and land that often floods are difficult.", "Small children can drown even in shallow water, so choose the place with care."],
    },
    ask: { sv: "Fråga markägaren och länsstyrelsen innan ni gräver. En damm kan behöva anmälas, och då får man vanligtvis börja tidigast åtta veckor senare. Flytta aldrig grodor eller yngel. De är fridlysta och hittar dit själva.", en: "In Sweden, ask the landowner and the county administrative board (länsstyrelsen) before you dig. A pond may have to be notified, and then you can usually start eight weeks later at the earliest. Never move frogs or tadpoles. They are protected and find their own way." },
    first: { sv: "Kantonen Aargau, tillsammans med forskare och frivilliga.", en: "The canton of Aargau, together with researchers and volunteers." },
    tasks: [
      { time: "MIN15", title: { sv: "Leta upp blöta platser på kartan", en: "Find wet spots on the map" }, how: { sv: "Titta efter sänkor, gamla diken och marker som står under vatten på våren. Tre platser räcker som början.", en: "Look for hollows, old ditches and land that is under water in spring. Three places are enough to start with." } },
      { time: "MIN30", title: { sv: "Hitta någon som kan grodor", en: "Find someone who knows frogs" }, how: { sv: "Fråga en naturskyddsförening, en skola eller kommunens ekolog. Berätta vad ni vill göra och fråga vilka arter som finns hos er.", en: "Ask a nature conservation group, a school or the municipal ecologist. Say what you want to do and ask which species you have." } },
      { time: "MIN30", title: { sv: "Fråga en markägare", en: "Ask a landowner" }, how: { sv: "Visa platsen på kartan och berätta om Aargau. Fråga vad som skulle krävas för ett ja.", en: "Show the place on the map and tell them about Aargau. Ask what it would take for a yes." } },
      { time: "MIN30", title: { sv: "Fråga länsstyrelsen vad som gäller", en: "Ask the authority which rules apply" }, how: { sv: "Beskriv platsen och storleken och fråga om dammen behöver anmälas, vad det kostar och hur lång tid det tar.", en: "Describe the place and the size, and ask whether the pond must be notified, what it costs and how long it takes." } },
      { time: "HOUR1", title: { sv: "Räkna grodor en vårkväll", en: "Count frogs one spring evening" }, how: { sv: "Gå till ett vatten som redan finns och lyssna. Skriv ner var, när och vad ni hörde. Då vet ni hur det var innan.", en: "Go to a pond that already exists and listen. Write down where, when and what you heard. Then you know how it was before." } },
    ],
    stop: { sv: "Hittar ni ingen markägare och ingen grodkunnig på 30 dagar, så pausar ni.", en: "If you find no landowner and no one who knows frogs within 30 days, you pause." },
    sources: [
      { label: { sv: "Studien i PNAS, 2022 (vi har läst sammanfattningen)", en: "The study in PNAS, 2022 (we have read the abstract)" }, url: "https://doi.org/10.1073/pnas.2123070119" },
      { label: { sv: "Mongabay om studien, 2022", en: "Mongabay on the study, 2022" }, url: "https://news.mongabay.com/2022/12/if-you-build-it-the-amphibians-will-come-swiss-researchers-show-new-ponds-boost-species-at-risk/" },
      { label: { sv: "Länsstyrelsen om att anmäla vattenverksamhet", en: "The Swedish county board on notifying water activities (in Swedish)" }, url: "https://www.lansstyrelsen.se/dalarna/miljo-och-vatten/atgarder-och-verksamheter-i-vatten/vattenverksamhet/vattenverksamheter-som-behover-anmalas.html" },
    ],
  },
  {
    id: "lekgator", image: "/img/fungerar/lekgata.webp", goals: [11, 3], when: { sv: "sedan 2009", en: "since 2009" },
    figure: { sv: "1 600", en: "1,600" },
    figureText: { sv: "gator, minst, hade lekt till sommaren 2024", en: "streets, at least, had played by summer 2024" },
    title: { sv: "Lekgatan", en: "The play street" },
    what: { sv: "Grannar stänger sin gata för bilar en stund, och barnen får leka där de bor.", en: "Neighbours close their street to cars for a while, and the children play where they live." },
    place: { sv: "Bristol, England", en: "Bristol, England" },
    how: {
      sv: ["Några föräldrar i Bristol ville att barnen skulle få leka utanför dörren. En dag i juni 2009 stängde de gatan. Sedan ville fler gator också.", "Grannarna pratar ihop sig, kommunen ger lov och några vuxna vaktar vid ändarna. Resten sköter barnen."],
      en: ["Some parents in Bristol wanted their children to be able to play outside the door. One day in June 2009 they closed the street. Then more streets wanted to.", "The neighbours talk it through, the council gives permission and a few adults keep watch at each end. The children do the rest."],
    },
    keep: { sv: "Grannarna gör det själva, och det återkommer. En gång är en fest, varje månad är en vana.", en: "The neighbours do it themselves, and it comes back. Once is a party, every month is a habit." },
    change: { sv: "Hur man får stänga gatan. Eller börja på en gård där inga bilar kör.", en: "How you are allowed to close the street. Or start in a courtyard with no cars." },
    hard: {
      sv: ["Gator med busslinje eller mycket trafik går inte.", "Alla grannar blir kanske inte glada. Prata med dem först.", "Organisationen Playing Out lades ner i mars 2026. Kunskapen finns kvar, men någon behöver föra den vidare."],
      en: ["Streets with a bus route or a lot of traffic don't work.", "Not every neighbour may be happy. Talk to them first.", "The organisation Playing Out closed in March 2026. The knowledge is still there, but someone needs to carry it on."],
    },
    ask: { sv: "Fråga kommunen innan ni stänger något. De vet vad som gäller för er gata och om polisen också behöver säga ja. Reglerna i England är inte desamma som våra.", en: "Ask your council before you close anything. They know what applies to your street and whether the police must agree too. The rules in England may not be the same as yours." },
    first: { sv: "Föräldrar i södra Bristol, som sedan startade Playing Out. Deras material får delas vidare och ändras om man nämner dem och delar på samma villkor, men det får inte säljas.", en: "Parents in south Bristol, who then started Playing Out. Their material may be shared and adapted if you credit them and share on the same terms, but it may not be sold." },
    tasks: [
      { time: "MIN30", title: { sv: "Räkna bilarna på gatan", en: "Count the cars on the street" }, how: { sv: "Stå en halvtimme en vanlig eftermiddag. Få bilar och ingen buss är ett bra tecken.", en: "Stand there for half an hour on an ordinary afternoon. Few cars and no bus is a good sign." } },
      { time: "MIN30", title: { sv: "Knacka på hos fem grannar", en: "Knock on five neighbours' doors" }, how: { sv: "Berätta om lekgatan och fråga vad de tycker. Fråga också vad som skulle göra dem oroliga.", en: "Tell them about the play street and ask what they think. Ask what would worry them, too." } },
      { time: "MIN15", title: { sv: "Fråga kommunen vad som krävs", en: "Ask the council what is needed" }, how: { sv: "Ring eller mejla. Fråga vem som ger lov, vad det kostar, hur lång tid det tar och om det går att låna skyltar.", en: "Call or email. Ask who gives permission, what it costs, how long it takes and whether you can borrow signs." } },
      { time: "MIN30", title: { sv: "Hitta fyra vuxna som vaktar", en: "Find four adults to keep watch" }, how: { sv: "Två vid varje ände av gatan. De ser till att inga bilar kör in och hjälper dem som måste förbi.", en: "Two at each end of the street. They keep cars out and help those who must get through." } },
      { time: "MIN15", title: { sv: "Samla tre lekar från förr", en: "Gather three games from the past" }, how: { sv: "Fråga någon äldre på gatan vad de lekte. Bjud in dem att visa.", en: "Ask someone older on the street what they used to play. Invite them to show it." } },
    ],
    stop: { sv: "Säger färre än hälften av grannarna ja, börjar ni på en gård i stället.", en: "If fewer than half of the neighbours say yes, start in a courtyard instead." },
    sources: [
      { label: { sv: "Playing Out: berättelsen", en: "Playing Out: the story" }, url: "https://playingout.net/about/story" },
      { label: { sv: "Playing Out: fyra steg", en: "Playing Out: four steps" }, url: "https://playingout.net/play-streets/your-play-street/playing-out-in-four-simple-steps" },
    ],
  },
  {
    id: "lokaler", image: "/img/fungerar/lokaler.webp", goals: [11, 17], when: { sv: "2019–2020", en: "2019–2020" },
    figure: { sv: "5", en: "5" },
    figureText: { sv: "tomma lokaler blev platser för föreningar", en: "empty shops became places for local groups" },
    title: { sv: "Lokalen som väntar", en: "The waiting shop" },
    what: { sv: "Föreningar får använda tomma lokaler tills en ny hyresgäst kommer.", en: "Local groups use empty premises until a new tenant arrives." },
    place: { sv: "Fem platser i England", en: "Five places in England" },
    how: {
      sv: ["Lokalerna hade stått tomma i mellan 18 månader och fyra år. Meanwhile Foundation skötte det praktiska, och föreningar fick använda dem utan hyra.", "Grupper som förut träffades hemma hos varandra eller på en pub kunde nå fler. Ägarna sparade skatt och driftkostnader, och flera ville gärna fortsätta."],
      en: ["The premises had been empty for between 18 months and four years. Meanwhile Foundation took care of the practical side, and local groups used them rent-free.", "Groups that used to meet in each other's homes or in a pub could reach more people. The owners saved tax and running costs, and several would gladly have continued."],
    },
    keep: { sv: "Någon i mitten som sköter avtal, nycklar och försäkring, så att både ägaren och föreningen känner sig trygga.", en: "Someone in the middle who handles agreements, keys and insurance, so that both the owner and the group feel safe." },
    change: { sv: "Vad ägaren vinner. I England sparade de skatt. Ta reda på vad som får en ägare hos er att säga ja.", en: "What the owner gains. In England they saved tax. Find out what makes an owner where you live say yes." },
    hard: {
      sv: ["Affärerna runt omkring märkte knappt någon skillnad.", "Provet stängde i mars 2020 på grund av pandemin. De flesta grupper som intervjuades hade ingen ny lokal.", "Provet kostade 420 000 pund, betalt av staten."],
      en: ["The shops around them hardly noticed a difference.", "The trial closed in March 2020 because of the pandemic. Most of the groups interviewed had no new place to go.", "The trial cost £420,000, paid by the government."],
    },
    ask: { sv: "Skriv avtal innan någon flyttar in, och låt en jurist läsa det. Den som har hyrt en lokal i mer än nio månader kan ha rätt till ersättning om avtalet sägs upp. Fråga hyresnämnden om vad som gäller.", en: "Write an agreement before anyone moves in, and have a lawyer read it. In Sweden, someone who has rented premises for more than nine months may be entitled to compensation if the lease is ended. The rent tribunal (hyresnämnden) can tell you more." },
    first: { sv: "Meanwhile Foundation, på uppdrag av den brittiska regeringen.", en: "Meanwhile Foundation, commissioned by the British government." },
    tasks: [
      { time: "MIN15", title: { sv: "Fotografera tomma skyltfönster", en: "Photograph empty shop windows" }, how: { sv: "Gå en runda där du bor. Skriv ner adressen och hur länge du tror att lokalen har stått tom.", en: "Take a walk where you live. Note the address and how long you think it has been empty." } },
      { time: "MIN30", title: { sv: "Fråga en förening vad den behöver", en: "Ask a local group what it needs" }, how: { sv: "Hur ofta, hur många och vad måste finnas? Då vet ni vilken lokal ni letar efter.", en: "How often, how many people and what must be there? Then you know what kind of place to look for." } },
      { time: "MIN30", title: { sv: "Ta reda på vem som äger en lokal", en: "Find out who owns one of them" }, how: { sv: "Fråga i affären bredvid eller hos kommunen. Skriv ner namnet på den som bestämmer.", en: "Ask in the shop next door or at the council. Write down who decides." } },
      { time: "MIN30", title: { sv: "Ring ägaren", en: "Call the owner" }, how: { sv: "Fråga vad som skulle krävas för ett ja, och vad som oroar. Lova ingenting än.", en: "Ask what it would take for a yes, and what worries them. Don't promise anything yet." } },
      { time: "HOUR1", title: { sv: "Räkna på försäkring och el", en: "Work out insurance and electricity" }, how: { sv: "Fråga ett försäkringsbolag och ägaren om vad en månad kostar. Skriv vem som skulle betala.", en: "Ask an insurance company and the owner what a month costs. Write down who would pay." } },
    ],
    stop: { sv: "Säger färre än två av tio ägare ja till en riktig lokal, så stannar ni där.", en: "If fewer than two in ten owners say yes to an actual place, you stop there." },
    sources: [
      { label: { sv: "Utvärderingen av Open Doors, 2020 (vi har läst sammanfattningen)", en: "The evaluation of Open Doors, 2020 (we have read the summary)" }, url: "https://assets.publishing.service.gov.uk/media/5fb65741e90e0720929a03ce/Open_Doors_Evaluation_Report.pdf" },
      { label: { sv: "Meanwhile Foundation", en: "Meanwhile Foundation" }, url: "https://www.meanwhile.org.uk/" },
      { label: { sv: "Domstolsverkets blankett om besittningsskydd för lokal", en: "The Swedish courts' form on security of tenure for premises (in Swedish)" }, url: "https://www.domstol.se/globalassets/filer/gemensamt-innehall/blanketter/hyres--och-arrendenamnd/hn5---overenskommelse-besittningsskydd-lokal.pdf" },
    ],
  },
];

export const provenExample = (id: string) => PROVEN_EXAMPLES.find((x) => x.id === id) ?? null;
export const lang = (locale: Locale | string): "sv" | "en" => (locale === "en" ? "en" : "sv");

export const MAX_PLACE = 60;
export const cleanPlace = (place: unknown) => (typeof place === "string" ? place.replace(/\s+/g, " ").trim().slice(0, MAX_PLACE).trim() : "");
