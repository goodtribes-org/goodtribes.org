// Initiative lifecycle phases, per PRD.md 4d. Ordered idea -> impact;
// transitions only ever move forward one step at a time (see
// ProjectPhaseAdvance and PhaseTransition).
//
// IDEA and SPRINT are merged into a single "Idé" step in the UI (PRD 4d,
// vX.X) — both enum values are kept in the database (no migration, same
// approach as the v4.7 rollback: build on the existing data model rather
// than a risky schema change), but SPRINT is never a new project's target
// phase anymore (see getNextPhase) and its label/checklist are folded into
// IDEA's everywhere. Use DISPLAY_PHASES for anything that renders the
// visible journey (steppers, filters) so SPRINT doesn't show as a
// duplicate step; PROJECT_PHASES stays the full 7-value source of truth
// for label/color lookups of a project's actual stored phase.
export const PROJECT_PHASES = [
  { value: "IDEA", label: "Dröm", color: "bg-dry-sage/40 text-dark-slate/70" },
  { value: "SPRINT", label: "Dröm", color: "bg-dry-sage/40 text-dark-slate/70" },
  { value: "PILOT", label: "Uppstart", color: "bg-orange-100 text-orange-800" },
  { value: "PRODUCTION", label: "Lansering", color: "bg-blue-100 text-blue-800" },
  { value: "ESTABLISH", label: "Etablera", color: "bg-teal-100 text-teal-800" },
  { value: "SCALE", label: "Skala", color: "bg-purple-100 text-purple-800" },
  { value: "IMPACT", label: "Impact", color: "bg-green-100 text-green-800" },
] as const;

export type ProjectPhaseValue = (typeof PROJECT_PHASES)[number]["value"];

export const PROJECT_PHASE_LABEL: Record<string, string> = Object.fromEntries(
  PROJECT_PHASES.map((p) => [p.value, p.label])
);

export const PROJECT_PHASE_COLOR: Record<string, string> = Object.fromEntries(
  PROJECT_PHASES.map((p) => [p.value, p.color])
);

// The visible journey — 6 steps, SPRINT folded into IDEA. Use for any
// stepper/filter UI; use PROJECT_PHASES for raw per-value label/color
// lookups instead.
export const DISPLAY_PHASES = PROJECT_PHASES.filter((p) => p.value !== "SPRINT");

// A project's stored phase, mapped onto its visible DISPLAY_PHASES entry
// (SPRINT displays as IDEA's step).
export function toDisplayPhase(phase: ProjectPhaseValue): Exclude<ProjectPhaseValue, "SPRINT"> {
  return phase === "SPRINT" ? "IDEA" : phase;
}

// Each visible phase's one-page overview (the AI-guided journey, flag
// ai-project-start) — relative to /projects/[slug]/. Lansering is
// PRODUCTION; Impact's page isn't /impact because that's the impact tool.
export const PHASE_OVERVIEW_PATH: Record<Exclude<ProjectPhaseValue, "SPRINT">, string> = {
  IDEA: "ide",
  PILOT: "uppstart",
  PRODUCTION: "lansering",
  ESTABLISH: "etablera",
  SCALE: "skala",
  IMPACT: "impactfasen",
};

// Starta om från en tidigare fas (#313; lib/phaseRestart.ts). Where a phase
// sits in the visible order, the earlier ones a project can restart from, and
// whether a move goes backwards.
export function phaseIndex(phase: ProjectPhaseValue): number {
  return DISPLAY_PHASES.findIndex((p) => p.value === toDisplayPhase(phase));
}

export function earlierPhases(phase: ProjectPhaseValue): ProjectPhaseValue[] {
  return DISPLAY_PHASES.slice(0, Math.max(0, phaseIndex(phase))).map((p) => p.value as ProjectPhaseValue);
}

export const isMoveBack = (from: ProjectPhaseValue | null, to: ProjectPhaseValue) => !!from && phaseIndex(to) < phaseIndex(from);

export function overviewPathFor(phase: ProjectPhaseValue): string {
  return PHASE_OVERVIEW_PATH[toDisplayPhase(phase)];
}

const VALID_PROJECT_PHASE_VALUES: readonly string[] = PROJECT_PHASES.map((p) => p.value);

export function isValidProjectPhase(value: string): value is ProjectPhaseValue {
  return VALID_PROJECT_PHASE_VALUES.includes(value);
}

// Returns the immediately-next phase in the sequence, or null if already at
// the terminal phase (IMPACT). Transitions never skip steps or go backwards
// (PRD 4d: "Övergångar sker endast framåt"). IDEA and SPRINT both advance
// straight to PILOT — one click out of the merged "Idé" step, regardless of
// which of the two underlying values a project happens to be stored at.
export function getNextPhase(current: ProjectPhaseValue): ProjectPhaseValue | null {
  if (current === "IDEA" || current === "SPRINT") return "PILOT";
  const index = PROJECT_PHASES.findIndex((p) => p.value === current);
  const next = PROJECT_PHASES[index + 1];
  return next ? next.value : null;
}

// Checklist sub-steps within every phase (PRD 4d) — a UI progress checklist,
// not separate phase values. Inviting people is not a step: it's a question
// right after a project starts and a button by the project title (#201).
//
// An item with `parentKey` set is a sub-step of the item with that key —
// PhaseMenuBar numbers it as a sub-number (e.g. 2.3.1) of its parent's
// top-level number instead of getting its own, and it must sit immediately
// after its parent in the array (source order defines the grouping). This
// replaced a one-off hardcoded "SPRINT's items are IDEA item 5's sub-steps"
// special case in PhaseMenuBar with a reusable mechanism — used below both
// for the Design Sprint's 5 steps (2.3.x) and for 4.3's two funding items.
//
// SPRINT's own items now live inline inside PILOT (moved there so Design
// Sprint shows under Fas 2/Uppstart, not Fas 1/Idé); the SPRINT array here
// is kept empty only so this stays a complete Record<ProjectPhaseValue, ...>
// for type purposes and so getChecklistForPhase(SPRINT) — called for
// projects whose stored raw phase is still literally "SPRINT" — can keep
// returning IDEA's list, the same visible step per toDisplayPhase.
//
// 2026-09-03 restructuring also dropped 7 itemKeys with no home in the new
// structure: sprint_lean_canvas, todo_created, collaborators_invited,
// team_formed, resources_secured, pilot_model_adjusted, quality_assured.
// Their InitiativeChecklistItem rows are left in place, unread — same
// intentional-orphan pattern as the TimeLog table (see root CLAUDE.md).
//
// The same restructuring briefly added a checkable "X guiden" item as each
// phase's first step (pilot_guide_read etc.) — removed again the same day:
// every phase's dropdown already has a guide link above the checklist (see
// PhaseMenuBar's guideLinkLabel), so the checklist item was redundant and
// did nothing a click couldn't already do.
//
// 2026-09-04 audit: every item from PILOT onward used to fall back to the
// generic PhaseGuide's bare checkbox (no `href`) unless it happened to have
// a dedicated tool — unlike IDEA, whose bespoke IdeaGuide embeds a real tool
// per step. Given every item an `href` this pass: some point at existing
// tools that were built but never linked from the checklist (core_team_formed
// -> members' role manager, rough_budget_estimated/pilot_scope_defined ->
// project-plan, stable_operations_funding/funding_secured -> funding, the
// Design Sprint's 5 sub-steps -> sprints), and four brand-new single-row
// "formalization document" tools were added (same shape as ProjectPlan/
// LaunchPlan — see planning-tools.prisma) for items that had no home at all:
// PilotEvaluation (pilot-evaluation), EstablishmentPlan (establishment-plan),
// ScalingPlan (scaling-plan), ImpactFollowup (impact-followup).
//
// 2026-09-21: review_council_deep_review's missing href (the one exception
// left above) is filled in — ReviewCouncilRequest is the new per-project
// "request a review" flow into Granskningsrådet, which was platform-wide
// only until now (see review-request/page.tsx and
// granskningsradet/forfragningar/page.tsx).
export const INITIATIVE_CHECKLIST_ITEMS: Record<
  ProjectPhaseValue,
  { key: string; label: string; href?: string; parentKey?: string }[]
> = {
  // Order (one phase page, 2026-10-03; #326 moved the value proposition and
  // the impact model to Uppstart): understand the problem and the idea — the
  // description, the canvas, the global goals, then the work (interviews,
  // scan).
  IDEA: [
    { key: "dream_defined", label: "Beskriv projektet" },
    { key: "lean_canvas_created", label: "Bygg vidare på drömmen", href: "lean-canvas" },
    { key: "ai_reviewed", label: "Välj SDG" },
    { key: "target_audience_interviews", label: "Målgruppsintervjuer", href: "interviews" },
    { key: "market_scan_partners", label: "Omvärldsbevakning", href: "market-scan" },
  ],
  SPRINT: [],
  // Uppstart (#320, #326): shape the solution and test whether anyone wants
  // it — the value proposition, what we test, the smallest version, the
  // tests, the impact model (the change you want to see, the ground for the
  // success criteria) and the pilot plan. The steps live on the Uppstart page.
  PILOT: [
    { key: "value_proposition_created", label: "Värdeerbjudande", href: "value-proposition" },
    { key: "mvp_hypothesis", label: "Vad testar vi?" },
    { key: "mvp_built", label: "Vår minsta version" },
    { key: "mvp_tested", label: "Låt dem prova" },
    { key: "impact_model_created", label: "Impactmodell", href: "impact-model" },
    { key: "pilot_planned", label: "Beslut och plan för piloten" },
  ],
  // Lansering (#327): run the pilot, learn and decide (lib/pilot.ts). The
  // keys are the old ones, so ticks and cards carry over; the go/no-go is
  // the phase gate, success criteria are set in Uppstart, impact metrics
  // are part of starting the pilot, and Arbetsflöden moved to Etablera.
  PRODUCTION: [
    { key: "pilot_success_criteria", label: "Starta piloten" },
    { key: "pilot_executed_documented", label: "Följ piloten" },
    { key: "pilot_results_collected", label: "Vad visade piloten?" },
    { key: "launch_marketing_plan_created", label: "Plan framåt" },
  ],
  // Etablera (#329): get it running on its own (lib/establish.ts). Old keys,
  // so ticks and cards carry over; the process, the workflows and the
  // playbook are one document now, funding is one step, and the review
  // council's review is asked for in the gate.
  ESTABLISH: [
    { key: "playbook_documented", label: "Så här gör vi" },
    { key: "stable_operations_funding", label: "Pengar som räcker" },
    { key: "partnerships_formalized", label: "Samarbeten" },
    { key: "supporter_base_built", label: "Människor runt projektet" },
  ],
  // Skala (#331): reach more people, in a way that holds (lib/scaling.ts).
  SCALE: [
    { key: "scaling_goals_set", label: "Vilka fler och var?" },
    { key: "scale_vs_fork_decided", label: "Hur ni växer" },
    { key: "core_defined", label: "Kärnan" },
    { key: "local_teams_or_license", label: "Första nya platsen" },
    { key: "expansion_capital_secured", label: "Pengar för att växa" },
  ],
  // Impact (#334): show honestly what you achieved, without administration
  // (lib/impactStory.ts).
  IMPACT: [
    { key: "sdg_impact_measured", label: "Er berättelse" },
    { key: "voice_shared", label: "En röst" },
    { key: "impact_externally_verified", label: "Vem har sett det?" },
    { key: "results_celebrated", label: "Tacka och dela" },
    { key: "next_step_decided", label: "Vad händer nu?" },
  ],
};

// The checklist for a project's stored phase. SPRINT (a project's raw
// stored phase can still literally be this, pre-existing data) returns
// IDEA's list — same visible "Idé" step per toDisplayPhase. Design Sprint's
// own steps now render under PILOT (Fas 2/Uppstart), not here.
export function getChecklistForPhase(phase: ProjectPhaseValue) {
  if (phase === "SPRINT") return INITIATIVE_CHECKLIST_ITEMS.IDEA;
  return INITIATIVE_CHECKLIST_ITEMS[phase];
}

// The (display) phase a step belongs to: step keys are unique across the
// phases, so a step's own key says where a card for it belongs and which
// phase page it's on (#852 follow-up: cards from Uppstart to Impact were
// saved as Dröm). Null for an unknown key.
export function phaseOfStep(stepKey: string | null | undefined): Exclude<ProjectPhaseValue, "SPRINT"> | null {
  if (!stepKey) return null;
  for (const p of DISPLAY_PHASES) {
    if (getChecklistForPhase(p.value).some((i) => i.key === stepKey)) return p.value as Exclude<ProjectPhaseValue, "SPRINT">;
  }
  return null;
}

// Numbers a phase's checklist ("2.3", "2.3.1", "4.3", "4.3.2", …) from a
// running top-level/sub-level counter. An item with `parentKey` set is a
// sub-step of the item immediately before it that lacks one — it gets the
// parent's top-level number with a sub-number appended, instead of its own
// top-level number. Source order defines the grouping, same as the data in
// INITIATIVE_CHECKLIST_ITEMS itself.
export function numberChecklist(items: { key: string; parentKey?: string }[], phaseNumber: number): string[] {
  let topLevel = 0;
  let sub = 0;
  return items.map((item) => {
    if (item.parentKey) {
      sub += 1;
      return `${phaseNumber}.${topLevel}.${sub}`;
    }
    topLevel += 1;
    sub = 0;
    return `${phaseNumber}.${topLevel}`;
  });
}

// One fixed color per phase, used everywhere a phase is drawn (the phase
// bars in PhaseMenuBar/PhaseProgressStrip, PhaseChecklistWidget's progress
// bar, the new homepage's journey section) so the same phase always reads as
// the same color. The warm-to-green scale from the new homepage design
// (2026-09-29, docs/plans/fasframsteg-och-overblick.md): yellow → orange →
// red while the idea is being built, green once it's established and
// growing. Deliberately separate from PROJECT_PHASES' own `color` field
// above, which is a pastel Tailwind badge class for a different use.
export const PHASE_COLORS: Record<ProjectPhaseValue, string> = {
  IDEA: "#F5B82E",
  SPRINT: "#F5B82E",
  PILOT: "#F29A2A",
  PRODUCTION: "#EE7A26",
  ESTABLISH: "#E8531F",
  SCALE: "#1FA37A",
  IMPACT: "#0F7A55",
};

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  const value = parseInt(clean, 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
