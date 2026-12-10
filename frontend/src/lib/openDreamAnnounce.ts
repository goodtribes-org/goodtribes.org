import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { emitOrgWebhookEvent } from "@/lib/orgWebhooks";
import { runProactiveModeration } from "@/lib/proactiveModeration";
import { IDEAS_LIST_TAG, invalidateListCache } from "@/lib/listCache";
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
    invalidateListCache(IDEAS_LIST_TAG);
  } catch {
    // best-effort: the dream exists either way
  }
}
