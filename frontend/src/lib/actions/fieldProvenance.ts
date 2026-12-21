"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { canEditProjectContent } from "@/lib/authz";
import { FieldTestError, FOUNDER_CONFIRMED_NOTE, isProvenanceField, recordFieldTest, removeFieldTest, setFieldKnowledgeStatus } from "@/lib/fieldProvenance";
import { isTestOutcome, type FieldTest } from "@/lib/fieldTestRules";
import { Prisma } from "@prisma/client";

// Toggle a field between "vet" (known) and "antar" (assumed). Same people
// who may edit the canvases (project leads) may mark what's known.
export async function setFieldStatus(projectSlug: string, entity: string, field: string, status: string) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  if (!isProvenanceField(entity, field)) throw new Error("Okänt fält");
  if (status !== "VET" && status !== "ANTAR") throw new Error("Ogiltig status");

  const project = await prisma.project.findUnique({ where: { slug: projectSlug }, select: { id: true } });
  if (!project) throw new Error("Projektet hittades inte");
  if (!(await canEditProjectContent(project.id, session.user.id))) throw new Error("Forbidden");

  await setFieldKnowledgeStatus(project.id, entity, field, status, session.user.id);
  revalidatePath(`/projects/${projectSlug}`, "layout");
}

// "Ser bra ut" on an AI draft: someone in the team has read it and takes it
// as their own without rewriting it. Marks it AI_EDITED — the same as
// editing it — so it no longer counts as unreviewed, and (per canAiWrite)
// the AI will no longer overwrite it. The vet/antar status is untouched:
// approving a draft doesn't make its content known. Only for a field whose
// current author really is AI; anything else is a no-op.
export async function approveAiDraft(projectSlug: string, entity: string, field: string) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  if (!isProvenanceField(entity, field)) throw new Error("Okänt fält");

  const project = await prisma.project.findUnique({ where: { slug: projectSlug }, select: { id: true } });
  if (!project) throw new Error("Projektet hittades inte");
  if (!(await canEditProjectContent(project.id, session.user.id))) throw new Error("Forbidden");

  await prisma.fieldProvenance.updateMany({
    where: { projectId: project.id, entity, field, author: "AI" },
    data: { author: "AI_EDITED", updatedById: session.user.id },
  });
  revalidatePath(`/projects/${projectSlug}`, "layout");
}

// "Stämmer" on an AI guess: the person knows this is right. Both at once —
// the draft counts as reviewed (like "Ser bra ut") and the content as known.
// Its counterpart, "keep it as an assumption to test", is approveAiDraft.
export async function confirmAiGuess(projectSlug: string, entity: string, field: string) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  if (!isProvenanceField(entity, field)) throw new Error("Okänt fält");

  const project = await prisma.project.findUnique({ where: { slug: projectSlug }, select: { id: true } });
  if (!project) throw new Error("Projektet hittades inte");
  if (!(await canEditProjectContent(project.id, session.user.id))) throw new Error("Forbidden");

  await setFieldKnowledgeStatus(project.id, entity, field, "VET", session.user.id);
  await prisma.fieldProvenance.updateMany({
    where: { projectId: project.id, entity, field, author: "AI" },
    data: { author: "AI_EDITED", updatedById: session.user.id },
  });
  revalidatePath(`/projects/${projectSlug}`, "layout");
}

async function editableProject(projectSlug: string, entity: string, field: string) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  if (!isProvenanceField(entity, field)) throw new Error("Okänt fält");
  const project = await prisma.project.findUnique({ where: { slug: projectSlug }, select: { id: true } });
  if (!project) throw new Error("Projektet hittades inte");
  if (!(await canEditProjectContent(project.id, session.user.id))) throw new Error("Forbidden");
  return { projectId: project.id, userId: session.user.id, entity };
}

// "Tillbaka till utkast": the text is no longer the team's stand. Undoes the
// confirmation (both kinds) and any test of this version.
export async function unconfirmField(projectSlug: string, entity: string, field: string) {
  const { projectId, userId } = await editableProject(projectSlug, entity, field);
  if (!isProvenanceField(entity, field)) return;
  await setFieldKnowledgeStatus(projectId, entity, field, "ANTAR", userId);
  await removeFieldTest(projectId, entity, field, userId);
  const row = await prisma.fieldProvenance.findUnique({ where: { projectId_entity_field: { projectId, entity, field } }, select: { sources: true } });
  if (Array.isArray(row?.sources) && row.sources.some((s) => !!s && typeof s === "object" && (s as { note?: unknown }).note === FOUNDER_CONFIRMED_NOTE)) {
    const rest = row.sources.filter((s) => !(s && typeof s === "object" && (s as { note?: unknown }).note === FOUNDER_CONFIRMED_NOTE));
    await prisma.fieldProvenance.update({
      where: { projectId_entity_field: { projectId, entity, field } },
      data: { sources: rest.length ? (rest as Prisma.InputJsonValue) : Prisma.DbNull },
    });
  }
  revalidatePath(`/projects/${projectSlug}`, "layout");
}

export type RecordTestResult = { ok: true; test: FieldTest } | { ok: false; error: "method_required" | "empty" | "not_testable" | "invalid" };

// "Registrera test": the current version of the text was tested, with this
// outcome. Testat means the test was done, not that it held.
export async function recordTest(projectSlug: string, entity: string, field: string, outcome: string, method: string): Promise<RecordTestResult> {
  const { projectId, userId } = await editableProject(projectSlug, entity, field);
  if (!isTestOutcome(outcome) || !isProvenanceField(entity, field)) return { ok: false, error: "invalid" };
  try {
    const test = await recordFieldTest(projectId, entity, field, { outcome, method }, userId);
    revalidatePath(`/projects/${projectSlug}`, "layout");
    return { ok: true, test };
  } catch (e) {
    if (e instanceof FieldTestError) return { ok: false, error: e.message as "method_required" | "empty" | "not_testable" };
    throw e;
  }
}

export async function removeTest(projectSlug: string, entity: string, field: string) {
  const { projectId, userId } = await editableProject(projectSlug, entity, field);
  if (!isProvenanceField(entity, field)) return;
  await removeFieldTest(projectId, entity, field, userId);
  revalidatePath(`/projects/${projectSlug}`, "layout");
}
