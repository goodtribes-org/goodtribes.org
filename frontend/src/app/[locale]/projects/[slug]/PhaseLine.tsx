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

  // The open phase's steps: beside its symbol when the line has room (a
  // container query, since the middle column's width depends on the other
  // two), on a row of their own below the symbols when it doesn't.
  const openIndex = DISPLAY_PHASES.findIndex((p) => p.value === open);
  const openSteps = openIndex >= 0 ? progress[openIndex].steps : [];
  const current = currentStepOf(open, openSteps);
  const currentIndex = openSteps.findIndex((s) => s.key === current);
  const listId = `phase-line-steps-${open}`;
  const stepsBlock = (id: string) =>
    openSteps.length > 0 && (
      <div className="flex flex-col items-start gap-1.5">
        <ul id={id} aria-label={t("stepsOf", { phase: tPhase(open) })} className="flex items-center gap-1">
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
                  className={`flex h-[22px] w-[22px] items-center justify-center rounded-[5px] border @lg:h-6 @lg:w-6 ${
                    s.done
                      ? "border-seagrass bg-seagrass text-white"
                      : isCurrent
                        ? "border-seagrass bg-seagrass/15"
                        : "border-dark-slate/25 bg-white hover:border-seagrass"
                  } ${isCurrent ? "ring-2 ring-seagrass/40 ring-offset-1" : ""}`}
                >
                  {s.done && <Check aria-hidden className="h-3.5 w-3.5 @lg:h-4 @lg:w-4" strokeWidth={3} />}
                </Link>
              </li>
            );
          })}
        </ul>
        {currentIndex >= 0 && (
          <span aria-hidden className="max-w-[12rem] truncate rounded-full bg-seagrass px-2.5 py-0.5 text-[11px] font-semibold text-white @lg:text-xs">
            {tChecklist(openSteps[currentIndex].key)}
          </span>
        )}
      </div>
    );

  return (
    <nav aria-label={t("navLabel")} className="@container w-full">
      <ol className="flex flex-wrap items-center gap-1 py-1 @lg:gap-2">
        {DISPLAY_PHASES.map((p, i) => {
          const value = p.value as DisplayPhase;
          const pr = progress[i];
          const Icon = ICONS[value];
          const isOpen = open === value;
          const isProjectPhase = projectPhase === value;
          const name = tPhase(value);
          return (
            <li key={value} className="flex items-center gap-1 @lg:gap-2">
              {i > 0 && <span aria-hidden className="hidden h-px w-4 bg-dark-slate/15 @3xl:block" />}
              <div
                className={`flex items-center gap-2 rounded-2xl ${
                  isProjectPhase ? "bg-seagrass/10 px-1 py-1 ring-1 ring-seagrass/25 @lg:px-2.5 @lg:py-1.5" : ""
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
                    className={`flex h-9 w-9 items-center justify-center rounded-full border @lg:h-10 @lg:w-10 ${
                      isOpen ? "border-seagrass bg-white text-seagrass shadow-sm" : "border-dark-slate/15 bg-white text-dark-slate/60 hover:text-dark-slate"
                    }`}
                  >
                    {pr.complete ? <Check className="h-4 w-4 @lg:h-5 @lg:w-5" strokeWidth={2.5} /> : <Icon className="h-4 w-4 @lg:h-5 @lg:w-5" strokeWidth={1.75} />}
                  </span>
                  <span
                    className={`text-[11px] leading-tight @lg:text-xs ${isOpen ? "font-bold text-dark-slate" : "hidden font-medium text-dark-slate/60 @3xl:inline"}`}
                  >
                    {name}
                  </span>
                </button>
                {isOpen && <div className="hidden @lg:block">{stepsBlock(listId)}</div>}
              </div>
            </li>
          );
        })}
        {/* Resan's overview of every phase and step, with the decisions (#840). */}
        <li className="ml-auto">
          <Link
            href={`/projects/${slug}/tidslinje`}
            aria-current={pathname === `/projects/${slug}/tidslinje` ? "page" : undefined}
            className={`rounded-full border px-3 py-1 text-xs font-semibold ${
              pathname === `/projects/${slug}/tidslinje` ? "border-seagrass bg-seagrass/10 text-seagrass" : "border-dark-slate/15 text-dark-slate/70 hover:border-seagrass hover:text-seagrass"
            }`}
          >
            {t("overview")}
          </Link>
        </li>
      </ol>
      <div className="mt-1.5 @lg:hidden">{stepsBlock(`${listId}-m`)}</div>
    </nav>
  );
}
