import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { emitOrgWebhookEvent } from "@/lib/orgWebhooks";
import { createNotification } from "@/lib/notify";
import { runProactiveModeration } from "@/lib/proactiveModeration";
import { PROJECTS_LIST_TAG, invalidateListCache } from "@/lib/listCache";
import { htmlToPreviewText } from "@/lib/renderBody";

// What follows a new open dream (#619), from either way it's made
// (Drömguiden without AI, or Drömsamtalet's chain with AI): it is public at
// once, so it goes through the same proactive moderation a shared idea did,
// and an answer to a challenge reaches the organisation's webhooks (#609)
// after that, so a hidden dream is never sent. Never throws.
export async function announceOpenDream(projectId: string, userId: string): Promise<void> {
  try {
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true, slug: true, title: true, summary: true, description: true, challenge: { select: { id: true, slug: true, organisationId: true } } },
    });
    if (!project) return;
    await runProactiveModeration({
      targetType: "Project",
      targetId: project.id,
      authorId: userId,
      text: [project.title, project.summary, project.description ? htmlToPreviewText(project.description) : null].filter(Boolean).join("\n\n"),
      url: `/projects/${project.slug}`,
    });
    if (project.challenge) {
      void emitOrgWebhookEvent(project.challenge.organisationId, "challenge.idea_shared", { challengeId: project.challenge.id, projectId: project.id });
      revalidatePath(`/challenges/${project.challenge.slug}`);
    }
    invalidateListCache(PROJECTS_LIST_TAG);
  } catch {
    // best-effort: the dream exists either way
  }
}

// Someone took a dream from a challenge on (#228, #620: what driving an idea
// used to be). The organisation's owners and admins hear it, since they may
// have support to offer, and so do its own systems (#609). Never throws.
export async function announceDreamTakenOver(projectId: string, newOwnerId: string): Promise<void> {
  try {
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true, slug: true, title: true, challenge: { select: { id: true, title: true, organisationId: true } } },
    });
    if (!project?.challenge) return;
    const { challenge } = project;
    void emitOrgWebhookEvent(challenge.organisationId, "challenge.idea_driven", { challengeId: challenge.id, projectId: project.id });
    const [leads, owner] = await Promise.all([
      prisma.organisationMember.findMany({ where: { organisationId: challenge.organisationId, role: { in: ["OWNER", "ADMIN"] } }, select: { userId: true } }),
      prisma.user.findUnique({ where: { id: newOwnerId }, select: { name: true } }),
    ]);
    const who = owner?.name ?? "Någon";
    await Promise.all(
      leads
        .filter((l) => l.userId !== newOwnerId)
        .map((l) =>
          createNotification({
            userId: l.userId,
            type: "challenge_idea_driven",
            title: `${who} driver en dröm från er utmaning "${challenge.title}"`,
            body: project.title,
            url: `/projects/${project.slug}`,
          }).catch(() => {}),
        ),
    );
  } catch {
    // best-effort
  }
}
