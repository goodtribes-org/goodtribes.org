import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Check } from "lucide-react";
import { auth } from "@/auth";
import { deleteMilestone, toggleMilestone } from "@/app/[locale]/projects/[slug]/(workspace)/milestones/actions";
import { Link } from "@/i18n/navigation";
import { LINKED, Part, ROOM, RoomTop } from "@/components/ekonomi/parts";
import { getProjectRole, isLeadRole } from "@/lib/authz";
import { asWritten, comingUp, inOrder, monthWeeks, readMonth, timeOf, type CalendarEntry } from "@/lib/calendarRoomRules";
import { prisma } from "@/lib/prisma";
import { isOverdue } from "@/lib/roadmap";
import { swedishDay } from "@/lib/timelineRules";
import AskFirst from "./AskFirst";
import Month from "./Month";

/** The room's top, over the month and over the plan (the old Gantt view). */
export async function CalendarTop({ slug, plan }: { slug: string; plan: boolean }) {
  const t = await getTranslations("OnePlace.calendar");
  const tab = (on: boolean) => `inline-flex min-h-11 items-center border-b-[3px] text-[17px] font-semibold ${on ? "border-[var(--c)] text-dark-slate" : "border-transparent text-dark-slate/85 hover:border-dark-slate/30"}`;
  return (
    <div className={plan ? `${ROOM} mb-4` : undefined}>
      <RoomTop title={t("title")} lead={t(plan ? "planLead" : "lead")} />
      <nav aria-label={t("title")} className="mt-3 flex gap-6">
        <Link href={`/projects/${slug}/calendar`} aria-current={plan ? undefined : "page"} className={tab(!plan)}>{t("month")}</Link>
        <Link href={`/projects/${slug}/calendar?view=gantt`} aria-current={plan ? "page" : undefined} className={tab(plan)}>{t("plan")}</Link>
      </nav>
    </div>
  );
}

// Kalender in one place (#1073): the month in the middle, and to the right the
// day one chose or what comes next. Milestones and the team's meetings below.
export default async function CalendarRoom({ slug, year, month, adding }: { slug: string; year: number; month: number; adding: boolean }) {
  const [locale, session, t, tOld, tPhase, project] = await Promise.all([getLocale(), auth(), getTranslations("OnePlace.calendar"), getTranslations("CalendarPage"), getTranslations("ProjectPhase"), prisma.project.findUnique({ where: { slug }, select: { id: true } })]);
  if (!project) notFound();
  const me = session?.user?.id ?? null, role = me ? await getProjectRole(project.id, me) : null;
  const team = !!role && role !== "FOLLOWER", lead = isLeadRole(role);
  const now = new Date(), today = swedishDay(now), at = readMonth(year, month, now), weeks = monthWeeks(at.year, at.month);
  const first = weeks[0][0], last = weeks.at(-1)!.at(-1)!;
  // A day of margin each way; the exact day is read in Swedish time below.
  const from = new Date(Date.parse(first < today ? first : today) - 86_400_000), since = { gte: from }, base = `/projects/${slug}`;
  const [milestones, cards, events, todos, applications, meetings, targets] = await Promise.all([
    prisma.milestone.findMany({ where: { projectId: project.id }, orderBy: [{ status: "asc" }, { dueDate: "asc" }, { createdAt: "asc" }], select: { id: true, title: true, description: true, dueDate: true, status: true } }),
    prisma.kanbanCard.findMany({ where: { projectSlug: slug, dueDate: since }, select: { id: true, title: true, dueDate: true, column: true, assignee: { select: { name: true } } } }),
    prisma.calendarEvent.findMany({ where: { projectSlug: slug, startsAt: since }, select: { id: true, title: true, type: true, startsAt: true, endsAt: true, description: true, createdById: true, createdAt: true } }),
    team ? prisma.todoItem.findMany({ where: { list: { projectSlug: slug }, dueDate: since }, select: { id: true, title: true, dueDate: true, done: true } }) : [],
    prisma.fundingApplication.findMany({ where: { projectId: project.id, deadline: since, status: { notIn: ["submitted", "awarded", "rejected", "withdrawn"] } }, select: { id: true, deadline: true, fundingSource: { select: { name: true } } } }),
    // Meetings and their notes are the team's only, like their page (#483).
    team ? prisma.projectMeeting.findMany({ where: { projectId: project.id }, orderBy: [{ heldOn: "desc" }, { createdAt: "desc" }], select: { id: true, title: true, heldOn: true } }) : [],
    prisma.phaseTarget.findMany({ where: { projectId: project.id, targetDate: since }, select: { id: true, phase: true, targetDate: true } }),
  ]);
  const plain = { time: null, text: null, href: null, done: false, removable: false };
  const all: CalendarEntry[] = [
    ...milestones.filter((m) => m.dueDate).map((m) => ({ ...plain, id: m.id, kind: "milestone" as const, day: swedishDay(m.dueDate!), title: m.title, text: m.description, done: m.status === "done" })),
    ...targets.map((p) => ({ ...plain, id: p.id, kind: "milestone" as const, day: swedishDay(p.targetDate!), title: tOld("phaseTargetTitle", { phase: tPhase(p.phase) }) })),
    ...cards.map((c) => ({ ...plain, id: c.id, kind: "task" as const, day: swedishDay(c.dueDate!), title: c.title, text: c.assignee?.name ?? null, href: `${base}/tasks?card=${c.id}`, done: c.column === "DONE" })),
    ...todos.map((c) => ({ ...plain, id: c.id, kind: "task" as const, day: swedishDay(c.dueDate!), title: c.title, href: `${base}/tasks`, done: c.done })),
    ...applications.map((f) => ({ ...plain, id: f.id, kind: "last" as const, day: swedishDay(f.deadline!), title: f.fundingSource.name, href: `${base}/funding-applications` })),
    ...events.map((x) => {
      const from = asWritten(x.startsAt, x.createdAt), to = x.endsAt && asWritten(x.endsAt, x.createdAt);
      const start = timeOf(from), end = to && swedishDay(to) === swedishDay(from) ? timeOf(to) : null;
      return { ...plain, id: x.id, kind: x.type === "meeting" ? ("meeting" as const) : x.type === "deadline" ? ("last" as const) : ("event" as const), day: swedishDay(from), time: start && end ? `${start}–${end}` : start, title: x.title, text: x.description, removable: team && (lead || x.createdById === me) };
    }),
    ...meetings.map((m) => ({ ...plain, id: m.id, kind: "meeting" as const, day: m.heldOn.toISOString().slice(0, 10), title: m.title, href: `${base}/moten/${m.id}` })),
  ];
  const day = (d: Date) => d.toLocaleDateString(locale === "en" ? "en-GB" : "sv-SE", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Stockholm" });
  const done = milestones.filter((m) => m.status === "done").length;
  return (
    <div data-calendar className={ROOM}>
      <CalendarTop slug={slug} plan={false} />
      <Month key={`${at.year}-${at.month}`} slug={slug} at={at} weeks={weeks} today={today} entries={all.filter((x) => x.day >= first && x.day <= last).sort(inOrder)} next={comingUp(all, today, 6)} mayAdd={team} adding={adding && team} />

      {(milestones.length > 0 || team) && (
        <Part title={t("milestones")} lead={milestones.length > 0 ? t("milestonesDone", { done, all: milestones.length }) : t("milestonesNone")}>
          {milestones.length > 0 && (
            <ul className="m-0 mt-3 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">
              {milestones.map((m) => {
                const ready = m.status === "done", late = isOverdue(m.dueDate, m.status);
                const mark = <span aria-hidden className={`grid h-7 w-7 place-items-center rounded-full border-2 ${ready ? "border-[var(--c)] bg-[var(--c)] text-white" : "border-dark-slate/45"}`}>{ready && <Check className="h-4 w-4" />}</span>;
                return (
                  <li key={m.id} id={`milestone-${m.id}`} className="flex scroll-mt-28 items-start gap-3 py-3">
                    {lead ? <form action={toggleMilestone.bind(null, m.id, slug)}><button type="submit" aria-pressed={ready} aria-label={t("tick", { title: m.title })} className="-m-2 grid h-11 w-11 place-items-center rounded-full hover:bg-[var(--t)]">{mark}</button></form> : <span>{mark}</span>}
                    <div className="min-w-0 flex-1">
                      <p className="m-0 text-[17px] font-semibold leading-snug [overflow-wrap:anywhere]">{m.title}{ready && <span className="sr-only"> ({t("ready")})</span>}</p>
                      {m.description && <p className="m-0 max-w-[62ch] break-words text-[16px]">{m.description}</p>}
                      {m.dueDate && <p className={`m-0 text-[15px] ${late ? "font-semibold text-[#A83A00]" : "text-dark-slate/85"}`}>{late ? t("late", { date: day(m.dueDate) }) : day(m.dueDate)}</p>}
                    </div>
                    {lead && <AskFirst action={deleteMilestone.bind(null, m.id, slug)} question={t("removeAsk", { title: m.title })} label={t("removeOne", { title: m.title })}>{t("remove")}</AskFirst>}
                  </li>
                );
              })}
            </ul>
          )}
        </Part>
      )}
      {team && (
        <Part title={t("meetings")} lead={t("meetingsLead")}>
          {meetings.length > 0 && (
            <ul className="m-0 mt-3 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">
              {meetings.slice(0, 3).map((m) => <li key={m.id}><Link href={`${base}/moten/${m.id}`} className="flex min-h-14 items-center justify-between gap-4 py-2 text-dark-slate hover:underline"><span className="min-w-0 break-words text-[17px] font-semibold">{m.title}</span><span className="shrink-0 text-[15px]">{day(m.heldOn)}</span></Link></li>)}
            </ul>
          )}
          <p className="m-0 mt-4 text-[17px]"><Link href={`${base}/moten`} className={LINKED}>{t(meetings.length > 0 ? "allMeetings" : "firstMeeting")}</Link></p>
        </Part>
      )}
    </div>
  );
}
