"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useOnePlace, useThreeColumns } from "@/components/workspace/WorkspaceMode";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";

// Short "how to do this" boxes per section, in the spirit of IdeaBuddy's
// per-section intros (docs/plans/fasframsteg-och-overblick.md, part 3):
// a title, two or three sentences and one tip, written for a non-profit
// initiativtagare. Closed by default (2026-10-03: shown open they took a lot
// of room and gave too much at once): the "?" next to a section's title opens
// it, and the help panel (bottom right) lists the same texts for the page.

export type SectionIntroKey =
  | "about"
  | "sdg"
  | "leanCanvas"
  | "impactModel"
  | "valueProposition"
  | "marketScan"
  | "interviews"
  | "invite"
  | "gate"
  | "mvpHypothesis"
  | "mvpBuilt"
  | "mvpTested"
  | "pilotPlanned"
  | "uppstartGate"
  | "pilotStart"
  | "pilotFollow"
  | "pilotResults"
  | "planForward"
  | "lanseringGate"
  | "howWeDoIt"
  | "moneyThatLasts"
  | "partnerships"
  | "peopleAround"
  | "etableraGate"
  | "whoElse"
  | "howYouGrow"
  | "theCore"
  | "firstPlace"
  | "moneyToGrow"
  | "skalaGate"
  | "yourStory"
  | "aVoice"
  | "whoHasSeen"
  | "thankAndShare"
  | "whatNow"
  | "leanCanvasPage"
  | "customerModelPage"
  | "valuePropositionPage"
  | "impactModelPage";

function useIntroOpen(_key: SectionIntroKey): [boolean, (open: boolean) => void] {
  return useState(false);
}

function IntroBox({ introKey, onClose }: { introKey: SectionIntroKey; onClose: () => void }) {
  const t = useTranslations("SectionIntro");
  return (
    <div className="mb-4 flex items-start gap-3 rounded-xl border border-seagrass/30 bg-seagrass/5 p-4 text-sm text-dark-slate/80">
      <span aria-hidden className="mt-0.5 text-seagrass">ⓘ</span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-dark-slate">{t(`${introKey}.title`)}</p>
        <p className="mt-1">{t(`${introKey}.body`)}</p>
        <p className="mt-2 text-dark-slate/70">
          <span className="font-medium">💡 {t("tipLabel")}</span> {t(`${introKey}.tip`)}
        </p>
      </div>
      <button type="button" onClick={onClose} aria-label={t("close")} className="shrink-0 text-dark-slate/40 hover:text-dark-slate">
        ✕
      </button>
    </div>
  );
}

// A section's heading row (title, badge, action) with a "?" that reopens
// its intro box, and the box itself below the row. Used by OverviewSection.
export function SectionHeaderWithIntro({
  id,
  title,
  badge,
  action,
  introKey,
  kicker,
  lead,
}: {
  id: string;
  title: string;
  badge?: string;
  action?: ReactNode;
  introKey: SectionIntroKey;
  // The three-column workspace only (#929): the small line above the heading
  // ("Uppstart · Steg 2 av 6") and one sentence below it.
  kicker?: string;
  lead?: string;
}) {
  const t = useTranslations("SectionIntro");
  const [open, setOpen] = useIntroOpen(introKey);
  const threeColumns = useThreeColumns();
  const onePlace = useOnePlace();
  // In the three-column workspace (#840, Codex's page table) the step's
  // question is the heading and the step's name a small line above it; the
  // middle column is too narrow for the big centred title. Steps without a
  // question keep their name, smaller.
  if (threeColumns) {
    const question = t.has(`question.${introKey}`) ? t(`question.${introKey}` as never) : null;
    const heading = question ?? title;
    const above = kicker ?? (question ? title : null);
    // One place (#1073): the page is the project's own, so no picture of ours, and
    // the steps' names stand above already.
    if (onePlace) {
      return (
        <>
          <div className="mb-5 mt-4 sm:px-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <h2 id={`${id}-heading`} className={`${newHomeDisplayFont.className} min-w-0 flex-1 text-balance text-[30px] font-semibold leading-[1.08] tracking-[-.01em] text-dark-slate [overflow-wrap:anywhere] sm:text-[34px]`}>{heading}</h2>
              {action}
              <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={t("reopen")} title={t("reopen")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[17px] font-semibold text-dark-slate ring-1 ring-dark-slate/20 hover:bg-[var(--t)]">?</button>
            </div>
            {badge && <p className="m-0 mt-1 text-[15px] font-semibold text-[var(--c)]">{badge}</p>}
            {lead && <p className="m-0 mt-1.5 max-w-[62ch] text-[17px] leading-relaxed text-dark-slate/85">{lead}</p>}
          </div>
          {open && <IntroBox introKey={introKey} onClose={() => setOpen(false)} />}
        </>
      );
    }
    return (
      <>
        {/* The heading with the team's picture beside it; the step's card
            lies over the picture's lower edge. */}
        <div className="@container">
          <div className="relative overflow-hidden @min-[600px]:min-h-[176px]">
            <img src="/img/arbetsyta/gruppen.webp" alt="" className="absolute bottom-0 right-0 hidden h-[170px] w-auto max-w-none [mask-image:linear-gradient(to_right,transparent,black_10%)] @min-[600px]:block" />
            <div className="relative @min-[600px]:max-w-[calc(100%-405px)]">
              <div className="flex flex-wrap items-center gap-2">
                {above && <p className="m-0 rounded-full bg-[#E9F7C4] px-3.5 py-1 text-sm font-bold text-dark-slate">{above}</p>}
                <button
                  type="button"
                  onClick={() => setOpen(!open)}
                  aria-expanded={open}
                  aria-label={t("reopen")}
                  title={t("reopen")}
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border bg-white text-xs font-semibold hover:border-action hover:text-action ${open ? "border-action text-action" : "border-dark-slate/30 text-dark-slate/70"}`}
                >
                  ?
                </button>
                {action}
              </div>
              <h2
                id={`${id}-heading`}
                className={`${newHomeDisplayFont.className} mt-1.5 text-balance font-extrabold leading-[1.05] tracking-tight text-dark-slate [overflow-wrap:anywhere] ${heading.length > 20 ? "text-[30px]" : "text-[34px] @min-[600px]:text-[38px]"}`}
              >
                {heading}
              </h2>
              {badge && (
                <span className="mt-1.5 inline-block rounded-full bg-coral/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-coral">{badge}</span>
              )}
              {lead && <p className="m-0 mt-1.5 text-base leading-snug text-dark-slate/80">{lead}</p>}
            </div>
            <img src="/img/arbetsyta/gruppen.webp" alt="" className="ml-auto mt-2 block h-[120px] w-auto max-w-full object-contain object-right-bottom [mask-image:linear-gradient(to_right,transparent,black_10%)] @min-[600px]:hidden" />
          </div>
        </div>
        {open && <IntroBox introKey={introKey} onClose={() => setOpen(false)} />}
      </>
    );
  }
  return (
    <>
      {/* The step's title is the page's title: centred, large, in the start
          page's display face, with the step arrows (portalled into the
          [data-nav] slots by PhaseSteps in focus mode) either side, and "?"
          plus the section's action (Granska, Öppna) at the right. */}
      <div className="mb-3 grid grid-cols-1 items-center gap-3 sm:grid-cols-[1fr_auto_1fr]">
        <span className="hidden sm:block" aria-hidden />
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex items-center justify-center gap-2">
            <span data-nav="prev" className="contents" />
            <h2
              id={`${id}-heading`}
              className={`${newHomeDisplayFont.className} text-center text-3xl font-bold tracking-[-0.02em] text-dark-slate sm:text-4xl lg:text-[2.75rem] lg:leading-tight`}
            >
              {title}
            </h2>
            <span data-nav="next" className="contents" />
          </div>
        </div>
        {/* "?" with the actions, not in the title, so the title sits
            symmetrically between its arrows. */}
        <div className="flex items-center justify-center gap-3 sm:justify-end">
          <span data-nav="cards" className="contents" />
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            aria-label={t("reopen")}
            title={t("reopen")}
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold hover:border-seagrass hover:text-seagrass ${open ? "border-seagrass text-seagrass" : "border-dark-slate/20 text-dark-slate/50"}`}
          >
            ?
          </button>
          {action}
        </div>
      </div>
      {/* Under the row, not in the title's column, so "?" and the actions
          stay level with the title. */}
      {badge && (
        <div className="-mt-1 mb-3 flex justify-center">
          <span className="rounded-full bg-coral/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-coral">{badge}</span>
        </div>
      )}
      {open && <IntroBox introKey={introKey} onClose={() => setOpen(false)} />}
    </>
  );
}

// Standalone box for pages that already have their own header (the canvas
// pages' WorkspacePageHeader, whose help button stays for the longer text).
// Once closed it stays closed; the page's help button is the way back.
export default function SectionIntro({ introKey }: { introKey: SectionIntroKey }) {
  const [open, setOpen] = useIntroOpen(introKey);
  if (!open) return null;
  return <IntroBox introKey={introKey} onClose={() => setOpen(false)} />;
}
