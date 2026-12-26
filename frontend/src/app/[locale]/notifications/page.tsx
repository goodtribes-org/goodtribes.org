export const dynamic = "force-dynamic";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma"
import { redirect, Link } from "@/i18n/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { formatShortDate } from "@/lib/formatDate";
import { visibleNotificationWhere } from "@/lib/remindLater";
import RemindLaterButton from "@/components/RemindLaterButton";


const TYPE_ICON: Record<string, string> = {
  idea_vote: "👍",
  idea_comment: "💬",
  join_request: "🙋",
  join_approved: "✅",
  join_rejected: "❌",
  blog_post: "📝",
  project_update: "📢",
  member_joined: "🎉",
  milestone_completed: "🏆",
  room_message: "💬",
  room_thread_reply: "↩️",
  room_mention: "📣",
};

function timeAgo(date: Date, t: Awaited<ReturnType<typeof getTranslations>>, locale: string): string {
  const s = Math.floor((Date.now() - date.getTime()) / 1000);
  if (s < 60) return t("justNow");
  const m = Math.floor(s / 60);
  if (m < 60) return t("minutesAgo", { minutes: m });
  const h = Math.floor(m / 60);
  if (h < 24) return t("hoursAgo", { hours: h });
  // After a week, a date says more than "117 dagar sedan".
  if (h < 24 * 7) return t("daysAgo", { days: Math.floor(h / 24) });
  return formatShortDate(date, locale);
}

export default async function NotificationsPage() {
  const [session, locale] = await Promise.all([auth(), getLocale()]);
  if (!session?.user?.id) { redirect({ href: "/login", locale }); return; }

  const t = await getTranslations({ locale, namespace: "NotificationsPage" });

  const notifications = await prisma.notification.findMany({
    where: visibleNotificationWhere(session.user.id),
    orderBy: { shownAt: "desc" },
    take: 50,
  });

  // Behind the agreements (ConsentGate) nothing has been seen yet.
  if (!session.user.needsAgreementConsent) await prisma.notification.updateMany({
    where: { ...visibleNotificationWhere(session.user.id), read: false },
    data: { read: true },
  });

  return (
    <div className="max-w-2xl mx-auto">
      <h1 className="text-2xl font-bold mb-8">{t("heading")}</h1>

      {notifications.length === 0 ? (
        <div className="border border-dashed border-muted-teal rounded-lg p-10 text-center">
          <p className="text-dark-slate/50">{t("emptyState")}</p>
        </div>
      ) : (
        <div className="border border-muted-teal rounded-lg overflow-hidden divide-y divide-muted-teal/40">
          {/* The same event sent twice (same text, same minute) shows once. */}
          {notifications.filter((n, i, all) => all.findIndex((m) => m.title === n.title && m.body === n.body && Math.abs(m.createdAt.getTime() - n.createdAt.getTime()) < 60_000) === i).map((n) => {
            const content = (
              <div className="flex items-start gap-3 px-4 py-3">
                <span className="text-lg flex-shrink-0 mt-0.5">{TYPE_ICON[n.type] ?? "🔔"}</span>
                <div className="flex-1 min-w-0">
                  {n.shownAt.getTime() - n.createdAt.getTime() > 60_000 && (
                    <p className="m-0 mb-0.5 text-[11px] font-semibold uppercase tracking-wide text-[#C2410C]">{t("reminder")}</p>
                  )}
                  <p className="text-sm text-dark-slate [overflow-wrap:anywhere]">{n.title}</p>
                  {n.body && <p className="text-xs text-dark-slate/50 mt-0.5 truncate">{n.body}</p>}
                  {/* On a phone the time gets its own line under the text */}
                  <p className="mt-1 text-xs text-dark-slate/45 sm:hidden">{timeAgo(n.createdAt, t, locale)}</p>
                </div>
                <span className="hidden text-xs text-dark-slate/45 flex-shrink-0 mt-0.5 sm:block">{timeAgo(n.createdAt, t, locale)}</span>
              </div>
            );
            return (
              <div key={n.id} className="flex items-start transition-colors hover:bg-dry-sage/20">
                {n.url ? (
                  <Link href={n.url} className="block min-w-0 flex-1">
                    {content}
                  </Link>
                ) : (
                  <div className="min-w-0 flex-1">{content}</div>
                )}
                <RemindLaterButton target={{ notificationId: n.id }} className="mr-2 mt-2.5" />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
