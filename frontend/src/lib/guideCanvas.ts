import { prisma } from "@/lib/prisma";
import { GUIDE_SOURCES, recordHumanEdits } from "@/lib/fieldProvenance";
import { LEAN_CANVAS_STORED_FIELDS } from "@/app/[locale]/projects/[slug]/(workspace)/lean-canvas/fields";
import { guideCanvasValues, type GuideInput } from "@/lib/dreamGuide";

// L2 (#760): a project made from Drömguiden without AI gets the person's own
// answers in its canvas boxes, word for word. Recorded as their own writing
// (author USER, status Antagande until they confirm it), with a version so
// the history shows where the text came from. Only empty boxes are filled.
export async function saveGuideAnswersToCanvas(project: { id: string; slug: string }, input: Pick<GuideInput, "answers" | "followUps" | "unknown">, userId: string): Promise<void> {
  const values = guideCanvasValues(input);
  if (Object.keys(values).length === 0) return;
  const before = await prisma.leanCanvas.findUnique({ where: { projectSlug: project.slug } });
  const fill = Object.fromEntries(Object.entries(values).filter(([field]) => !before?.[field as keyof typeof before]));
  if (Object.keys(fill).length === 0) return;
  const canvas = await prisma.leanCanvas.upsert({
    where: { projectSlug: project.slug },
    create: { projectSlug: project.slug, ...fill, updatedById: userId },
    update: { ...fill, updatedById: userId },
  });
  await prisma.leanCanvasVersion.create({
    data: {
      projectSlug: project.slug,
      savedById: userId,
      ...Object.fromEntries(LEAN_CANVAS_STORED_FIELDS.map((f) => [f, canvas[f]])),
    },
  });
  await recordHumanEdits(project.id, "leanCanvas", before, fill, userId);
  // Marked as carried over from Drömguiden: shown as "Dina ord från
  // Drömguiden" until the person changes or confirms them (#767).
  await prisma.fieldProvenance.updateMany({
    where: { projectId: project.id, entity: "leanCanvas", field: { in: Object.keys(fill) } },
    data: { sources: GUIDE_SOURCES },
  });
}
