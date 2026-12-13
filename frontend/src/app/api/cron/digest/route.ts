import { NextResponse } from "next/server";
import { buildDigestEmail, type DigestTask } from "@/lib/digestEmail";
import { weeklyTaskCandidates } from "@/lib/taskMatch";
import { matchReason, pickWeeklyTasks } from "@/lib/taskMatchRules";
import { prisma } from "@/lib/prisma"
import { sendEmail } from "@/lib/email";


// Called weekly by an external scheduler (e.g. GitHub Actions cron or Kubernetes CronJob).
// Requires Authorization: Bearer <CRON_SECRET> header to prevent unauthorized calls.
//
// A missing CRON_SECRET fails closed rather than skipping the auth check —
// see /api/cron/github-sync for the reference pattern.
export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET not configured" }, { status: 503 });
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const base = process.env.NEXTAUTH_URL ?? "https://goodtribes.org";
  const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  // Users who opted in and have unread notifications from the week, and
  // (#709) those who said yes to tasks that fit them. A notification pushed
  // with "Påminn senare" isn't shown yet (shownAt in the future,
  // lib/remindLater.ts), so it waits for next week's mail.
  const now = new Date();
  const fresh = { read: false, shownAt: { gte: oneWeekAgo, lte: now } };
  const users = await prisma.user.findMany({
    where: { deletedAt: null, OR: [{ digestOptIn: true, notifications: { some: fresh } }, { weeklyTasksOptIn: true }] },
    select: {
      id: true,
      email: true,
      name: true,
      digestOptIn: true,
      weeklyTasksOptIn: true,
      interests: true,
      skills: { select: { skillId: true } },
      notifications: {
        where: fresh,
        orderBy: { shownAt: "desc" },
        take: 8,
        select: { title: true, body: true, url: true },
      },
    },
  });

  // The open tasks are the same for everyone; who they fit isn't.
  const candidates = users.some((u) => u.weeklyTasksOptIn) ? await weeklyTaskCandidates() : [];

  let sent = 0;
  for (const user of users) {
    if (!user.email) continue;
    const notifications = user.digestOptIn ? user.notifications : [];
    const me = { skillIds: new Set(user.skills.map((s) => s.skillId)), interests: user.interests };
    const tasks: DigestTask[] = user.weeklyTasksOptIn
      ? pickWeeklyTasks(
          candidates.map((c) => ({
            projectSlug: c.project.slug,
            item: c,
            reason: c.project.ownerId === user.id ? null : matchReason(me, { neededSkills: c.project.neededSkills, sdgGoals: c.project.sdgGoals }),
          })),
        ).map((x) => ({ title: x.item.title, projectTitle: x.item.project.title, url: `/projects/${x.item.project.slug}?take=${x.item.id}#forsta-uppgifter`, reason: x.reason! }))
      : [];
    if (notifications.length === 0 && tasks.length === 0) continue;
    const { subject, html } = buildDigestEmail({ name: user.name, notifications, tasks, base });
    await sendEmail({ to: user.email, subject, html }).catch(() => {});
    sent++;
  }

  return NextResponse.json({ ok: true, sent });
}
