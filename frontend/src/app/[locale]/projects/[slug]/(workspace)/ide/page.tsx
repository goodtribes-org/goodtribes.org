export const dynamic = "force-dynamic";

import { isNotWaitedFor } from "@/lib/microTask";
import PhasePendingNote from "@/components/PhasePendingNote";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { canViewDraft } from "@/lib/projectVisibility";
import { decidedSince, lastRestartAt } from "@/lib/phaseRestart";
import OptionalHelp from "../../OptionalHelp";
import NextStepBox from "./NextStepBox";
import { loadStartQuestions } from "@/lib/startQuestions";
import { canSeeInterviewNotes } from "@/lib/interviewAccess";
import { notFound, redirect } from "next/navigation";
import { STEP_PAGES } from "@/lib/phaseProgress";
import { getTranslations } from "next-intl/server";
import { getCanvasFieldLabels } from "@/lib/canvasFieldLabels";
import type { Locale } from "next-intl";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getPhaseWork, gateWork } from "@/lib/phaseWork";
import { Link } from "@/i18n/navigation";
import { resolveAiMode } from "@/lib/aiMode";
import { hasProjectRole, isRealMember, PROJECT_LEAD_ROLES, isSiteAdmin } from "@/lib/authz";
import { getAutoDoneKeys } from "@/lib/projectSignals";
import PhaseSteps, { type PhaseStep } from "./PhaseSteps";
import DreamCanvasAside from "./DreamCanvasAside";
import { hasThreeColumns, isOnePlace } from "@/lib/featureFlags";
import type { StepCard } from "./StepCards";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import { getFieldProvenance } from "@/lib/fieldProvenance";
import { getCanvasAiContext } from "@/lib/canvasAi";
import { parseOpenQuestions } from "@/lib/dreamConversation";
import { isFillInProgress, parseFillStatus, withStaleAsFailed } from "@/lib/ideaFill";
import CanvasAiBar from "@/components/ai/CanvasAiBar";
import { CanvasIterateProvider } from "@/components/ai/BlockIterateMenu";
import LeanCanvasGrid from "../lean-canvas/LeanCanvasGrid";
import OverviewSection from "./OverviewSection";
import AboutSection from "./AboutSection";
import SdgSection, { SdgAiButton } from "./SdgSection";
import AboutAiDraft from "./AboutAiDraft";
import StepDone, { StepActions } from "./StepDone";
import MarketScanTemplate from "./MarketScanTemplate";
import InterviewTemplate from "./InterviewTemplate";
import InterviewSharing from "./InterviewSharing";
import { getInterviewForm, guideQuestions } from "@/lib/interviews";
import { parseQuestions } from "@/lib/projectForms";
import { APP_URL } from "@/lib/metadata";
import InterviewAiDraft from "./InterviewAiDraft";
import FillJobBar from "../_overview/FillJobBar";
import { fillJobState } from "@/lib/aiJobs";
import RetryButton from "./RetryButton";
import CritiqueBox from "./CritiqueBox";
import { pickGuesses } from "@/lib/ideaStart";
import StartHere from "./StartHere";
import CollapsibleSection from "./CollapsibleSection";
import { LEAN_CANVAS_FIELDS } from "../lean-canvas/fields";
import { VALUE_PROPOSITION_FIELDS } from "../value-proposition/fields";
import { IMPACT_MODEL_FIELDS } from "../impact-model/fields";
import InterviewSynthesisPanel from "./InterviewSynthesisPanel";
import InterviewQuickLog from "./InterviewQuickLog";
import PhaseGateSection from "./PhaseGateSection";
import DocumentComments from "@/components/DocumentComments";
import GuestLinkBox from "./GuestLinkBox";
import OpenForHelpBox from "./OpenForHelpBox";
import { isOpenDream } from "@/lib/openDreamRules";
import ReleaseDream from "./ReleaseDream";
import { getHandoverStatus } from "@/lib/dreamHandover";
import { isOnlyGuest, loadGuestLinkState, openGuestLink } from "@/lib/projectGuests";
import { ideaGateCriteria, type GateBrief } from "@/lib/phaseGate";
import { currentAssumptions, latestInsight, type CritiqueContent, type SynthesisContent } from "@/lib/ideaInsights";
import { isAiProjectStartAvailable } from "@/lib/aiProjectStart";
import PhaseProgressStrip from "../../PhaseProgressStrip";
import { ideaGateEvidence } from "@/lib/gateEvidence";

// The Idé phase on one page, top to bottom — what the AI produced after
// Drömsamtalet (in AGENT mode), shown as plain content with vet/antar and an
// Edit per section, followed by what only a human can do: interviews and
// inviting people. Snabbstart stays available for step-by-step editing.
// Which assumptions an interview can test first: who the target group is,
// their problem and how they solve it today, then the rest. Figures (costs,
// metrics, revenue) last — interviews rarely settle those.
const INTERVIEW_ORDER = [
  "leanCanvas.customerSegments", "leanCanvas.jobsToBeDone", "valueProposition.vpPains", "valueProposition.vpJobs",
  "leanCanvas.alternatives", "leanCanvas.earlyAdopters", "impactModel.issue", "impactModel.participants",
  "leanCanvas.uniqueValueProposition", "valueProposition.vpGains", "leanCanvas.solution", "leanCanvas.channels",
];
const INTERVIEW_LAST = ["leanCanvas.keyMetrics", "leanCanvas.costStructure", "leanCanvas.revenueStreams", "leanCanvas.unfairAdvantage"];
function interviewPriority(key: string): number {
  const i = INTERVIEW_ORDER.indexOf(key);
  if (i >= 0) return i;
  return INTERVIEW_LAST.includes(key) ? 100 + INTERVIEW_LAST.indexOf(key) : 50;
}

export default async function IdeaOverviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: Locale; slug: string }>;
  searchParams: Promise<{ view?: string; step?: string }>;
}) {
  const { locale, slug } = await params;
  await notFoundUnlessVisible(slug, "dreamGuest");
  const { view, step } = await searchParams;
  const session = await auth();
  // Open to read for everyone in the project's one place (#1073); "" is nobody, who may do nothing.
  const me = session?.user?.id ?? "";
  if (!me && !(await isOnePlace())) redirect("/login");
  const [project] = await Promise.all([
    prisma.project.findUnique({
    where: { slug },
    select: {
      id: true, phase: true, title: true, publishedAt: true, abandonedAt: true, openForHelpAt: true, removedAt: true, hiddenAt: true, summary: true, description: true, imageUrl: true, category: true, tags: true, sdgGoals: true,
      leanCanvas: true, valueProposition: true, impactModel: true,
      dreamConversation: { select: { fillStatus: true, openQuestions: true, updatedAt: true } },
    },
    }),
  ]);
  if (!project) notFound();
  // Outside the team a gate is its outcome and date (Niklas, 2026-12-26).
  const inside = await canViewDraft(project.id, me);
  // ?step=gate means "the gate the project is at". Past the Idé phase that gate
  // lives on the current phase's own page, so go there instead of landing
  // silently on an Idé step.
  if (step === "gate" && project.phase !== "IDEA" && project.phase !== "SPRINT") {
    const page = STEP_PAGES[project.phase];
    if (page) redirect(`/${locale}/projects/${slug}/${page}?step=gate`);
  }
  // A restart (#313) reopens this phase's gate: only decisions since then count.
  const restartAt = await lastRestartAt(project.id);

  const [
    t, fieldLabels, isLead, projectProv, leanCanvasAi, valuePropositionAi, marketScan, interviewGuide, interviews,
    critique, synthesis, assumptions, aiAvailable, tGate, tCheck, isFounder, gate, gateBrief, lastDecision, impactModelAi,
  ] = await Promise.all([
    getTranslations({ locale, namespace: "IdeaOverview" }),
    getCanvasFieldLabels(locale),
    hasProjectRole(project.id, me, PROJECT_LEAD_ROLES),
    getFieldProvenance(project.id, "project"),
    getCanvasAiContext(project.id, "leanCanvas"),
    getCanvasAiContext(project.id, "valueProposition"),
    prisma.marketScanEntry.findMany({ where: { projectSlug: slug }, orderBy: { createdAt: "asc" } }),
    prisma.wikiPage.findUnique({ where: { projectSlug_slug: { projectSlug: slug, slug: "intervjuguide" } }, select: { slug: true, content: true } }),
    prisma.interviewLogEntry.findMany({ where: { projectSlug: slug }, select: { id: true, personaName: true } }),
    latestInsight<CritiqueContent>(project.id, "CRITIQUE"),
    latestInsight<SynthesisContent>(project.id, "INTERVIEW_SYNTHESIS"),
    currentAssumptions(project.id, slug),
    isAiProjectStartAvailable(me),
    getTranslations({ locale, namespace: "PhaseGate" }),
    getTranslations({ locale, namespace: "ProjectPhaseChecklist" }),
    hasProjectRole(project.id, me, ["FOUNDER"]),
    ideaGateCriteria(project.id, slug),
    latestInsight<GateBrief>(project.id, "PHASE_GATE"),
    prisma.phaseGateDecision.findFirst({ where: { projectId: project.id, ...decidedSince(restartAt), fromPhase: { in: ["IDEA", "SPRINT"] } }, orderBy: { createdAt: "desc" } }),
    getCanvasAiContext(project.id, "impactModel"),
  ]);
  // Content (texts, canvas, scan, guide, drafts): leads and site admins (#581).
  // Decisions, step "Klar", cards and invitations: leads only (isLead).
  const canEdit = isLead || (await isSiteAdmin(me));
  // Here through the guest link (#617): the phase's texts and comments, but
  // not the team's cards behind them.
  const onlyGuest = await isOnlyGuest(project.id, me);
  const inIdeaPhase = project.phase === "IDEA" || project.phase === "SPRINT";
  // The link to "Dela och få hjälp" on Hem, only when Hem shows the group
  // (same rule as arbetsyta/page.tsx: the Dröm phase, or something still open).
  const shareOnHome = canEdit && (inIdeaPhase || !!project.openForHelpAt || !!(await openGuestLink(project.id)));
  const criterionLabel = (key: string) => tCheck(key as Parameters<typeof tCheck>[0]);
  const work = onlyGuest ? null : await getPhaseWork(slug, "IDEA");
  const decisionDate = (d: Date) => d.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "short", year: "numeric" });
  // The interview form (#616): its answers count with the log.
  const interviewForm = await getInterviewForm(project.id);
  const [answerRows, formQuestions] = await Promise.all([
    interviewForm
      ? prisma.projectFormResponse.findMany({ where: { formId: interviewForm.id }, select: { id: true, source: true, name: true } })
      : Promise.resolve([]),
    interviewForm ? Promise.resolve(parseQuestions(interviewForm.questions)) : guideQuestions(slug),
  ]);
  // Bevis vid grinden (#689): which assumptions the interviews tested and how
  // they came out, the summary's verdicts, and what's still untested.
  const gateEvidence = inIdeaPhase ? await ideaGateEvidence(project.id, synthesis?.content ?? null, assumptions, fieldLabels, tGate) : null;
  const answerCounts = { LINK: 0, EMAIL: 0, DIRECT: 0 };
  for (const a of answerRows) answerCounts[a.source]++;
  const interviewCount = interviews.length + answerRows.length;
  // Who was interviewed is for the team only (#276); the count and what was learned are open.
  const canSeeNotes = await canSeeInterviewNotes(project.id, me);
  // Every real member may log an interview, as on the interviews page.
  const isRealMemberHere = isLead || (await isRealMember(project.id, me));
  // The three-column workspace (#840): sharing and help move from above the
  // step to the right column, and the canvas step shows one block at a time.
  const threeColumns = await hasThreeColumns(me);
  const canLogInterviews = isRealMemberHere;

  // The steps of the phase, in #201's order, each with where it stands: done
  // (ticked, or detected from the data), an AI draft waiting for review,
  // started, or empty. The same list for a project started with AI or by hand.
  const [checked, autoDone] = await Promise.all([
    prisma.initiativeChecklistItem.findMany({ where: { projectId: project.id, completedAt: { not: null } }, select: { itemKey: true } }),
    getAutoDoneKeys(project.id, slug),
  ]);
  const doneKeys = new Set([...checked.map((c) => c.itemKey), ...autoDone]);
  // The kanban cards for each step (KanbanCard.phase/stepKey), for the
  // step's "☐ n uppgifter" in its title row.
  const stepCardRows = onlyGuest ? [] : await prisma.kanbanCard.findMany({
    where: { projectSlug: slug, phase: { in: ["IDEA", "SPRINT"] }, stepKey: { not: null } },
    orderBy: [{ column: "asc" }, { order: "asc" }],
    select: { id: true, title: true, column: true, stepKey: true, assigneeId: true, forMany: true, forManyFromId: true },
  });
  // Voluntary cards are shown but never counted as left (NOT_WAITED_FOR).
  const leftIn = (key: string) => stepCardRows.filter((c) => c.stepKey === key && c.column !== "DONE" && !isNotWaitedFor(c)).length;
  const assignees = await prisma.user.findMany({
    where: { id: { in: stepCardRows.map((c) => c.assigneeId).filter((x): x is string => !!x) } },
    select: { id: true, name: true, image: true },
  });
  const cardsByStep: Record<string, StepCard[]> = {};
  for (const c of stepCardRows) {
    const a = assignees.find((u) => u.id === c.assigneeId);
    (cardsByStep[c.stepKey!] ??= []).push({ id: c.id, title: c.title, column: c.column, assigneeId: c.assigneeId, assignee: a ? { name: a.name, image: a.image } : null });
  }
  const hasGuess = (prov: Record<string, { author?: string | null; status?: string | null } | undefined>) =>
    Object.values(prov).some((p) => p?.author === "AI" && p.status !== "VET");
  // Unanswered AI guesses win over "done": a step ticked off while the AI's
  // guesses in it are still waiting isn't really done yet.
  // A step whose card waits in Granskas is an AI draft to review too (#271).
  const inReview = new Set(stepCardRows.filter((c) => c.column === "REVIEW").map((c) => c.stepKey!));
  const stepStatus = (key: string, hasContent: boolean, guesses: boolean): PhaseStep["status"] =>
    doneKeys.has(key) ? "done" : guesses || inReview.has(key) ? "review" : hasContent ? "started" : "empty";

  // A live job keeps the page waiting; the 5-minute guess only applies without one (steg 9).
  const [fillJob, siteAdmin] = await Promise.all([fillJobState(project.id, "idea"), isSiteAdmin(me)]);
  const fillRaw = parseFillStatus(project.dreamConversation?.fillStatus);
  const fill = project.dreamConversation ? (fillJob.active ? fillRaw : withStaleAsFailed(fillRaw, project.dreamConversation.updatedAt)) : {};
  const retry = (section: string) => (canEdit ? <RetryButton slug={slug} section={section} /> : null);
  const openQuestions = parseOpenQuestions(project.dreamConversation?.openQuestions);
  const writing = t("writing");
  // "Börja här" and the folded sections are for the team, once the AI has
  // filled the phase in from Drömsamtalet. Everyone else, a project started
  // by hand, or a fill still running sees every section open, as before.
  const canvases = [
    { entity: "leanCanvas", fields: LEAN_CANVAS_FIELDS, row: project.leanCanvas, prov: leanCanvasAi.provenance },
    { entity: "valueProposition", fields: VALUE_PROPOSITION_FIELDS, row: project.valueProposition, prov: valuePropositionAi.provenance },
    { entity: "impactModel", fields: IMPACT_MODEL_FIELDS, row: project.impactModel, prov: impactModelAi.provenance },
  ] as const;
  const filledCount = (c: (typeof canvases)[number]) =>
    c.fields.filter((f) => {
      const v = (c.row as Record<string, unknown> | null)?.[f];
      return typeof v === "string" && v.trim() !== "";
    }).length;
  const totalFilled = canvases.reduce((n, c) => n + filledCount(c), 0);
  const showStart = canEdit && !!project.dreamConversation && !isFillInProgress(fill) && totalFilled > 0;
  const provenanceByKey = Object.fromEntries(
    canvases.flatMap((c) => Object.entries(c.prov).map(([f, info]) => [`${c.entity}.${f}`, info])),
  );
  const topCritique = critique?.content.points.find((p) => p.severity === "high") ?? critique?.content.points[0] ?? null;
  const unanswered = pickGuesses(assumptions, provenanceByKey, topCritique?.field ?? null, assumptions.length);
  const canvasSummary = (entity: string) => {
    const c = canvases.find((x) => x.entity === entity)!;
    return t("foldedCanvas", { fields: filledCount(c), guesses: assumptions.filter((a) => a.key.startsWith(`${entity}.`)).length });
  };
  const fold = (summary: string) => (showStart ? { summary } : undefined);
  const critiqueBox = (critique || fill.critique === "pending" || fill.critique === "running" || (canEdit && aiAvailable && project.leanCanvas)) && (
    <CritiqueBox
      slug={slug}
      points={critique?.content.points ?? null}
      fieldLabels={fieldLabels}
      canEdit={canEdit && aiAvailable}
      writing={fill.critique === "pending" || fill.critique === "running"}
    />
  );

  const tSteps = await getTranslations({ locale, namespace: "ProjectPhaseChecklist" });
  const tOpen = await getTranslations({ locale, namespace: "OpenDream" });
  const canvasRow = (e: string) => canvases.find((c) => c.entity === e)!;
  const steps: PhaseStep[] = ([
    { key: "dream_defined", anchor: "om", status: stepStatus("dream_defined", !!project.summary || !!project.description, hasGuess(projectProv)) },
    { key: "lean_canvas_created", anchor: "lean-canvas", status: stepStatus("lean_canvas_created", filledCount(canvasRow("leanCanvas")) > 0, hasGuess(leanCanvasAi.provenance)) },
    { key: "ai_reviewed", anchor: "mal", status: stepStatus("ai_reviewed", project.sdgGoals.length > 0, projectProv.sdgGoals?.author === "AI" && projectProv.sdgGoals?.status !== "VET") },
    { key: "target_audience_interviews", anchor: "intervjuer", status: stepStatus("target_audience_interviews", interviewCount > 0, false) },
    { key: "market_scan_partners", anchor: "omvarld", status: stepStatus("market_scan_partners", marketScan.length > 0, false) },
  ] as Omit<PhaseStep, "label">[]).map((st) => ({ ...st, label: tSteps(st.key as Parameters<typeof tSteps>[0]) }));
  // "Börja här" as step 0 (#270), for a project started from Drömguiden: there
  // from the first second, while the phase is still being filled in, so a new
  // founder lands on it and the page never has to jump there. Done once the
  // guesses are answered; then the page opens on the next open step.
  const startStep = canEdit && !!project.dreamConversation && (isFillInProgress(fill) || totalFilled > 0);
  if (startStep) {
    steps.unshift({ key: "start", anchor: "borja-har", status: isFillInProgress(fill) ? "started" : unanswered.length > 0 ? "review" : "done", label: t("startStep") });
  }
  if (inIdeaPhase) steps.push({ key: "gate", anchor: "fasgrind", status: lastDecision ? "done" : "empty", label: t("gateHeading") });

  // "Klar" under each step, for the team.
  const stepDone = (key: string) =>
    isLead ? (
      <StepDone slug={slug} stepKey={key} done={doneKeys.has(key)} auto={!checked.some((c) => c.itemKey === key)} openCards={leftIn(key)} />
    ) : null;

  // The AI buttons under "Om projektet" and "Globala mål" show only when the
  // user has AI on for that step.
  const [{ mode: aboutAiMode }, { mode: sdgAiMode }, { mode: interviewAiMode }, { mode: marketScanAiMode }] = aiAvailable
    ? await Promise.all([
        resolveAiMode({ projectId: project.id, feature: "dream-conversation", stepKey: "dream_defined" }),
        resolveAiMode({ projectId: project.id, feature: "sdg-suggestion", stepKey: "ai_reviewed" }),
        resolveAiMode({ projectId: project.id, feature: "dream-conversation", stepKey: "target_audience_interviews" }),
        resolveAiMode({ projectId: project.id, feature: "dream-conversation", stepKey: "market_scan_partners" }),
      ])
    : [{ mode: "MANUAL" as const }, { mode: "MANUAL" as const }, { mode: "MANUAL" as const }, { mode: "MANUAL" as const }];
  const marketScanConclusion = await prisma.marketScanConclusion.findUnique({ where: { projectSlug: slug } });
  // The gate's AI brief, like every AI button, only where the project uses AI (#310).
  const gateAiMode = aiAvailable ? (await resolveAiMode({ projectId: project.id, feature: "critique", phase: "IDEA" })).mode : "MANUAL";
  // A lead's first view (Niklas, 2026-12-11): what you want to achieve and the
  // next step first. Asking others for help (#284) is offered, folded, only
  // while the project has no open first task.
  const offerHelp = isLead && inIdeaPhase
    && (await prisma.kanbanCard.count({ where: { projectSlug: slug, openToPublic: true, column: { not: "DONE" } } })) === 0;
  const nextOpen = steps.find((st) => st.status !== "done");
  const canvasRowForScan = (project.leanCanvas ?? {}) as Record<string, string | null>;
  const guestBoxState = async () => {
    const { link, guests } = await loadGuestLinkState(project.id);
    return { url: link ? `${APP_URL.replace(/\/$/, "")}/${locale}/gast/${link.token}` : null, guests: guests.map((g) => g.name ?? t("guestUnnamed")) };
  };

  // Sharing (#617, #619) and the next step with optional help: above the step,
  // or in the right column in the three-column workspace.
  const shareTools = canEdit ? (
    <div data-keep className="flex flex-col gap-3">
      {/* Öppen för hjälp (#619): only a published dream can be. */}
      {project.publishedAt && !project.removedAt && <OpenForHelpBox slug={slug} open={!!project.openForHelpAt} />}
      <GuestLinkBox slug={slug} state={await guestBoxState()} />
    </div>
  ) : null;
  // What Drömguiden asks once the project exists (#984), still unanswered.
  const openStart = canEdit && inIdeaPhase && !project.removedAt ? (await loadStartQuestions({ id: project.id, slug, description: project.description })).questions.filter((x) => x.state !== "answered").length : 0;
  const nextTools =
    canEdit && inIdeaPhase && !project.removedAt ? (
      <div data-keep className="flex flex-col gap-3">
        <NextStepBox
          locale={locale}
          slug={slug}
          summary={project.summary}
          openQuestions={openStart}
          aiAvailable={aiAvailable}
          next={nextOpen ? { key: nextOpen.key, label: nextOpen.label } : null}
          confirmDescription={!checked.some((c) => c.itemKey === "dream_defined") && !!(project.summary?.trim() || project.description?.trim())}
        />
        {offerHelp && <OptionalHelp projectId={project.id} slug={slug} published={!!project.publishedAt} aiAvailable={aiAvailable} />}
      </div>
    ) : null;

  return (
    <div data-phase-page className="flex flex-col gap-5 pt-3 pb-6">
      {/* Everything on the phase page reads at 64rem, except the big canvases
          ([data-wide]), which use the whole content width so their blocks get
          room — but only when open: folded into a row they line up with the
          rest. Direct children only, so StepMode's show/hide still works. */}
      <style data-keep>{`[data-phase-page] > * { width: 100%; max-width: 64rem; margin-inline: auto; } [data-phase-page] > [data-wide] { max-width: 110rem; } [data-phase-page] > [data-wide]:has(> section > button[aria-expanded="false"]) { max-width: 64rem; } [data-phase-page][data-view="steps"] [data-fold] { display: none; } [data-phase-page][data-aligned] > * { max-width: none; margin-inline: 0; margin-left: var(--align-left); width: var(--align-width); } [data-phase-page][data-aligned] > [data-wide] { margin-left: var(--wide-left); width: var(--wide-width); } [data-phase-page][data-aligned] > [data-wide]:has(> section > button[aria-expanded="false"]) { margin-left: var(--align-left); width: var(--align-width); }`}</style>
      {/* display: contents, so an empty strip adds no gap above the step. */}
      <div data-keep className="contents">
        <PhaseProgressStrip projectId={project.id} slug={slug} viewing="IDEA" />
        <FillJobBar inProgress={isFillInProgress(fill)} job={fillJob} canCancel={canEdit || siteAdmin} path={`/projects/${slug}/ide`} />
        <PhasePendingNote projectId={project.id} slug={slug} phase="IDEA" />
      </div>
      {/* #840: the whole canvas in the right column (only with the three-column workspace). */}
      <div data-keep className="contents">
        <DreamCanvasAside
          slug={slug}
          canvas={project.leanCanvas as Record<string, string | null> | null}
          defaultStep={(steps.find((s) => s.status !== "done") ?? steps[0])?.key ?? null}
          cardsByStep={cardsByStep}
          canEdit={isLead}
          me={isRealMemberHere ? me : null}
          tools={
            threeColumns && (nextTools || shareOnHome) ? (
              <>
                {nextTools}
                {/* Sharing moved to Hem (#851); a way there from the step (Codex, 1e30ee99). */}
                {shareOnHome && (
                  <Link href={`/projects/${slug}/arbetsyta#share-and-help-heading`} className="text-sm font-semibold text-seagrass hover:underline">
                    {t("shareOnHome")}
                  </Link>
                )}
              </>
            ) : undefined
          }
        />
      </div>
      {/* Share the phase with guests (#617): leads and site admins. In the
          three-column workspace they are on Hem (#840, "Dela och få hjälp"). */}
      {!threeColumns && shareTools}
      {/* Someone outside the team on an open dream: what they may do here. */}
      {!canEdit && !isRealMemberHere && isOpenDream(project) && (
        <p data-keep className="rounded-2xl border border-seagrass/40 bg-seagrass/5 px-4 py-3 text-sm text-dark-slate/80">
          {tOpen("visitorNote")}{" "}
          <Link href={`/projects/${slug}`} className="font-medium text-seagrass hover:underline">{tOpen("visitorLink")}</Link>
        </p>
      )}
      {!threeColumns && nextTools}

      <div data-overview className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-dark-slate">{t("heading")}</h1>
          {/* Once: in "Börja här" when there is one, otherwise under the heading. */}
          {!startStep && <p className="mt-0.5 text-sm font-semibold text-seagrass">{t("tagline")}</p>}
          <p className="mt-1 text-sm text-dark-slate/60">{isFillInProgress(fill) ? t("introWriting") : t("intro")}</p>
        </div>
      </div>


      {startStep && (
        <div data-step="start" className="flex flex-col gap-5">
          {/* Step 0's own row: only the › to step 1 (PhaseSteps fills the slots) */}
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-seagrass">{t("tagline")}</p>
            <span data-nav="prev" className="hidden" />
            <span data-nav="next" className="contents" />
          </div>
          {showStart ? (
            <>
              <StartHere
                locale={locale}
                slug={slug}
                said={totalFilled - assumptions.length}
                guessed={assumptions.length}
                guesses={unanswered.slice(0, 3)}
                unansweredCount={unanswered.length}
                topCritique={topCritique?.text ?? null}
                fieldLabels={fieldLabels}
                interviewCount={interviewCount}
                hasInterviewGuide={!!interviewGuide}
              />
              {critiqueBox && (
                <CollapsibleSection id="kritikern" title={t("critiqueHeading")} summary={t("foldedCritique", { count: critique?.content.points.length ?? 0 })}>
                  {critiqueBox}
                </CollapsibleSection>
              )}
            </>
          ) : (
            <section className="rounded-2xl border-2 border-seagrass/50 bg-white p-5">
              <h2 className="text-lg font-semibold text-dark-slate">{t("startStep")}</h2>
              <p className="mt-1 flex items-center gap-2 text-sm text-dark-slate/60">
                <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-seagrass" aria-hidden />
                {t("startWriting")}
              </p>
            </section>
          )}
        </div>
      )}
      {startStep && showStart && <h2 data-overview className="mt-3 text-lg font-semibold text-dark-slate">{t("allHeading")}</h2>}
      {!showStart && critiqueBox}

      <div data-step="dream_defined" className="flex flex-col gap-5">
      <OverviewSection id="om" introKey="about" after={<>{canEdit && aiAvailable && aboutAiMode !== "MANUAL" && <AboutAiDraft slug={slug} />}<StepActions>{stepDone("dream_defined")}</StepActions></>} title={t("aboutHeading")} fill={fill.about} writingLabel={writing} folded={fold(project.title)}>
        <AboutSection
          slug={slug}
          canEdit={canEdit}
          provenance={projectProv}
          about={{
            title: project.title,
            summary: project.summary ?? "",
            description: project.description ?? "",
            descriptionHtml: project.description ? sanitizeHtml(project.description) : "",
            category: project.category ?? "",
            tags: project.tags,
            imageUrl: project.imageUrl,
          }}
        />
      </OverviewSection>
      </div>

      <div data-step="lean_canvas_created" data-wide className="flex flex-col gap-5">
      <OverviewSection
        bare
        id="lean-canvas" introKey="leanCanvas"
        after={
          <StepActions>
            {leanCanvasAi.aiAvailable && (
              <CanvasAiBar below projectSlug={slug} entity="leanCanvas" stepKey={leanCanvasAi.stepKey} mode={leanCanvasAi.mode} canEdit={canEdit} />
            )}
            {stepDone("lean_canvas_created")}
          </StepActions>
        }
        title={t("leanCanvasHeading")}
        fill={fill.leanCanvas}
        writingLabel={writing}
        failedNote={<>{t("failedCanvas")}{retry("leanCanvas")}</>}
        folded={fold(canvasSummary("leanCanvas"))}
      >
        <CanvasIterateProvider enabled={canEdit && leanCanvasAi.aiAvailable && leanCanvasAi.mode !== "MANUAL"}>
          <LeanCanvasGrid
            singleInThreeColumns
            stepLabels={Object.fromEntries(steps.map((s) => [s.key, s.label]))}
            projectSlug={slug}
            canvas={project.leanCanvas}
            canEdit={canEdit}
            provenance={leanCanvasAi.provenance}
            suggestions={leanCanvasAi.suggestions}
          />
        </CanvasIterateProvider>
      </OverviewSection>
      {/* Comments on the canvas's fields (#595), for the team and guests (#617). */}
      <DocumentComments slug={slug} entity="leanCanvas" />
      </div>

      <div data-step="ai_reviewed" className="flex flex-col gap-5">
      <OverviewSection id="mal" introKey="sdg" after={<>{canEdit && aiAvailable && sdgAiMode !== "MANUAL" && <SdgAiButton slug={slug} />}<StepActions>{stepDone("ai_reviewed")}</StepActions></>} title={t("sdgHeading")} fill={fill.about} writingLabel={writing} folded={fold(t("foldedSdg", { count: project.sdgGoals.length }))}>
        <SdgSection slug={slug} goals={project.sdgGoals} provenance={projectProv.sdgGoals} canEdit={canEdit} />
      </OverviewSection>
      </div>

      {openQuestions.length > 0 && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <h2 className="text-lg font-semibold text-dark-slate">{t("thinkAboutHeading")}</h2>
          <ul className="mt-2 list-disc pl-5 text-sm text-dark-slate/80">
            {openQuestions.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ul>
        </section>
      )}

      <div data-step="target_audience_interviews" className="flex flex-col gap-5">
      <OverviewSection
        id="intervjuer" introKey="interviews"
        after={<>{canEdit && aiAvailable && interviewAiMode !== "MANUAL" && <InterviewAiDraft slug={slug} hasGuide={!!interviewGuide} />}<StepActions>{stepDone("target_audience_interviews")}</StepActions></>}
        title={t("interviewsHeading")}
        fill={fill.interviewGuide === "skipped" ? undefined : fill.interviewGuide}
        writingLabel={t("writingInterviewGuide")}
        failedNote={<>{t("failedInterviewGuide")}{retry("interviewGuide")}</>}
      >
        <p className="text-sm text-dark-slate/70">{t("interviewsIntro")}</p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <span className="text-sm text-dark-slate/60">{t("interviewCount", { count: interviewCount })}</span>
          {canSeeNotes && interviewCount > 0 && (
            <Link href={`/projects/${slug}/interviews`} className="text-sm font-medium text-seagrass hover:underline">{t("allInterviewsLink")}</Link>
          )}
        </div>
        {/* Log an interview right here (#274), with the guide's questions beside it */}
        {canLogInterviews ? (
          <InterviewQuickLog slug={slug} guideHtml={interviewGuide ? sanitizeHtml(interviewGuide.content ?? "") : null} canSynthesize={canEdit && aiAvailable} />
        ) : null}
        {/* More interviews: the form's link, email invitations, a direct interview (#616) */}
        <InterviewSharing
          slug={slug}
          form={interviewForm ? { id: interviewForm.id, url: `${APP_URL.replace(/\/$/, "")}/${locale}/f/${interviewForm.slug}`, open: !interviewForm.closedAt } : null}
          questions={canLogInterviews || canEdit ? formQuestions : []}
          counts={answerCounts}
          canManage={canEdit}
          canInterview={canLogInterviews}
        />
        {/* What the interviews say, right under the log — no longer below the whole guide */}
        {(canSeeNotes || !(await isOnePlace(me))) && <InterviewSynthesisPanel
          slug={slug}
          interviewCount={interviewCount}
          synthesis={synthesis?.content ?? null}
          stillAssumed={assumptions.map((a) => a.key)}
          fieldLabels={fieldLabels}
          personaById={canSeeNotes ? Object.fromEntries([...interviews.map((i) => [i.id, i.personaName]), ...answerRows.map((a) => [a.id, a.name ?? t("interviewAnswerAnon")])]) : {}}
          canEdit={canEdit}
          aiAvailable={aiAvailable}
        />}
        {/* The project's interview guide, open on the page — the questions to
            take into the interviews. It lives in the wiki, where it's edited. */}
        {interviewGuide && (
          <div className="mt-6 border-t border-dark-slate/10 pt-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-dark-slate/45">{t("guideEyebrow")}</p>
                <p className="text-lg font-semibold text-dark-slate">{t("guideHeading")}</p>
              </div>
              {isLead && (
                <Link href={`/projects/${slug}/wiki/intervjuguide`} className="rounded-full border border-dark-slate/15 px-3 py-1 text-sm font-medium text-dark-slate/60 hover:border-coral hover:text-coral">
                  {t("guideEdit")}
                </Link>
              )}
            </div>
            {/* Wiki content, sanitized here like every other stored HTML. */}
            <div
              className="prose prose-sm mt-3 max-w-none rounded-2xl border border-dark-slate/10 bg-dry-sage/5 p-5 text-dark-slate/85 prose-h2:mt-4 prose-h2:text-base prose-h2:first:mt-0 prose-em:text-[#9a5f00]"
              dangerouslySetInnerHTML={{ __html: sanitizeHtml(interviewGuide.content ?? "") }}
            />
          </div>
        )}
        {/* No guide yet: the template, for a team writing its own questions
            (#207). It saves as the guide. */}
        {!interviewGuide && (
          <InterviewTemplate
            slug={slug}
            canEdit={canEdit}
            customerSegments={project.leanCanvas?.customerSegments ?? null}
            assumptions={[...assumptions]
              .sort((a, b) => interviewPriority(a.key) - interviewPriority(b.key))
              .map((a) => ({ label: fieldLabels[a.key] ?? a.key, text: a.text }))}
          />
        )}
      </OverviewSection>
      </div>

      <div data-step="market_scan_partners" className="flex flex-col gap-5">
      <OverviewSection
        id="omvarld" introKey="marketScan"
        after={<StepActions>{stepDone("market_scan_partners")}</StepActions>}
        title={t("marketScanHeading")}
        fill={fill.marketScan === "skipped" ? undefined : fill.marketScan}
        writingLabel={t("writingMarketScan")}
        failedNote={<>{t("failedMarketScan")}{retry("marketScan")}</>}
        folded={fold(t("foldedMarketScan", { count: marketScan.length }))}
      >
        <MarketScanTemplate
          slug={slug}
          canEdit={canEdit}
          aiButton={canEdit && aiAvailable && marketScanAiMode !== "MANUAL"}
          canvas={Object.fromEntries(["customerSegments", "jobsToBeDone", "solution"].map((f) => [`leanCanvas.${f}`, canvasRowForScan[f] ?? null]))}
          fieldLabels={fieldLabels}
          entries={marketScan.map((e) => ({
            id: e.id, type: e.type, name: e.name, description: e.description, relevanceNote: e.relevanceNote,
            sourceUrl: e.sourceUrl, createdByAi: e.createdByAi, viaAssistant: e.viaAssistant, linkedField: e.linkedField, confirmedAt: e.confirmedAt?.toISOString() ?? null,
          }))}
          conclusion={marketScanConclusion ? { strengths: marketScanConclusion.strengths, gap: marketScanConclusion.gap, firstContacts: marketScanConclusion.firstContacts, createdByAi: marketScanConclusion.createdByAi } : null}
        />
      </OverviewSection>
      </div>

      <div data-step="gate">
      {inIdeaPhase ? (
        <OverviewSection id="fasgrind" introKey="gate" title={t("gateHeading")} writingLabel={writing}>
          <PhaseGateSection
            gate="idea"
            slug={slug}
            criteria={gate.criteria.map((c) => ({ ...c, label: criterionLabel(c.key) }))}
            countNote={{ key: "target_audience_interviews", text: tGate("interviewsOf", { count: gate.interviewCount }) }}
            evidence={gateEvidence}
            brief={inside ? (gateBrief?.content ?? null) : null}
            lastDecision={
              lastDecision
                ? { outcome: lastDecision.outcome, date: decisionDate(lastDecision.createdAt), missing: inside ? lastDecision.missing.map(criterionLabel) : [], openTaskCount: inside ? lastDecision.openTaskCount : null }
                : null
            }
            fieldLabels={fieldLabels}
            work={work ? gateWork(work, criterionLabel) : undefined}
            canEdit={canEdit}
            canDecide={isLead}
            isFounder={isFounder}
            aiAvailable={aiAvailable && gateAiMode !== "MANUAL"}
          />
          {/* Or let the dream go (#618): the founder only. */}
          {isFounder && (
            <div className="mt-5">
              <ReleaseDream
                slug={slug}
                published={!!project.publishedAt}
                released={
                  project.abandonedAt
                    ? await (async () => {
                        const [interested, status] = await Promise.all([
                          prisma.projectOwnershipInterest.count({ where: { projectId: project.id } }),
                          getHandoverStatus(project.id),
                        ]);
                        return {
                          since: decisionDate(project.abandonedAt!),
                          interested,
                          open: status?.open ? { ...status.open, until: decisionDate(status.open.until) } : null,
                          founderUntil: status?.founderUntil ? decisionDate(status.founderUntil) : null,
                          waitingForInterest: !!status?.waitingForInterest,
                          targets: status?.targets ?? [],
                        };
                      })()
                    : null
                }
              />
            </div>
          )}
        </OverviewSection>
      ) : (
        lastDecision?.outcome === "CONTINUE" && (
          <p className="rounded-2xl border border-seagrass/30 bg-seagrass/5 px-5 py-3 text-sm text-dark-slate/75">
            {t("gateClosed", { date: decisionDate(lastDecision.createdAt) })}{" "}
            <Link href={`/projects/${slug}/uppstart`} className="font-semibold text-seagrass hover:underline">
              {t("gateClosedLink")}
            </Link>
          </p>
        )
      )}
      </div>
      <PhaseSteps steps={steps} initialView={view === "all" ? "all" : "steps"} slug={slug} cardsByStep={cardsByStep} canEdit={isLead} me={isRealMemberHere ? me : null} />
    </div>
  );
}
