import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { ChevronRight } from "lucide-react";
import { auth } from "@/auth";
import NewMeetingForm from "@/app/[locale]/projects/[slug]/(workspace)/moten/NewMeetingForm";
import { Link } from "@/i18n/navigation";
import { LINKED, ROOM, RoomTop } from "@/components/ekonomi/parts";
import { DISPLAY } from "@/components/resan/styles";
import { getProjectRole } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { swedishDay } from "@/lib/timelineRules";

/** Möten in one place (#1073): the meetings, for the team only. */
export default async function MeetingsRoom({ slug }: { slug: string }) {
  const [locale, session, t, tOld, project] = await Promise.all([getLocale(), auth(), getTranslations("OnePlace.calendar"), getTranslations("ProjectMeetings"), prisma.project.findUnique({ where: { slug }, select: { id: true } })]);
  if (!project) notFound();
  const role = session?.user?.id ? await getProjectRole(project.id, session.user.id) : null;
  const back = <p className="m-0 mt-6 text-[17px]"><Link href={`/projects/${slug}/calendar`} className={LINKED}>{t("toCalendar")}</Link></p>;
  if (!role || role === "FOLLOWER") return <div className={ROOM}><RoomTop title={t("meetings")} lead={t("meetingsOutside")} />{back}</div>;
  const meetings = await prisma.projectMeeting.findMany({ where: { projectId: project.id }, orderBy: [{ heldOn: "desc" }, { createdAt: "desc" }], select: { id: true, title: true, heldOn: true, items: { select: { kind: true, status: true } } } });
  const day = (d: Date) => d.toLocaleDateString(locale === "en" ? "en-GB" : "sv-SE", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <div className={ROOM}>
      <RoomTop title={t("meetings")} lead={t("meetingsWhat")} />
      <div data-meeting data-new-meeting className="mt-5"><NewMeetingForm slug={slug} today={swedishDay(new Date())} /></div>
      {meetings.length === 0 ? <p className="m-0 mt-6 border-t border-dark-slate/15 pt-5 text-[17px]">{t("meetingsNone")}</p> : (
        <ul className="m-0 mt-6 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">
          {meetings.map((m) => {
            const got = (kind: string) => m.items.filter((i) => i.kind === kind && i.status === "ACCEPTED").length, open = m.items.filter((i) => i.status === "OPEN").length;
            return (
              <li key={m.id}>
                <Link href={`/projects/${slug}/moten/${m.id}`} className="flex items-center gap-4 rounded-lg px-1 py-4 text-dark-slate hover:bg-dark-slate/[.03] sm:px-2">
                  <span className="min-w-0 flex-1"><span className={`${DISPLAY} block text-[21px] leading-tight [overflow-wrap:anywhere]`}>{m.title}</span><span className="mt-1 block text-[16px]">{day(m.heldOn)} · {tOld("counts", { decisions: got("DECISION"), cards: got("CARD") })}</span>{open > 0 && <span className="block text-[16px] font-semibold text-[var(--c)]">{tOld("openCount", { count: open })}</span>}</span>
                  <ChevronRight aria-hidden className="h-6 w-6 shrink-0 text-[var(--c)]" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {back}
    </div>
  );
}
