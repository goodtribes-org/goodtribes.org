import { prisma } from "@/lib/prisma";
import { createNotification } from "@/lib/notify";
import { createProjectRecord } from "@/lib/createProject";
import { publicCallWhere } from "@/lib/fundingCalls/public";
import { PUBLIC_PROJECT_WHERE } from "@/lib/projectVisibility";

// Utlysningar (#345, #620): a dream shared to a funding call stays an open
// dream anyone can help with. Whoever wants to apply starts their own
// application project from it: a private draft with Project.fundingCallId
// (applicants compete, so it is never public), outside MAX_DRAFTS, with the
// call's deadline as a milestone. The dream's text is the starting point and
// the dream is its Förebild (startedFromProjectId), credited by name. The
// dream's owner hears someone applies from it. Pressing again gives back the
// application you already have.

export type StartApplicationResult = { ok: true; slug: string } | { ok: false; reason: "not_found" | "closed" };

export async function startApplicationFromDream(dreamSlug: string, userId: string): Promise<StartApplicationResult> {
  const dream = await prisma.project.findFirst({
    where: { ...PUBLIC_PROJECT_WHERE, slug: dreamSlug, dreamFundingCallId: { not: null } },
    select: {
      id: true, slug: true, title: true, summary: true, description: true, sdgGoals: true, tags: true, imageUrl: true,
      contentLocale: true, ownerId: true, dreamFundingCallId: true,
    },
  });
  if (!dream) return { ok: false, reason: "not_found" };
  const call = await prisma.fundingCall.findFirst({
    where: { ...publicCallWhere(), id: dream.dreamFundingCallId! },
    select: { id: true, title: true, deadline: true, fundingSource: { select: { name: true } } },
  });
  if (!call) return { ok: false, reason: "closed" };

  const existing = await prisma.project.findFirst({
    where: { ownerId: userId, fundingCallId: call.id, startedFromProjectId: dream.id, removedAt: null },
    select: { slug: true },
  });
  if (existing) return { ok: true, slug: existing.slug };

  const project = await createProjectRecord({
    title: dream.title,
    ownerId: userId,
    summary: dream.summary,
    description: dream.description,
    sdgGoals: dream.sdgGoals,
    tags: dream.tags,
    imageUrl: dream.imageUrl,
    contentLocale: dream.contentLocale,
    fundingCallId: call.id,
  });
  await prisma.project.update({ where: { id: project.id }, data: { startedFromProjectId: dream.id } }).catch(() => null);
  if (call.deadline) {
    await prisma.milestone
      .create({
        data: {
          projectId: project.id,
          title: `Ansökan till ${call.fundingSource.name} ska vara inlämnad`,
          description: call.title,
          dueDate: call.deadline,
          createdById: userId,
        },
      })
      .catch(() => null);
  }

  if (dream.ownerId !== userId) {
    const who = (await prisma.user.findUnique({ where: { id: userId }, select: { name: true } }))?.name ?? "Någon";
    await createNotification({
      userId: dream.ownerId,
      type: "dream_application_started",
      title: `${who} söker ${call.fundingSource.name}s utlysning utifrån din dröm "${dream.title}"`,
      body: call.title,
      url: `/projects/${dream.slug}`,
    }).catch(() => {});
  }
  return { ok: true, slug: project.slug };
}
