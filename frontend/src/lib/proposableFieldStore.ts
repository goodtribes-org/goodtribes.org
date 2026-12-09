import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { recordHumanEdits } from "@/lib/fieldProvenance";
import { snapshotImpactModel } from "@/lib/impactModelVersions";
import { saveLeanCanvasField, saveProjectText } from "@/lib/projectTextSave";
import { VALUE_PROPOSITION_FIELDS } from "@/app/[locale]/projects/[slug]/(workspace)/value-proposition/fields";
import type { LeanCanvasField } from "@/app/[locale]/projects/[slug]/(workspace)/lean-canvas/fields";
import { DOCUMENT_ENTITIES, type DocumentEntity, type RevisionTarget } from "@/lib/proposableFields";

// Reading and writing the texts a proposed change can point at (#594).
// Writing is what each document's own page does on save — version where the
// document has versions, provenance where it has provenance — so an accepted
// proposal leaves the same trail as the lead typing it in.

type Row = Record<string, unknown> | null;

// Every proposable text of a project, read in one query.
export async function loadProposableValues(projectId: string): Promise<(field: string) => string | null> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: {
      summary: true, description: true,
      leanCanvas: true, valueProposition: true, impactModel: true,
      launchPlan: true, pilotEvaluation: true, establishmentPlan: true, scalingPlan: true, impactFollowup: true,
    },
  });
  return (field) => {
    if (!project) return null;
    const [entity, key] = field.split(".");
    const row: Row = entity === "project" ? (project as Row) : ((project as Record<string, unknown>)[entity] as Row);
    const v = row?.[key];
    return typeof v === "string" ? v : null;
  };
}

// The rows of the documents themselves (not the project's own texts), for
// read_project and the pages.
export async function loadDocuments(projectSlug: string): Promise<Record<DocumentEntity, Row>> {
  const project = await prisma.project.findUnique({
    where: { slug: projectSlug },
    select: { leanCanvas: true, valueProposition: true, impactModel: true, launchPlan: true, pilotEvaluation: true, establishmentPlan: true, scalingPlan: true, impactFollowup: true },
  });
  return Object.fromEntries(DOCUMENT_ENTITIES.map((e) => [e, ((project as Record<string, unknown> | null)?.[e] as Row) ?? null])) as Record<DocumentEntity, Row>;
}

async function upsertPlan(entity: "launchPlan" | "pilotEvaluation" | "establishmentPlan" | "scalingPlan" | "impactFollowup", projectSlug: string, key: string, value: string | null, userId: string) {
  const data = { [key]: value, updatedById: userId };
  const args = { where: { projectSlug }, create: { projectSlug, ...data }, update: data };
  // Each delegate has its own types; the field was checked against the registry.
  switch (entity) {
    case "launchPlan": await prisma.launchPlan.upsert(args); break;
    case "pilotEvaluation": await prisma.pilotEvaluation.upsert(args); break;
    case "establishmentPlan": await prisma.establishmentPlan.upsert(args); break;
    case "scalingPlan": await prisma.scalingPlan.upsert(args); break;
    case "impactFollowup": await prisma.impactFollowup.upsert(args); break;
  }
}

export async function writeProposableField(project: { id: string; slug: string }, target: RevisionTarget, value: string | null, userId: string): Promise<void> {
  const { slug } = project;
  switch (target.entity) {
    case "project":
      await saveProjectText(project.id, target.key, value, userId);
      break;
    case "leanCanvas":
      await saveLeanCanvasField(slug, project.id, target.key as LeanCanvasField, value, userId);
      break;
    case "valueProposition": {
      const before = await prisma.valueProposition.findUnique({ where: { projectSlug: slug } });
      const data = { [target.key]: value, updatedById: userId };
      const canvas = await prisma.valueProposition.upsert({ where: { projectSlug: slug }, create: { projectSlug: slug, ...data }, update: data });
      await prisma.valuePropositionVersion.create({ data: { projectSlug: slug, savedById: userId, ...Object.fromEntries(VALUE_PROPOSITION_FIELDS.map((f) => [f, canvas[f]])) } });
      await recordHumanEdits(project.id, "valueProposition", before, { [target.key]: value }, userId);
      break;
    }
    case "impactModel": {
      const before = await prisma.impactModel.findUnique({ where: { projectSlug: slug } });
      const data = { [target.key]: value, updatedById: userId };
      await prisma.impactModel.upsert({ where: { projectSlug: slug }, create: { projectSlug: slug, ...data }, update: data });
      await snapshotImpactModel(prisma, slug, userId);
      await recordHumanEdits(project.id, "impactModel", before, { [target.key]: value }, userId);
      break;
    }
    default:
      await upsertPlan(target.entity, slug, target.key, value, userId);
  }
  revalidatePath(`/projects/${slug}`, "layout");
}
