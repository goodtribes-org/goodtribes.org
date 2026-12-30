export const dynamic = "force-dynamic";

import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import CalendarRoom, { CalendarTop } from "@/components/kalender/CalendarRoom";
import GanttView from "@/components/GanttView";
import NewMeetingForm from "../moten/NewMeetingForm";
import { hasThreeColumns, isOnePlace } from "@/lib/featureFlags";
import { isLeadRole } from "@/lib/authz";
import { asWritten } from "@/lib/calendarRoomRules";
import { swedishDay } from "@/lib/timelineRules";
import { isOverdue } from "@/lib/roadmap";
import Tooltip from "@/components/Tooltip";
import WorkspacePageHeader from "@/components/WorkspacePageHeader";
import HelpButton from "@/components/HelpButton";
import { toggleMilestone, deleteMilestone } from "../milestones/actions";
import { updateCard, moveCard, addCardDependency, removeCardDependency } from "../kanban/actions";


export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; locale: string }>;
}): Promise<Metadata> {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const [project, t] = await Promise.all([
    prisma.project.findUnique({ where: { slug }, select: { title: true } }),
    getTranslations({ locale, namespace: "CalendarPage" }),
  ]);
  if (!project) return {};
  return { title: t("pageTitle", { projectTitle: project.title }) };
}

// ─── Types ────────────────────────────────────────────────────────────────────

interface CalendarEntry {
  id: string;
  title: string;
  type: "milestone" | "task" | "todo" | "meeting" | "deadline" | "custom";
  color: string;
  href?: string;
  tooltip: string[];
}

const TYPE_COLORS: Record<CalendarEntry["type"], string> = {
  milestone: "bg-purple-500",
  task: "bg-blue-500",
  todo: "bg-amber-500",
  meeting: "bg-seagrass",
  deadline: "bg-watermelon",
  custom: "bg-gray-400",
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

function getFirstWeekday(year: number, month: number): number {
  const d = new Date(year, month, 1).getDay();
  return (d + 6) % 7;
}

function prevMonth(year: number, month: number): { year: number; month: number } {
  if (month === 0) return { year: year - 1, month: 11 };
  return { year, month: month - 1 };
}

function nextMonth(year: number, month: number): { year: number; month: number } {
  if (month === 11) return { year: year + 1, month: 0 };
  return { year, month: month + 1 };
}

function formatDateSv(date: Date | null) {
  if (!date) return null;
  return date.toLocaleDateString("sv-SE", { day: "numeric", month: "short", year: "numeric" });
}

const MONTH_KEYS = [
  "monthJanuary", "monthFebruary", "monthMarch", "monthApril", "monthMay", "monthJune",
  "monthJuly", "monthAugust", "monthSeptember", "monthOctober", "monthNovember", "monthDecember",
] as const;

const DAY_KEYS = ["dayMon", "dayTue", "dayWed", "dayThu", "dayFri", "daySat", "daySun"] as const;

const TYPE_LABEL_KEYS: Record<CalendarEntry["type"], string> = {
  milestone: "typeMilestone",
  task: "typeTask",
  todo: "typeTodo",
  meeting: "typeMeeting",
  deadline: "typeDeadline",
  custom: "typeCustom",
};

// ─── Page ─────────────────────────────────────────────────────────────────────

export default async function CalendarPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; locale: string }>;
  searchParams: Promise<{ year?: string; month?: string; view?: string; ny?: string }>;
}) {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const sp = await searchParams;
  const t = await getTranslations({ locale, namespace: "CalendarPage" });

  const view = sp.view === "gantt" ? "gantt" : "calendar";
  const now = new Date();
  const year = sp.year ? parseInt(sp.year, 10) : now.getFullYear();
  const month = sp.month ? parseInt(sp.month, 10) - 1 : now.getMonth();

  const [session, project] = await Promise.all([
    auth(),
    prisma.project.findUnique({
      where: { slug },
      select: { id: true, title: true },
    }),
  ]);
  if (!project) notFound();

  const memberRow = session?.user?.id
    ? await prisma.projectMember.findUnique({
        where: { projectId_userId: { projectId: project.id, userId: session.user.id } },
        select: { role: true },
      })
    : null;
  const isOwnerOrAdmin = isLeadRole(memberRow?.role);
  const onePlace = await isOnePlace(session?.user?.id);
  if (onePlace && view === "calendar") return <CalendarRoom slug={slug} year={year} month={month} adding={sp.ny === "1"} />;

  // Grid geometry — computed early so we can derive the visible date range
  const daysInMonth = getDaysInMonth(year, month);
  const firstWeekday = getFirstWeekday(year, month);
  const totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;

  // Full visible grid range (includes padding days from prev/next month)
  const gridStart = new Date(year, month, 1 - firstWeekday, 0, 0, 0, 0);
  const gridEnd = new Date(year, month, 1 - firstWeekday + totalCells - 1, 23, 59, 59, 999);

  // Fetch calendar data + milestones (all) + all kanban cards + todos for Gantt
  // Möten (#483) are for the team only, like their page (#840: shown in the
  // calendar on their day, straight from the meeting, so nobody has to add
  // a calendar event for them too).
  const isTeam = !!memberRow && memberRow.role !== "FOLLOWER";
  // Möten went into Planering in the three-column workspace (Niklas,
  // 2026-12-20): "Nytt möte" here and the latest meetings under the calendar.
  const meetingsInPlanning = isTeam && (await hasThreeColumns(session?.user?.id));
  const recentMeetings = meetingsInPlanning
    ? await prisma.projectMeeting.findMany({
        where: { projectId: project.id },
        orderBy: [{ heldOn: "desc" }, { createdAt: "desc" }],
        take: 5,
        select: { id: true, title: true, heldOn: true },
      })
    : [];
  const tMeetings = await getTranslations({ locale, namespace: "ProjectMeetings" });
  const meetingDate = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "sv-SE", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const tPhase = await getTranslations({ locale, namespace: "ProjectPhase" });
  const [milestones, kanbanCardsMonth, calendarEvents, todoItemsMonth, allMilestones, allKanbanCards, allTodoItems, fundingDeadlinesMonth, meetingsMonth, phaseTargets] = await Promise.all([
    // Calendar: milestones visible in grid
    prisma.milestone.findMany({
      where: { projectId: project.id, dueDate: { gte: gridStart, lte: gridEnd } },
      select: { id: true, title: true, dueDate: true, description: true },
    }),
    // Calendar: kanban cards due in grid
    prisma.kanbanCard.findMany({
      where: { projectSlug: slug, dueDate: { gte: gridStart, lte: gridEnd } },
      select: { id: true, title: true, dueDate: true, description: true, assignee: { select: { name: true } } },
    }),
    // Calendar: events visible in grid
    prisma.calendarEvent.findMany({
      where: { projectSlug: slug, startsAt: { gte: gridStart, lte: gridEnd } },
      select: { id: true, title: true, type: true, startsAt: true, endsAt: true, description: true, createdAt: true, createdBy: { select: { name: true } } },
    }),
    // Calendar: todo items due in grid
    prisma.todoItem.findMany({
      where: { list: { projectSlug: slug }, dueDate: { gte: gridStart, lte: gridEnd } },
      select: { id: true, title: true, dueDate: true, done: true },
    }),
    // Milestones section: all milestones
    prisma.milestone.findMany({
      where: { projectId: project.id },
      orderBy: [{ status: "asc" }, { dueDate: "asc" }, { createdAt: "asc" }],
    }),
    // Gantt: all kanban cards
    prisma.kanbanCard.findMany({
      where: { projectSlug: slug },
      select: {
        id: true, title: true, column: true, priority: true, handedInAt: true, startDate: true, dueDate: true, description: true,
        assignee: { select: { name: true } },
        dependencies: { select: { dependsOnId: true } },
      },
      orderBy: [{ column: "asc" }, { order: "asc" }],
    }),
    // Gantt: all todo items
    prisma.todoItem.findMany({
      where: { list: { projectSlug: slug } },
      select: { id: true, title: true, dueDate: true, done: true },
      orderBy: { order: "asc" },
    }),
    // Calendar: funding application deadlines due in grid
    prisma.fundingApplication.findMany({
      where: {
        projectId: project.id,
        deadline: { gte: gridStart, lte: gridEnd },
        status: { notIn: ["submitted", "awarded", "rejected", "withdrawn"] },
      },
      select: { id: true, deadline: true, fundingSource: { select: { name: true } } },
    }),
    // Calendar: the team's meetings in the grid (date only, no time of day).
    isTeam
      ? prisma.projectMeeting.findMany({
          where: { projectId: project.id, heldOn: { gte: gridStart, lte: gridEnd } },
          select: { id: true, title: true, heldOn: true },
        })
      : Promise.resolve([]),
    // Gantt: the phases' target dates (the old /roadmap), as rows beside the milestones.
    prisma.phaseTarget.findMany({ where: { projectId: project.id, targetDate: { not: null } }, select: { id: true, phase: true, targetDate: true } }),
  ]);

  // ─── Calendar grid data ────────────────────────────────────────────────────

  // Key: "YYYY-MM-DD" in local time
  function localKey(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  const dayEvents: Record<string, CalendarEntry[]> = {};
  function addEntry(date: Date, entry: CalendarEntry) {
    const k = localKey(date);
    if (!dayEvents[k]) dayEvents[k] = [];
    dayEvents[k].push(entry);
  }

  for (const m of milestones) {
    if (!m.dueDate) continue;
    const lines = [t("typeMilestone"), m.description].filter((s): s is string => Boolean(s));
    addEntry(m.dueDate, { id: m.id, title: m.title, type: "milestone", color: TYPE_COLORS.milestone, tooltip: lines });
  }
  for (const c of kanbanCardsMonth) {
    if (!c.dueDate) continue;
    const lines = [
      c.title,
      c.assignee?.name ? t("assigneeLabel", { name: c.assignee.name }) : null,
      c.description ?? null,
    ].filter((s): s is string => Boolean(s));
    addEntry(c.dueDate, {
      id: c.id, title: c.title, type: "task", color: TYPE_COLORS.task,
      href: `/projects/${slug}/tasks?card=${c.id}`,
      tooltip: lines,
    });
  }
  for (const e of calendarEvents) {
    const knownTypes: string[] = ["milestone", "task", "meeting", "deadline", "custom"];
    const type: CalendarEntry["type"] = knownTypes.includes(e.type) ? (e.type as CalendarEntry["type"]) : "custom";
    const lines = [
      e.type in TYPE_LABEL_KEYS ? t(TYPE_LABEL_KEYS[e.type as CalendarEntry["type"]]) : t("eventTypeFallback"),
      e.createdBy.name ? t("assigneeLabel", { name: e.createdBy.name }) : null,
      e.description ?? null,
    ].filter((s): s is string => Boolean(s));
    // The day in Sweden, as it was written (eventInput), wherever the server stands.
    addEntry(new Date(`${swedishDay(asWritten(e.startsAt, e.createdAt))}T12:00:00`), { id: e.id, title: e.title, type, color: TYPE_COLORS[type], tooltip: lines });
  }
  for (const t of todoItemsMonth) {
    if (!t.dueDate) continue;
    addEntry(t.dueDate, {
      id: t.id, title: t.title, type: "todo", color: TYPE_COLORS.todo,
      href: `/projects/${slug}/tasks`,
      tooltip: [t.title],
    });
  }
  for (const mt of meetingsMonth) {
    // heldOn is a date: read it as that day, never as a time (UTC midnight).
    const d = mt.heldOn;
    addEntry(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()), {
      id: mt.id, title: mt.title, type: "meeting", color: TYPE_COLORS.meeting,
      href: `/projects/${slug}/moten/${mt.id}`,
      tooltip: [t(TYPE_LABEL_KEYS.meeting), mt.title],
    });
  }
  for (const f of fundingDeadlinesMonth) {
    if (!f.deadline) continue;
    addEntry(f.deadline, {
      id: f.id, title: f.fundingSource.name, type: "deadline", color: TYPE_COLORS.deadline,
      href: `/projects/${slug}/funding-applications`,
      tooltip: [f.fundingSource.name],
    });
  }

  const prev = prevMonth(year, month);
  const next = nextMonth(year, month);
  const todayKey = localKey(now);

  // Build cells as Date objects covering the full visible grid
  const cells: Date[] = Array.from({ length: totalCells }, (_, i) =>
    new Date(year, month, 1 - firstWeekday + i)
  );
  const weeks: Date[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));

  // ─── Milestones section data ───────────────────────────────────────────────
  const doneMilestones = allMilestones.filter((m) => m.status === "done").length;
  const totalMilestones = allMilestones.length;
  const milestonePct = totalMilestones > 0 ? Math.round((doneMilestones / totalMilestones) * 100) : 0;

  // ─── Render ────────────────────────────────────────────────────────────────
  const newEventAction = isTeam ? (
    <Link
      href={`/projects/${slug}/calendar/new`}
      className="flex items-center gap-1.5 bg-coral text-white text-sm font-medium px-4 py-1.5 rounded-lg hover:bg-watermelon transition-colors shrink-0"
    >
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
      </svg>
      {t("newEventButton")}
    </Link>
  ) : null;

  const legend = (
    <div className="flex flex-wrap gap-3 text-xs text-dark-slate/70">
      {(["milestone", "task", "todo", "meeting", "deadline", "custom"] as const).map((entryType) => (
        <span key={entryType} className="flex items-center gap-1.5">
          <span className={`w-2.5 h-2.5 rounded-full ${TYPE_COLORS[entryType]}`} />
          {t(TYPE_LABEL_KEYS[entryType])}
        </span>
      ))}
    </div>
  );

  return (
    <div>
      {view === "gantt" && onePlace && <CalendarTop slug={slug} plan />}
      {view === "gantt" && !onePlace && (
        <WorkspacePageHeader
          title={t("pageHeading")}
          description={t("pageDescription")}
          help={t("helpText")}
          action={newEventAction}
        />
      )}

      {/* ── Calendar view ─────────────────────────────────────────────────── */}
      {view === "calendar" && (
        <>
          {/* Title + toolbar, merged onto one row — full bleed */}
          <div>
          <div className="flex items-center gap-3 mb-2 flex-wrap relative">
            <div className="flex items-center gap-2 shrink-0">
              <h1 className="text-xl font-bold text-dark-slate">{t("pageHeading")}</h1>
              <HelpButton text={t("helpText")} />
            </div>
            {/* Centred over the row from md up; on a phone its own row, so the
                month and arrows aren't hidden behind the buttons (sidgranskningen calendar#1). */}
            <div className="order-last flex w-full items-center justify-center gap-2 md:order-none md:absolute md:left-1/2 md:w-auto md:-translate-x-1/2">
              <Link
                href={`?view=calendar&year=${prev.year}&month=${prev.month + 1}`}
                className="p-1.5 rounded hover:bg-muted-teal/20 transition-colors text-dark-slate/60 hover:text-dark-slate"
                aria-label={t("prevMonthAriaLabel")}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
              </Link>
              <span className="text-base font-semibold text-dark-slate min-w-[10rem] text-center">
                {t(MONTH_KEYS[month])} {year}
              </span>
              <Link
                href={`?view=calendar&year=${next.year}&month=${next.month + 1}`}
                className="p-1.5 rounded hover:bg-muted-teal/20 transition-colors text-dark-slate/60 hover:text-dark-slate"
                aria-label={t("nextMonthAriaLabel")}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </Link>
            </div>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              {meetingsInPlanning && (
                <Link
                  href="#nytt-mote"
                  className="flex items-center gap-1.5 rounded-lg border border-dark-slate/15 bg-white px-3 py-1.5 text-sm font-medium text-dark-slate hover:border-seagrass"
                >
                  + {tMeetings("newMeeting")}
                </Link>
              )}
              {newEventAction}
              <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-1">
                <Link
                  href={`?view=calendar&year=${year}&month=${month + 1}`}
                  className="px-4 py-1.5 text-sm font-medium rounded-md transition-colors bg-white text-dark-slate shadow-sm"
                >
                  {t("calendarViewLabel")}
                </Link>
                <Link
                  href="?view=gantt"
                  className="px-4 py-1.5 text-sm font-medium rounded-md transition-colors text-dark-slate/50 hover:text-dark-slate"
                >
                  {t("ganttViewLabel")}
                </Link>
              </div>
            </div>
          </div>
          </div>

          {/* Calendar grid — full bleed */}
          <div>
          <div className="overflow-x-auto">
            <div className="min-w-[320px]">
              <div className="grid grid-cols-7 mb-1">
                {DAY_KEYS.map((dayKey) => (
                  <div key={dayKey} className="text-center text-xs font-medium text-dark-slate/50 py-1">{t(dayKey)}</div>
                ))}
              </div>
              <div className="border border-muted-teal/20 rounded-lg overflow-hidden">
                {weeks.map((week, wi) => (
                  <div
                    key={wi}
                    className={`grid grid-cols-7 ${wi < weeks.length - 1 ? "border-b border-muted-teal/20" : ""}`}
                  >
                    {week.map((date, di) => {
                      const isCurrMonth = date.getMonth() === month && date.getFullYear() === year;
                      const k = localKey(date);
                      const isToday = k === todayKey;
                      const entries = dayEvents[k] ?? [];
                      const visible = entries.slice(0, 3);
                      const overflow = entries.length - 3;
                      return (
                        <div
                          key={di}
                          className={`min-h-[88px] sm:min-h-[120px] p-1 sm:p-2 ${
                            di < 6 ? "border-r border-muted-teal/20" : ""
                          } ${isCurrMonth ? "bg-white" : "bg-gray-50/60"}`}
                        >
                          <div className="flex justify-end mb-1">
                            <span
                              className={`text-xs font-medium w-6 h-6 flex items-center justify-center rounded-full ${
                                isToday
                                  ? "bg-coral text-white"
                                  : isCurrMonth
                                  ? "text-dark-slate/70"
                                  : "text-dark-slate/25"
                              }`}
                            >
                              {date.getDate()}
                            </span>
                          </div>
                          <div className="space-y-0.5">
                            {visible.map((entry) =>
                              entry.href ? (
                                <Tooltip key={entry.id} lines={entry.tooltip}>
                                  <Link
                                    href={entry.href}
                                    className={`block truncate text-[10px] sm:text-xs leading-none rounded px-1 py-0.5 text-white ${entry.color} ${isCurrMonth ? "" : "opacity-40"} hover:opacity-80 transition-opacity`}
                                  >
                                    {entry.title}
                                  </Link>
                                </Tooltip>
                              ) : (
                                <Tooltip key={entry.id} lines={entry.tooltip}>
                                  <div
                                    className={`block truncate text-[10px] sm:text-xs leading-none rounded px-1 py-0.5 text-white ${entry.color} ${isCurrMonth ? "" : "opacity-40"}`}
                                  >
                                    {entry.title}
                                  </div>
                                </Tooltip>
                              )
                            )}
                            {overflow > 0 && (
                              <div className="text-[10px] text-dark-slate/40 px-1 leading-none">
                                {t("moreItemsCount", { count: overflow })}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
          </div>

          {/* Legend — moved below the calendar grid */}
          <div className="mt-3">{legend}</div>

          {/* Möten (#483) in Planering (#840): a new meeting and the latest ones. */}
          {meetingsInPlanning && (
            <section id="nytt-mote" aria-labelledby="planning-meetings-heading" className="mt-6 scroll-mt-24">
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <h2 id="planning-meetings-heading" className="text-base font-bold text-dark-slate">{tMeetings("heading")}</h2>
                <Link href={`/projects/${slug}/moten`} className="text-sm font-semibold text-seagrass hover:underline">{tMeetings("allMeetings")} →</Link>
              </div>
              <NewMeetingForm slug={slug} today={new Date().toISOString().slice(0, 10)} />
              {recentMeetings.length > 0 && (
                <ul className="m-0 mt-3 flex list-none flex-col divide-y divide-[#E2E2E0] overflow-hidden rounded-xl border border-[#E2E2E0] bg-white p-0">
                  {recentMeetings.map((m) => (
                    <li key={m.id}>
                      <Link href={`/projects/${slug}/moten/${m.id}`} className="flex items-baseline justify-between gap-3 px-4 py-2.5 hover:bg-dry-sage/15">
                        <span className="text-sm font-medium text-dark-slate">{m.title}</span>
                        <span className="shrink-0 text-xs text-dark-slate/50">{meetingDate.format(m.heldOn)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {/* ── Milestones section ─────────────────────────────────────────── */}
          <div className="mt-6">
            <h2 className="text-base font-bold text-dark-slate mb-4">{t("milestonesHeading")}</h2>

            {totalMilestones > 0 && (
              <div className="mb-5">
                <div className="flex justify-between text-xs text-dark-slate/60 mb-1.5">
                  <span>{t("milestonesProgress", { done: doneMilestones, total: totalMilestones })}</span>
                  <span>{milestonePct}%</span>
                </div>
                <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
                  <div className="h-full rounded-full bg-seagrass transition-all" style={{ width: `${milestonePct}%` }} />
                </div>
              </div>
            )}

            <div className="space-y-2 mb-6">
              {allMilestones.length === 0 && (
                <p className="text-sm text-dark-slate/40 py-4 text-center">{t("noMilestonesYet")}</p>
              )}
              {allMilestones.map((m) => {
                const overdue = isOverdue(m.dueDate, m.status);
                return (
                  <div
                    key={m.id}
                    id={`milestone-${m.id}`}
                    className={`flex items-start gap-3 p-3 rounded-lg border transition-colors ${
                      m.status === "done"
                        ? "border-seagrass/30 bg-seagrass/5"
                        : overdue
                        ? "border-watermelon/30 bg-watermelon/5"
                        : "border-muted-teal/30 bg-white"
                    }`}
                  >
                    {isOwnerOrAdmin ? (
                      <form action={toggleMilestone.bind(null, m.id, slug)}>
                        <button
                          type="submit"
                          className={`mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                            m.status === "done"
                              ? "bg-seagrass border-seagrass"
                              : "border-gray-300 hover:border-seagrass"
                          }`}
                        >
                          {m.status === "done" && (
                            <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                            </svg>
                          )}
                        </button>
                      </form>
                    ) : (
                      <div
                        className={`mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          m.status === "done" ? "bg-seagrass border-seagrass" : "border-gray-300"
                        }`}
                      >
                        {m.status === "done" && (
                          <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                          </svg>
                        )}
                      </div>
                    )}

                    <div className="flex-1 min-w-0">
                      <p className={`text-sm font-medium leading-snug ${m.status === "done" ? "line-through text-dark-slate/50" : "text-dark-slate"}`}>
                        {m.title}
                      </p>
                      {m.description && (
                        <p className="text-xs text-dark-slate/60 mt-0.5">{m.description}</p>
                      )}
                      {m.dueDate && (
                        <p className={`text-xs mt-1 ${overdue ? "text-watermelon font-medium" : "text-dark-slate/40"}`}>
                          {overdue ? t("overdueLabel") : t("dueLabel")}
                          {formatDateSv(m.dueDate)}
                        </p>
                      )}
                    </div>

                    {isOwnerOrAdmin && (
                      <form action={deleteMilestone.bind(null, m.id, slug)}>
                        <button
                          type="submit"
                          className="text-xs text-dark-slate/20 hover:text-watermelon transition-colors mt-0.5"
                          aria-label={t("deleteMilestoneAriaLabel")}
                        >
                          ✕
                        </button>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>

          </div>
        </>
      )}

      {/* ── Gantt view ────────────────────────────────────────────────────── */}
      {view === "gantt" && (
        <>
          {/* Toolbar: kalender/gantt toggle — full bleed */}
          <div className={onePlace ? "hidden" : undefined}>
            <div className="flex items-center mb-2">
              <div className="ml-auto flex items-center gap-1 bg-gray-100 rounded-lg p-1">
                <Link
                  href={`?view=calendar&year=${year}&month=${month + 1}`}
                  className="px-4 py-1.5 text-sm font-medium rounded-md transition-colors text-dark-slate/50 hover:text-dark-slate"
                >
                  {t("calendarViewLabel")}
                </Link>
                <Link
                  href="?view=gantt"
                  className="px-4 py-1.5 text-sm font-medium rounded-md transition-colors bg-white text-dark-slate shadow-sm"
                >
                  {t("ganttViewLabel")}
                </Link>
              </div>
            </div>
          </div>
          {/* Milestones or phase targets alone still make a plan (#840). */}
          {allKanbanCards.length === 0 && allTodoItems.length === 0 && allMilestones.length === 0 && phaseTargets.length === 0 ? (
            <p className="text-sm text-dark-slate/40 py-8 text-center">{t("noTasksYet")}</p>
          ) : (
            <div>
              <GanttView
                cards={allKanbanCards.map((c) => ({ ...c, dependsOnIds: c.dependencies.map((d) => d.dependsOnId) }))}
                todos={allTodoItems}
                milestones={[
                  ...allMilestones.map((m) => ({
                    id: m.id,
                    title: m.title,
                    dueDate: m.dueDate,
                    status: m.status,
                  })),
                  // The phases' target dates, from the old /roadmap.
                  ...phaseTargets.map((p) => ({
                    id: `phase-target-${p.id}`,
                    title: t("phaseTargetTitle", { phase: tPhase(p.phase) }),
                    dueDate: p.targetDate,
                    status: "pending" as const,
                  })),
                ]}
                projectSlug={slug}
                isOwnerOrAdmin={isOwnerOrAdmin}
                onUpdateCard={updateCard}
                onMoveCard={moveCard}
                onAddDependency={addCardDependency}
                onRemoveDependency={removeCardDependency}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
