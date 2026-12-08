import { NextResponse } from "next/server";
import { buildDigestEmail } from "@/lib/digestEmail";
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

  // Users who opted in and have unread notifications from the week. A
  // notification pushed with "Påminn senare" isn't shown yet (shownAt in the
  // future, lib/remindLater.ts), so it waits for next week's mail.
  const now = new Date();
  const fresh = { read: false, shownAt: { gte: oneWeekAgo, lte: now } };
  const users = await prisma.user.findMany({
    where: { digestOptIn: true, notifications: { some: fresh } },
    select: {
      id: true,
      email: true,
      name: true,
      notifications: {
        where: fresh,
        orderBy: { shownAt: "desc" },
        take: 8,
        select: { title: true, body: true, url: true },
      },
    },
  });

  let sent = 0;
  for (const user of users) {
    if (!user.email || user.notifications.length === 0) continue;
    const { subject, html } = buildDigestEmail({ name: user.name, notifications: user.notifications, base });
    await sendEmail({ to: user.email, subject, html }).catch(() => {});
    sent++;
  }

  return NextResponse.json({ ok: true, sent });
}
