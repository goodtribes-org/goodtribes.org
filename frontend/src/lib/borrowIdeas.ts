import type { FirstTaskTime } from "@prisma/client";
import type { Locale } from "next-intl";

// Låna en bra idé (#1032, Niklas 2026-12-27): good ideas from the whole world,
// to start where you live, join, or learn from. They live in code and are
// reviewed: every figure has a source, the hard parts are said out loud, and
// a new thought never looks as sure as something proven. Which ones the public
// sees: lib/borrowOpen.ts.

type Text = { sv: string; en: string };
type Texts = { sv: string[]; en: string[] };
export const LEVELS = ["idea", "tried", "proven"] as const;
export const TOPICS = ["nature", "share", "people", "learn", "place"] as const;
/** What fits first: start it where you live, join what exists, be the first, or learn from the thought. */
export const WAYS = ["same", "join", "first", "learn"] as const;
export type Level = (typeof LEVELS)[number];
export type Topic = (typeof TOPICS)[number];
export type Way = (typeof WAYS)[number];
export type BorrowIdea = {
  id: string;
  level: Level;
  topic: Topic;
  way: Way;
  image: string;
  goals: number[];
  /** The name people know it by. */
  org?: string;
  /** Said on the page, so it never looks like advertising. */
  company?: true;
  title: Text;
  what: Text;
  place: Text;
  when?: Text;
  /** The thought worth borrowing, in one sentence. */
  thought?: Text;
  figure?: Text;
  figureText: Text;
  /** Good to know, the hard parts included. */
  good: Texts;
  from: Text;
  how?: Texts;
  keep?: Text;
  change?: Text;
  stop?: Text;
  /** Whom to ask, or what to be careful with, before starting. */
  careful?: Text;
  /** Places the first ones themselves say they have inspired. */
  travelled?: Texts;
  tasks: { title: Text; how?: Text; time: FirstTaskTime }[];
  join?: { label: Text; url: string }[];
  /** Slugs of projects here that do something like it; only public ones are shown. */
  here?: string[];
  sources: { label: Text; url: string }[];
};

const t = (sv: string, en: string): Text => ({ sv, en });

export const BORROW_IDEAS: BorrowIdea[] = [
  {
    id: "dammar", level: "proven", topic: "nature", way: "same",
    image: "/img/lana/dammar.webp", goals: [15, 6], when: { sv: "sedan 1999", en: "since 1999" },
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
    good: {
      sv: ["En av de tolv arterna minskade ändå.", "Torra marker och marker som ofta översvämmas är svåra.", "Små barn kan drunkna även i grunt vatten, så platsen måste väljas noga."],
      en: ["One of the twelve species declined anyway.", "Dry land and land that often floods are difficult.", "Small children can drown even in shallow water, so choose the place with care."],
    },
    careful: { sv: "Fråga markägaren och länsstyrelsen innan ni gräver. En damm kan behöva anmälas, och då får man vanligtvis börja tidigast åtta veckor senare. Flytta aldrig grodor eller yngel. De är fridlysta och hittar dit själva.", en: "In Sweden, ask the landowner and the county administrative board (länsstyrelsen) before you dig. A pond may have to be notified, and then you can usually start eight weeks later at the earliest. Never move frogs or tadpoles. They are protected and find their own way." },
    from: { sv: "Kantonen Aargau, tillsammans med forskare och frivilliga.", en: "The canton of Aargau, together with researchers and volunteers." },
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
    id: "lekgator", org: "Playing Out", level: "proven", topic: "place", way: "same",
    travelled: { sv: ["Australien", "Belgien", "Brasilien", "Kanada"], en: ["Australia", "Belgium", "Brazil", "Canada"] },
    image: "/img/lana/lekgata.webp", goals: [11, 3], when: { sv: "sedan 2009", en: "since 2009" },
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
    good: {
      sv: ["Gator med busslinje eller mycket trafik går inte.", "Alla grannar blir kanske inte glada. Prata med dem först.", "Organisationen Playing Out lades ner i mars 2026. Kunskapen finns kvar, men någon behöver föra den vidare."],
      en: ["Streets with a bus route or a lot of traffic don't work.", "Not every neighbour may be happy. Talk to them first.", "The organisation Playing Out closed in March 2026. The knowledge is still there, but someone needs to carry it on."],
    },
    careful: { sv: "Fråga kommunen innan ni stänger något. De vet vad som gäller för er gata och om polisen också behöver säga ja. Reglerna i England är inte desamma som våra.", en: "Ask your council before you close anything. They know what applies to your street and whether the police must agree too. The rules in England may not be the same as yours." },
    from: { sv: "Föräldrar i södra Bristol, som sedan startade Playing Out. Deras material får delas vidare och ändras om man nämner dem och delar på samma villkor, men det får inte säljas.", en: "Parents in south Bristol, who then started Playing Out. Their material may be shared and adapted if you credit them and share on the same terms, but it may not be sold." },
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
    id: "lokaler", org: "Open Doors", level: "tried", topic: "place", way: "same",
    image: "/img/lana/lokaler.webp", goals: [11, 17], when: { sv: "2019–2020", en: "2019–2020" },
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
    good: {
      sv: ["Affärerna runt omkring märkte knappt någon skillnad.", "Provet stängde i mars 2020 på grund av pandemin. De flesta grupper som intervjuades hade ingen ny lokal.", "Provet kostade 420 000 pund, betalt av staten."],
      en: ["The shops around them hardly noticed a difference.", "The trial closed in March 2020 because of the pandemic. Most of the groups interviewed had no new place to go.", "The trial cost £420,000, paid by the government."],
    },
    careful: { sv: "Skriv avtal innan någon flyttar in, och låt en jurist läsa det. Den som har hyrt en lokal i mer än nio månader kan ha rätt till ersättning om avtalet sägs upp. Fråga hyresnämnden om vad som gäller.", en: "Write an agreement before anyone moves in, and have a lawyer read it. In Sweden, someone who has rented premises for more than nine months may be entitled to compensation if the lease is ended. The rent tribunal (hyresnämnden) can tell you more." },
    from: { sv: "Meanwhile Foundation, på uppdrag av den brittiska regeringen.", en: "Meanwhile Foundation, commissioned by the British government." },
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
  {
    id: "vanskapsbanken", org: "Friendship Bench", level: "proven", topic: "people", way: "learn", image: "/img/lana/banken.webp", goals: [3],
    title: t("Vänskapsbänken", "The friendship bench"),
    what: t("Den som har det tungt får sätta sig på en bänk och prata med en utbildad mormor.", "Someone having a hard time can sit down on a bench and talk to a trained grandmother."),
    place: t("Harare, Zimbabwe", "Harare, Zimbabwe"),
    thought: t("Den som lyssnar behöver inte vara läkare, men behöver utbildning och stöd.", "The one who listens doesn't have to be a doctor, but does need training and support."),
    figure: t("573", "573"), figureText: t("patienter i studien. De som fick samtalen mådde bättre efter ett halvår.", "patients in the study. Those who had the talks felt better after six months."),
    good: { sv: ["Studien följde människorna i sex månader. Den säger inget om längre tid."], en: ["The study followed people for six months. It says nothing about the longer term."] },
    from: t("Friendship Bench i Zimbabwe.", "Friendship Bench in Zimbabwe."),
    careful: t("Den här går inte att kopiera rakt av. De som lyssnar är utbildade och har någon att fråga. Börja med att kontakta dem som gör det i dag.", "This can't simply be copied. Those who listen are trained and have someone to ask. Start by contacting those who do it today."),
    tasks: [{ time: "MIN30", title: t("Läs hur Friendship Bench utbildar", "Read how Friendship Bench trains people") }, { time: "MIN30", title: t("Fråga vårdcentralen vem som kan ge stöd", "Ask the health centre who could give support") }, { time: "MIN15", title: t("Fråga Friendship Bench hur man börjar i ett nytt land", "Ask Friendship Bench how to begin in a new country") }],
    sources: [{ label: t("Studien i JAMA, 2016 (vi har läst sammanfattningen)", "The study in JAMA, 2016 (we have read the abstract)"), url: "https://doi.org/10.1001/jama.2016.19102" }, { label: t("Friendship Bench", "Friendship Bench"), url: "https://www.friendshipbenchzimbabwe.org/" }],
  },
  {
    id: "bilfria-sondagar", org: "Ciclovía", level: "proven", topic: "place", way: "same", image: "/img/lana/cykel.webp", goals: [11, 3],
    title: t("Bilfria söndagar", "Car-free Sundays"),
    what: t("Stora gator stängs för bilar på söndagar och helgdagar, klockan 7 till 14. Staden cyklar, springer och går.", "Big streets close to cars on Sundays and public holidays, from 7 am to 2 pm. The city cycles, runs and walks."),
    place: t("Bogotá, Colombia", "Bogotá, Colombia"), when: t("sedan 1970-talet", "since the 1970s"),
    thought: t("Det som händer varje vecka blir en vana.", "What happens every week becomes a habit."),
    figure: t("141 km", "141 km"), figureText: t("gata är med 2026, enligt staden", "of street take part in 2026, according to the city"),
    good: { sv: ["En politiker ville förbjuda det på grund av köerna. Många protesterade, och förslaget föll, enligt Wikipedia.", "I Bogotá är det staden som sköter det. Vi har inte hittat vad det kostar."], en: ["One politician wanted to ban it because of the traffic jams. Many protested, and the proposal was defeated, according to Wikipedia.", "In Bogotá the city runs it. We haven't found what it costs."] },
    from: t("Jaime Ortiz Mariño och andra cykelentusiaster, enligt Wikipedia. Sedan 1976 är det stadens eget program.", "Jaime Ortiz Mariño and other cycling enthusiasts, according to Wikipedia. Since 1976 it has been the city's own programme."),
    careful: t("Bara kommunen kan stänga en stor gata. Fråga dem först.", "Only the council can close a big street. Ask them first."),
    tasks: [{ time: "MIN30", title: t("Rita en slinga som korsar få stora gator", "Draw a loop that crosses few big streets") }, { time: "MIN30", title: t("Fråga cykelföreningen och kommunen", "Ask the cycling club and the council") }, { time: "HOUR1", title: t("Planera en enda söndag som prov", "Plan one single Sunday as a trial") }],
    sources: [{ label: t("Bogotás idrottsförvaltning (på spanska)", "Bogotá's sports department (in Spanish)"), url: "https://www.idrd.gov.co/recreacion/ciclovia-bogotana" }, { label: t("Wikipedia om Ciclovía (på engelska)", "Wikipedia on Ciclovía"), url: "https://en.wikipedia.org/wiki/Ciclov%C3%ADa" }],
  },
  {
    id: "laga-tillsammans", org: "Repair Café", level: "proven", topic: "share", way: "same", image: "/img/lana/laga.webp", goals: [12, 11],
    title: t("Laga tillsammans", "Fix it together"),
    what: t("Ta med det som är trasigt. Någon som kan hjälper dig att laga det.", "Bring what is broken. Someone who knows how helps you fix it."),
    place: t("Amsterdam, Nederländerna", "Amsterdam, the Netherlands"), when: t("sedan 2009", "since 2009"),
    thought: t("Man lagar tillsammans, inte åt någon.", "You fix things together, not for someone."),
    figure: t("3 800", "3,800"), figureText: t("Repair Caféer, minst, i oktober 2025, enligt Wikipedia", "Repair Cafés, at least, in October 2025, according to Wikipedia"),
    good: { sv: ["Det är en mötesplats lika mycket som en verkstad.", "Allt går inte att laga, och ingen lämnar garanti."], en: ["It is a meeting place as much as a workshop.", "Not everything can be fixed, and nobody gives a guarantee."] },
    from: t("Martine Postma, som ordnade det första. En ideell stiftelse hjälper nya att börja.", "Martine Postma, who held the first one. A non-profit foundation helps new ones begin."),
    careful: t("Vill ni kalla det Repair Café? Då gäller stiftelsens villkor, och de har ett startpaket för 49 euro. Annars väljer ni ett eget namn. Laga inte sådant som går på el från vägguttaget utan någon som kan el.", "Do you want to call it a Repair Café? Then the foundation's conditions apply, and they have a starter kit for 49 euros. Otherwise choose a name of your own. Don't repair things that run on mains electricity without someone who knows how."),
    tasks: [{ time: "MIN15", title: t("Kolla om det redan finns ett nära er", "Check whether there is one near you already") }, { time: "MIN30", title: t("Hitta två som kan laga", "Find two people who can fix things") }, { time: "MIN30", title: t("Låna ett rum en lördag", "Borrow a room one Saturday") }],
    join: [{ label: t("Hitta ett Repair Café nära dig", "Find a Repair Café near you"), url: "https://www.repaircafe.org/en/visit/" }],
    here: ["kickfix", "reparationscaf-med-trygghetsabonnemang"],
    sources: [{ label: t("Repair Café berättar (på engelska)", "Repair Café tells the story"), url: "https://www.repaircafe.org/en/about/" }, { label: t("Repair Café: starta ett eget (på engelska)", "Repair Café: start your own"), url: "https://www.repaircafe.org/en/join/start-your-own/" }, { label: t("Wikipedia om Repair Café (på engelska)", "Wikipedia on Repair Café"), url: "https://en.wikipedia.org/wiki/Repair_caf%C3%A9" }],
  },
  {
    id: "verkstaden", org: "Men's Sheds", level: "proven", topic: "people", way: "same", image: "/img/lana/verkstad.webp", goals: [3, 11],
    title: t("Verkstaden", "The workshop"),
    what: t("Män bygger och lagar saker sida vid sida, och lär känna varandra.", "Men build and mend things side by side, and get to know each other."),
    place: t("Goolwa, Australien", "Goolwa, Australia"), when: t("sedan 1993", "since 1993"),
    thought: t("Gör något tillsammans, så kommer samtalet.", "Do something together, and the talk will come."),
    figure: t("1 300", "1,300"), figureText: t("verkstäder i Australien, minst, enligt deras förening", "workshops in Australia, at least, according to their association"),
    good: { sv: ["Män pratar inte ansikte mot ansikte utan axel mot axel, säger de själva.", "I Australien bestämmer varje verkstad själv om kvinnor också är med. Det gör ni också.", "Många säger att de mår bättre. Men studier som följer deltagarna länge saknas, enligt Wikipedia."], en: ["Men don't talk face to face but shoulder to shoulder, they say themselves.", "In Australia each workshop decides for itself whether women join too. So do you.", "Many say they feel better. But studies that follow those who take part for a long time are missing, according to Wikipedia."] },
    from: t("Maxine Chaseling, som enligt Wikipedia öppnade den första. Liknande verkstäder fanns redan tidigare.", "Maxine Chaseling, who opened the first one, according to Wikipedia. Similar workshops existed even earlier."),
    careful: t("Maskiner kan skada. Låt någon som kan dem visa, och ordna försäkring innan ni öppnar.", "Machines can injure. Let someone who knows them show you, and arrange insurance before you open."),
    tasks: [{ time: "MIN30", title: t("Fråga tre personer vad de skulle vilja bygga", "Ask three people what they would like to build") }, { time: "MIN30", title: t("Leta efter ett tomt garage", "Look for an empty garage") }, { time: "MIN30", title: t("Låna verktyg till en första kväll", "Borrow tools for a first evening") }],
    sources: [{ label: t("Australian Men's Shed Association (på engelska)", "Australian Men's Shed Association"), url: "https://mensshed.org/" }, { label: t("Deras råd till den som vill börja (på engelska)", "Their advice on starting one"), url: "https://mensshed.org/for-mens-sheds/start-a-shed/" }, { label: t("Wikipedia om Men's Sheds (på engelska)", "Wikipedia on Men's Sheds"), url: "https://en.wikipedia.org/wiki/Men%27s_shed" }],
  },
  {
    id: "restaurangen", org: "Restaurant of Mistaken Orders", level: "tried", topic: "people", way: "learn", image: "/img/lana/restaurang.webp", goals: [3, 10],
    title: t("Restaurangen där det får bli fel", "The restaurant where mistakes are fine"),
    what: t("De som serverar har demens. Kommer fel mat, så skrattar man och äter.", "The waiters have dementia. If the wrong food arrives, you laugh and eat."),
    place: t("Tokyo, Japan", "Tokyo, Japan"), when: t("2017", "2017"),
    thought: t("När alla vet att det får bli fel, vågar fler vara med.", "When everyone knows mistakes are fine, more people dare to take part."),
    figure: t("37 %", "37%"), figureText: t("av beställningarna blev fel. Nästan alla gäster var ändå glada.", "of the orders were wrong. Almost all the guests were happy anyway."),
    good: { sv: ["Siffrorna är arrangörernas egna, från en kort tid."], en: ["The figures are the organisers' own, from a short period."] },
    from: t("Shiro Oguni, som ordnade den första.", "Shiro Oguni, who set up the first one."),
    careful: t("Gör det med dem som har demens, aldrig om dem. De ska vilja, få betalt som andra och kunna gå hem när de vill.", "Do it with people who have dementia, never about them. They must want to, be paid like others and be free to go home whenever they like."),
    tasks: [{ time: "MIN30", title: t("Fråga en demensförening vad de tycker", "Ask a dementia association what they think") }, { time: "HOUR1", title: t("Prata med tre som själva har demens", "Talk to three people who have dementia themselves") }, { time: "MIN30", title: t("Fråga en restaurang om en kväll", "Ask a restaurant about one evening") }],
    sources: [{ label: t("Lonely Planet, 2019 (vi har läst ett utdrag, på engelska)", "Lonely Planet, 2019 (we have read an excerpt)"), url: "https://www.lonelyplanet.com/articles/restaurant-mistaken-orders-tokyo" }],
  },
  {
    id: "ova-sprak", org: "Speaking Exchange", level: "tried", topic: "learn", way: "same", image: "/img/lana/samtal.webp", goals: [4, 10],
    title: t("Öva språk med någon äldre", "Practise a language with someone older"),
    what: t("Ungdomar i Brasilien övade engelska i videosamtal med äldre i USA.", "Young people in Brazil practised English in video calls with older people in the US."),
    place: t("São Paulo och Chicago", "São Paulo and Chicago"), when: t("2014", "2014"),
    thought: t("Den ena vill lära sig, den andra vill prata. Båda får något.", "One wants to learn, the other wants to talk. Both get something."),
    figureText: t("En skola och ett boende provade. Vi har inte hittat hur det gick sedan.", "One school and one retirement home tried it. We haven't found out what happened next."),
    good: { sv: ["De började med färdiga frågor från skolan.", "Några blev nära vänner."], en: ["They began with ready-made questions from the school.", "Some became close friends."] },
    from: t("Språkskolan CNA och ett äldreboende.", "The language school CNA and a retirement home."),
    careful: t("Låt skolan och boendet vara med hela tiden. Spela inte in någon utan ett tydligt ja.", "Keep the school and the home involved all the way. Don't record anyone without a clear yes."),
    tasks: [{ time: "MIN30", title: t("Fråga ett äldreboende om någon är nyfiken", "Ask a retirement home whether anyone is curious") }, { time: "MIN30", title: t("Fråga en språklärare", "Ask a language teacher") }, { time: "MIN15", title: t("Skriv tio frågor att börja med", "Write ten questions to begin with") }],
    sources: [{ label: t("Christian Science Monitor, 2014 (vi har läst ett utdrag, på engelska)", "Christian Science Monitor, 2014 (we have read an excerpt)"), url: "https://m.csmonitor.com/The-Culture/Family/Modern-Parenthood/2014/0519/Speaking-Exchange-Mentoring-across-continents" }],
  },
  {
    id: "plasten", org: "Precious Plastic", level: "proven", topic: "nature", way: "learn", image: "/img/lana/plast.webp", goals: [12, 9],
    title: t("Plasten blir något nytt", "Plastic becomes something new"),
    what: t("Små verkstäder smälter plastskräp till nya saker, med maskiner som alla får bygga.", "Small workshops melt plastic waste into new things, with machines anyone may build."),
    place: t("Eindhoven, Nederländerna", "Eindhoven, the Netherlands"), when: t("sedan 2012", "since 2012"),
    thought: t("Ge bort ritningarna. Då kan vem som helst börja, var som helst.", "Give the drawings away. Then anyone can begin, anywhere."),
    figure: t("1 100", "1,100"), figureText: t("verkstäder på deras karta 2024, enligt dem själva", "workshops on their map in 2024, by their own count"),
    good: { sv: ["De ger bort allt gratis, och pengarna har inte räckt. 2024 skrev de att projektet kunde ta slut.", "Organisationen som drev det tidigare stämdes efter en olycka vid en maskin i en verkstad. Någon försäkring fanns inte.", "2025 samlade de in pengar, och 2026 började de med medlemskap."], en: ["They give everything away for free, and the money has not been enough. In 2024 they wrote that the project might end.", "The organisation that ran it before was sued after an accident at a machine in a workshop. There was no insurance.", "In 2025 they raised money, and in 2026 they started memberships."] },
    from: t("Dave Hakkens, som började som student. I dag är det en stiftelse.", "Dave Hakkens, who began as a student. Today it is a foundation."),
    careful: t("Det här är inget att prova hemma. Smält plast kan ge farliga ångor, och PVC ska aldrig smältas. Det behövs någon som kan maskinerna, bra ventilation och försäkring.", "This is nothing to try at home. Melting plastic can give off harmful fumes, and PVC must never be melted. It takes someone who knows the machines, good ventilation and insurance."),
    tasks: [{ time: "MIN15", title: t("Kolla om det redan finns en verkstad nära er", "Check whether there is a workshop near you already") }, { time: "MIN30", title: t("Sortera en veckas plast och se vad som blir över", "Sort a week's plastic and see what is left over") }, { time: "MIN30", title: t("Fråga en verkstad om ni får komma och titta", "Ask a workshop if you may come and watch") }],
    join: [{ label: t("Se verkstäderna på kartan", "See the workshops on the map"), url: "https://community.preciousplastic.com/map" }],
    sources: [{ label: t("Precious Plastic berättar (på engelska)", "Precious Plastic tells the story"), url: "https://www.preciousplastic.com/" }, { label: t("De berättar om svårigheterna (på engelska)", "They write about their troubles"), url: "https://community.preciousplastic.com/news/precious-plastic-is-in-trouble" }, { label: t("Deras råd om säkerhet (vi har läst ett utdrag, på engelska)", "Their safety advice (we have read an excerpt)"), url: "https://onearmy.github.io/academy/plastic/safety" }, { label: t("Wikipedia om Precious Plastic (på engelska)", "Wikipedia on Precious Plastic"), url: "https://en.wikipedia.org/wiki/Precious_Plastic" }],
  },
  {
    id: "stada-havet", org: "The Ocean Cleanup", level: "tried", topic: "nature", way: "learn", image: "/img/lana/havet.webp", goals: [14, 6],
    title: t("Städa havet", "Clean the ocean"),
    what: t("Stora system fångar plast i havet, och i floder innan den når dit.", "Large systems catch plastic in the ocean, and in rivers before it gets there."),
    place: t("Delft, Nederländerna", "Delft, the Netherlands"), when: t("sedan 2013", "since 2013"),
    thought: t("Stoppa skräpet där det rinner ut, inte bara där det hamnar.", "Stop the waste where it flows out, not only where it ends up."),
    figure: t("200", "200"), figureText: t("personer, minst, arbetar där nu, enligt dem själva", "people, at least, work there now, by their own count"),
    good: { sv: ["Forskare har ifrågasatt metoden, och om den är värd pengarna, enligt Wikipedia.", "De säger själva att systemen kan skada havets djur, och att de följer upp det.", "Volontärer hjälper till där det finns en lokal partner. Man betalar oftast resan själv, och ibland måste man ha fyllt 18."], en: ["Scientists have questioned the method, and whether it is worth the money, according to Wikipedia.", "They say themselves that the systems could harm sea life, and that they monitor it.", "Volunteers help where there is a local partner. You usually pay for the trip yourself, and sometimes you must be 18."] },
    from: t("Boyan Slat, som var 18 år när han startade i Delft. Det är en stiftelse, i dag med kontor i Rotterdam.", "Boyan Slat, who was 18 when he started in Delft. It is a foundation, today based in Rotterdam."),
    careful: t("Gå aldrig ensam vid vatten, och aldrig ut på svag is. Plocka inte upp vassa saker eller sprutor med händerna.", "Never go alone by the water, and never out on thin ice. Don't pick up sharp things or syringes with your hands."),
    tasks: [{ time: "MIN30", title: t("Gå längs närmaste vatten", "Walk along the nearest water") }, { time: "MIN15", title: t("Skriv ner vad ni hittar och var", "Write down what you find and where") }, { time: "MIN30", title: t("Ta reda på var det kommer ifrån", "Find out where it comes from") }],
    join: [{ label: t("Anmäl intresse som volontär", "Sign up as a volunteer"), url: "https://theoceancleanup.com/volunteer/" }],
    sources: [{ label: t("The Ocean Cleanup berättar (på engelska)", "The Ocean Cleanup tells the story"), url: "https://theoceancleanup.com/about/" }, { label: t("Wikipedia om The Ocean Cleanup (på engelska)", "Wikipedia on The Ocean Cleanup"), url: "https://en.wikipedia.org/wiki/The_Ocean_Cleanup" }],
  },
  {
    id: "radda-maten", org: "Too Good To Go", company: true, level: "proven", topic: "share", way: "learn", image: "/img/lana/maten.webp", goals: [12, 2],
    title: t("Rädda maten", "Rescue the food"),
    what: t("Butiker och restauranger säljer det som blir över billigt innan de stänger.", "Shops and restaurants sell what is left over cheaply before they close."),
    place: t("Köpenhamn, Danmark", "Copenhagen, Denmark"), when: t("sedan 2015", "since 2015"),
    thought: t("Det som slängs kan vara värt något för både den som säljer och den som köper.", "What gets thrown away can be worth something to both seller and buyer."),
    figure: t("135 miljoner", "135 million"), figureText: t("måltider såldes 2024, enligt företaget", "meals were sold in 2024, according to the company"),
    good: { sv: ["Köparen får maten billigare, och butiken slänger mindre.", "Man får inte välja vad som ligger i påsen."], en: ["The buyer gets cheaper food, and the shop throws away less.", "You can't choose what is in the bag."] },
    from: t("Thomas Bjørn Momsen och andra.", "Thomas Bjørn Momsen and others."),
    careful: t("Den som säljer mat har regler att följa. Fråga kommunen innan ni börjar.", "There are rules for selling food. Ask your council before you begin."),
    tasks: [{ time: "MIN15", title: t("Fråga ett kafé vad de slänger en vanlig dag", "Ask a café what they throw away on an ordinary day") }, { time: "MIN30", title: t("Fråga vem som skulle vilja ha det", "Ask who would like to have it") }, { time: "MIN30", title: t("Planera en kväll som prov", "Plan one evening as a trial") }],
    join: [{ label: t("Rädda en påse mat i dag", "Rescue a bag of food today"), url: "https://www.toogoodtogo.com/" }],
    sources: [{ label: t("Wikipedia om Too Good To Go (på engelska)", "Wikipedia on Too Good To Go"), url: "https://en.wikipedia.org/wiki/Too_Good_To_Go" }],
  },
  {
    id: "trad-av-sokningar", org: "Ecosia", company: true, level: "proven", topic: "nature", way: "learn", image: "/img/lana/sok.webp", goals: [15, 13],
    title: t("Träd av sökningar", "Trees from searches"),
    what: t("En sökmotor där pengar från annonserna går till att plantera träd.", "A search engine where money from the ads goes to planting trees."),
    place: t("Berlin, Tyskland", "Berlin, Germany"), when: t("sedan 2009", "since 2009"),
    thought: t("Något vi ändå gör varje dag kan betala för något gott.", "Something we do every day anyway can pay for something good."),
    figure: t("230 miljoner", "230 million"), figureText: t("träd till 2025, enligt dem själva", "trees by 2025, by their own count"),
    good: { sv: ["Det krävs nästan inget av den som är med.", "De har fått kritik för sitt samarbete med Microsoft."], en: ["It takes almost nothing from those who join.", "They have been criticised for working with Microsoft."] },
    from: t("Christian Kroll.", "Christian Kroll."),
    tasks: [{ time: "MIN15", title: t("Skriv ner fem saker ni ändå gör varje dag", "Write down five things you do every day anyway") }, { time: "MIN30", title: t("Ta reda på vem som tjänar pengar på dem i dag", "Find out who earns money from them today") }, { time: "MIN30", title: t("Välj en och tänk ut vad pengarna kunde göra", "Pick one and work out what the money could do") }],
    join: [{ label: t("Prova att söka med Ecosia", "Try searching with Ecosia"), url: "https://www.ecosia.org/" }],
    sources: [{ label: t("Wikipedia om Ecosia (på engelska)", "Wikipedia on Ecosia"), url: "https://en.wikipedia.org/wiki/Ecosia" }],
  },
  {
    id: "dela-mat", org: "Olio", company: true, level: "proven", topic: "share", way: "join", image: "/img/lana/dela.webp", goals: [12, 2],
    title: t("Grannar delar mat", "Neighbours share food"),
    what: t("Har du för mycket mat? Lägg ut den, så hämtar en granne.", "Too much food? Offer it, and a neighbour picks it up."),
    place: t("London, England", "London, England"), when: t("sedan 2015", "since 2015"),
    thought: t("Den som vill ha det du inte behöver kan bo runt hörnet.", "Someone who wants what you don't need may live around the corner."),
    figure: t("10 miljoner", "10 million"), figureText: t("personer är med, enligt dem själva", "people take part, by their own count"),
    good: { sv: ["Det börjar med en enda sak att ge bort.", "Vi har inte hittat någon oberoende granskning."], en: ["It begins with a single thing to give away.", "We haven't found an independent review."] },
    from: t("Tessa Clarke och Saasha Celestial-One.", "Tessa Clarke and Saasha Celestial-One."),
    careful: t("Dela bara mat ni själva skulle äta, och berätta vad den innehåller om någon har allergi.", "Only share food you would eat yourselves, and say what is in it in case of allergies."),
    tasks: [{ time: "MIN15", title: t("Fråga trapphuset om någon vill ha det ni har över", "Ask your building if anyone wants what you have left over") }, { time: "MIN30", title: t("Hitta en plats för en hylla med mat", "Find a place for a food shelf") }, { time: "MIN15", title: t("Skriv en enkel regel för hyllan", "Write one simple rule for the shelf") }],
    join: [{ label: t("Se hur man är med i Olio", "See how to join Olio"), url: "https://olioapp.com/en/" }],
    sources: [{ label: t("Olio berättar (på engelska)", "Olio tells the story"), url: "https://olioapp.com/en/our-story/" }, { label: t("Wikipedia om Olio (på engelska)", "Wikipedia on Olio"), url: "https://en.wikipedia.org/wiki/Olio_(app)" }],
  },
  {
    id: "ge-bort", org: "Freecycle", level: "proven", topic: "share", way: "join", image: "/img/lana/gebort.webp", goals: [12, 11],
    title: t("Ge bort i stället för att slänga", "Give it away instead of throwing it away"),
    what: t("Lokala grupper där grannar ger bort saker till varandra, och allt är gratis.", "Local groups where neighbours give things to each other, and everything is free."),
    place: t("Tucson, USA", "Tucson, USA"), when: t("sedan 2003", "since 2003"),
    thought: t("En enda regel räcker långt: allt ska vara gratis.", "One single rule goes a long way: everything is free."),
    figure: t("12 miljoner", "12 million"), figureText: t("medlemmar, minst, i december 2026, enligt dem själva", "members, at least, in December 2026, by their own count"),
    good: { sv: ["Det finns grupper i Sverige, till exempel i Stockholm. Man behöver ett konto för att ge och ta emot.", "2023 stals uppgifter om omkring 7 miljoner konton: användarnamn, e-post och förvrängda lösenord.", "2009 bröt sig brittiska grupper ur och startade eget. De ville bestämma mer själva, enligt Wikipedia."], en: ["There are groups in Sweden, for example in Stockholm. You need an account to give and receive.", "In 2023 details of about 7 million accounts were stolen: user names, email addresses and scrambled passwords.", "In 2009 British groups broke away and started their own. They wanted more say, according to Wikipedia."] },
    from: t("Deron Beal. Det är en ideell organisation.", "Deron Beal. It is a non-profit."),
    careful: t("Välj ett lösenord som ni inte använder någon annanstans. Skicka aldrig pengar, inte ens för frakt. Vill ni starta eget? Välj ett eget namn, för Freecycle är ett varumärke.", "Choose a password you don't use anywhere else. Never send money, not even for postage. Starting your own? Choose a name of your own, since Freecycle is a trademark."),
    tasks: [{ time: "MIN15", title: t("Leta upp en sak ni inte behöver", "Find one thing you don't need") }, { time: "MIN30", title: t("Fråga fem grannar vad de saknar", "Ask five neighbours what they are missing") }, { time: "HOUR1", title: t("Planera en bytesdag på gården", "Plan a swap day in the courtyard") }],
    join: [{ label: t("Se gruppen i Stockholm", "See the group in Stockholm"), url: "https://www.freecycle.org/town/StockholmSE" }, { label: t("Hitta gruppen närmast dig", "Find the group nearest you"), url: "https://www.freecycle.org/find-towns" }],
    sources: [{ label: t("Freecycle berättar (på engelska)", "Freecycle tells the story"), url: "https://www.freecycle.org/pages/about" }, { label: t("Bitdefender om dataintrånget 2023 (vi har läst ett utdrag, på engelska)", "Bitdefender on the 2023 data breach (we have read an excerpt)"), url: "https://www.bitdefender.com/en-gb/blog/hotforsecurity/freecycle-org-urges-7-million-users-to-reset-passwords-after-major-data-breach" }, { label: t("Wikipedia om Freecycle (på engelska)", "Wikipedia on Freecycle"), url: "https://en.wikipedia.org/wiki/The_Freecycle_Network" }],
  },
  {
    id: "uppslagsverket", org: "Wikipedia", level: "proven", topic: "learn", way: "join", image: "/img/lana/bok.webp", goals: [4, 16],
    title: t("Uppslagsverket som alla skriver", "The encyclopedia everyone writes"),
    what: t("Vem som helst får läsa, rätta och lägga till.", "Anyone may read, correct and add."),
    place: t("Hela världen", "The whole world"), when: t("sedan 2001", "since 2001"),
    thought: t("Många som gör lite var kan bygga något som ingen klarar ensam.", "Many people doing a little each can build something nobody could build alone."),
    figure: t("7 miljoner", "7 million"), figureText: t("artiklar bara på engelska, 2026", "articles in English alone, 2026"),
    good: { sv: ["Man kan öva i sandlådan utan konto. Den töms varje natt.", "Den som ändrar fakta ska visa varifrån de kommer.", "Det blir fel ibland, och Wikipedia lovar inte att allt stämmer. Några sidor är låsta."], en: ["You can practise in the sandbox without an account. The Swedish one is emptied every night.", "Anyone who changes facts should show where they come from.", "There are errors at times, and Wikipedia doesn't promise that everything is right. Some pages are locked."] },
    from: t("Jimmy Wales och Larry Sanger. En ideell stiftelse driver det.", "Jimmy Wales and Larry Sanger. A non-profit foundation runs it."),
    tasks: [{ time: "MIN15", title: t("Läs artikeln om platsen där ni bor", "Read the article about the place where you live") }, { time: "MIN15", title: t("Skriv ner vad som saknas", "Write down what is missing") }, { time: "MIN30", title: t("Fråga hembygdsföreningen om de har en källa", "Ask the local history society for a source") }],
    join: [{ label: t("Öva i sandlådan på Wikipedia", "Practise in the sandbox (Swedish Wikipedia)"), url: "https://sv.wikipedia.org/wiki/Wikipedia:Sandl%C3%A5dan" }],
    sources: [{ label: t("Wikipedias introduktionskurs", "Wikipedia's introduction course (in Swedish)"), url: "https://sv.wikipedia.org/wiki/Wikipedia:Introduktion" }, { label: t("Wikipedia om sig själv (på engelska)", "Wikipedia on itself"), url: "https://en.wikipedia.org/wiki/Wikipedia" }, { label: t("Vad Wikipedia inte lovar (på engelska)", "What Wikipedia doesn't promise"), url: "https://en.wikipedia.org/wiki/Wikipedia:General_disclaimer" }],
  },
  {
    id: "gratis-lektioner", org: "Khan Academy", level: "proven", topic: "learn", way: "learn", image: "/img/lana/lara.webp", goals: [4, 10],
    title: t("Gratis lektioner för alla", "Free lessons for everyone"),
    what: t("Korta lektioner på nätet som vem som helst kan se, om och om igen.", "Short lessons online that anyone can watch, again and again."),
    place: t("USA", "USA"), when: t("sedan 2008", "since 2008"),
    thought: t("Förklara en gång för någon du bryr dig om. Dela det sedan med alla.", "Explain it once to someone you care about. Then share it with everyone."),
    figureText: t("Det började 2004 med att han hjälpte några få med läxorna över nätet.", "It began in 2004, when he helped a few people with their homework online."),
    good: { sv: ["Deras nya chattrobot har räknat fel ibland."], en: ["Their new chatbot has got its sums wrong at times."] },
    from: t("Sal Khan. Det är en ideell organisation.", "Sal Khan. It is a non-profit."),
    tasks: [{ time: "MIN15", title: t("Välj en sak du kan förklara", "Pick one thing you can explain") }, { time: "MIN30", title: t("Förklara den för en enda person", "Explain it to one single person") }, { time: "MIN15", title: t("Fråga vad som var svårt att förstå", "Ask what was hard to understand") }],
    join: [{ label: t("Se en lektion", "Watch a lesson"), url: "https://www.khanacademy.org/" }],
    sources: [{ label: t("Wikipedia om Khan Academy (på engelska)", "Wikipedia on Khan Academy"), url: "https://en.wikipedia.org/wiki/Khan_Academy" }],
  },
  {
    id: "kartan", org: "OpenStreetMap", level: "proven", topic: "learn", way: "join", image: "/img/lana/karta.webp", goals: [11, 9],
    title: t("Kartan vi ritar själva", "The map we draw ourselves"),
    what: t("Människor ritar in sina egna gator, så att alla får en fri karta.", "People draw in their own streets, so that everyone gets a free map."),
    place: t("Storbritannien", "United Kingdom"), when: t("sedan 2004", "since 2004"),
    thought: t("Den som bor på en plats vet mest om den.", "Those who live in a place know it best."),
    figure: t("11 miljoner", "11 million"), figureText: t("konton, minst, i november 2026. Långt ifrån alla har ritat något.", "accounts, at least, in November 2026. Far from all of them have drawn anything."),
    good: { sv: ["Ett litet bidrag räcker, till exempel en parkbänk. Man behöver ett gratis konto.", "Rita bara det ni själva har sett. Kopiera aldrig från Google Maps eller andra kartor.", "Företag ritar också på kartan, och alla är inte överens om det."], en: ["A small contribution is enough, such as a park bench. You need a free account.", "Only draw what you have seen yourselves. Never copy from Google Maps or other maps.", "Companies draw on the map too, and not everyone agrees about that."] },
    from: t("Steve Coast. En ideell stiftelse driver det.", "Steve Coast. A non-profit foundation runs it."),
    tasks: [{ time: "MIN15", title: t("Leta upp er gata på kartan", "Find your street on the map") }, { time: "MIN15", title: t("Rita in en sak som saknas", "Draw in one thing that is missing") }, { time: "HOUR1", title: t("Gå en runda tillsammans och leta efter mer", "Take a walk together and look for more") }],
    join: [{ label: t("Rita på kartan i webbläsaren", "Draw on the map in your browser"), url: "https://www.openstreetmap.org/edit?editor=id" }],
    sources: [{ label: t("OpenStreetMaps guide för nybörjare (på engelska)", "OpenStreetMap's beginners' guide"), url: "https://wiki.openstreetmap.org/wiki/Beginners%27_guide" }, { label: t("OpenStreetMap berättar (på engelska)", "OpenStreetMap tells the story"), url: "https://www.openstreetmap.org/about" }, { label: t("Wikipedia om OpenStreetMap (på engelska)", "Wikipedia on OpenStreetMap"), url: "https://en.wikipedia.org/wiki/OpenStreetMap" }],
  },
  {
    id: "manga-lanar-ut-lite", org: "Kiva", level: "proven", topic: "people", way: "join", image: "/img/lana/smalan.webp", goals: [1, 8],
    title: t("Många lånar ut lite", "Many people lend a little"),
    what: t("Många människor lånar ut en liten summa var till någon som vill starta något.", "Many people each lend a small sum to someone who wants to start something."),
    place: t("San Francisco, USA", "San Francisco, USA"), when: t("sedan 2005", "since 2005"),
    thought: t("Många små summor kan bli en stor möjlighet.", "Many small sums can become a big opportunity."),
    figure: t("5 miljoner", "5 million"), figureText: t("personer har fått lån, enligt dem själva", "people have received loans, by their own count"),
    good: { sv: ["Pengarna kan komma tillbaka och lånas ut igen, men de kan också försvinna.", "Den som lånar betalar ofta hög ränta till långivaren på plats. Kiva tar själva ingen ränta."], en: ["The money can come back and be lent again, but it can also be lost.", "Borrowers often pay high interest to the local lender. Kiva itself charges none."] },
    from: t("Matt Flannery och Jessica Jackley. Det är en ideell organisation.", "Matt Flannery and Jessica Jackley. It is a non-profit."),
    careful: t("Det handlar om riktiga pengar, både för den som lånar och för den som lånar ut. Läs villkoren noga. Vill ni låna ut pengar till varandra, så fråga först vilka regler som gäller.", "This is about real money, both for those who borrow and those who lend. Read the terms carefully. If you want to lend money to each other, ask first which rules apply."),
    tasks: [{ time: "MIN30", title: t("Fråga någon som startat eget vad de saknade i början", "Ask someone who started a business what they lacked at first") }, { time: "MIN30", title: t("Ta reda på vilka regler som gäller för lån", "Find out which rules apply to loans") }, { time: "MIN30", title: t("Prata igenom vad som händer om det inte går bra", "Talk through what happens if it doesn't go well") }],
    join: [{ label: t("Läs hur Kiva fungerar", "Read how Kiva works"), url: "https://www.kiva.org/about" }],
    sources: [{ label: t("Kiva berättar (på engelska)", "Kiva tells the story"), url: "https://www.kiva.org/about" }, { label: t("Wikipedia om Kiva (på engelska)", "Wikipedia on Kiva"), url: "https://en.wikipedia.org/wiki/Kiva_(organization)" }],
  },
  {
    id: "huset-klarar-en-vecka", level: "idea", topic: "place", way: "first", image: "/img/lana/huset.webp", goals: [11, 13],
    title: t("Huset klarar en vecka", "The building that manages a week"),
    what: t("Grannarna tar reda på vad huset behöver om strömmen försvinner.", "Neighbours find out what their building needs if the power goes out."),
    place: t("Var som helst", "Anywhere"),
    figureText: t("Ingen har provat än. Ni kan bli först.", "Nobody has tried it yet. You could be first."),
    good: { sv: ["Vi tror att det börjar med vem som behöver hjälp, inte med vattendunkar."], en: ["We think it begins with who needs help, not with water cans."] },
    from: t("GoodTribes hjälpare, december 2026.", "GoodTribes' helpers, December 2026."),
    careful: t("Skriv inga listor över vem som är sjuk eller ensam. Fråga, och låt var och en bestämma vad grannarna får veta.", "Don't write lists of who is ill or alone. Ask, and let everyone decide what the neighbours may know."),
    tasks: [{ time: "MIN30", title: t("Fråga tre grannar vad de skulle behöva", "Ask three neighbours what they would need") }, { time: "MIN15", title: t("Ta reda på var vattnet stängs av", "Find out where the water is turned off") }, { time: "HOUR1", title: t("Bjud på kaffe i trappan", "Offer coffee in the stairwell") }],
    sources: [],
  },
  {
    id: "vi-testar-det", level: "idea", topic: "learn", way: "first", image: "/img/lana/testar.webp", goals: [10, 11],
    title: t("Vi testar det", "We test it"),
    what: t("Människor med olika behov provar en plats eller app och säger vad som är svårt.", "People with different needs try a place or an app and say what is hard."),
    place: t("Var som helst", "Anywhere"),
    figureText: t("Ingen har provat än. Ni kan bli först.", "Nobody has tried it yet. You could be first."),
    good: { sv: ["Vi tror att det måste ledas av någon som själv har mött hindren."], en: ["We think it must be led by someone who has met the obstacles themselves."] },
    from: t("GoodTribes hjälpare, december 2026.", "GoodTribes' helpers, December 2026."),
    tasks: [{ time: "MIN30", title: t("Hitta någon med egen erfarenhet som vill leda", "Find someone with their own experience who wants to lead") }, { time: "MIN15", title: t("Välj en plats att prova", "Choose a place to try") }, { time: "HOUR1", title: t("Gå dit tillsammans", "Go there together") }],
    sources: [],
  },
  {
    id: "ring-mormor", level: "idea", topic: "people", way: "first", image: "/img/lana/mormor.webp", goals: [3, 10],
    title: t("Ring mormor", "Call Grandma"),
    what: t("Ett kort i månaden med något att fråga en äldre släkting om.", "One card a month with something to ask an older relative."),
    place: t("Var som helst", "Anywhere"),
    figureText: t("Ingen har provat än. Ni kan bli först.", "Nobody has tried it yet. You could be first."),
    good: { sv: ["Vi tror att ett kort gör det lättare att ringa.", "De ensammaste har kanske ingen som ringer. Dem når kortet inte."], en: ["We think a card makes it easier to call.", "The loneliest may have nobody who calls. The card doesn't reach them."] },
    from: t("GoodTribes hjälpare, december 2026.", "GoodTribes' helpers, December 2026."),
    careful: t("Prata aldrig om pengar i telefon. Bedragare ringer också. Ta det vid köksbordet.", "Never talk about money on the phone. Fraudsters call too. Do it at the kitchen table."),
    tasks: [{ time: "MIN15", title: t("Ring någon och ställ en fråga", "Call someone and ask one question") }, { time: "MIN15", title: t("Skriv ner vad ni pratade om", "Write down what you talked about") }, { time: "MIN30", title: t("Be två vänner göra samma sak", "Ask two friends to do the same") }],
    sources: [],
  },
];

/** The first twelve on the page, a mix of everything. */
export const FRONT = ["lekgator", "kartan", "huset-klarar-en-vecka", "laga-tillsammans", "radda-maten", "restaurangen", "dammar", "uppslagsverket", "vanskapsbanken", "trad-av-sokningar", "ring-mormor", "plasten"];

export const borrowIdea = (id: string) => BORROW_IDEAS.find((x) => x.id === id) ?? null;
/** Some can only be learned from: they need training, others' consent or already exist for everyone. */
export const canCopy = (x: Pick<BorrowIdea, "way">) => x.way === "same" || x.way === "first";
export const lang = (locale: Locale | string): "sv" | "en" => (locale === "en" ? "en" : "sv");

export const MAX_PLACE = 60;
export const MAX_CHANGE = 300;
export const MAX_NAME = 80;
const tidy = (text: unknown, max: number) => (typeof text === "string" ? text.replace(/\s+/g, " ").trim().slice(0, max).trim() : "");
export const cleanPlace = (place: unknown) => tidy(place, MAX_PLACE);
export const cleanChange = (text: unknown) => tidy(text, MAX_CHANGE);
export const cleanName = (name: unknown) => tidy(name, MAX_NAME);
