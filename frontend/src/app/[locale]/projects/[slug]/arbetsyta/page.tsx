export const dynamic = "force-dynamic";

import ReturnFocusLink from "@/components/ReturnFocusLink";
import type { Metadata } from "next";
import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { listTopics } from "@/lib/forum";
import { topicLines } from "@/lib/forumRules";
import { prisma } from "@/lib/prisma";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { getProjectRole, isLeadRole, isSiteAdmin } from "@/lib/authz";
import { isCommercialLegalType } from "@/lib/legalType";
import { getProjectTimeline, type TimelineCard } from "@/lib/projectTimeline";
import { PHASE_COLORS, PHASE_OVERVIEW_PATH } from "@/lib/projectPhase";
import { decisionKey, isoDay } from "@/lib/decisionDates";
import { isAiCallAllowed, resolveAiMode } from "@/lib/aiMode";
import ProjectTopNav from "../ProjectTopNav";
import ProjectMenuRow from "../ProjectMenuRow";
import WorkspaceFrame from "../WorkspaceFrame";
import ProjectFrame from "../ProjectFrame";
import VisitMark from "../VisitMark";
import { hasThreeColumns, isOnePlace } from "@/lib/featureFlags";
import { countProjectInbox } from "@/lib/projectInbox";
import { loadGuestLinkState } from "@/lib/projectGuests";
import { APP_URL } from "@/lib/metadata";
import GuestLinkBox from "../(workspace)/ide/GuestLinkBox";
import OpenForHelpBox from "../(workspace)/ide/OpenForHelpBox";
import { getTimelineEvents, lastVisitBefore } from "@/lib/timelineEvents";
import { countKinds, newsSince } from "@/lib/timelineRules";
import ProjectMap, { Faces } from "./ProjectMap";
import StartNowBox from "./StartNowBox";
import { loadStartNow } from "@/lib/startNow";
import { loadFirstHelp } from "@/lib/firstHelp";
import { agentUserIds } from "@/lib/aiAgents";
import { finishOnCard, handInSeen, onePayee, resultComment } from "@/lib/taskCardRules";
import { htmlToPreviewText } from "@/lib/renderBody";
import { getFounderWords } from "@/lib/founderWords";
import { hubsFor, tabHref, visibleTabs } from "@/lib/projectSimpleNav";
import { pageColor } from "@/lib/projectColor";
import WorkspacePath, { type PathCard, type PathData, type PathDecision } from "./WorkspacePath";
import { loadCoachCorner } from "@/app/coach-actions";
import WorkspaceHeadsUp from "./WorkspaceHeadsUp";
import WorkspaceFeed from "./WorkspaceFeed";
import { AddToolMenu, RemoveToolButton } from "./WorkspaceToolControls";
import { activeWorkspaceTools, WORKSPACE_TOOLS, type WorkspaceTool } from "@/lib/workspaceTools";
import { fetchActivityItems } from "@/lib/activityFeed";
import { getWorkspaceTodos } from "@/lib/personalTodos";
import { getMemberNextSteps } from "@/lib/memberNextSteps";
import PersonalTodoList from "./PersonalTodoList";
import { shareDescription } from "@/lib/shareCard";
import { runProjectAgents } from "@/lib/projectAgents";
import { settlePhaseBonuses } from "@/lib/phaseBonus";
import { AGENT_ROLES, type AgentRole } from "@/lib/aiAgents";
import AgentSuggestions, { type AgentSuggestionItem } from "./AgentSuggestions";
import DreamConfirm from "./DreamConfirm";
import StoryQuestion from "./StoryQuestion";
import { pollsFor, readerFor, workReader } from "@/lib/openWork";
import { getCanvasFieldLabels } from "@/lib/canvasFieldLabels";
import { loadRethinks, mayRethink, rethinkTexts } from "@/lib/rethinks";
import Latest from "@/components/resan/Latest";
import { DISPLAY } from "@/components/resan/styles";
import { storyQuestionFor } from "@/lib/projectStory";
import { shouldAskDreamConfirm } from "@/lib/dreamConfirm";
import { isFromGuide, isFounderConfirmed } from "@/lib/fieldProvenance";
import { mainRecommendation } from "@/lib/homeRecommendation";
import { endOfWeek, teamWeek } from "@/lib/teamWeek";
import { mayFinish } from "@/lib/ownApprovalRules";
import { approverIn } from "@/lib/ownApproval";

// Arbetsyta (#384, the path since #435): the journey as a path down the page
// (WorkspacePath — phases, steps, Impact moments, decision points, what to do
// and decide now), with the coach and pending decisions first in the right
// column and the tools' tiles under them. Nothing is rebuilt: every tile
// reads the same data as its tool and links to it, and a tick on the path
// goes through the board's own move. Everyone can read; only members act.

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
  // In the right column beside the path, so a little lower than the old wall of tiles.
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <Link href={href} className="text-[15px] font-bold hover:underline" style={{ color: ACCENT }}>{title}</Link>
        {action}
      </div>
      <Link href={href} className="relative flex h-[250px] w-full flex-col overflow-hidden rounded-xl border bg-white p-4 text-left text-dark-slate transition-shadow hover:shadow-[0_8px_24px_-12px_rgba(27,31,29,.3)]" style={{ borderColor: LINE }}>
        {children}
        <span className="pointer-events-none absolute inset-x-0 bottom-0 h-10" style={{ background: "linear-gradient(rgba(255,255,255,0), white)" }} aria-hidden="true" />
      </Link>
    </div>
  );
}

const Empty = ({ text }: { text: string }) => <p className="m-0 text-sm" style={{ color: SUBTLE }}>{text}</p>;

// What each phase added to the project's impact, for its Impact moment.
function impactByPhase(
  metrics: { phase: string | null; _count: { _all: number } }[],
  updates: { phase: string | null; value: number; impactMetric: { label: string; unit: string } }[],
): PathData["impact"] {
  const out: PathData["impact"] = {};
  for (const m of metrics) if (m.phase) out[m.phase] = { metrics: m._count._all, updates: 0, latest: null };
  for (const u of updates) {
    if (!u.phase) continue;
    const e = (out[u.phase] ??= { metrics: 0, updates: 0, latest: null });
    e.updates += 1;
    // Updates come newest first: the first one seen is the latest.
    e.latest ??= `${u.impactMetric.label}: ${u.value} ${u.impactMetric.unit}`.trim();
  }
  return out;
}

export default async function WorkspacePage({ params }: { params: Promise<{ slug: string; locale: string }> }) {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const [session, t, tDetail, tPhase, tStep, tIdea] = await Promise.all([
    auth(),
    getTranslations({ locale, namespace: "ProjectWorkspace" }),
    getTranslations({ locale, namespace: "ProjectDetailPage" }),
    getTranslations({ locale, namespace: "ProjectPhase" }),
    getTranslations({ locale, namespace: "ProjectPhaseChecklist" }),
    getTranslations({ locale, namespace: "IdeaOverview" }),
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
      sdgGoals: true,
      storyColor: true,
      abandonedAt: true,
      publishedAt: true,
      removedAt: true,
      openForHelpAt: true,
      workspaceTools: true,
      summary: true,
      description: true,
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

  // Bakgrundsagenterna (steg 14b): a member's visit lets them look the
  // project over after the response, each job at most once a day.
  if (isRealMember && !project.abandonedAt) after(() => runProjectAgents(project.id));

  // "Din dröm börjar här" (#766): a founder alone confirms Syfte.
  const teamSize = project.members.filter((m) => m.role !== "FOLLOWER").length;
  // Only the founder themself: a site admin visiting (isLead) never confirms someone else's dream.
  const askDream = isRealMember && isLeadRole(role) && teamSize <= 1 && (project.phase === "IDEA" || project.phase === "SPRINT")
    ? await prisma.leanCanvas.findUnique({ where: { projectSlug: slug }, select: { purpose: true } }).then(async (c) => {
        const prov = c?.purpose ? await prisma.fieldProvenance.findUnique({ where: { projectId_entity_field: { projectId: project.id, entity: "leanCanvas", field: "purpose" } }, select: { status: true, sources: true } }) : null;
        return shouldAskDreamConfirm({ phase: project.phase, purpose: c?.purpose, status: prov?.status, confirmed: isFounderConfirmed(prov?.sources), teamSize, canEdit: true })
          ? { text: c!.purpose!, fromGuide: isFromGuide(prov?.sources) }
          : null;
      })
    : null;
  // Hjälpen att berätta (#968): one question when something has happened,
  // never on top of the dream's own question. A released project isn't asked.
  const storyQuestion = isRealMember && userId && !askDream && !project.abandonedAt && !project.removedAt
    ? await storyQuestionFor(project.id, userId, isLead)
    : null;
  // A phase bonus whose week is over is paid when a member drops by (#535).
  if (isRealMember) after(() => settlePhaseBonuses(project.id));

  const tools = activeWorkspaceTools(project.workspaceTools);
  const hasTool = (k: WorkspaceTool) => tools.includes(k);

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const reader = await workReader(project.id, userId);
  const [timeline, ticked, openPolls, coach, todoCards, forum, monthEvents, upcomingEvents, upcomingMilestones, columns, wikiPages, githubOpen, files] = await Promise.all([
    getProjectTimeline(project, userId),
    prisma.initiativeChecklistItem.findMany({ where: { projectId: project.id, completedAt: { not: null } }, select: { itemKey: true } }),
    prisma.poll.findMany({ where: { projectSlug: slug, status: "open", ...pollsFor(reader) }, orderBy: { createdAt: "desc" }, take: 4, select: { id: true, title: true } }),
    // The coach's one sentence for the box at the top: rules over your own data, no model call.
    isRealMember ? loadCoachCorner(locale) : Promise.resolve(null),
    // Todo: my open cards; a visitor (or a member with none) sees the free ones
    prisma.kanbanCard.findMany({
      where: isRealMember
        ? { projectSlug: slug, assigneeId: userId, column: { in: ["TODO", "DOING", "REVIEW"] } }
        : { projectSlug: slug, assigneeId: null, column: "TODO" },
      orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
      take: 8,
      select: { id: true, title: true, column: true, dueDate: true },
    }),
    prisma.room.findMany({ where: { type: "PROJECT_CHANNEL", projectId: project.id }, select: { id: true } }).then((r) => listTopics(r.map((x) => x.id), 5)),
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
  const [campaign, tokenSum, events, myTodos, nextSteps, decisionDates, impactMetrics, impactUpdates, coachDeeds, agentSuggestions] = await Promise.all([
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
    // What waits for a member (#275), shown in the coach box. The next step, cards
    // to approve and your own cards are on the path already.
    isRealMember && userId && !project.abandonedAt
      ? getMemberNextSteps({ project: { id: project.id, slug, phase: project.phase, joinRequestCount: project._count.joinRequests }, userId, isLead })
      : Promise.resolve([]),
    // Tidsplanen (#435 del 2): dates for the decisions still to take.
    prisma.decisionDate.findMany({ where: { projectId: project.id }, select: { key: true, dueOn: true, approvedAt: true } }),
    // Impact per fas: what each phase added (metrics and reported figures).
    prisma.impactMetric.groupBy({ by: ["phase"], where: { projectSlug: slug, phase: { not: null } }, _count: { _all: true } }),
    prisma.impactUpdate.findMany({
      where: { impactMetric: { projectSlug: slug }, phase: { not: null } },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: { phase: true, value: true, impactMetric: { select: { label: true, unit: true } } },
    }),
    // Coachen har gjort (#435 del 3): what the coach did here when someone pressed an offer.
    isRealMember
      ? prisma.coachDeed.findMany({
          where: { projectId: project.id },
          orderBy: { createdAt: "desc" },
          take: 12,
          select: { id: true, kind: true, subject: true, userId: true, undoneAt: true, createdAt: true, user: { select: { name: true } }, wikiPage: { select: { slug: true } } },
        })
      : Promise.resolve([]),
    // Förslag från agenterna (steg 14b): only the team sees them.
    isRealMember
      ? prisma.agentSuggestion.findMany({
          where: { projectId: project.id, status: "OPEN" },
          orderBy: { createdAt: "asc" },
          take: 8,
          select: { id: true, kind: true, role: true, title: true, body: true, cardId: true, stepKey: true },
        })
      : Promise.resolve([]),
  ]);

  const base = `/projects/${slug}`;
  const lang = locale === "en" ? "en" : "sv";
  const agentItems: AgentSuggestionItem[] = agentSuggestions.map((a) => ({
    id: a.id,
    kind: a.kind,
    role: a.role in AGENT_ROLES ? (a.role as AgentRole) : null,
    roleName: AGENT_ROLES[a.role as AgentRole]?.name[lang] ?? a.role,
    title: a.title,
    body: a.body,
    cardId: a.cardId,
    stepLabel: a.stepKey ? (tStep.has(a.stepKey) ? tStep(a.stepKey) : a.stepKey) : null,
  }));
  const dateFmt = (d: Date | string) => new Date(d).toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "short" });

  // ── The path: the timeline's phases, steps and cards, and what waits to be decided ──
  const stepName = (key: string) => (tStep.has(key) ? tStep(key) : key);
  const person = (p: { id: string; name: string | null; image: string | null } | null) => (p ? { id: p.id, name: p.name, image: p.image } : null);
  // What the person wrote when they handed it in, for the lead who approves it (#1000).
  const approver = userId ? await approverIn(project.id, userId) : null;
  const handedIn = isLeadRole(role)
    ? await prisma.kanbanCard.findMany({
        where: { projectSlug: slug, column: "REVIEW" },
        select: { id: true, description: true, assigneeId: true, createdById: true, forManyFromId: true, openToPublic: true, column: true, handedInAt: true, handInCommentId: true, subtasks: { select: { id: true, completedById: true } }, comments: { where: { hiddenAt: null }, select: { id: true, body: true, author: { select: { id: true, name: true, image: true } } } } },
      })
    : [];
  // Who of them is in the team already: the others join by it.
  const doers = handedIn.flatMap((c) => (c.openToPublic && c.assigneeId ? [c.assigneeId] : []));
  const inTeam = doers.length ? new Set((await prisma.projectMember.findMany({ where: { projectId: project.id, userId: { in: doers }, NOT: { role: "FOLLOWER" } }, select: { userId: true } })).map((m) => m.userId)) : new Set<string>();
  // One's own work is for someone else to approve, unless one may (#1113).
  const waitingCards = new Map(handedIn.filter((c) => mayFinish(c, approver)).map((c) => [c.id, c]));
  const notForMe = new Set(handedIn.filter((c) => !waitingCards.has(c.id)).map((c) => c.id));
  const reviewOf = (c: TimelineCard): PathCard["review"] => {
    const w = waitingCards.get(c.id);
    if (!w) return undefined;
    const words = resultComment(w, w.comments);
    const paid = { ...w, tokens: c.worth, steps: w.subtasks };
    // Shown as whoever wrote it. Someone else gets the pay by now: that is sorted out on the card.
    const own = !words || words.author.id === w.assigneeId;
    return { by: person(words?.author ?? c.assignee), text: words ? htmlToPreviewText(words.body) : null, what: w.description, pays: own ? (onePayee(paid)?.tokens ?? null) : null, seen: handInSeen({ ...paid, handInCommentId: words?.id ?? null }), joins: own && w.openToPublic && !!w.assigneeId && !inTeam.has(w.assigneeId) };
  };
  // What I am to do, read again when I hand it in.
  const myText = isRealMember && userId
    ? new Map((await prisma.kanbanCard.findMany({ where: { projectSlug: slug, assigneeId: userId, column: { notIn: ["REVIEW", "DONE"] }, description: { not: null } }, select: { id: true, description: true } })).map((c) => [c.id, c.description]))
    : new Map<string, string | null>();
  // My cards that are finished on the card itself, where the steps show.
  const mineWithSteps = isRealMember && userId
    ? await prisma.kanbanCard.findMany({ where: { projectSlug: slug, assigneeId: userId, column: { notIn: ["REVIEW", "DONE"] }, subtasks: { some: {} } }, select: { id: true, assigneeId: true, createdById: true, forManyFromId: true, subtasks: { select: { done: true, completedById: true } } } })
    : [];
  const onCard = new Set(mineWithSteps.filter((c) => finishOnCard(c.subtasks, userId!, mayFinish(c, approver))).map((c) => c.id));
  const aloneWithSteps = new Map(mineWithSteps.map((c) => [c.id, mayFinish(c, approver)]));
  const toPathCard = (c: TimelineCard): PathCard => ({ id: c.id, title: c.title, column: c.column, done: c.done, worth: c.worth, assignee: person(c.assignee), earned: c.earned, review: reviewOf(c), what: myText.get(c.id), onCard: onCard.has(c.id), alone: aloneWithSteps.get(c.id) ?? !!approver?.mayOwn, extra: c.extra, open: c.open });
  const phases: PathData["phases"] = timeline.phases.map((p) => ({
    key: p.phase,
    label: tPhase(p.phase),
    color: PHASE_COLORS[p.phase],
    state: p.status === "coming" ? "next" : p.status,
    guide: PHASE_OVERVIEW_PATH[p.phase],
    steps: p.steps.map((s) => ({ key: s.key, label: stepName(s.key), done: s.done || p.status === "done", here: s.here, cards: s.cards.map(toPathCard), decision: s.decisions.at(-1)?.title ?? null })),
  }));
  const currentPhase = timeline.phases.find((p) => p.status === "current");
  const hereStep = currentPhase?.steps.find((s) => s.here);
  const allCards = [
    ...timeline.phases.flatMap((p) => [...p.steps.flatMap((s) => s.cards.map((c) => ({ c, step: stepName(s.key), key: s.key }))), ...p.loose.map((c) => ({ c, step: null as string | null, key: null as string | null }))]),
    ...timeline.untagged.map((c) => ({ c, step: null as string | null, key: null as string | null })),
  ];
  const mineElsewhere = userId
    ? allCards.filter(({ c, key }) => c.assignee?.id === userId && !c.done && key !== hereStep?.key).slice(0, 5).map(({ c, step }) => ({ ...toPathCard(c), step }))
    : [];
  const nextPhase = currentPhase ? timeline.phases[timeline.phases.indexOf(currentPhase) + 1] : undefined;
  const decisions: PathDecision[] = [
    ...openPolls.map((p) => ({ id: `poll-${p.id}`, key: decisionKey.poll(p.id), kind: "poll" as const, title: p.title, why: t("pathPollWhy"), href: `${base}/polls/${p.id}` })),
    // Decisions with questions or objections still waiting for an answer.
    ...timeline.phases.flatMap((p) => [...p.steps.flatMap((s) => s.decisions), ...p.looseDecisions])
      .filter((d) => d.open > 0)
      .map((d) => ({ id: `dec-${d.id}`, key: decisionKey.decision(d.id), kind: "decision" as const, title: d.title, why: t("pathDecisionWhy", { count: d.open }), href: `${base}/tidslinje?beslut=${d.id}` })),
    // For a lead: cards waiting in Review for approval.
    ...(isLead
      ? allCards.filter(({ c }) => c.column === "REVIEW" && !notForMe.has(c.id)).slice(0, 4).map(({ c }) => ({ id: `rev-${c.id}`, kind: "review" as const, cardId: c.id, title: t("pathReviewTitle", { title: c.title }), why: t("pathReviewWhy", { name: firstName(c.assignee?.name) }), href: `${base}/tasks?card=${c.id}` }))
      : []),
    // Every step done: the decision point itself is waiting.
    ...(currentPhase && !hereStep && nextPhase && currentPhase.gates.length === 0
      ? [{ id: "gate", key: decisionKey.gate(currentPhase.phase), kind: "gate" as const, title: t("pathGateTitle", { phase: tPhase(nextPhase.phase) }), why: t("pathGateWhy"), href: `${base}/${PHASE_OVERVIEW_PATH[currentPhase.phase]}` }]
      : []),
  ];
  // The coach's writing offers need the coach and AI allowed for this project (and the step you're on).
  const canWrite = !!coach?.available && !project.abandonedAt && isAiCallAllowed(
    (await resolveAiMode({ projectId: project.id, feature: "coach-offers", stepKey: hereStep?.key })).mode,
    "assist",
  );
  // Hem's one main recommendation (#768): a member's own, never a visitor's.
  const waiting = nextSteps.filter((i) => i.key === "offers" || i.key === "join");
  const dueCard = isRealMember && userId
    ? await prisma.kanbanCard.findFirst({
        where: { projectSlug: slug, assigneeId: userId, column: { not: "DONE" }, dueDate: { lte: new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000) } },
        orderBy: { dueDate: "asc" },
        select: { id: true, title: true, dueDate: true },
      })
    : null;
  let main = isRealMember
    ? mainRecommendation({
        waiting,
        decisions,
        dueCard: dueCard?.dueDate ? { id: dueCard.id, title: dueCard.title, href: `${base}/tasks?card=${dueCard.id}`, due: dateFmt(dueCard.dueDate), overdue: dueCard.dueDate.getTime() < now.getTime() } : null,
        step: currentPhase && hereStep ? { key: hereStep.key, label: stepName(hereStep.key), href: `${base}/${PHASE_OVERVIEW_PATH[currentPhase.phase]}?step=${hereStep.key}` } : null,
      })
    : null;
  // A new member meets a task to start with, or the one they took, before the phase's own step (#1000).
  const firstHelp = isRealMember && userId && !isLead && !project.abandonedAt && main?.source.kind === "step" ? await loadFirstHelp(slug, userId) : null;
  if (main && firstHelp && (firstHelp.state === "offer" || firstHelp.state === "mine")) {
    main = { source: { kind: "card", id: firstHelp.card.id }, title: firstHelp.card.title, href: `${base}/tasks?card=${firstHelp.card.id}&fran=karta`, reason: firstHelp.state === "mine" ? "yours" : "firstTask" };
  }
  // Teamets arbete denna vecka: open cards dated this week, and late ones (members only).
  const week = isRealMember
    ? teamWeek(
        (await prisma.kanbanCard.findMany({
          where: { projectSlug: slug, column: { not: "DONE" }, dueDate: { lt: endOfWeek(now) } },
          select: { id: true, title: true, dueDate: true, assignee: { select: { name: true } } },
          orderBy: { dueDate: "asc" },
          take: 50,
        })).flatMap((c) => (c.dueDate ? [{ id: c.id, title: c.title, dueDate: c.dueDate, assigneeName: c.assignee?.name ?? null }] : [])),
        now,
        // Shown once: the card Hem recommends stays in the count, not in the rows.
        { exclude: main?.source.kind === "card" ? main.source.id : undefined },
      )
    : null;
  const pathData: PathData = {
    main,
    base,
    me: userId ? { id: userId, name: session?.user?.name ?? null, image: session?.user?.image ?? null } : null,
    canAct: isRealMember,
    isLead,
    solo: project.members.filter((m) => m.role !== "FOLLOWER").length <= 1,
    phases,
    decisions,
    mineElsewhere,
    coach,
    // Shown once: the main recommendation isn't repeated in the list.
    waiting: waiting.filter((w) => !(main?.source.kind === "waiting" && main.source.key === w.key)),
    intro: { title: project.title, text: shareDescription({ summary: project.summary, description: project.description }) },
    today: isoDay(now),
    dates: Object.fromEntries(decisionDates.map((d) => [d.key, { day: d.dueOn.toISOString().slice(0, 10), approved: !!d.approvedAt }])),
    impact: impactByPhase(impactMetrics, impactUpdates),
    offers: {
      canWrite,
      // An offer that's been done (and not undone) isn't offered again.
      done: coachDeeds.filter((d) => !d.undoneAt).map((d) => `${d.kind}:${d.kind === "SCHEDULE" ? "" : d.subject}`),
      deeds: coachDeeds.filter((d) => !d.undoneAt).slice(0, 5).map((d) => ({
        id: d.id,
        kind: d.kind,
        subject: d.subject,
        by: d.userId === userId ? null : (d.user.name ?? ""),
        canUndo: d.userId === userId || isLead,
        href: d.wikiPage ? `${base}/wiki/${d.wikiPage.slug}` : null,
      })),
    },
  };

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
    { href: `${base}/tokens`, label: t("toolTokens") },
  ];
  const removeAction = (k: WorkspaceTool) => (isRealMember || isLead ? <RemoveToolButton slug={slug} toolKey={k} label={toolInfo[k].label} /> : undefined);
  const money = (amount: number, currency: string) =>
    new Intl.NumberFormat(locale === "sv" ? "sv-SE" : "en-GB", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);
  const raised = campaign?.pledges.reduce((sum, p) => sum + p.amount, 0) ?? 0;
  const spent = campaign?.expenses.reduce((sum, e) => sum + e.amount, 0) ?? 0;
  const raisedPct = campaign && campaign.goal > 0 ? Math.min(100, Math.round((raised / campaign.goal) * 100)) : 0;
  const tokensOut = Math.round(tokenSum?._sum.tokens ?? 0);

  // #840: Hem in the three-column workspace (flag), its old look for everyone else.
  // Kartan (#988): the middle of Hem in the three-column workspace.
  const [threeColumns, onePlace] = await Promise.all([hasThreeColumns(userId), isOnePlace(userId)]);
  const inboxCount = threeColumns && isLead && userId ? await countProjectInbox({ id: project.id, slug }, userId) : 0;
  // Dela och få hjälp (#617, #619): from the Dröm steps to Hem in the
  // three-column workspace, for those who may change the project. Offered in
  // the Dröm phase, and after it for as long as something is still open: a
  // guest keeps access through an open link whatever the phase, so a lead
  // must always be able to see the guests and close it (Codex, 1e30ee99).
  const inDream = project.phase === "IDEA" || project.phase === "SPRINT";
  const guestState = threeColumns && isLead ? await loadGuestLinkState(project.id) : null;
  const showHelpBox = (inDream && !!project.publishedAt && !project.removedAt) || !!project.openForHelpAt;
  const showGuestBox = inDream || !!guestState?.link;
  const shareTools = threeColumns && isLead && guestState && (showHelpBox || showGuestBox) ? (
    <section aria-labelledby="share-and-help-heading" className="flex flex-col gap-3">
      <h3 id="share-and-help-heading" tabIndex={-1} className="m-0 outline-none text-[15px] font-bold" style={{ color: ACCENT }}>{t("shareAndHelp")}</h3>
      {showHelpBox && <OpenForHelpBox slug={slug} open={!!project.openForHelpAt} />}
      {showGuestBox && (
        <GuestLinkBox
          slug={slug}
          state={{
            url: guestState.link ? `${APP_URL.replace(/\/$/, "")}/${locale}/gast/${guestState.link.token}` : null,
            guests: guestState.guests.map((g) => g.name ?? tIdea("guestUnnamed")),
          }}
        />
      )}
    </section>
  ) : null;

  // Private start (#1000): after what people wait for, before the phase's own steps.
  // Work the platform's agents handed in can wait; a person's can't.
  const mainReview = main?.source.kind === "decision" ? decisions.find((d) => d.kind === "review" && main?.source.kind === "decision" && d.id === main.source.id) : undefined;
  const reviewCard = mainReview ? allCards.find(({ c }) => c.id === mainReview.cardId)?.c : undefined;
  const byPerson = !!reviewCard?.assignee && reviewCard.assignee.id !== userId && !(await agentUserIds()).has(reviewCard.assignee.id);
  const urgent = !!main && ["waitingOnYou", "dueSoon", "overdue"].includes(main.reason) && (!mainReview || byPerson);
  const startNow = threeColumns && isRealMember && userId && !askDream && !urgent ? await loadStartNow(project, userId) : null;
  const dreamBox = askDream && <DreamConfirm slug={slug} purpose={askDream.text} fromGuide={askDream.fromGuide} />;
  // What else Hem has for the team: under the map, above the old path.
  const extras = (
    <>
          {isRealMember && userId && (
            <div className="mt-5">
              <WorkspaceHeadsUp project={{ id: project.id, slug, abandonedAt: project.abandonedAt, publishedAt: project.publishedAt }} userId={userId} isLead={isLead} />
            </div>
          )}
          {storyQuestion && (
            <div className="mt-5 max-w-[680px]">
              <StoryQuestion slug={slug} kind={storyQuestion} />
            </div>
          )}
          {agentItems.length > 0 && (
            <div className="mt-5 max-w-[680px]">
              <AgentSuggestions base={base} items={agentItems} />
            </div>
          )}
    </>
  );
  const color = pageColor(project);
  const tOne = await getTranslations({ locale, namespace: "OnePlace.journey" });
  // One line about what the others have done since last time (#996), until they have seen it on the timeline.
  let news: string | null = null;
  const visit = threeColumns && isRealMember && userId ? await lastVisitBefore(project.id, userId) : null;
  if (visit?.since && visit.unread && userId) {
    const [tWeeks, { events }] = await Promise.all([getTranslations({ locale, namespace: "TimelineWeeks" }), getTimelineEvents(project, locale, readerFor(true, null))]);
    const counts = countKinds(newsSince(events, visit.since.toISOString(), userId));
    if (counts.length) news = tWeeks("onHome", { list: new Intl.ListFormat(locale).format(counts.map(({ kind, n }) => tWeeks(`count.${kind}`, { n }))) });
  }
  let map: React.ReactNode = null;
  let mapAside: React.ReactNode = null;
  let teamNow: React.ReactNode = null;
  if (threeColumns) {
    const [labels, rethinks, mayWrite] = await Promise.all([getCanvasFieldLabels(locale), loadRethinks(project, userId, reader), project.removedAt || project.abandonedAt ? false : mayRethink(project.id, userId)]);
    const canRethink = mayWrite && Object.keys(await rethinkTexts(project.id, Object.keys(labels).filter((k) => k.startsWith("leanCanvas.")))).length > 0;
    const [tMap, tNav, words, made] = await Promise.all([
      getTranslations({ locale, namespace: "ProjectMap" }),
      getTranslations({ locale, namespace: "ProjectSideNav" }),
      getFounderWords(project.id, project.description),
      prisma.kanbanCard.findMany({ where: { projectSlug: slug, column: "DONE" }, orderBy: { updatedAt: "desc" }, take: 5, select: { id: true, title: true, assignee: { select: { id: true, name: true, image: true } } } }),
    ]);
    const open = allCards.filter(({ c }) => !c.done);
    // What each one is doing: what's in progress before what's only taken.
    const doing = (id: string) => ["DOING", "REVIEW", "TODO"].map((col) => open.find(({ c }) => c.assignee?.id === id && c.column === col)?.c).find(Boolean);
    const h3 = onePlace ? `${DISPLAY} text-[21px] leading-tight` : "m-0 text-[16px] font-bold text-[#1D2B26]";
    map = (
      <ProjectMap
        data={{
          base, slug, title: project.title,
          dream: shareDescription({ summary: project.summary, dream: words.dream, description: project.description }),
          main, review: isRealMember && reviewCard ? (({ review, ...c }) => (review ? { ...c, review } : null))(toPathCard(reviewCard)) : null, me: userId, canAct: isRealMember, isLead,
          phases: phases.map((p, i) => ({ ...p, loose: timeline.phases[i].loose.map(toPathCard) })),
          untagged: timeline.untagged.map(toPathCard),
          team: team.map((m) => m.user),
          canRethink,
          rethinks: rethinks.map((r) => ({
            id: r.id, phase: r.phase, mine: r.mine, believed: r.believed, learned: r.learned, how: r.how,
            changed: r.changes.map((c) => labels[c.field] ?? c.field),
            who: new Intl.ListFormat(locale).format([...new Map([r.insightBy, r.writtenBy].map((p) => [p.id, p.name ?? "?"])).values()]),
            day: r.at.toLocaleDateString(locale === "en" ? "en-GB" : "sv-SE", { day: "numeric", month: "long", timeZone: "Europe/Stockholm" }),
          })),
        }}
        now={dreamBox || (startNow && <StartNowBox slug={slug} projectId={project.id} now={startNow} />) || undefined}
        news={news}
        tail={
          <>
            {extras}
            {onePlace && <Latest slug={slug} events={(await getTimelineEvents(project, locale, reader)).events} />}
            {!onePlace && <nav aria-label={tMap("moreHere")} className="mt-6 flex flex-wrap gap-x-5 border-t border-[#E1E6E3] pt-2">
              {visibleTabs(hubsFor(true)[0], isCommercialLegalType(project.legalType), isLead).filter((tab) => tab.key !== "overview").map((tab) => (
                <Link key={tab.key} href={tabHref(tab, slug)} className="inline-flex min-h-11 items-center text-[15px] font-semibold text-[var(--c)] hover:underline">
                  {tNav(tab.labelKey as Parameters<typeof tNav>[0])}{tab.key === "inbox" && inboxCount > 0 ? ` (${inboxCount})` : ""}
                </Link>
              ))}
            </nav>}
          </>
        }
      />
    );
    teamNow = (
        <section style={{ "--c": color } as React.CSSProperties}>
          <div className="flex items-center justify-between gap-2">
            <h3 className={h3}>{tMap("teamNow")}</h3>
            {isLead && <Link href={`${base}/members#bjud-in`} className="inline-flex min-h-11 items-center text-[14px] font-bold text-[var(--c)] underline">{tMap("teamInvite")}</Link>}
          </div>
          <ul className="m-0 list-none divide-y divide-[#E6EAE7] p-0">
            {team.slice(0, 8).map((m) => {
              const c = doing(m.user.id);
              return (
                <li key={m.user.id} className="flex items-center gap-3 py-2.5">
                  <Faces who={[m.user]} size={36} />
                  <span className="min-w-0 flex-1">
                    <b className="block text-[15px] text-[#1D2B26]">{m.user.id === userId ? tMap("you") : m.user.name}</b>
                    {c ? <Link href={`${base}/tasks?card=${c.id}&fran=karta`} className="block truncate text-[14px] text-[#56605B] hover:underline">{c.title}</Link> : <span className="block text-[14px] text-[#56605B]">{tMap("teamFree")}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
          {team.length > 8 && <Link href={`${base}/members`} className="inline-flex min-h-11 items-center text-[14px] font-bold text-[var(--c)]">{tMap("teamAll")}</Link>}
        </section>
    );
    mapAside = made.length > 0 && (
          <section>
            <h3 className={h3}>{tMap("made")}</h3>
            <ul className="m-0 mt-1 list-none p-0">
              {made.map((c) => (
                <li key={c.id}>
                  <Link href={`${base}/tasks?card=${c.id}&fran=karta`} className="flex min-h-11 items-center gap-2.5 rounded-xl py-1.5 text-[15px] leading-snug text-[#1D2B26] hover:underline">
                    <span className="min-w-0 flex-1">{c.title}</span>
                    {c.assignee && <Faces who={[c.assignee]} />}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
    );
  }

  const content = (
    <div style={{ "--c": color, "--t": `color-mix(in oklab, ${color} 12%, white)` } as React.CSSProperties}>
          {!threeColumns && (
            <>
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
              <Link href={`${base}/members#bjud-in`} className="rounded-lg border bg-white px-3 py-1 text-sm font-semibold text-dark-slate" style={{ borderColor: LINE }}>{t("invite")}</Link>
            )}
          </div>
          {/* On a phone the project's rooms are only in the menu: the way to
              the tasks, visible without scrolling (Codex, afc00e78, deltagartestets uppgift 3). */}
          <ReturnFocusLink id="visa-uppgifter" href={`${base}/tasks`} className="mt-3 inline-flex text-sm font-semibold text-seagrass underline underline-offset-2 sm:hidden">{t("viewTasks")}</ReturnFocusLink>
          {dreamBox && <div className="mt-5 max-w-[680px]">{dreamBox}</div>}
          {extras}
            </>
          )}
          <div className={threeColumns ? "" : "mt-7"}>
            <WorkspacePath
              map={map}
              asideTop={teamNow}
              data={pathData}
              asideTitle={threeColumns ? (onePlace ? tOne("aside") : t("asideTitle")) : undefined}
              asideOpenLabel={onePlace ? undefined : t("asideOpen")}
              asideFocusOnHash={shareTools ? "share-and-help-heading" : undefined}
              below={onePlace ? null :
                // The feed and its post box, where the team talks (moved from the project page)
                <div className="mt-10 max-w-[680px]">
                  <WorkspaceFeed projectId={project.id} slug={slug} userId={userId} />
                </div>
              }
              // One place (#1073): the tools are the menu's rooms, so they need no tiles here.
              aside={onePlace ? <>{shareTools}{mapAside}</> :
                <>
            {/* Dela och få hjälp (#840): moved here from the Dröm steps in the three-column workspace. */}
            {threeColumns && shareTools}
            {mapAside}
            {/* Todo: for the team, your own list (#421), your subtasks and your cards; for visitors, the free cards */}
            {myTodos ? (
              <div>
                <div className="mb-1.5">
                  <Link href={`${base}/tasks`} className="text-[15px] font-bold hover:underline" style={{ color: ACCENT }}>{t("todo")}</Link>
                </div>
                <div className="flex h-[250px] w-full flex-col overflow-hidden rounded-xl border bg-white p-4 text-dark-slate" style={{ borderColor: LINE }}>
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

            {/* Teamets arbete denna vecka (Blueprint "Hem"): hidden when there's nothing dated. */}
            {week && week.total > 0 && (
              <div>
                <div className="mb-1.5 flex items-baseline justify-between gap-2">
                  <h3 className="m-0 text-[15px] font-bold" style={{ color: ACCENT }}>{t("teamWeek")}</h3>
                  <Link href={`${base}/tasks`} className="inline-flex min-h-6 items-center text-[12px] font-semibold hover:underline" style={{ color: SUBTLE }}>{t("teamWeekAll", { count: week.total })}</Link>
                </div>
                <ul className="m-0 flex list-none flex-col gap-1 rounded-xl border bg-white p-3 text-[13px]" style={{ borderColor: LINE }}>
                  {week.rows.map((c) => (
                    <li key={c.id}>
                      <Link href={`${base}/tasks?card=${c.id}`} className="flex min-h-6 items-start gap-2 rounded-lg px-1 py-1 leading-snug text-dark-slate hover:bg-[#F6F6F3]">
                        <span className="min-w-0 flex-1">{c.title}{c.assigneeName && <span style={{ color: SUBTLE }}> · {c.assigneeName.split(" ")[0]}</span>}</span>
                        <span className="shrink-0 text-[11px]" style={{ color: c.overdue ? ACCENT : SUBTLE }}>{c.overdue ? t("teamWeekLate", { date: dateFmt(c.dueDate) }) : dateFmt(c.dueDate)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Forum: the topics with the newest messages (#970) */}
            <Tile title={t("forum")} href={onePlace ? `${base}/samtal` : `/messages?project=${slug}`}>
              {forum.topics.length === 0 ? (
                <Empty text={t("forumEmpty")} />
              ) : (
                <ul className="m-0 list-none space-y-3 p-0">
                  {forum.topics.map((x) => (
                    <li key={x.id} className="flex items-start gap-2.5">
                      <Face name={x.author.name} image={x.author.image} size={28} />
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 text-[14px] font-semibold leading-snug" style={{ color: INK }}>{x.deleted ? t("forumDeleted") : topicLines(x).heading || t("forumFile")}</span>
                        <span className="block text-xs" style={{ color: SUBTLE }}>{firstName(x.author.name)} · {x.answers > 0 ? t("forumAnswers", { count: x.answers }) : t("forumWaiting")}</span>
                      </span>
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

            {/* Kanban: its columns in colour, with the number of cards. The map has its own way to the board. */}
            {!threeColumns && <Tile title={t("kanban")} href={`${base}/tasks`}>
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
            </Tile>}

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
              <div className="flex flex-col justify-center gap-1 rounded-xl border-2 border-dashed p-4" style={{ borderColor: "#DDD9D0" }}>
                {(isRealMember || isLead) && <AddToolMenu slug={slug} tools={notShown.map((k) => ({ key: k, label: toolInfo[k].label }))} />}
                {moreTools.map((m) => (
                  <Link key={m.href} href={m.href} className="rounded-lg px-3 py-2 text-[15px] font-semibold text-dark-slate hover:bg-white">
                    {m.label} <span style={{ color: SUBTLE }}>→</span>
                  </Link>
                ))}
              </div>
            </div>
                </>
              }
            />
          </div>
    </div>
  );

  if (onePlace) return <ProjectFrame slug={slug}>{content}</ProjectFrame>;
  if (threeColumns) {
    return (
      <WorkspaceFrame
        slug={slug}
        project={project}
        isOwner={isLead}
        completedChecklistKeys={ticked.map((c) => c.itemKey)}
        inboxCount={inboxCount}
      >
        {content}
      </WorkspaceFrame>
    );
  }

  return (
    <>
      <VisitMark slug={slug} />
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
          {content}
        </div>
      </div>
    </>
  );
}
