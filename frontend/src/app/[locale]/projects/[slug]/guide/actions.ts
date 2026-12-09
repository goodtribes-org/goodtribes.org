"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { recordHumanEdits } from "@/lib/fieldProvenance";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { canEditProjectContent } from "@/lib/authz";
import { enqueueProjectUpdatedFundingMatch } from "@/lib/fundingMatching";

// Idea-guide (PRD 4d/1.2): a skippable, step-by-step walkthrough of the
// `idea` phase's checklist, shown right after project creation (its first
// step, "Beskriv projektet"/dream_defined, actually runs on /projects/new —
// see its createProject action — since it both creates the Project and
// saves its description in one go). Each remaining step marks its own IDEA
// checklist item done via the same InitiativeChecklistItem upsert
// toggleChecklistItem (see ../(workspace)/edit/actions.ts) uses.
async function requireLead(slug: string, userId: string) {
  const project = await prisma.project.findUnique({ where: { slug } });
  if (!project) redirect("/projects");
  // Leads, and site admins helping the project along (#581).
  if (!(await canEditProjectContent(project.id, userId))) redirect(`/projects/${slug}`);
  return project;
}

export async function markChecklistDone(projectId: string, itemKey: string, userId: string) {
  await prisma.initiativeChecklistItem.upsert({
    where: { projectId_itemKey: { projectId, itemKey } },
    create: { projectId, phase: "IDEA", itemKey, completedAt: new Date(), completedById: userId },
    update: { completedAt: new Date(), completedById: userId },
  });
}

// Step 1 ("Beskriv projektet") re-visited from later in the guide — a
// narrow, safe partial update covering only the fields that step shows.
// Deliberately does NOT reuse (workspace)/edit's updateProject: that action
// wipes projectSkills/orgId when those fields are absent from the FormData,
// which would silently destroy data
// for a form that only ever collects title/summary/description/category/
// tags/imageUrl. legalType isn't editable here either — once a project
// exists, changing it is a member-voted LegalTypeChangeRequest (PRD 4c),
// not a casual guide edit.
export async function updateIdeaDetails(
  slug: string,
  data: { title: string; summary: string; description: string; category: string; tags: string[]; imageUrl: string }
) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  const project = await requireLead(slug, session.user.id);

  const title = data.title.trim();
  if (!title) return;

  const after = {
    title,
    summary: data.summary.trim() || null,
    description: data.description.trim() || null,
    category: data.category.trim() || null,
    tags: data.tags,
  };
  await prisma.project.update({
    where: { slug },
    data: { ...after, ...(data.imageUrl.trim() ? { imageUrl: data.imageUrl.trim() } : {}) },
  });
  await recordHumanEdits(project.id, "project", project, after, session.user.id);
  // Defensive re-mark — already set when the project was first created via
  // /projects/new, but this keeps it true even for a project that reached
  // this guide some other way.
  await markChecklistDone(project.id, "dream_defined", session.user.id);
  revalidatePath(`/projects/${slug}`);
}

// Marks (or un-marks) a single idea-phase checklist item when a guide step's
// "Nästa" is clicked, optionally saving the selected SDG goals (step 2) at
// the same time regardless of `done` — advancing never blocks on this, only
// the checkmark does. `done` reflects whether the caller actually did
// something on that step (e.g. picked ≥1 SDG, invited someone) rather than
// unconditionally marking every visited step complete.
export async function completeIdeaGuideStep(slug: string, itemKey: string, done: boolean, sdgGoals?: number[]) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  const project = await requireLead(slug, session.user.id);

  if (sdgGoals) {
    await prisma.project.update({ where: { slug }, data: { sdgGoals } });
    await recordHumanEdits(project.id, "project", project, { sdgGoals }, session.user.id);
    void enqueueProjectUpdatedFundingMatch(project.id);
  }
  if (done) {
    await markChecklistDone(project.id, itemKey, session.user.id);
  } else {
    await prisma.initiativeChecklistItem.deleteMany({ where: { projectId: project.id, itemKey } });
  }
  revalidatePath(`/projects/${slug}`);
}
