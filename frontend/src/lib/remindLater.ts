import { prisma } from "@/lib/prisma";

export * from "@/lib/remindLaterRules";

// Påminn senare (#485). Notifications: shownAt moves to the chosen time and
// the notification turns unread, so it comes back on top with a dot. Rows in
// Att göra: a TodoSnooze row per person and key. No cron either way — what's
// hidden is filtered out when the lists are read.

export const visibleNotificationWhere = (userId: string, now = new Date()) => ({ userId, shownAt: { lte: now } });

export async function remindNotificationLater(userId: string, notificationId: string, until: Date): Promise<boolean> {
  const res = await prisma.notification.updateMany({ where: { id: notificationId, userId }, data: { shownAt: until, read: false } });
  return res.count > 0;
}

export async function remindTodoLater(userId: string, key: string, until: Date, now = new Date()): Promise<void> {
  await prisma.$transaction([
    // Old snoozes that have passed are only noise.
    prisma.todoSnooze.deleteMany({ where: { userId, until: { lte: now } } }),
    prisma.todoSnooze.upsert({ where: { userId_key: { userId, key } }, create: { userId, key, until }, update: { until } }),
  ]);
}

export async function snoozedTodoKeys(userId: string, now: Date): Promise<Set<string>> {
  const rows = await prisma.todoSnooze.findMany({ where: { userId, until: { gt: now } }, select: { key: true } });
  return new Set(rows.map((r) => r.key));
}
