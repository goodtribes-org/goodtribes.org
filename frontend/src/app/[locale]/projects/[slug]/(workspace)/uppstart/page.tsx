import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { workReader } from "@/lib/openWork";
import PhasePendingNote from "@/components/PhasePendingNote";
import { decidedSince, lastRestartAt } from "@/lib/phaseRestart";
import { resolveAiMode } from "@/lib/aiMode";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getCanvasFieldLabels } from "@/lib/canvasFieldLabels";
import type { Locale } from "next-intl";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getPhaseWork, gateWork } from "@/lib/phaseWork";
import { Link } from "@/i18n/navigation";
import { hasProjectRole, isRealMember, PROJECT_LEAD_ROLES, isSiteAdmin } from "@/lib/authz";
import { isAiProjectStartAvailable } from "@/lib/aiProjectStart";
import { latestInsight } from "@/lib/ideaInsights";
import { uppstartGateCriteria, type GateBrief } from "@/lib/phaseGate";
import { MIN_MVP_TESTS, MVP_SIGNAL_ICON, MVP_SIGNALS, MVP_TYPES, UPPSTART_PAGE_STEPS, UPPSTART_STEPS, uppstartStepsDone, type EvidenceStrength, type UppstartPageStep, type UppstartStep } from "@/lib/mvp";
import { getAutoDoneKeys } from "@/lib/projectSignals";
import { getCanvasAiContext } from "@/lib/canvasAi";
import CanvasAiBar from "@/components/ai/CanvasAiBar";
import { CanvasIterateProvider } from "@/components/ai/BlockIterateMenu";
import ValuePropositionGrid from "../value-proposition/ValuePropositionGrid";
import ImpactModelChain from "../impact-model/ImpactModelChain";
import { VALUE_PROPOSITION_FIELDS } from "../value-proposition/fields";
import { IMPACT_MODEL_FIELDS } from "../impact-model/fields";
import { isUppstartFillInProgress, parseUppstartStatus, type UppstartFillStatus } from "@/lib/uppstartFill";
import OverviewSection from "../ide/OverviewSection";
import { DraftCta, FieldGrid, FocusBox, GateClosed } from "../_overview/parts";
import PhaseSteps, { type PhaseStep } from "../ide/PhaseSteps";
import PhaseStepAside from "../_overview/PhaseStepAside";
import type { StepCard } from "../ide/StepCards";
import { hasThreeColumns, isOnePlace } from "@/lib/featureFlags";
import FillJobBar from "../_overview/FillJobBar";
import { fillJobState } from "@/lib/aiJobs";
import PlanFields from "./PlanFields";
import HypothesisFields from "./HypothesisFields";
import StepAiHelp, { TestSummaryHelp } from "./StepAiHelp";
import MvpSketch, { MvpSketchView } from "./MvpSketch";
import { draftText } from "@/lib/aiLanguage";
import MvpTests from "./MvpTests";
import { testsFor } from "@/lib/outsideTeam";
import DraftButton from "./DraftButton";
import PhaseGateSection from "../ide/PhaseGateSection";
import PhaseProgressStrip from "../../PhaseProgressStrip";

// Which section of this page each Uppstart step lives in (#320).
const STEP_ANCHOR: Record<UppstartPageStep, string> = {
  value_proposition_created: "vardeerbjudande",
  impact_model_created: "impactmodell",
  mvp_hypothesis: "hypotes",
  mvp_built: "minsta-version",
  mvp_tested: "tester",
  pilot_planned: "pilot",
};

const STRENGTH_STYLE: Record<EvidenceStrength, string> = {
  none: "border-muted-teal/30 bg-white text-dark-slate/70",
  weak: "border-amber-200 bg-amber-50 text-amber-800",
  some: "border-seagrass/30 bg-seagrass/5 text-dark-slate/80",
  strong: "border-seagrass/50 bg-seagrass/10 text-dark-slate",
};

// Uppstart (#320): test whether anyone wants it, fast. What we test, the
// smallest version, the people who tried it (with how strong a signal each
// gave) and the plan for the pilot — then the decision. One step at a time,
// like the Idé page. The
// gate says how strong the evidence is and encourages paying customers; it
// never stops a team that wants to go on.
export default async function UppstartOverviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: Locale; slug: string }>;
  searchParams: Promise<{ view?: string }>;
}) {
  const { locale, slug } = await params;
  const { view } = await searchParams;
  await notFoundUnlessVisible(slug);
  const session = await auth();
  // Open to read for everyone in the project's one place (#1073); "" is nobody, who may do nothing.
  const me = session?.user?.id ?? "";
  if (!me && !(await isOnePlace())) redirect("/login");
  // The phase page for every project (#309); only its AI parts need AI.
  const project = await prisma.project.findUnique({
    where: { slug },
    select: { id: true, phase: true, title: true, contentLocale: true, valueProposition: true, impactModel: true, leanCanvas: { select: { impact: true, problem: true } } },
  });
  if (!project) notFound();
  // Outside the team a gate is its outcome and date (Niklas, 2026-12-26).
  const reader = await workReader(project.id, me);
  const inside = reader.inside;
  // A restart (#313) reopens this phase's gate: only decisions since then count.
  const restartAt = await lastRestartAt(project.id);

  const [t, tCheck, tIdea, canEdit, aiConfigured, fillRow, brief, decision, done, autoDone, tests, evaluation, cards, plan, tGate, fieldLabels, isFounder, gate, gateBrief, gateDecision, valuePropositionAi, impactModelAi, leanCanvasAi] =
    await Promise.all([
      getTranslations({ locale, namespace: "UppstartOverview" }),
      getTranslations({ locale, namespace: "ProjectPhaseChecklist" }),
      getTranslations({ locale, namespace: "IdeaOverview" }),
      hasProjectRole(project.id, me, PROJECT_LEAD_ROLES),
      isAiProjectStartAvailable(me),
      prisma.phaseFill.findUnique({ where: { projectId_phase: { projectId: project.id, phase: "PILOT" } } }),
      latestInsight<GateBrief>(project.id, "PHASE_GATE"),
      prisma.phaseGateDecision.findFirst({ where: { projectId: project.id, fromPhase: { in: ["IDEA", "SPRINT"] }, outcome: "CONTINUE" }, orderBy: { createdAt: "desc" } }),
      prisma.initiativeChecklistItem.findMany({ where: { projectId: project.id, completedAt: { not: null } }, select: { itemKey: true } }),
      // The value proposition and the impact model are done by their own data.
      getAutoDoneKeys(project.id, slug),
      prisma.mvpTest.findMany({ where: { projectId: project.id }, orderBy: { createdAt: "asc" }, select: { id: true, who: true, happened: true, signal: true } }),
      prisma.pilotEvaluation.findUnique({ where: { projectSlug: slug }, select: { successCriteria: true } }),
      // This phase's cards (#312), shown under the step they're work for —
      // and older Idé cards for the two steps that moved here (#326).
      prisma.kanbanCard.findMany({
        where: {
          projectSlug: slug,
          OR: [{ phase: "PILOT", stepKey: { not: null } }, { phase: { in: ["IDEA", "SPRINT"] }, stepKey: { in: ["value_proposition_created", "impact_model_created"] } }],
        },
        orderBy: [{ column: "asc" }, { order: "asc" }],
        select: { id: true, title: true, column: true, stepKey: true, createdByAi: true, assigneeId: true },
      }),
      prisma.projectPlan.findUnique({ where: { projectSlug: slug } }),
      getTranslations({ locale, namespace: "PhaseGate" }),
      getCanvasFieldLabels(locale),
      hasProjectRole(project.id, me, ["FOUNDER"]),
      uppstartGateCriteria(project.id, slug),
      latestInsight<GateBrief>(project.id, "UPPSTART_GATE"),
      prisma.phaseGateDecision.findFirst({ where: { projectId: project.id, ...decidedSince(restartAt), fromPhase: "PILOT" }, orderBy: { createdAt: "desc" } }),
      getCanvasAiContext(project.id, "valueProposition"),
      getCanvasAiContext(project.id, "impactModel"),
      getCanvasAiContext(project.id, "leanCanvas"),
    ]);
  // AI only where the project uses it (#310): a project or phase set to
  // MANUAL sees no AI buttons and no claims that the AI drafted anything.
  const aiAvailable = aiConfigured && (await resolveAiMode({ projectId: project.id, feature: "project-plan", phase: "PILOT" })).mode !== "MANUAL";
  // "Föreslå med AI" per step (#322), only where that step isn't MANUAL.
  const stepAiModes = aiConfigured
    ? await Promise.all(UPPSTART_STEPS.map((stepKey) => resolveAiMode({ projectId: project.id, feature: "project-plan", stepKey, phase: "PILOT" })))
    : [];
  const stepAi = (key: UppstartStep) => canEdit && aiConfigured && stepAiModes[UPPSTART_STEPS.indexOf(key)]?.mode !== "MANUAL";

  // A live job keeps the page waiting; the 5-minute guess only applies without one (steg 9).
  const [fillJob, siteAdmin] = await Promise.all([fillJobState(project.id, "uppstart"), isSiteAdmin(me)]);
  const fill: UppstartFillStatus = fillRow ? parseUppstartStatus(fillRow.status, fillJob.active ? undefined : fillRow.updatedAt) : {};
  const doneKeys = new Set([...done.map((d) => d.itemKey), ...autoDone]);
  const shown: Record<string, boolean> = uppstartStepsDone(plan, tests.length, evaluation?.successCriteria);
  const stillInIdea = project.phase === "IDEA" || project.phase === "SPRINT";
  const writing = t("writing");
  const retry = (section: string) => (canEdit && aiAvailable ? <> <DraftButton slug={slug} section={section} label={t("retry")} /></> : null);
  const criterionLabel = (key: string) => tCheck(key as Parameters<typeof tCheck>[0]);
  const work = await getPhaseWork(slug, "PILOT");
  const decisionDate = (d: Date) => d.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "short", year: "numeric" });
  const evidence = gate.evidence;
  const evidenceBox = (
    <div className={`rounded-xl border px-4 py-3 text-sm ${STRENGTH_STYLE[evidence.strength]}`}>
      {evidence.total > 0 && (
        <p className="mb-1 font-medium">
          {t("evidenceCount", { count: evidence.total })}{" "}
          {MVP_SIGNALS.map((s) => `${MVP_SIGNAL_ICON[s]} ${evidence.counts[s]}`).join(" · ")}
        </p>
      )}
      <p>{t(`evidence_${evidence.strength}`)}</p>
    </div>
  );
  // Remount the editors when the saved text changes (an AI draft landing),
  // so a form opened on empty fields never saves blanks over it.
  const keyOf = (...v: (string | null | undefined)[]) => v.map((x) => x ?? "").join("|");
  const oldPlan = [
    ["goal", t("planGoal")],
    ["milestones", t("planMilestones")],
    ["resources", t("planResources")],
    ["risks", t("planRisks")],
  ] as const;
  const hasOldPlan = oldPlan.some(([f]) => plan?.[f]?.trim());

  // One step at a time, as in Idé (#206): the header's Uppstart bar is the
  // stepper (?step=<key>), PhaseSteps shows the step in focus. Everything a
  // step needs is open on it — the forms, the tests, its tasks — so nothing
  // has to be unfolded to see what to do.
  const filledCount = (row: unknown, fields: readonly string[]) =>
    fields.filter((f) => typeof (row as Record<string, unknown> | null)?.[f] === "string" && ((row as Record<string, string>)[f]).trim()).length;
  const steps: PhaseStep[] = UPPSTART_PAGE_STEPS.map((key) => {
    const hasContent =
      key === "value_proposition_created" ? filledCount(project.valueProposition, VALUE_PROPOSITION_FIELDS) > 0
      : key === "impact_model_created" ? filledCount(project.impactModel, IMPACT_MODEL_FIELDS) > 0
      : key === "mvp_hypothesis" ? !!plan?.hypothesis?.trim()
      : key === "mvp_built" ? !!plan?.mvpType || !!plan?.mvpDescription?.trim()
      : key === "mvp_tested" ? tests.length > 0
      : !!(plan?.pilotWhere || plan?.pilotWho || plan?.pilotDuration || evaluation?.successCriteria);
    const status: PhaseStep["status"] = doneKeys.has(key) || !!shown[key] ? "done" : hasContent ? "started" : "empty";
    return { key, anchor: STEP_ANCHOR[key], status, label: criterionLabel(key) };
  });
  const inUppstart = project.phase === "PILOT";
  if (inUppstart) steps.push({ key: "gate", anchor: "fasgrind", status: gateDecision ? "done" : "empty", label: t("gateHeading") });
  // #840: in the three-column workspace the step's tasks are in the right column.
  const threeColumns = await hasThreeColumns(me);
  const assigneeIds = [...new Set(cards.map((c) => c.assigneeId).filter((id): id is string => !!id))];
  const assigneeRows = threeColumns && assigneeIds.length ? await prisma.user.findMany({ where: { id: { in: assigneeIds } }, select: { id: true, name: true, image: true } }) : [];
  const cardsByStep: Record<string, StepCard[]> = {};
  for (const c of cards) {
    if (!c.stepKey) continue;
    const a = assigneeRows.find((u) => u.id === c.assigneeId);
    (cardsByStep[c.stepKey] ??= []).push({ id: c.id, title: c.title, column: c.column, assigneeId: c.assigneeId, assignee: a ? { name: a.name, image: a.image } : null });
  }
  const stepTasks = (key: UppstartPageStep) => {
    if (threeColumns) return null;
    const mine = cards.filter((c) => c.stepKey === key);
    const open = mine.filter((c) => c.column !== "DONE");
    if (!mine.length) return null;
    return (
      <div className="mt-6 border-t border-muted-teal/20 pt-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-dark-slate">{t("stepTasksHeading")}</h3>
          <Link href={`/projects/${slug}/kanban`} className="text-xs font-medium text-dark-slate/50 hover:text-coral">
            {t("openBoard")}
          </Link>
        </div>
        {open.length ? (
          <ul className="flex flex-col divide-y divide-muted-teal/15">
            {open.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 py-2 text-sm text-dark-slate/80">
                <span>☐ {c.title}</span>
                {c.createdByAi && aiAvailable && <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-seagrass">{t("aiDraft")}</span>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-seagrass">✓ {t("stepTasksDone")}</p>
        )}
      </div>
    );
  };
  // The words around the three fields, in the project's language.
  const { hypWe, hypWant, hypKnow } = draftText(project.contentLocale);
  const hypothesisWords = { hypWe, hypWant, hypKnow };
  // Help that needs no AI (#322): tips for the kind of smallest version
  // picked (or every kind, before one is), and a fixed test script.
  const tipTypes = plan?.mvpType ? [plan.mvpType] : MVP_TYPES;
  const mvpTips = (
    <div className="mt-6 border-t border-muted-teal/20 pt-4">
      <h3 className="mb-2 text-sm font-semibold text-dark-slate">{plan?.mvpType ? t("tipsHeadingFor", { type: t(`mvpType_${plan.mvpType}`) }) : t("tipsHeading")}</h3>
      <div className={`grid gap-3 ${tipTypes.length > 1 ? "sm:grid-cols-2" : ""}`}>
        {tipTypes.map((m) => (
          <div key={m}>
            {tipTypes.length > 1 && <p className="text-xs font-semibold uppercase tracking-wide text-dark-slate/50">{t(`mvpType_${m}`)}</p>}
            <ul className="mt-1 list-disc pl-5 text-sm text-dark-slate/75">
              {[1, 2, 3].map((n) => <li key={n}>{t(`tip_${m}_${n}`)}</li>)}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
  const testScript = (
    <div className="mt-6 border-t border-muted-teal/20 pt-4 text-sm text-dark-slate/75">
      <h3 className="mb-2 text-sm font-semibold text-dark-slate">{t("scriptHeading")}</h3>
      <ol className="list-decimal pl-5">
        {[1, 2, 3, 4, 5].map((n) => <li key={n}>{t(`scriptQ${n}`)}</li>)}
      </ol>
      <p className="mt-2 font-medium text-dark-slate">💰 {t("scriptAskFixed")}</p>
    </div>
  );
  // The sketch (#323): the photo is a private project file, only for members.
  const isMember = await isRealMember(project.id, me);
  const sketchImageUrl = isMember && plan?.mvpSketchImageKey ? `/api/files/${plan.mvpSketchImageKey}` : null;
  // In the three-column workspace the intro is under the heading (OverviewSection's lead).
  const stepIntro = (text: string) => threeColumns ? null : <p className="mb-4 text-center text-sm text-dark-slate/70 in-[[data-one]]:text-left in-[[data-one]]:text-[16px]">{text}</p>;
  const tPhase = await getTranslations({ locale, namespace: "ProjectPhase" });
  const kicker = (key: string) => t("stepOf", { phase: tPhase("PILOT"), n: steps.findIndex((s) => s.key === key) + 1, total: steps.filter((s) => s.key !== "gate").length });
  const focusBox = <FocusBox heading={t("focusHeading")} items={brief?.content.nextFocus ?? []} note={decision && reader.reads(decision.createdAt) ? decision.note : null} />;
  const draftCta =
    !fillRow && canEdit && aiAvailable && !stillInIdea ? (
      <DraftCta text={t("draftIntro")}>
        <DraftButton slug={slug} label={t("draftAll")} variant="primary" />
      </DraftCta>
    ) : null;

  return (
    <div data-phase-page className="flex flex-col gap-5 pt-3 pb-6">
      {/* Same layout rules as the Idé page: 64rem, lined up with the
          header's phase menu once PhaseSteps has measured it. */}
      {/* As on the Idé page: 64rem, except the big canvases ([data-wide]), which use the width there is. */}
      <style data-keep>{`[data-phase-page] > * { width: 100%; max-width: 64rem; margin-inline: auto; } [data-phase-page] > [data-wide] { max-width: 110rem; } [data-phase-page][data-aligned] > * { max-width: none; margin-inline: 0; margin-left: var(--align-left); width: var(--align-width); } [data-phase-page][data-aligned] > [data-wide] { margin-left: var(--wide-left); width: var(--wide-width); }`}</style>
      <div data-keep className="contents">
        <PhaseProgressStrip projectId={project.id} slug={slug} viewing="PILOT" />
        <FillJobBar inProgress={isUppstartFillInProgress(fill)} job={fillJob} canCancel={canEdit || siteAdmin} path={`/projects/${slug}/uppstart`} />
        <PhasePendingNote projectId={project.id} slug={slug} phase="PILOT" />
      </div>
      {stillInIdea && (
        <p data-keep className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {t("stillInIdea")}{" "}
          <Link href={`/projects/${slug}/ide?step=gate`} className="font-semibold underline underline-offset-2">
            {t("toGate")}
          </Link>
        </p>
      )}
      {isUppstartFillInProgress(fill) && (
        <p data-keep className="rounded-xl border border-seagrass/30 bg-seagrass/5 px-4 py-3 text-sm text-dark-slate/75">{t("introWriting")}</p>
      )}
      {/* The whole phase at once; beside the steps in the three-column workspace, where each step has its own box. */}
      {draftCta && !threeColumns && <div data-keep>{draftCta}</div>}
      {fill.tasks === "failed" && (
        <p data-keep className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {t("failedTasks")}
          {retry("tasks")}
        </p>
      )}

      <div data-overview className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-dark-slate">{t("heading")}</h1>
          <p className="mt-1 text-sm text-dark-slate/60">{fillRow && aiAvailable ? `${t("intro")} ${t("introAi")}` : t("intro")}</p>
        </div>
      </div>

      <div data-step="value_proposition_created" data-wide className="flex flex-col gap-5">
        <OverviewSection
          bare
          id="vardeerbjudande"
          introKey="valueProposition"
          title={criterionLabel("value_proposition_created")} kicker={kicker("value_proposition_created")} lead={t("valuePropositionIntro")}
          fill={fill.valueProposition}
          writingLabel={writing}
          failedNote={<>{tIdea("failedCanvas")}{retry("valueProposition")}</>}
          after={
            <>
              {stepTasks("value_proposition_created")}
              {valuePropositionAi.aiAvailable && (
                <CanvasAiBar below projectSlug={slug} entity="valueProposition" stepKey={valuePropositionAi.stepKey} mode={valuePropositionAi.mode} canEdit={canEdit} />
              )}
            </>
          }
        >
          {stepIntro(t("valuePropositionIntro"))}
          <CanvasIterateProvider enabled={canEdit && valuePropositionAi.aiAvailable && valuePropositionAi.mode !== "MANUAL"}>
            <ValuePropositionGrid projectSlug={slug} canvas={project.valueProposition} canEdit={canEdit} provenance={valuePropositionAi.provenance} suggestions={valuePropositionAi.suggestions} />
          </CanvasIterateProvider>
        </OverviewSection>
      </div>

      <div data-step="mvp_hypothesis" className="flex flex-col gap-5">
        {!threeColumns && focusBox}
        <OverviewSection id="hypotes" introKey="mvpHypothesis" title={criterionLabel("mvp_hypothesis")} kicker={kicker("mvp_hypothesis")} lead={t("hypothesisIntro")} fill={fill.mvp} writingLabel={writing} failedNote={<>{t("failedMvp")}{retry("mvp")}</>}>
          {stepIntro(t("hypothesisIntro"))}
          <HypothesisFields key={keyOf(plan?.hypothesis)} slug={slug} value={plan?.hypothesis ?? null} words={hypothesisWords} canEdit={canEdit} />
          {stepTasks("mvp_hypothesis")}
          {stepAi("mvp_hypothesis") && <StepAiHelp slug={slug} step="mvp_hypothesis" words={hypothesisWords} />}
        </OverviewSection>
        {threeColumns && focusBox}
      </div>

      <div data-step="mvp_built" className="flex flex-col gap-5">
        <OverviewSection id="minsta-version" introKey="mvpBuilt" title={criterionLabel("mvp_built")} kicker={kicker("mvp_built")} lead={t("mvpIntro")} fill={fill.mvp} writingLabel={writing} failedNote={<>{t("failedMvp")}{retry("mvp")}</>}>
          {stepIntro(t("mvpIntro"))}
          <PlanFields
            key={keyOf(plan?.mvpType, plan?.mvpDescription)}
            slug={slug}
            canEdit={canEdit}
            fields={[
              { key: "mvpType", label: t("mvpTypeLabel"), value: plan?.mvpType ?? null, options: MVP_TYPES.map((m) => ({ value: m, label: t(`mvpType_${m}`), hint: t(`mvpTypeHint_${m}`) })) },
              { key: "mvpDescription", label: t("mvpDescriptionLabel"), value: plan?.mvpDescription ?? null, placeholder: t("mvpDescriptionPlaceholder"), rows: 3 },
            ]}
          />
          <div className="mt-6 border-t border-muted-teal/20 pt-4">
            <h3 className="mb-1 text-base font-semibold text-dark-slate">{t("sketchHeading")}</h3>
            <p className="mb-3 text-sm text-dark-slate/70">{t("sketchIntro")}</p>
            <MvpSketch
              slug={slug}
              projectId={project.id}
              initialScene={plan?.mvpSketch ?? null}
              initialVersion={plan?.mvpSketchVersion ?? 1}
              imageUrl={sketchImageUrl}
              isMember={isMember}
            />
          </div>
          {mvpTips}
          {stepTasks("mvp_built")}
          {stepAi("mvp_built") && <StepAiHelp slug={slug} step="mvp_built" words={hypothesisWords} />}
        </OverviewSection>
      </div>

      <div data-step="mvp_tested" className="flex flex-col gap-5">
        <OverviewSection id="tester" introKey="mvpTested" title={criterionLabel("mvp_tested")} kicker={kicker("mvp_tested")} lead={t("testsIntro", { min: MIN_MVP_TESTS })} writingLabel={writing}>
          {stepIntro(t("testsIntro", { min: MIN_MVP_TESTS }))}
          <div className="mb-4">{evidenceBox}</div>
          <MvpTests slug={slug} tests={testsFor(inside, tests)} canEdit={canEdit} />
          {stepAi("mvp_tested") && tests.length >= MIN_MVP_TESTS && <TestSummaryHelp slug={slug} />}
          <MvpSketchView initialScene={plan?.mvpSketch ?? null} imageUrl={sketchImageUrl} />
          {testScript}
          {stepTasks("mvp_tested")}
          {stepAi("mvp_tested") && <StepAiHelp slug={slug} step="mvp_tested" words={hypothesisWords} />}
        </OverviewSection>
      </div>

      <div data-step="impact_model_created" data-wide className="flex flex-col gap-5">
        <OverviewSection
          bare
          id="impactmodell"
          introKey="impactModel"
          title={criterionLabel("impact_model_created")} kicker={kicker("impact_model_created")} lead={t("impactModelIntro")}
          fill={fill.impactModel}
          writingLabel={writing}
          failedNote={<>{tIdea("failedCanvas")}{retry("impactModel")}</>}
          after={
            <>
              {stepTasks("impact_model_created")}
              {impactModelAi.aiAvailable && (
                <CanvasAiBar below projectSlug={slug} entity="impactModel" stepKey={impactModelAi.stepKey} mode={impactModelAi.mode} canEdit={canEdit} />
              )}
            </>
          }
        >
          {stepIntro(t("impactModelIntro"))}
          <CanvasIterateProvider enabled={canEdit && impactModelAi.aiAvailable && impactModelAi.mode !== "MANUAL"}>
            <ImpactModelChain
              projectSlug={slug}
              model={project.impactModel}
              canvasImpact={project.leanCanvas?.impact ?? null}
              legacyProblem={project.leanCanvas?.problem?.trim() || null}
              canEdit={canEdit}
              ai={impactModelAi}
              canvasAi={leanCanvasAi}
            />
          </CanvasIterateProvider>
        </OverviewSection>
      </div>

      <div data-step="pilot_planned" className="flex flex-col gap-5">
        <OverviewSection id="pilot" introKey="pilotPlanned" title={criterionLabel("pilot_planned")} kicker={kicker("pilot_planned")} lead={t("pilotIntro")} fill={fill.plan} writingLabel={writing} failedNote={<>{t("failedPlan")}{retry("plan")}</>}>
          {stepIntro(t("pilotIntro"))}
          <PlanFields
            key={keyOf(plan?.pilotWhere, plan?.pilotWho, plan?.pilotDuration, plan?.pilotTeam, plan?.pilotBudget, evaluation?.successCriteria)}
            slug={slug}
            canEdit={canEdit}
            fields={[
              { key: "pilotWhere", label: t("pilotWhereLabel"), value: plan?.pilotWhere ?? null, placeholder: t("pilotWherePlaceholder") },
              { key: "pilotWho", label: t("pilotWhoLabel"), value: plan?.pilotWho ?? null, placeholder: t("pilotWhoPlaceholder") },
              { key: "pilotDuration", label: t("pilotDurationLabel"), value: plan?.pilotDuration ?? null, placeholder: t("pilotDurationPlaceholder"), rows: 1 },
              { key: "successCriteria", label: t("successCriteriaLabel"), value: evaluation?.successCriteria ?? null, placeholder: t("successCriteriaPlaceholder"), rows: 3 },
              { key: "pilotTeam", label: t("pilotTeamLabel"), value: plan?.pilotTeam ?? null, placeholder: t("pilotTeamPlaceholder") },
              { key: "pilotBudget", label: t("pilotBudgetLabel"), value: plan?.pilotBudget ?? null, placeholder: t("pilotBudgetPlaceholder") },
            ]}
          />
          {stepTasks("pilot_planned")}
          {stepAi("pilot_planned") && (
            <StepAiHelp
              slug={slug}
              step="pilot_planned"
              words={hypothesisWords}
              current={{
                pilotWhere: plan?.pilotWhere ?? null,
                pilotWho: plan?.pilotWho ?? null,
                pilotDuration: plan?.pilotDuration ?? null,
                pilotTeam: plan?.pilotTeam ?? null,
                pilotBudget: plan?.pilotBudget ?? null,
                successCriteria: evaluation?.successCriteria ?? null,
              }}
            />
          )}
          {hasOldPlan && (
            <details className="mt-5 border-t border-muted-teal/20 pt-4">
              <summary className="cursor-pointer text-sm font-medium text-dark-slate/60">{t("oldPlanHeading")}</summary>
              <div className="mt-3">
                <FieldGrid empty="" fields={oldPlan.map(([f, label]) => ({ key: f, label, value: plan?.[f] }))} />
              </div>
            </details>
          )}
        </OverviewSection>
      </div>

      {inUppstart ? (
        <div data-step="gate">
          <OverviewSection id="fasgrind" introKey="uppstartGate" kicker={tPhase("PILOT")} title={t("gateHeading")} writingLabel={writing}>
            <div className="mb-5">{evidenceBox}</div>
            <PhaseGateSection
              gate="uppstart"
              slug={slug}
              criteria={gate.criteria.map((c) => ({ ...c, label: criterionLabel(c.key) }))}
              countNote={{ key: "mvp_tested", text: tGate("uppstart.testsOf", { count: evidence.total, min: MIN_MVP_TESTS }) }}
              brief={inside ? (gateBrief?.content ?? null) : null}
              lastDecision={
                gateDecision
                  ? { outcome: gateDecision.outcome, date: decisionDate(gateDecision.createdAt), missing: inside ? gateDecision.missing.map(criterionLabel) : [], openTaskCount: inside ? gateDecision.openTaskCount : null }
                  : null
              }
              fieldLabels={fieldLabels}
              work={gateWork(work, criterionLabel)}
              canEdit={canEdit}
              isFounder={isFounder}
              aiAvailable={aiAvailable}
            />
          </OverviewSection>
        </div>
      ) : (
        gateDecision?.outcome === "CONTINUE" && (
          <div data-keep>
            <GateClosed text={t("gateClosed", { date: decisionDate(gateDecision.createdAt) })} href={`/projects/${slug}/lansering`} linkLabel={t("gateClosedLink")} />
          </div>
        )
      )}
      {/* No dropdown of cards in the title row: each step lists its own tasks, open. */}
      {threeColumns && (
        <div data-keep className="contents">
          <PhaseStepAside
            slug={slug}
            defaultStep={(steps.find((st) => st.status !== "done") ?? steps[0])?.key ?? null}
            cardsByStep={cardsByStep}
            noTasks={["gate"]}
            canEdit={canEdit}
            me={isMember ? me : null}
            tools={draftCta}
          />
        </div>
      )}
      <PhaseSteps steps={steps} initialView={view === "all" ? "all" : "steps"} slug={slug} cardsByStep={{}} canEdit={false} />
    </div>
  );
}
