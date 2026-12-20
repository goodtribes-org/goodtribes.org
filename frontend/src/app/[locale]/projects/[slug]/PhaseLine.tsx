"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Check, Sprout, Users, Rocket, Layers, BarChart3, Flag, type LucideIcon } from "lucide-react";
import { Link, usePathname } from "@/i18n/navigation";
import { DISPLAY_PHASES, toDisplayPhase, type ProjectPhaseValue } from "@/lib/projectPhase";
import { phaseStepProgress, STEP_PAGES, stepHref } from "@/lib/phaseProgress";
import { activePhaseFor } from "@/lib/phaseForPath";

type DisplayPhase = Exclude<ProjectPhaseValue, "SPRINT">;

const ICONS: Record<DisplayPhase, LucideIcon> = {
  IDEA: Sprout,
  PILOT: Users,
  PRODUCTION: Rocket,
  ESTABLISH: Layers,
  SCALE: BarChart3,
  IMPACT: Flag,
};

/**
 * The phase line above the three-column workspace (#840, flag
 * arbetsyta-tre-kolumner). Six phase symbols; only one phase at a time shows
 * its steps as boxes — the phase the page belongs to, until the viewer opens
 * another by its symbol (Niklas, 2026-12-20). A box is a link to its step;
 * the symbol only opens and closes. The phase the project is in has a light
 * green frame. Nothing is locked: later phases open and can be read.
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

  // The open phase's steps: beside its symbol from sm, on a row of their own
  // below the symbols on a phone (six symbols and the boxes don't fit in 320px).
  const openIndex = DISPLAY_PHASES.findIndex((p) => p.value === open);
  const openSteps = openIndex >= 0 ? progress[openIndex].steps : [];
  const current = currentStepOf(open, openSteps);
  const currentIndex = openSteps.findIndex((s) => s.key === current);
  const listId = `phase-line-steps-${open}`;
  const stepsBlock = (id: string) =>
    openSteps.length > 0 && (
      <div className="flex flex-col items-start gap-1.5">
        <ul id={id} aria-label={t("stepsOf", { phase: tPhase(open) })} className="flex items-center gap-1 sm:gap-1.5">
          {openSteps.map((s, si) => {
            const isCurrent = s.key === current;
            const label = `${si + 1}. ${tChecklist(s.key)}${s.done ? `, ${t("done")}` : ""}`;
            return (
              <li key={s.key}>
                <Link
                  href={stepHref(slug, open, s)}
                  aria-label={label}
                  aria-current={isCurrent ? "step" : undefined}
                  title={label}
                  className={`flex h-[22px] w-[22px] items-center justify-center rounded-[5px] border sm:h-6 sm:w-6 ${
                    s.done
                      ? "border-seagrass bg-seagrass text-white"
                      : isCurrent
                        ? "border-seagrass bg-seagrass/15"
                        : "border-dark-slate/25 bg-white hover:border-seagrass"
                  } ${isCurrent ? "ring-2 ring-seagrass/40 ring-offset-1" : ""}`}
                >
                  {s.done && <Check aria-hidden className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={3} />}
                </Link>
              </li>
            );
          })}
        </ul>
        {currentIndex >= 0 && (
          <span aria-hidden className="max-w-[12rem] truncate rounded-full bg-seagrass px-2.5 py-0.5 text-[11px] font-semibold text-white sm:text-xs">
            {tChecklist(openSteps[currentIndex].key)}
          </span>
        )}
      </div>
    );

  return (
    <nav aria-label={t("navLabel")} className="w-full">
      <ol className="flex flex-wrap items-center gap-1 py-1 sm:flex-nowrap sm:gap-2.5">
        {DISPLAY_PHASES.map((p, i) => {
          const value = p.value as DisplayPhase;
          const pr = progress[i];
          const Icon = ICONS[value];
          const isOpen = open === value;
          const isProjectPhase = projectPhase === value;
          const name = tPhase(value);
          return (
            <li key={value} className="flex items-center gap-1 sm:gap-2.5">
              {i > 0 && <span aria-hidden className="hidden h-px w-3 bg-dark-slate/15 sm:block md:w-5" />}
              <div
                className={`flex items-center gap-2 rounded-2xl ${
                  isProjectPhase ? "bg-seagrass/10 px-1 py-1 ring-1 ring-seagrass/25 sm:px-3 sm:py-1.5" : ""
                }`}
              >
                <button
                  type="button"
                  onClick={() => setOpen(value)}
                  aria-expanded={isOpen}
                  aria-controls={isOpen ? `${listId} ${listId}-m` : undefined}
                  aria-label={`${name}. ${t("progress", { done: pr.done, total: pr.total })}${isProjectPhase ? `. ${t("projectIsHere")}` : ""}`}
                  title={name}
                  className="flex flex-col items-center gap-0.5 rounded-xl px-0.5 py-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-seagrass"
                >
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-full border sm:h-11 sm:w-11 ${
                      isOpen ? "border-seagrass bg-white text-seagrass shadow-sm" : "border-dark-slate/15 bg-white text-dark-slate/60 hover:text-dark-slate"
                    }`}
                  >
                    {pr.complete ? <Check className="h-4 w-4 sm:h-5 sm:w-5" strokeWidth={2.5} /> : <Icon className="h-4 w-4 sm:h-[22px] sm:w-[22px]" strokeWidth={1.75} />}
                  </span>
                  <span
                    className={`text-[11px] leading-tight sm:text-[13px] ${isOpen ? "font-bold text-dark-slate" : "hidden font-medium text-dark-slate/60 md:inline"}`}
                  >
                    {name}
                  </span>
                </button>
                {isOpen && <div className="hidden sm:block">{stepsBlock(listId)}</div>}
              </div>
            </li>
          );
        })}
      </ol>
      <div className="mt-1.5 sm:hidden">{stepsBlock(`${listId}-m`)}</div>
    </nav>
  );
}
