export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { getProjectRole, isLeadRole, isSiteAdmin } from "@/lib/authz";
import { isCommercialLegalType } from "@/lib/legalType";
import { getProjectTimeline, type TimelineCard } from "@/lib/projectTimeline";
import { getAutoDoneKeys } from "@/lib/projectSignals";
import { getPhaseCardCounts } from "@/lib/phaseWork";
import { PHASE_COLORS } from "@/lib/projectPhase";
import ProjectTopNav from "../ProjectTopNav";
import ProjectMenuRow from "../ProjectMenuRow";
import PhaseMenuBar from "../PhaseMenuBar";
import WorkspaceTimeline, { type WsCard, type WsEntry } from "./WorkspaceTimeline";
import CoachOpenByDefault from "@/components/CoachOpenByDefault";
import WorkspaceHeadsUp from "./WorkspaceHeadsUp";
import WorkspaceFeed from "./WorkspaceFeed";
import { AddToolMenu, RemoveToolButton } from "./WorkspaceToolControls";
import { activeWorkspaceTools, WORKSPACE_TOOLS, type WorkspaceTool } from "@/lib/workspaceTools";
import { fetchActivityItems } from "@/lib/activityFeed";
import { getWorkspaceTodos } from "@/lib/personalTodos";
import PersonalTodoList from "./PersonalTodoList";

// Arbetsyta (#384): the work at a glance, after Basecamp's project page —
// the team and the phase bar on top, then equal tiles straight on the site's
// background, each a glimpse of a tool that opens the real page. Nothing is
// rebuilt here: every tile reads the same data as its tool and links to it.
// Everyone can read; acting happens on the tools' own pages, which keep
// their own rules (files stay members-only, as on /files).

const LINE = "#E4E4DF";
const SUBTLE = "#6B726E";
const MUTED = "#4A514D";
const INK = "#1B1F1D";
const ACCENT = "#E8531F";
const GREEN = "#2F6B35";
const SOFT = "#EFECE5";

export async function generateMetadata({ params }: { params: Promise<{ slug: string; locale: string }> }): Promise<Metadata> {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const [project, t] = await Promise.all([
    prisma.project.findUnique({ where: { slug }, select: { title: true } }),
    getTranslations({ locale, namespace: "ProjectWorkspace" }),
  ]);
  if (!project) return {};
  return { title: t("pageTitle", { projectTitle: project.title }), robots: { index: false } };
}

const firstName = (name: string | null | undefined) => name?.split(" ")[0] ?? "?";
const plain = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

function Face({ name, image, size = 24 }: { name: string | null; image: string | null; size?: number }) {
  return (
    <span className="relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#DCE6DD] font-bold text-dark-slate" style={{ width: size, height: size, fontSize: size * 0.42 }}>
      {image ? <Image src={image} alt={name ?? ""} fill className="object-cover" unoptimized /> : (name ?? "?").charAt(0).toUpperCase()}
    </span>
  );
}

// A tile: its small orange title above, the content in an equal-height box
// that is itself the link to the tool.
// `action` sits beside the title, outside the link (e.g. "Ta bort" on an added tile).
function Tile({ title, href, action, children }: { title: string; href: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <Link href={href} className="text-[15px] font-bold hover:underline" style={{ color: ACCENT }}>{title}</Link>
        {action}
      </div>
      <Link href={href} className="relative flex h-[320px] w-full flex-col overflow-hidden rounded-xl border bg-white p-4 text-left text-dark-slate transition-shadow hover:shadow-[0_8px_24px_-12px_rgba(27,31,29,.3)]" style={{ borderColor: LINE }}>
        {children}
        <span className="pointer-events-none absolute inset-x-0 bottom-0 h-10" style={{ background: "linear-gradient(rgba(255,255,255,0), white)" }} aria-hidden="true" />
      </Link>
    </div>
  );
}

const Empty = ({ text }: { text: string }) => <p className="m-0 text-sm" style={{ color: SUBTLE }}>{text}</p>;

export default async function WorkspacePage({ params }: { params: Promise<{ slug: string; locale: string }> }) {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const [session, t, tDetail, tPhase, tStep] = await Promise.all([
    auth(),
    getTranslations({ locale, namespace: "ProjectWorkspace" }),
    getTranslations({ locale, namespace: "ProjectDetailPage" }),
    getTranslations({ locale, namespace: "ProjectPhase" }),
    getTranslations({ locale, namespace: "ProjectPhaseChecklist" }),
  ]);
  const project = await prisma.project.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      title: true,
      logoUrl: true,
      phase: true,
      legalType: true,
      abandonedAt: true,
      publishedAt: true,
      workspaceTools: true,
      githubBoard: { select: { projectUrl: true, projectTitle: true, ownerLogin: true, projectNumber: true, lastSyncedAt: true, lastSyncError: true } },
      _count: { select: { joinRequests: { where: { status: "pending" } } } },
      members: { select: { role: true, user: { select: { id: true, name: true, image: true } } }, orderBy: { joinedAt: "asc" } },
    },
  });
  if (!project) notFound();
  const userId = session?.user?.id ?? null;
  const role = userId ? await getProjectRole(project.id, userId) : null;
  const isRealMember = !!role && role !== "FOLLOWER";
  // Site admins get the lead's controls, as on the project page.
  const isLead = isLeadRole(role) || (!!userId && (await isSiteAdmin(userId)));

  const tools = activeWorkspaceTools(project.workspaceTools);
  const hasTool = (k: WorkspaceTool) => tools.includes(k);

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const [timeline, ticked, autoDoneKeys, cardCounts, todoCards, rooms, messages, monthEvents, upcomingEvents, upcomingMilestones, columns, wikiPages, githubOpen, files] = await Promise.all([
    getProjectTimeline(project, userId),
    prisma.initiativeChecklistItem.findMany({ where: { projectId: project.id, completedAt: { not: null } }, select: { itemKey: true } }),
    getAutoDoneKeys(project.id, slug),
    getPhaseCardCounts(slug),
    // Todo: my open cards; a visitor (or a member with none) sees the free ones
    prisma.kanbanCard.findMany({
      where: isRealMember
        ? { projectSlug: slug, assigneeId: userId, column: { in: ["TODO", "DOING", "REVIEW"] } }
        : { projectSlug: slug, assigneeId: null, column: "TODO" },
      orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
      take: 8,
      select: { id: true, title: true, column: true, dueDate: true },
    }),
    prisma.room.findMany({
      where: { type: "PROJECT_CHANNEL", projectId: project.id },
      orderBy: [{ pinned: "desc" }, { lastMessageAt: "desc" }],
      take: 5,
      select: {
        id: true,
        name: true,
        _count: { select: { messages: true } },
        messages: {
          where: { threadParentId: null },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { body: true, createdAt: true, author: { select: { name: true, image: true } } },
        },
      },
    }),
    prisma.message.findMany({
      where: { room: { type: "PROJECT_CHANNEL", projectId: project.id }, threadParentId: null },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: { id: true, body: true, createdAt: true, author: { select: { name: true, image: true } } },
    }),
    prisma.calendarEvent.findMany({ where: { projectSlug: slug, startsAt: { gte: monthStart, lte: monthEnd } }, select: { startsAt: true } }),
    prisma.calendarEvent.findMany({ where: { projectSlug: slug, startsAt: { gte: today } }, orderBy: { startsAt: "asc" }, take: 4, select: { id: true, title: true, startsAt: true } }),
    prisma.milestone.findMany({ where: { projectId: project.id, dueDate: { gte: today } }, orderBy: { dueDate: "asc" }, take: 4, select: { id: true, title: true, dueDate: true } }),
    prisma.kanbanCard.groupBy({ by: ["column"], where: { projectSlug: slug, column: { not: "BACKLOG" } }, _count: { _all: true } }),
    prisma.wikiPage.findMany({ where: { projectSlug: slug, hiddenAt: null }, orderBy: { updatedAt: "desc" }, take: 6, select: { id: true, slug: true, title: true, updatedAt: true } }),
    project.githubBoard
      ? prisma.kanbanCard.groupBy({ by: ["githubType"], where: { projectSlug: slug, source: "github", githubState: "open", githubMerged: { not: true } }, _count: { _all: true } })
      : Promise.resolve([]),
    isRealMember
      ? prisma.file.findMany({ where: { projectId: project.id }, orderBy: { createdAt: "desc" }, take: 6, select: { id: true, name: true, mimeType: true, createdAt: true } })
      : Promise.resolve([]),
  ]);

  // The added tiles (#390) only fetch their data when the project shows them.
  const [campaign, tokenSum, events, myTodos] = await Promise.all([
    hasTool("ekonomi")
      ? prisma.fundingCampaign.findUnique({
          where: { projectId: project.id },
          select: {
            title: true, goal: true, currency: true,
            pledges: { where: { pledgeStatus: "confirmed" }, select: { amount: true } },
            expenses: { select: { amount: true } },
          },
        })
      : Promise.resolve(null),
    hasTool("ekonomi") ? prisma.tokenLedger.aggregate({ where: { projectSlug: slug }, _sum: { tokens: true } }) : Promise.resolve(null),
    hasTool("handelser") ? fetchActivityItems(6, { projectId: project.id, projectSlug: slug }) : Promise.resolve([]),
    // Min lista (#421): only the team has one, and only you see yours.
    isRealMember && userId ? getWorkspaceTodos(userId, project.id, slug) : Promise.resolve(null),
  ]);

  const base = `/projects/${slug}`;
  const dateFmt = (d: Date | string) => new Date(d).toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "short" });

  // ── The timeline, flattened: phases, their steps and gates, with "Nu" ──
  const colLabel = (c: TimelineCard): Pick<WsCard, "status" | "statusTone"> =>
    c.column === "DONE" ? { status: t("colDONE"), statusTone: "done" }
      : c.column === "REVIEW" ? { status: t("colREVIEW"), statusTone: "review" }
      : c.column === "DOING" ? { status: t("colIN_PROGRESS"), statusTone: "doing" }
      : c.assignee ? { status: t("colTODO"), statusTone: "doing" } : { status: t("free"), statusTone: "free" };
  const stepName = (key: string) => (tStep.has(key) ? tStep(key) : key);
  const entries: WsEntry[] = [];
  let hasNow = false;
  timeline.phases.forEach((p, i) => {
    const doneSteps = p.steps.filter((s) => s.done || p.status === "done").length;
    entries.push({ kind: "phase", key: `p-${p.phase}`, num: i + 1, title: tPhase(p.phase), detail: `${doneSteps}/${p.steps.length}`, color: PHASE_COLORS[p.phase] });
    for (const s of p.steps) {
      const cardsDone = s.cards.filter((c) => c.done).length;
      const detail = s.cards.length ? t("cardsDone", { done: cardsDone, total: s.cards.length }) : undefined;
      if (s.here) {
        hasNow = true;
        const dues = s.cards.filter((c) => !c.done && c.due).map((c) => c.due as string).sort();
        const decision = s.decisions.at(-1);
        entries.push({
          kind: "now",
          key: `s-${s.key}`,
          title: stepName(s.key),
          detail: [detail, dues[0] ? t("dueBy", { date: dateFmt(dues[0]) }) : null].filter(Boolean).join(" · ") || undefined,
          why: decision ? `${t("why")} ${decision.why ?? decision.title}` : undefined,
          cards: s.cards.map((c) => ({ id: c.id, title: c.title, ...colLabel(c), who: c.assignee ? firstName(c.assignee.name) : null, worth: c.worth, href: `${base}/tasks?card=${c.id}` })),
          empty: t("noCardsInStep"),
        });
      } else {
        entries.push({ kind: s.done || p.status === "done" ? "done" : "step", key: `s-${s.key}`, title: stepName(s.key), detail });
      }
    }
    for (const g of p.gates) {
      entries.push({ kind: "gate", key: `g-${g.id}`, title: `${t("gate")}: ${tDetail(`gateOutcome_${g.outcome}`)}`, detail: [dateFmt(g.date), g.by].filter(Boolean).join(" · "), past: true });
    }
    if (p.status !== "done" && p.gates.length === 0) {
      if (p.status === "current" && !hasNow) {
        hasNow = true;
        entries.push({ kind: "now", key: `g-${p.phase}`, title: t("gate"), detail: t("gateNow"), cards: [], empty: t("gateAhead") });
      } else {
        entries.push({ kind: "gate", key: `g-${p.phase}`, title: t("gate"), detail: t("gateAhead"), past: false });
      }
    }
  });

  // ── Calendar: this month, Monday first, with the event days marked ──
  const eventDays = new Set(monthEvents.map((e) => e.startsAt.getDate()));
  const lead = (monthStart.getDay() + 6) % 7;
  const daysInMonth = monthEnd.getDate();
  const cells = Math.ceil((lead + daysInMonth) / 7) * 7;
  const upcoming = [
    ...upcomingEvents.map((e) => ({ id: e.id, title: e.title, at: e.startsAt })),
    ...upcomingMilestones.flatMap((m) => (m.dueDate ? [{ id: m.id, title: m.title, at: m.dueDate }] : [])),
  ].sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, 4);

  const count = (c: string) => columns.find((x) => x.column === c)?._count._all ?? 0;
  const kanban = [
    { key: "TODO", label: t("colTODO"), bg: "#EEEBE4", c: "#B9B5AC" },
    { key: "DOING", label: t("colIN_PROGRESS"), bg: "#FCEBDC", c: "#E9A23B" },
    { key: "REVIEW", label: t("colREVIEW"), bg: "#FDE3D8", c: ACCENT },
    { key: "DONE", label: t("colDONE"), bg: "#E3EFE4", c: GREEN },
  ];

  const kindOf = (mime: string | null, name: string) => {
    const ext = name.split(".").pop()?.toLowerCase() ?? "";
    if (mime?.startsWith("image/")) return { tag: "IMG", bg: "#36508A" };
    if (ext === "pdf") return { tag: "PDF", bg: "#C8553D" };
    if (["xls", "xlsx", "csv", "ods"].includes(ext)) return { tag: "XLS", bg: GREEN };
    return { tag: ext.slice(0, 3).toUpperCase() || "FIL", bg: "#8A8F8B" };
  };
  const docs = [
    ...wikiPages.map((w) => ({ id: w.id, title: w.title, meta: `${t("wikiPage")} · ${dateFmt(w.updatedAt)}`, tag: "DOC", bg: "#E9A23B", at: w.updatedAt })),
    ...files.map((f) => ({ id: f.id, title: f.name, meta: dateFmt(f.createdAt), ...kindOf(f.mimeType, f.name), at: f.createdAt })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, 6);

  const team = project.members.filter((m) => m.role !== "FOLLOWER");
  const followers = project.members.length - team.length;
  const weekdays = t("weekdays").split(",");
  const toolInfo: Record<WorkspaceTool, { href: string; label: string }> = {
    ekonomi: { href: `${base}/funding`, label: t("toolFunding") },
    handelser: { href: `${base}/activity`, label: t("toolActivity") },
  };
  const notShown = WORKSPACE_TOOLS.filter((k) => !hasTool(k));
  const moreTools = [
    ...notShown.map((k) => toolInfo[k]),
    { href: `${base}/polls`, label: t("toolPolls") },
    { href: `${base}/roadmap`, label: t("toolRoadmap") },
    { href: `${base}/tokens`, label: t("toolTokens") },
  ];
  const removeAction = (k: WorkspaceTool) => (isRealMember || isLead ? <RemoveToolButton slug={slug} toolKey={k} label={toolInfo[k].label} /> : undefined);
  const money = (amount: number, currency: string) =>
    new Intl.NumberFormat(locale === "sv" ? "sv-SE" : "en-GB", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);
  const raised = campaign?.pledges.reduce((sum, p) => sum + p.amount, 0) ?? 0;
  const spent = campaign?.expenses.reduce((sum, e) => sum + e.amount, 0) ?? 0;
  const raisedPct = campaign && campaign.goal > 0 ? Math.min(100, Math.round((raised / campaign.goal) * 100)) : 0;
  const tokensOut = Math.round(tokenSum?._sum.tokens ?? 0);

  return (
    <>
      <ProjectTopNav
        slug={slug}
        title={project.title}
        logoUrl={project.logoUrl}
        isOwner={isLead}
        isCommercial={isCommercialLegalType(project.legalType)}
        phase={project.phase}
        completedChecklistKeys={ticked.map((c) => c.itemKey)}
        centerTitle
      />
      <div className="-mt-8" style={{ marginLeft: "calc(50% - 50vw)", width: "100vw" }}>
        <ProjectMenuRow slug={slug} projectId={project.id} />
        <div className="mx-auto w-full max-w-[1012px] px-4 pb-12 pt-4 sm:max-w-[1044px] sm:px-8">
          {/* Above the tiles: who's in, and where the project is */}
          <div className="flex items-center justify-between gap-3">
            <Link href={`${base}/members`} className="flex items-center gap-2">
              <span className="flex -space-x-1.5">
                {team.slice(0, 6).map((m) => (
                  <span key={m.user.id} className="rounded-full border-2 border-white"><Face name={m.user.name} image={m.user.image} size={28} /></span>
                ))}
              </span>
              <span className="text-sm" style={{ color: SUBTLE }}>{t("teamLine", { members: team.length, followers })}</span>
            </Link>
            {isLead && (
              <Link href={`${base}/invite`} className="rounded-lg border bg-white px-3 py-1 text-sm font-semibold text-dark-slate" style={{ borderColor: LINE }}>{t("invite")}</Link>
            )}
          </div>
          {isRealMember && userId && <CoachOpenByDefault />}
          {isRealMember && userId && (
            <div className="mt-5">
              <WorkspaceHeadsUp
                project={{ id: project.id, slug, phase: project.phase, abandonedAt: project.abandonedAt, publishedAt: project.publishedAt, joinRequestCount: project._count.joinRequests }}
                userId={userId}
                userName={session?.user?.name ?? null}
                isLead={isLead}
              />
            </div>
          )}
          <div className="mt-5 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
            <PhaseMenuBar
              slug={slug}
              phase={project.phase}
              completedKeys={ticked.map((c) => c.itemKey)}
              autoDoneKeys={autoDoneKeys}
              cardCounts={cardCounts}
              canEdit={false}
              showOverviews
              variant="header"
            />
          </div>

          <div className="mt-7 grid gap-x-5 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
            <WorkspaceTimeline title={t("timeline")} href={`${base}/tidslinje`} toNowLabel={t("toNow")} nowLabel={t("now")} entries={entries} canAskCoach={isRealMember} />

            {/* Todo: for the team, your own list (#421), your subtasks and your cards; for visitors, the free cards */}
            {myTodos ? (
              <div>
                <div className="mb-1.5">
                  <Link href={`${base}/tasks`} className="text-[15px] font-bold hover:underline" style={{ color: ACCENT }}>{t("todo")}</Link>
                </div>
                <div className="flex h-[320px] w-full flex-col overflow-hidden rounded-xl border bg-white p-4 text-dark-slate" style={{ borderColor: LINE }}>
                  <PersonalTodoList
                    // Remount when the server's list changes (e.g. the coach added a thing).
                    key={myTodos.todos.map((x) => `${x.id}:${x.done ? 1 : 0}`).join(",")}
                    slug={slug}
                    initial={myTodos.todos}
                    subtasks={myTodos.subtasks}
                    cardsEmpty={t("todoMineEmpty")}
                    cards={todoCards.map((c) => ({
                      id: c.id,
                      title: c.title,
                      href: `${base}/tasks?card=${c.id}`,
                      note: c.dueDate ? dateFmt(c.dueDate) : c.column === "TODO" ? "" : t(c.column === "DOING" ? "colIN_PROGRESS" : (`col${c.column}` as "colTODO")),
                      review: c.column === "REVIEW",
                    }))}
                  />
                </div>
              </div>
            ) : (
            <Tile title={isRealMember ? t("todo") : t("todoFree")} href={`${base}/tasks`}>
              {todoCards.length === 0 ? (
                <Empty text={isRealMember ? t("todoMineEmpty") : t("todoFreeEmpty")} />
              ) : (
                <ul className="m-0 list-none space-y-2 p-0 text-[13px]">
                  {todoCards.map((c) => (
                    <li key={c.id} className="flex items-start gap-2 leading-snug">
                      <span className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded border" style={{ borderColor: "#B9B5AC" }} />
                      <span className="min-w-0 flex-1">{c.title}</span>
                      <span className="shrink-0 text-[11px]" style={{ color: c.column === "REVIEW" ? ACCENT : SUBTLE }}>
                        {c.dueDate ? dateFmt(c.dueDate) : c.column === "TODO" ? "" : t(c.column === "DOING" ? "colIN_PROGRESS" : (`col${c.column}` as "colTODO"))}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Tile>
            )}

            {/* Forum: the project's channels, newest post on top */}
            <Tile title={t("forum")} href={`/messages?project=${slug}`}>
              {rooms.length === 0 ? (
                <Empty text={t("forumEmpty")} />
              ) : (
                <>
                  {rooms[0].messages[0] && (
                    <div className="mb-3 border-b pb-3" style={{ borderColor: SOFT }}>
                      <div className="flex items-center gap-2">
                        <Face name={rooms[0].messages[0].author.name} image={rooms[0].messages[0].author.image} size={28} />
                        <span className="text-xs" style={{ color: SUBTLE }}>
                          <strong style={{ color: INK }}>{rooms[0].messages[0].author.name}</strong> · #{rooms[0].name} · {dateFmt(rooms[0].messages[0].createdAt)}
                        </span>
                      </div>
                      <p className="m-0 mt-1.5 line-clamp-3 text-[13px] leading-snug" style={{ color: MUTED }}>{plain(rooms[0].messages[0].body)}</p>
                    </div>
                  )}
                  <ul className="m-0 list-none space-y-2.5 p-0">
                    {rooms.map((r) => (
                      <li key={r.id} className="flex items-center gap-2 text-[13px]">
                        <span className="font-bold" style={{ color: SUBTLE }}>#</span>
                        <span className="min-w-0 flex-1 truncate font-semibold">{r.name}</span>
                        <span className="shrink-0 text-[11px]" style={{ color: SUBTLE }}>{t("posts", { count: r._count.messages })}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </Tile>

            {/* Chatt: the latest messages, oldest first like a conversation */}
            <Tile title={t("chat")} href={`/messages?project=${slug}`}>
              {messages.length === 0 ? (
                <Empty text={t("chatEmpty")} />
              ) : (
                <ul className="m-0 list-none space-y-2.5 p-0">
                  {[...messages].reverse().map((m) => (
                    <li key={m.id} className="flex items-start gap-2">
                      <Face name={m.author.name} image={m.author.image} />
                      <div className="min-w-0">
                        <p className="m-0 text-[11px]" style={{ color: SUBTLE }}>
                          <strong style={{ color: INK }}>{firstName(m.author.name)}</strong> {dateFmt(m.createdAt)}
                        </p>
                        <p className="m-0 line-clamp-2 rounded-lg px-2.5 py-1 text-[13px] leading-snug" style={{ background: "#F6F4EF" }}>{plain(m.body)}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Tile>

            {/* Kalender: the month with the event days marked, then what's next */}
            <Tile title={t("calendar")} href={`${base}/calendar`}>
              <p className="m-0 text-center text-sm font-bold first-letter:uppercase">
                {now.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { month: "long", year: "numeric" })}
              </p>
              <div className="mt-2 grid grid-cols-7 gap-y-1 text-center text-[11px]">
                {weekdays.map((d, i) => <span key={i} style={{ color: SUBTLE }}>{d}</span>)}
                {Array.from({ length: cells }, (_, i) => {
                  const day = i - lead + 1;
                  const inMonth = day >= 1 && day <= daysInMonth;
                  const isToday = inMonth && day === now.getDate();
                  return (
                    <span key={i} className="relative mx-auto flex h-6 w-6 items-center justify-center rounded-full" style={{ color: isToday ? "white" : inMonth ? INK : "transparent", background: isToday ? INK : "transparent" }}>
                      {inMonth ? day : ""}
                      {inMonth && eventDays.has(day) && <span className="absolute -bottom-0.5 h-1 w-1 rounded-full" style={{ background: ACCENT }} />}
                    </span>
                  );
                })}
              </div>
              <ul className="m-0 mt-2 list-none space-y-1.5 border-t p-0 pt-2 text-[13px]" style={{ borderColor: SOFT }}>
                {upcoming.length === 0 && <li style={{ color: SUBTLE }}>{t("calendarEmpty")}</li>}
                {upcoming.map((e) => (
                  <li key={e.id} className="flex gap-2"><span className="w-14 shrink-0 font-bold" style={{ color: ACCENT }}>{dateFmt(e.at)}</span><span className="truncate">{e.title}</span></li>
                ))}
              </ul>
            </Tile>

            {/* Kanban: its columns in colour, with the number of cards */}
            <Tile title={t("kanban")} href={`${base}/tasks`}>
              <div className="grid w-full flex-1 grid-cols-4 gap-1.5">
                {kanban.map((k) => {
                  const n = count(k.key);
                  return (
                    <div key={k.key} className="flex min-w-0 flex-col rounded-lg p-1.5" style={{ background: k.bg, borderTop: `3px solid ${k.c}` }}>
                      <p className="m-0 truncate text-[10px] font-bold uppercase" style={{ color: MUTED }}>{k.label}</p>
                      <p className="m-0 text-lg font-bold leading-tight">{n}</p>
                      <div className="mt-1 space-y-1">
                        {Array.from({ length: Math.min(n, 6) }, (_, i) => <span key={i} className="block h-5 rounded bg-white" style={{ boxShadow: "0 1px 1px rgba(0,0,0,.06)" }} />)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Tile>

            {/* Dokument och filer: the wiki and the files, newest first */}
            <Tile title={t("docs")} href={`${base}/wiki`}>
              {docs.length === 0 ? (
                <Empty text={t("docsEmpty")} />
              ) : (
                <ul className="m-0 list-none space-y-2.5 p-0 text-[13px]">
                  {docs.map((d) => (
                    <li key={d.id} className="flex items-center gap-2.5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[9px] font-bold text-white" style={{ background: d.bg }}>{d.tag}</span>
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{d.title}</span>
                        <span className="block text-[11px]" style={{ color: SUBTLE }}>{d.meta}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Tile>

            {/* GitHub: a read-only mirror of the mapped project board */}
            {project.githubBoard && (
              <Tile title="GitHub" href={`${base}/tasks`}>
                <p className="m-0 break-all font-mono text-xs" style={{ color: GREEN }}>
                  {project.githubBoard.projectTitle ?? `${project.githubBoard.ownerLogin}/${project.githubBoard.projectNumber}`}
                </p>
                <dl className="m-0 mt-4 grid grid-cols-2 gap-3">
                  <div><dt className="text-xs" style={{ color: SUBTLE }}>{tDetail("openIssuesLabel")}</dt><dd className="m-0 text-2xl font-bold">{githubOpen.find((g) => g.githubType === "issue")?._count._all ?? 0}</dd></div>
                  <div><dt className="text-xs" style={{ color: SUBTLE }}>{tDetail("openPrsLabel")}</dt><dd className="m-0 text-2xl font-bold">{githubOpen.find((g) => g.githubType === "pull_request")?._count._all ?? 0}</dd></div>
                </dl>
                {project.githubBoard.lastSyncError && <p className="m-0 mt-3 text-xs text-watermelon">{tDetail("syncFailedLabel", { error: project.githubBoard.lastSyncError })}</p>}
              </Tile>
            )}

            {/* Ekonomi (#390, added by the team): the campaign, what's spent, tokens handed out */}
            {hasTool("ekonomi") && (
              <Tile title={toolInfo.ekonomi.label} href={toolInfo.ekonomi.href} action={removeAction("ekonomi")}>
                {campaign ? (
                  <div>
                    <p className="m-0 truncate text-xs" style={{ color: SUBTLE }}>{campaign.title}</p>
                    <p className="m-0 mt-1 text-2xl font-bold">{money(raised, campaign.currency)}</p>
                    <p className="m-0 text-xs" style={{ color: SUBTLE }}>{t("raisedOfGoal", { goal: money(campaign.goal, campaign.currency), pct: raisedPct })}</p>
                    <div className="mt-2 h-2 overflow-hidden rounded-full" style={{ background: SOFT }}>
                      <div className="h-full rounded-full" style={{ width: `${raisedPct}%`, background: GREEN }} />
                    </div>
                    <p className="m-0 mt-4 text-xs" style={{ color: SUBTLE }}>{t("spent")}</p>
                    <p className="m-0 text-lg font-bold">{money(spent, campaign.currency)}</p>
                  </div>
                ) : (
                  <Empty text={t("fundingEmpty")} />
                )}
                <div className="mt-4 border-t pt-3" style={{ borderColor: SOFT }}>
                  <p className="m-0 text-xs" style={{ color: SUBTLE }}>{t("tokensOut")}</p>
                  <p className="m-0 text-lg font-bold">{tokensOut}</p>
                </div>
              </Tile>
            )}

            {/* Senaste händelser (#390, added by the team): the same items as /activity */}
            {hasTool("handelser") && (
              <Tile title={toolInfo.handelser.label} href={toolInfo.handelser.href} action={removeAction("handelser")}>
                {events.length === 0 ? (
                  <Empty text={t("activityEmpty")} />
                ) : (
                  <ul className="m-0 list-none space-y-2.5 p-0 text-[13px]">
                    {events.slice(0, 6).map((e) => (
                      <li key={e.id} className="flex items-start gap-2 leading-snug">
                        <Face name={e.avatarName} image={e.avatarImage} />
                        <span className="min-w-0 flex-1">
                          <strong>{firstName(e.avatarName)}</strong> {e.action}
                          <span className="block text-[11px]" style={{ color: SUBTLE }}>{dateFmt(e.date)}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Tile>
            )}

            {/* More tools: the team adds a tile from here (#390); everyone gets the links */}
            <div>
              <p className="mb-1.5 text-[15px] font-bold" style={{ color: ACCENT }}>{t("addTool")}</p>
              <div className="flex h-[320px] flex-col justify-center gap-1 overflow-y-auto rounded-xl border-2 border-dashed p-4" style={{ borderColor: "#DDD9D0" }}>
                {(isRealMember || isLead) && <AddToolMenu slug={slug} tools={notShown.map((k) => ({ key: k, label: toolInfo[k].label }))} />}
                {moreTools.map((m) => (
                  <Link key={m.href} href={m.href} className="rounded-lg px-3 py-2 text-[15px] font-semibold text-dark-slate hover:bg-white">
                    {m.label} <span style={{ color: SUBTLE }}>→</span>
                  </Link>
                ))}
              </div>
            </div>
          </div>

          {/* The feed and its post box, where the team talks (moved from the project page) */}
          <div className="mt-10 max-w-[680px]">
            <WorkspaceFeed projectId={project.id} slug={slug} userId={userId} />
          </div>
        </div>
      </div>
    </>
  );
}
