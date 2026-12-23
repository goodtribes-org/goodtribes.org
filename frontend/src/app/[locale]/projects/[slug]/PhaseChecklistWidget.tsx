"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { toggleChecklistItem } from "./(workspace)/edit/actions";
import { DISPLAY_PHASES, getChecklistForPhase, phaseIndex, type ProjectPhaseValue } from "@/lib/projectPhase";
import { ASIDE_HEADING } from "./pageStyle";

interface Props {
  slug: string;
  phase: ProjectPhaseValue;
  completedKeys: string[];
  // Done because the project's data shows it (lib/projectSignals.ts) — same
  // as PhaseMenuBar, so the widget and the bars always agree.
  autoDoneKeys?: string[];
  canEdit: boolean;
  // The last phase-gate decision, already worded ("Gå vidare, 12 sep").
  lastDecision?: string | null;
}

// Where the project is, in the page's right column (#962): the six phases in
// the project's colour, what goes on now, and the phase's checklist one click
// away: the same InitiativeChecklistItem rows and toggleChecklistItem action
// as PhaseMenuBar (leads tick them).
export default function PhaseChecklistWidget({ slug, phase, completedKeys, autoDoneKeys = [], canEdit, lastDecision }: Props) {
  const tPhase = useTranslations("ProjectPhase");
  const tWidget = useTranslations("PhaseChecklistWidget");
  const tChecklist = useTranslations("ProjectPhaseChecklist");
  const [ticked, setTicked] = useState<Set<string>>(new Set(completedKeys));
  const [isPending, startTransition] = useTransition();
  // What's going on now is the point; the full checklist is one click away.
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    setTicked(new Set(completedKeys));
  }, [completedKeys]);
  const auto = useMemo(() => new Set(autoDoneKeys), [autoDoneKeys]);
  const doneKeys = useMemo(() => new Set([...ticked, ...auto]), [ticked, auto]);

  const checklist = getChecklistForPhase(phase);
  if (!checklist || checklist.length === 0) return null;

  const at = phaseIndex(phase);
  const current = checklist.find((item) => !doneKeys.has(item.key));

  function handleToggle(itemKey: string, done: boolean) {
    if (!canEdit || auto.has(itemKey)) return;
    setTicked((prev) => {
      const next = new Set(prev);
      if (done) next.add(itemKey);
      else next.delete(itemKey);
      return next;
    });
    startTransition(() => toggleChecklistItem(slug, phase, itemKey, done));
  }

  return (
    <div>
      <h2 className={ASIDE_HEADING}>{tWidget("heading")}</h2>
      <ol className="mt-3 grid grid-cols-3 gap-x-1.5 gap-y-3">
        {DISPLAY_PHASES.map((p, i) => (
          <li key={p.value} aria-current={i === at ? "step" : undefined} className={`border-t-[5px] pt-1 text-sm ${i <= at ? "border-[color:var(--c)] font-bold text-dark-slate" : "border-dark-slate/15 text-[#4A514D]"}`}>
            {i < at && <Check className="mr-0.5 inline h-3.5 w-3.5" aria-label={tWidget("phaseDone")} />}
            {tPhase(p.value)}
          </li>
        ))}
      </ol>
      <p className="mt-3 text-base leading-snug text-dark-slate">
        {current ? tWidget.rich("now", { step: tChecklist(current.key), b: (c) => <b>{c}</b> }) : tWidget("allDone")}
      </p>
      {lastDecision && <p className="mt-1 text-sm text-dark-slate/75">{tWidget.rich("lastDecision", { decision: lastDecision, b: (c) => <b>{c}</b> })}</p>}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="mt-1 inline-flex min-h-9 items-center text-sm font-semibold text-dark-slate/75 underline underline-offset-4 hover:text-dark-slate"
      >
        {expanded ? tWidget("hideChecklist") : tWidget("showChecklist")}
      </button>
      {expanded && (
      <div className="mt-2 flex flex-col gap-2 max-h-72 overflow-y-auto">
        {checklist.map((item) => {
          const done = doneKeys.has(item.key);
          return (
            <label
              key={item.key}
              className={`flex items-start gap-2 ${canEdit ? "cursor-pointer" : "cursor-default"}`}
            >
              <input
                type="checkbox"
                checked={done}
                disabled={isPending || !canEdit || auto.has(item.key)}
                onChange={(e) => handleToggle(item.key, e.target.checked)}
                className="accent-seagrass w-4 h-4 mt-0.5 flex-shrink-0"
              />
              <span className={`text-sm leading-snug ${done ? "text-dark-slate/60 line-through" : "text-dark-slate/80"}`}>
                {tChecklist(item.key)}
              </span>
            </label>
          );
        })}
      </div>
      )}
    </div>
  );
}
