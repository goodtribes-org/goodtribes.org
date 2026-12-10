import { prisma } from "@/lib/prisma";
import { createNotification } from "@/lib/notify";

// "Det här blev av drömmen" (#237, #620): whoever dreamt it (the project's
// initiator) hears what becomes of it once someone else drives it — a new
// phase, or a delivered result verified. Not while they own it themselves
// (they know). Best-effort: a missed notice must not fail the action that
// triggered it.
export async function notifyIdeaAuthor(
  projectId: string,
  notice: { type: string; title: (project: string) => string; body?: string; url?: (slug: string) => string },
) {
  try {
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { slug: true, title: true, ownerId: true, initiatorId: true, hiddenAt: true },
    });
    if (!project || project.hiddenAt || !project.initiatorId || project.initiatorId === project.ownerId) return;
    await createNotification({
      userId: project.initiatorId,
      type: notice.type,
      title: notice.title(project.title),
      body: notice.body,
      url: notice.url ? notice.url(project.slug) : `/projects/${project.slug}`,
    });
  } catch {
    // best-effort, see above
  }
}
