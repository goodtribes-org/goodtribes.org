import { prisma } from "@/lib/prisma";
import { hasProjectRole } from "@/lib/authz";
import { createNotification } from "@/lib/notify";
import { logStewardship } from "@/lib/stewardship";
import { agentUserIds } from "@/lib/aiAgents";
import { checkRelease, releaseReason, type ReleaseCheck } from "@/lib/releaseDreamRules";

// "Släpp drömmen" vid Drömfasens grind (#618). The founder lets the dream go:
// it's marked as looking for someone to drive it (abandonedAt, which shows the
// banner where others ask to take over or copy it), the ownership history
// gets a row, and the rest of the team hears of it. Nothing else changes: the
// founder stays owner until someone takes it over (lib/dreamHandover.ts, #667),
// and every token already earned stays where it is.
export async function releaseDream(slug: string, userId: string, note?: string | null): Promise<ReleaseCheck> {
  const project = await prisma.project.findUnique({
    where: { slug },
    select: { id: true, slug: true, title: true, ownerId: true, phase: true, publishedAt: true, abandonedAt: true, removedAt: true },
  });
  if (!project) return { ok: false, error: "not_founder" };
  const check = checkRelease({
    isFounder: await hasProjectRole(project.id, userId, ["FOUNDER"]),
    phase: project.phase,
    published: !!project.publishedAt,
    released: !!project.abandonedAt,
    removed: !!project.removedAt,
  });
  if (!check.ok) return check;

  const reason = releaseReason(note);
  await prisma.$transaction(async (tx) => {
    await tx.project.update({ where: { id: project.id }, data: { abandonedAt: new Date() } });
    await logStewardship({ project, kind: "ABANDONED", actorId: userId, fromUserId: project.ownerId, reason }, tx);
  });

  const agents = await agentUserIds().catch(() => new Set<string>());
  const team = await prisma.projectMember.findMany({
    where: { projectId: project.id, role: { not: "FOLLOWER" }, userId: { notIn: [userId, ...agents] } },
    select: { userId: true },
  });
  await Promise.all(
    team.map((m) =>
      createNotification({
        userId: m.userId,
        type: "dream_released",
        title: `${project.title} söker någon som driver den`,
        body: note?.trim() ? note.trim().slice(0, 280) : undefined,
        url: `/projects/${project.slug}`,
      }),
    ),
  );
  return check;
}
