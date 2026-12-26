import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { NOT_WAITED_FOR } from "@/lib/microTask";
import { getAgentUser, getStewardUser } from "@/lib/aiAgents";
import { CATEGORY_ORDER } from "@/lib/kanbanCategories";
import { normalizeContentLocale } from "@/lib/aiLanguage";

// The Idé phase's work on the board (#200): every new project gets a card per
// Idé step (interviews split in three, since no card should take more than a
// day). The cards carry phase IDEA + stepKey, so the phase page lists them per
// step and the gate counts them. They're created by GoodTribes — the AI
// participant user — so the creator bonus goes there.
//
// Payout is the board's, never a second path: a lead moving a card to Done
// (on the board, or with "Klar" on the phase page) pays through
// moveKanbanCard → mintCardCompletion. When the AI did a step's work,
// creditAiForStep makes GoodTribes the assignee and parks the card in Review,
// so the work share goes to GoodTribes — but only once a lead approves it.

// `how`: how to do the card on your own (2026-12-11: a founder can get far
// alone, so every suggested task must be doable without other members).
type StepCardSpec = { stepKey: string; title: { sv: string; en: string }; how: { sv: string; en: string } };

export const IDEA_STEP_CARDS: StepCardSpec[] = [
  { stepKey: "dream_defined", title: { sv: "Beskriv projektet", en: "Describe the project" } , how: { sv: "Skriv med några meningar vad du vill åstadkomma och för vem. Det gör du i stegets text, där du också kan få förslag att utgå från.", en: "Write a few sentences on what you want to achieve and for whom. You do it in the step's text, where you can also get suggestions to start from." }},
  { stepKey: "lean_canvas_created", title: { sv: "Bygg vidare på drömmen", en: "Build on the dream" } , how: { sv: "Era svar från starten ligger redan i Social Lean Canvas. Fyll i resten av rutorna en i taget, gärna Syfte och Kundsegment först. Det du inte vet än skriver du som ett antagande och prövar i intervjuerna.", en: "Your answers from the start are already in the Social Lean Canvas. Fill in the rest of the boxes one at a time, Purpose and Customer segments first. What you don't know yet you write as an assumption and test in the interviews." }},
  { stepKey: "ai_reviewed", title: { sv: "Välj globala mål", en: "Choose global goals" } , how: { sv: "Välj ett eller några av FN:s globala mål som projektet bidrar till. Det tar några minuter.", en: "Pick one or a few of the UN's global goals the project contributes to. It takes a few minutes." }},
  { stepKey: "target_audience_interviews", title: { sv: "Boka 3–5 målgruppsintervjuer", en: "Book 3–5 target-audience interviews" } , how: { sv: "Hitta 3–5 personer i målgruppen och boka korta samtal. Intervjuguiden i steget ger dig frågorna, och formulärets länk kan du dela direkt.", en: "Find 3–5 people in your target audience and book short talks. The step's interview guide gives you the questions, and you can share the form's link right away." }},
  { stepKey: "target_audience_interviews", title: { sv: "Genomför intervju 1–2", en: "Do interviews 1–2" } , how: { sv: "Ställ frågorna i guiden och skriv in svaren direkt efter samtalet. Det räcker att du gör det själv.", en: "Ask the guide's questions and enter the answers right after the talk. Doing it on your own is enough." }},
  { stepKey: "target_audience_interviews", title: { sv: "Genomför intervju 3–5", en: "Do interviews 3–5" } , how: { sv: "Fortsätt med samma frågor. Efter fem samtal brukar det synas vilka antaganden som håller.", en: "Keep to the same questions. After five talks it usually shows which assumptions hold." }},
  { stepKey: "market_scan_partners", title: { sv: "Gör en första omvärldsbevakning", en: "Do a first market scan" } , how: { sv: "Sök efter liknande initiativ, möjliga partner och vad som redan finns. Skriv in fynden i steget, där du också kan få förslag på var du kan leta.", en: "Look for similar initiatives, possible partners and what already exists. Enter the findings in the step, where you can also get suggestions on where to look." }},
];

// The Drömsamtal card's two parts: the founder told the dream, GoodTribes
// wrote it up. Both are done by the time the project exists; the card's
// value is split between them when the founder approves it.
const DREAM_SUBTASKS = { told: { sv: "Berätta om drömmen", en: "Tell the dream" }, wrote: { sv: "Sammanfatta och skriv projektbeskrivningen", en: "Summarise it and write the project description" } };

export async function createIdeaStepCards(
  db: Prisma.TransactionClient | typeof prisma,
  params: { projectSlug: string; contentLocale?: string | null; dreamFounderId?: string; writtenById?: string },
): Promise<void> {
  // GoodTribes' stewardship account creates the cards (its creator bonus is
  // the platform's, steg 14); the idea developer wrote the dream up.
  const [steward, writer] = await Promise.all([getStewardUser(), getAgentUser("idea-developer")]);
  const lang = normalizeContentLocale(params.contentLocale) === "en" ? "en" : "sv";
  for (const [i, spec] of IDEA_STEP_CARDS.entries()) {
    const card = await db.kanbanCard.create({
      data: {
        projectSlug: params.projectSlug,
        title: spec.title[lang],
        description: `<p>${spec.how[lang]}</p><p><a href="/${lang}/projects/${params.projectSlug}/ide?step=${spec.stepKey}">${lang === "en" ? "Open the step" : "Öppna steget"}</a></p>`,
        column: "TODO",
        order: i,
        priority: "normal",
        category: CATEGORY_ORDER[0],
        phase: "IDEA",
        stepKey: spec.stepKey,
        // Whoever described the project as it was made has begun this one, so
        // it is theirs and isn't offered to a friend (2026-12-26).
        ...(spec.stepKey === "dream_defined" && !params.dreamFounderId && params.writtenById ? { assigneeId: params.writtenById } : {}),
        createdById: steward.id,
        createdByAi: true,
      },
    });
    if (spec.stepKey === "dream_defined" && params.dreamFounderId) {
      await db.kanbanCardSubtask.createMany({
        data: [
          { cardId: card.id, title: DREAM_SUBTASKS.told[lang], order: 0, done: true, completedById: params.dreamFounderId },
          { cardId: card.id, title: DREAM_SUBTASKS.wrote[lang], order: 1, done: true, completedById: writer.id },
        ],
      });
      await db.kanbanCard.update({ where: { id: card.id }, data: { column: "REVIEW" } });
    }
  }
}

// The AI did this step's work (an Idé fill section, or an AI button the team
// used): GoodTribes becomes the assignee of the step's open, unclaimed cards
// and they wait in Review for a lead's approval. Cards someone already took,
// or with subtasks (whose completers are the payees), are left alone.
export async function creditAiForStep(projectSlug: string, stepKey: string): Promise<number> {
  const ai = await getAgentUser("idea-developer");
  const res = await prisma.kanbanCard.updateMany({
    where: {
      projectSlug,
      phase: "IDEA",
      stepKey,
      assigneeId: null,
      forMany: false,
      column: { in: ["BACKLOG", "TODO", "DOING"] },
      subtasks: { none: {} },
    },
    data: { assigneeId: ai.id, column: "REVIEW" },
  });
  return res.count;
}

// When the last card of a step lands in Done, the step is done (kanbanMove).
export async function markStepDoneIfCardsDone(
  projectId: string,
  card: { projectSlug: string; phase: string | null; stepKey: string | null },
  userId: string,
): Promise<boolean> {
  if (!card.stepKey || (card.phase !== "IDEA" && card.phase !== "SPRINT")) return false;
  const open = await prisma.kanbanCard.count({
    where: { projectSlug: card.projectSlug, phase: { in: ["IDEA", "SPRINT"] }, stepKey: card.stepKey, column: { not: "DONE" }, ...NOT_WAITED_FOR },
  });
  if (open > 0) return false;
  await prisma.initiativeChecklistItem.upsert({
    where: { projectId_itemKey: { projectId, itemKey: card.stepKey } },
    create: { projectId, phase: "IDEA", itemKey: card.stepKey, completedAt: new Date(), completedById: userId },
    update: { completedAt: new Date(), completedById: userId },
  });
  return true;
}
