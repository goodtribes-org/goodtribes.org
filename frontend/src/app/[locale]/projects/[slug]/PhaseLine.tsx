"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Check } from "lucide-react";
import { PHASE_ICONS } from "@/components/phaseIcons";
import { Link, usePathname } from "@/i18n/navigation";
import { DISPLAY_PHASES, toDisplayPhase, type ProjectPhaseValue } from "@/lib/projectPhase";
import { phaseStepProgress, STEP_PAGES, stepHref } from "@/lib/phaseProgress";
import { activePhaseFor } from "@/lib/phaseForPath";
import { useOnePlace } from "@/components/workspace/WorkspaceMode";
import StepRow from "@/components/resan/StepRow";

type DisplayPhase = Exclude<ProjectPhaseValue, "SPRINT">;

/**
 * The phase line above the three-column workspace (#840, flag
 * arbetsyta-tre-kolumner). Six phase symbols; only one phase at a time shows
 * its steps as boxes — the phase the page belongs to, until the viewer opens
 * another by its symbol (Niklas, 2026-12-20). A box is a link to its step;
 * the symbol only opens and closes. The phase the project is in has a green
 * symbol. Look: Niklas's sketch, #929. Nothing is locked: later phases open and can be read.
 */
export default function PhaseLine({
  slug,
  phase,
  completedKeys,
  autoDoneKeys = [],
}: {
  slug: string;
  phase: ProjectPhaseValue;
  completedKeys: string[];
  autoDoneKeys?: string[];
}) {
  const t = useTranslations("PhaseLine");
  const tPhase = useTranslations("ProjectPhase");
  const tChecklist = useTranslations("ProjectPhaseChecklist");
  const tRoom = useTranslations("OnePlace.journey");
  const onePlace = useOnePlace();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const doneKeys = useMemo(() => new Set([...completedKeys, ...autoDoneKeys]), [completedKeys, autoDoneKeys]);
  const progress = useMemo(() => phaseStepProgress(doneKeys), [doneKeys]);
  const projectPhase = toDisplayPhase(phase);
  const pagePhase = activePhaseFor(pathname, slug, phase);

  // The open phase follows the page; a click on another symbol opens that one.
  const [open, setOpen] = useState<DisplayPhase>(pagePhase);
  useEffect(() => setOpen(pagePhase), [pagePhase]);

  // The step being worked on: on a phase's step page, ?step= or its first
  // open step (as the page itself picks it, ide/PhaseSteps.tsx).
  const onStepPage = (p: DisplayPhase) => !!STEP_PAGES[p] && pathname === `/projects/${slug}/${STEP_PAGES[p]}`;
  const currentStepOf = (p: DisplayPhase, steps: { key: string; done: boolean }[]) =>
    onStepPage(p) ? (searchParams.get("step") ?? steps.find((s) => !s.done)?.key ?? null) : null;

  const openIndex = DISPLAY_PHASES.findIndex((p) => p.value === open);
  const openSteps = openIndex >= 0 ? progress[openIndex].steps : [];
  const current = currentStepOf(open, openSteps);
  const listId = `phase-line-steps-${open}`;
  // The open phase's steps: on the line after its symbol when there's room (a
  // container query, since the middle column's width depends on the other
  // two), on a row of their own below the symbols when there isn't.
  const stepDots = (id: string, wide: boolean) =>
    openSteps.length > 0 && (
      <ul id={id} aria-label={t("stepsOf", { phase: tPhase(open) })} className={wide ? "flex" : "flex w-full"}>
        {openSteps.map((s, si) => {
          const isCurrent = s.key === current;
          const label = `${si + 1}. ${tChecklist(s.key)}${s.done ? `, ${t("done")}` : ""}`;
          return (
            <li key={s.key} className={wide ? "" : "flex-1"}>
              <Link
                href={stepHref(slug, open, s)}
                aria-label={label}
                aria-current={isCurrent ? "step" : undefined}
                title={label}
                className={`group grid place-items-center rounded-full ${wide ? "h-7 w-6" : "h-11"}`}
              >
                <span
                  className={`grid h-[18px] w-[18px] place-items-center rounded-full border-2 ${
                    s.done ? "border-action bg-action text-white" : isCurrent ? "border-action bg-[#DDF39B]" : "border-[#8496A3] bg-white group-hover:border-action"
                  } ${isCurrent ? "ring-2 ring-action/30 ring-offset-1" : ""}`}
                >
                  {s.done && <Check aria-hidden className="h-3 w-3" strokeWidth={3.5} />}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    );

  // One place (#1073): the phases are in the menu, so only this phase's steps, and last
  // the question whether to go on, while the project is here.
  if (onePlace) {
    const steps = progress[DISPLAY_PHASES.findIndex((p) => p.value === pagePhase)]?.steps ?? [];
    const row = steps.map((s) => ({ key: s.key, label: tChecklist(s.key), href: stepHref(slug, pagePhase, s), done: s.done }));
    if (pagePhase === projectPhase && pagePhase !== "IMPACT") row.push({ key: "gate", label: tRoom("goOn"), href: stepHref(slug, pagePhase, { key: "gate" }), done: false });
    return <StepRow phase={tPhase(pagePhase)} steps={row} current={currentStepOf(pagePhase, steps) ?? (steps.length > 0 && onStepPage(pagePhase) ? "gate" : null)} />;
  }

  return (
    <nav aria-label={t("navLabel")} className="@container w-full">
      <ol className="flex items-end pt-1">
        {DISPLAY_PHASES.map((p, i) => {
          const value = p.value as DisplayPhase;
          const pr = progress[i];
          const Icon = PHASE_ICONS[value];
          const isOpen = open === value;
          const isProjectPhase = projectPhase === value;
          const name = tPhase(value);
          const last = i === DISPLAY_PHASES.length - 1;
          return (
            <li key={value} className={`flex items-end ${last && !isOpen ? "" : "flex-1"}`}>
              <button
                type="button"
                onClick={() => setOpen(value)}
                aria-expanded={isOpen}
                aria-controls={isOpen ? `${listId} ${listId}-m` : undefined}
                aria-label={`${name}. ${t("progress", { done: pr.done, total: pr.total })}${isProjectPhase ? `. ${t("projectIsHere")}` : ""}`}
                title={name}
                className="group flex w-9 flex-col items-center gap-1.5 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action @min-[600px]:w-12"
              >
                <span className={`hidden whitespace-nowrap text-[15px] font-bold @min-[600px]:block ${isOpen ? "text-action" : "text-dark-slate"}`}>{name}</span>
                <span
                  className={`relative grid h-9 w-9 place-items-center rounded-full bg-white @min-[600px]:h-12 @min-[600px]:w-12 ${
                    isOpen ? "text-action ring-[3px] ring-action" : `shadow-[0_2px_10px_rgba(27,31,29,.16)] group-hover:text-action ${pr.complete || isProjectPhase ? "text-action" : "text-dark-slate"}`
                  }`}
                >
                  <Icon aria-hidden className="h-[18px] w-[18px] @min-[600px]:h-[23px] @min-[600px]:w-[23px]" strokeWidth={2} />
                  {pr.complete && (
                    <span className="absolute -bottom-1 -right-1 grid h-4 w-4 place-items-center rounded-full bg-action text-white ring-2 ring-white @min-[600px]:h-5 @min-[600px]:w-5">
                      <Check aria-hidden className="h-3 w-3" strokeWidth={3.5} />
                    </span>
                  )}
                </span>
              </button>
              {(!last || isOpen) && (
                <span className="flex h-9 flex-1 items-center justify-center px-1.5 @min-[600px]:h-12">
                  {isOpen && openSteps.length > 0 && <span className="hidden @min-[600px]:block">{stepDots(listId, true)}</span>}
                  {!last && <span aria-hidden className={`h-[3px] w-full rounded ${pr.complete ? "bg-action" : "bg-[#AFC0D0]"} ${isOpen && openSteps.length > 0 ? "@min-[600px]:hidden" : ""}`} />}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <div className="mt-1 @min-[600px]:hidden">{stepDots(`${listId}-m`, false)}</div>
      {/* Resan's overview of every phase and step, with the decisions (#840). */}
      <p className="m-0 flex justify-end">
        <Link
          href={`/projects/${slug}/tidslinje`}
          aria-current={pathname === `/projects/${slug}/tidslinje` ? "page" : undefined}
          className="inline-flex min-h-8 items-center text-sm font-semibold text-action underline-offset-4 hover:underline"
        >
          {t("overview")}
        </Link>
      </p>
    </nav>
  );
}
