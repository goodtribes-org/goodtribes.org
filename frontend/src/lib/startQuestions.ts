import { prisma } from "@/lib/prisma";
import { GUIDE_SOURCES, confirmFieldAsFounder, getFieldProvenance, recordHumanEdits } from "@/lib/fieldProvenance";
import { getGuideAnswers } from "@/lib/founderWords";
import { LEAN_CANVAS_STORED_FIELDS } from "@/app/[locale]/projects/[slug]/(workspace)/lean-canvas/fields";
import { START_AREAS, startField, startQuestion, type StartArea, type StartQuestion } from "@/lib/startQuestionRules";

// The questions after a project is made (#984). Rules in startQuestionRules.ts.

type BoxArea = Exclude<StartArea, "why_you">;

export async function loadStartQuestions(project: { id: string; slug: string; description: string | null }): Promise<{ dream: string | null; questions: StartQuestion[] }> {
  const [told, canvas, provenance, why] = await Promise.all([
    getGuideAnswers(project.id, project.description),
    prisma.leanCanvas.findUnique({ where: { projectSlug: project.slug } }),
    getFieldProvenance(project.id, "leanCanvas"),
    prisma.projectStoryPart.findFirst({ where: { projectId: project.id, kind: "WHY" }, orderBy: { createdAt: "desc" }, select: { text: true } }),
  ]);
  return {
    dream: told.dream ?? null,
    questions: START_AREAS.map((area) =>
      area === "why_you"
        ? startQuestion(area, told.why_you ?? why?.text, null)
        : startQuestion(area, told[area], canvas?.[startField(area)], provenance[startField(area)]),
    ),
  };
}

const boxNow = async (slug: string, field: ReturnType<typeof startField>) =>
  (await prisma.leanCanvas.findUnique({ where: { projectSlug: slug }, select: { [field]: true } }) as Record<string, string | null> | null)?.[field] ?? null;

/**
 * The person's own words into the box, only if it still holds what they were
 * looking at (`seen`: the draft, or null for an empty box). False when it
 * doesn't: a draft may arrive, or someone else may write, while they type.
 */
export async function saveStartBox(project: { id: string; slug: string }, area: BoxArea, value: string, seen: string | null, userId: string): Promise<boolean> {
  const field = startField(area);
  await prisma.leanCanvas.upsert({ where: { projectSlug: project.slug }, create: { projectSlug: project.slug }, update: {} });
  const before = await boxNow(project.slug, field);
  if ((before?.trim() || null) !== (seen?.trim() || null)) return false;
  const saved = await prisma.$transaction(async (tx) => {
    const { count } = await tx.leanCanvas.updateMany({ where: { projectSlug: project.slug, [field]: before }, data: { [field]: value, updatedById: userId } });
    if (count === 0) return false;
    const canvas = await tx.leanCanvas.findUniqueOrThrow({ where: { projectSlug: project.slug } });
    // The draft it replaces is in the version before this one.
    await tx.leanCanvasVersion.create({ data: { projectSlug: project.slug, savedById: userId, ...Object.fromEntries(LEAN_CANVAS_STORED_FIELDS.map((f) => [f, canvas[f]])) } });
    return true;
  });
  if (!saved) return false;
  await recordHumanEdits(project.id, "leanCanvas", { [field]: before }, { [field]: value }, userId);
  // Every word is theirs, also where a draft stood, as when they answer in the guide itself.
  await prisma.fieldProvenance.updateMany({ where: { projectId: project.id, entity: "leanCanvas", field }, data: { author: "USER", sources: GUIDE_SOURCES } });
  return true;
}

/** "Det stämmer" on the draft they were looking at. */
export async function confirmStartBox(project: { id: string; slug: string }, area: BoxArea, seen: string, userId: string): Promise<boolean> {
  const field = startField(area);
  if ((await boxNow(project.slug, field))?.trim() !== seen.trim()) return false;
  await confirmFieldAsFounder(project.id, "leanCanvas", field, userId);
  return true;
}
