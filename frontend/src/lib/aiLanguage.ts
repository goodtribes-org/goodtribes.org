import type AnthropicSdk from "@anthropic-ai/sdk";
import { routing } from "@/i18n/routing";

// The language the AI writes in. A project's own content language
// (Project.contentLocale, set from the creator's locale) decides it; the
// prompts themselves stay in Swedish and a language rule is appended to
// every system prompt by getAiClientFor — so no prompt ever hard-codes the
// output language.

export type ContentLocale = (typeof routing.locales)[number];

export function normalizeContentLocale(locale: string | null | undefined): ContentLocale {
  return (routing.locales as readonly string[]).includes(locale ?? "") ? (locale as ContentLocale) : routing.defaultLocale;
}

// The creator's locale during a request (server action / route handler);
// the default outside one (crons, scripts).
export async function requestContentLocale(): Promise<ContentLocale> {
  try {
    const { getLocale } = await import("next-intl/server");
    return normalizeContentLocale(await getLocale());
  } catch {
    return routing.defaultLocale;
  }
}

const RULES: Record<ContentLocale, string> = {
  sv: "Språk: skriv allt du svarar med på svenska.",
  en: "Language: write everything in your answer in English, even though these instructions are in Swedish. Keep names, quotes and figures from the material as they are.",
};

type SystemParam = AnthropicSdk.MessageCreateParams["system"];

export function withOutputLanguage(system: SystemParam, locale: ContentLocale): SystemParam {
  const rule = RULES[locale];
  if (!system) return rule;
  if (typeof system === "string") return `${system}\n\n${rule}`;
  return [...system, { type: "text", text: rule }];
}

// The same client, with the language rule added to every messages.create.
export function withLanguageClient(client: AnthropicSdk, locale: ContentLocale): AnthropicSdk {
  const create = client.messages.create.bind(client.messages) as (params: AnthropicSdk.MessageCreateParams, options?: AnthropicSdk.RequestOptions) => unknown;
  const messages = Object.create(client.messages, {
    create: {
      value: (params: AnthropicSdk.MessageCreateParams, options?: AnthropicSdk.RequestOptions) =>
        create({ ...params, system: withOutputLanguage(params.system, locale) }, options),
    },
  });
  return Object.create(client, { messages: { value: messages } }) as AnthropicSdk;
}

// ─── Fixed text the AI's drafts insert (headings, titles, card prefixes) ────

const TEXT = {
  sv: {
    draftNote: "Utkast — ändra fritt.",
    draftNoteFromIdea: "Utkast utifrån Drömfasens underlag — ändra fritt.",
    draftNoteFromUppstart: "Utkast utifrån Uppstartens underlag — ändra fritt.",
    draftNoteFromPilot: "Utkast utifrån pilotens resultat — ändra fritt.",
    draftNoteDecision: "Utkast — beslutet är teamets.",
    draftNoteImpact: "Utkast — siffrorna återges som de rapporterats, utan egna summor.",
    proposalSuffix: "(Förslag — justera nivåerna.)",
    gateProposalSuffix: "(Förslag från beslutsunderlaget vid fasgrinden — justera nivåerna.)",
    // Wiki page titles (slugs stay the same in every language)
    // "Vad testar vi?" (#320, lib/mvp.ts composeHypothesis)
    hypWe: "Vi tror att",
    hypWant: "vill",
    hypKnow: "och vi vet det när",
    titleInterviewGuide: "Intervjuguide",
    titlePilotPlan: "Pilotplan",
    titleWorkflows: "Arbetsflöden och ansvar",
    titleFundingPlan: "Finansieringsplan",
    titlePartnerships: "Partnerskap",
    titlePlaybook: "Så här gör vi",
    titleScaleChoice: "Sätt att växa",
    titleImpactSummary: "Impactsammanfattning",
    // Interview guide
    hPurpose: "Syfte",
    hWhoToInterview: "Vilka du bör intervjua",
    hQuestions: "Frågor",
    hTips: "Tips",
    hTests: "Testar",
    // Pilot plan
    hSetup: "Upplägg",
    hSteps: "Steg för steg",
    hMeasure: "Så mäter vi",
    hLogPrompts: "Efter varje pilottillfälle — skriv i loggen",
    hStopRules: "När vi pausar eller ändrar",
    // Workflows
    hResponsibilities: "Vem ansvarar för vad",
    hRoutines: "Rutiner",
    hDecisions: "Så fattar vi beslut",
    hHandover: "För att någon ska kunna ta över",
    // Etablera
    hCosts: "Vad driften kräver",
    hSources: "Möjliga finansieringskällor",
    hRecurring: "Så blir finansieringen återkommande",
    hNextSteps: "Nästa steg",
    hPartners: "Partner att formalisera samarbete med",
    hAgreement: "Det ett samarbetsavtal bör reglera",
    hWhatThisIs: "Vad det här är",
    hPrerequisites: "Det här behövs",
    hGettingStarted: "Så kommer en ny person igång",
    hRoles: "Vem gör vad",
    hLessons: "Lärdomar från piloten",
    hWorks: "Så vet ni att det fungerar",
    // Skala
    hThreeWays: "Fyra sätt att växa",
    hRecommendation: "Rekommendation",
    hRequirements: "Det här behöver finnas på plats",
    // Impact
    hWhatWeDo: "Vad vi gör",
    hResults: "Resultat",
    hSdgs: "Bidrag till de globala målen",
    hGaps: "Inte mätt eller verifierat ännu",
    // Gate cards
    cardTestAssumption: "Testa antagandet",
    cardTestAssumptionWhy: "Intervjuerna gav inget tydligt svar. Hitta ett sätt att testa det — fler intervjuer eller ett litet experiment.",
    cardNextFocusWhy: "Från beslutsunderlaget vid fasgrinden: det här är nästa sak att ta reda på innan ni går vidare.",
    cardRework: "Omarbeta",
    cardReworkWhy: "Underlaget motsäger det här antagandet. Tänk om och skriv om fältet.",
    cardTest: "Testa",
    cardTestWhy: "Testerna gav inget svar på den här frågan. Testa den igen — med fler personer eller en ändrad minsta version.",
    cardReworkSolution: "Omarbeta lösningen",
    cardReworkSolutionWhy: "Testerna motsäger det här antagandet om lösningen. Tänk om, skriv om fältet och testa igen.",
    cardFindOut: "Ta reda på",
    cardFindOutWhy: "Det här behövs för att kunna bedöma läget. Ta reda på det innan nästa beslut.",
    cardMeasure: "Mät",
    cardMeasureWhy: "Piloten gav inte tillräckligt underlag för det här framgångskriteriet. Fortsätt piloten och mät det.",
    cardFix: "Åtgärda",
    cardFixWhy: "Piloten nådde inte det här framgångskriteriet. Ta reda på varför och ändra lösningen innan nästa försök.",
    cardStrengthen: "Stärk",
    cardStrengthenWhy: "Underlaget räcker inte för att säga att det här är på plats. Stärk det innan ni skalar.",
    cardFixEtablera: "Åtgärda",
    cardFixEtableraWhy: "Det här saknas för att projektet ska klara att växa. Lös det innan ni skalar.",
    cardFollowUp: "Följ upp",
    cardFollowUpWhy: "Underlaget räcker inte för att säga om det här är nått. Följ upp och mät innan nästa beslut.",
    cardReach: "Nå",
    cardReachWhy: "Det här skalningsmålet eller området är inte nått. Gör en plan för att nå det, eller ändra målet.",
  },
  en: {
    draftNote: "Draft — change anything.",
    draftNoteFromIdea: "Draft based on the Idea phase — change anything.",
    draftNoteFromUppstart: "Draft based on Start-up — change anything.",
    draftNoteFromPilot: "Draft based on the pilot's results — change anything.",
    draftNoteDecision: "Draft — the decision is the team's.",
    draftNoteImpact: "Draft — figures are given as reported, never summed.",
    proposalSuffix: "(Suggested — adjust the levels.)",
    gateProposalSuffix: "(Proposed in the phase-gate brief — adjust the levels.)",
    hypWe: "We believe",
    hypWant: "want",
    hypKnow: "and we'll know when",
    titleInterviewGuide: "Interview guide",
    titlePilotPlan: "Pilot plan",
    titleWorkflows: "Workflows and responsibilities",
    titleFundingPlan: "Funding plan",
    titlePartnerships: "Partnerships",
    titlePlaybook: "How we do it",
    titleScaleChoice: "Scale or fork",
    titleImpactSummary: "Impact summary",
    hPurpose: "Purpose",
    hWhoToInterview: "Who to interview",
    hQuestions: "Questions",
    hTips: "Tips",
    hTests: "Tests",
    hSetup: "Set-up",
    hSteps: "Step by step",
    hMeasure: "How we measure",
    hLogPrompts: "After each pilot session — write in the log",
    hStopRules: "When we pause or change",
    hResponsibilities: "Who is responsible for what",
    hRoutines: "Routines",
    hDecisions: "How we make decisions",
    hHandover: "So someone else can take over",
    hCosts: "What operations need",
    hSources: "Possible funding sources",
    hRecurring: "Making funding recurring",
    hNextSteps: "Next steps",
    hPartners: "Partners to formalise",
    hAgreement: "What a partnership agreement should cover",
    hWhatThisIs: "What this is",
    hPrerequisites: "What's needed",
    hGettingStarted: "How someone new gets started",
    hRoles: "Who does what",
    hLessons: "Lessons from the pilot",
    hWorks: "How you know it works",
    hThreeWays: "Four ways to grow",
    hRecommendation: "Recommendation",
    hRequirements: "What needs to be in place",
    hWhatWeDo: "What we do",
    hResults: "Results",
    hSdgs: "Contribution to the Global Goals",
    hGaps: "Not yet measured or verified",
    cardTestAssumption: "Test the assumption",
    cardTestAssumptionWhy: "The interviews gave no clear answer. Find a way to test it — more interviews or a small experiment.",
    cardNextFocusWhy: "From the phase gate brief: this is the next thing to find out before you move on.",
    cardRework: "Rework",
    cardReworkWhy: "The evidence contradicts this assumption. Rethink it and rewrite the field.",
    cardTest: "Test",
    cardTestWhy: "The tests didn't answer this question. Test it again — with more people or a changed smallest version.",
    cardReworkSolution: "Rework the solution",
    cardReworkSolutionWhy: "The tests contradict this assumption about the solution. Rethink it, rewrite the field and test again.",
    cardFindOut: "Find out",
    cardFindOutWhy: "This is needed to judge where things stand. Find out before the next decision.",
    cardMeasure: "Measure",
    cardMeasureWhy: "The pilot didn't give enough evidence for this success criterion. Keep the pilot going and measure it.",
    cardFix: "Fix",
    cardFixWhy: "The pilot didn't meet this success criterion. Find out why and change the solution before the next attempt.",
    cardStrengthen: "Strengthen",
    cardStrengthenWhy: "The evidence isn't enough to say this is in place. Strengthen it before you scale.",
    cardFixEtablera: "Fix",
    cardFixEtableraWhy: "This is missing for the project to be able to grow. Solve it before you scale.",
    cardFollowUp: "Follow up",
    cardFollowUpWhy: "The evidence isn't enough to say whether this is reached. Follow up and measure before the next decision.",
    cardReach: "Reach",
    cardReachWhy: "This scaling goal or area isn't reached. Make a plan to reach it, or change the goal.",
  },
} as const satisfies Record<ContentLocale, Record<string, string>>;

export type DraftText = { [K in keyof (typeof TEXT)["sv"]]: string };

export function draftText(locale: string | null | undefined): DraftText {
  return TEXT[normalizeContentLocale(locale)];
}
