"use client";

// The project timeline (#379): phases and their steps in order, the board's
// cards under the step they're work for, with what each is worth in tokens
// (open) or who got them (done). The current phase is open, the others fold.
// A card opens on the board, so a change there shows here too. That is "Fas
// och steg"; what happened when is "Vecka för vecka" (TimelineWeeks, #996).

import { type ReactNode, useEffect, useRef, useState, useTransition } from "react";
import { useDialogFocus } from "@/lib/useDialogFocus";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import type { Timeline, TimelineCard, TimelineDecision, TimelineMilestone, TimelinePerson, TimelinePhase } from "@/lib/projectTimeline";
import type { DecisionTarget } from "@/lib/decisions";
import ReturnFocusLink, { returningTo } from "@/components/ReturnFocusLink";
import { PHASE_ICONS } from "@/components/phaseIcons";
import DecisionDialog from "./DecisionDialog";
import TimelineWeeks, { type WeeksData } from "./TimelineWeeks";
import { newDecision } from "./decision-actions";
import { useWideAsideSlot } from "@/components/workspace/WorkspaceAside";
import OpenNote from "@/components/OpenNote";
import { useOnePlace } from "@/components/workspace/WorkspaceMode";
import { pageAsideMounted } from "@/components/workspace/columns";
import { createMilestone, toggleMilestone } from "../milestones/actions";
import { upsertPhaseTarget } from "../roadmap/actions";

// In one place (#1073) the timeline wears the project's own colour (onePlaceCss).
const ACCENT = "var(--tl-now,#E8531F)";
const GREEN = "var(--tl-done,#2F6B35)";
const GREY = "#C9C5BC";

export default function TimelineView({
  slug,
  timeline,
  commercial,
  isMember,
  isLead,
  projectId,
  currentSteps,
  initialTarget,
  awaitingCards = [],
  answerCard = null,
  weeks,
  canOpen,
  initialView = "weeks",
}: {
  slug: string;
  weeks: WeeksData;
  /** Outside the team a decision is a line to read, not something to open. */
  canOpen: boolean;
  initialView?: "weeks" | "steps";
  timeline: Timeline;
  commercial: boolean;
  isMember: boolean;
  /** Leads set phase dates and milestones (was Färdplanen, #697). */
  isLead: boolean;
  projectId: string;
  /** The current phase's step keys, for "Nytt beslut". */
  currentSteps: string[];
  /** Opened from a link (?beslut= / ?grind=), e.g. a notification. */
  initialTarget: DecisionTarget | null;
  /** Cards waiting for a decision (#845), which a new decision can answer. */
  awaitingCards?: AwaitingCard[];
  /** Opened from a card's panel: "Nytt beslut" with that card ticked. */
  answerCard?: string | null;
}) {
  const t = useTranslations("ProjectTimeline");
  const [target, setTarget] = useState<DecisionTarget | null>(initialTarget);
  // Read and closed: coming back to this address must not open it again.
  const closeDecision = () => {
    setTarget(null);
    const url = new URL(window.location.href);
    url.searchParams.delete("beslut");
    url.searchParams.delete("grind");
    window.history.replaceState(null, "", url.pathname + url.search);
  };
  const [creating, setCreating] = useState(!!answerCard && isMember);
  const [view, setView] = useState(initialView);
  const show = (v: "weeks" | "steps") => {
    setView(v);
    // A reload, or the way back from a card, keeps the view.
    window.history.replaceState(null, "", v === "steps" ? "?vy=steg" : window.location.pathname);
  };
  // Cards ticked in "Nytt beslut" that couldn't be linked (#845): said out loud.
  const [notLinked, setNotLinked] = useState<{ id: string; title: string }[]>([]);
  const router = useRouter();
  // Back from a card by the named link: the address says which row.
  useEffect(() => {
    if (!window.location.hash.startsWith("#rad-")) return;
    const id = decodeURIComponent(window.location.hash.slice(1));
    let tries = 0;
    let frame = 0;
    const find = () => {
      const row = document.getElementById(id);
      row?.focus({ preventScroll: true });
      if (row && document.activeElement === row) {
        row.scrollIntoView({ block: "center" });
        window.history.replaceState(null, "", window.location.pathname + window.location.search);
      } else if (tries++ < 60) frame = requestAnimationFrame(find);
    };
    find();
    return () => cancelAnimationFrame(frame);
  }, []);
  // One place (#1073): the decision one opens stands in the right column.
  const onePlace = useOnePlace();
  const wideSlot = useWideAsideSlot();
  const slot = onePlace ? wideSlot : null;
  const beside = !!target && !!slot;
  useEffect(() => (beside ? pageAsideMounted() : undefined), [beside]);
  const { share } = timeline;
  const pct = share.total > 0 ? Math.round((share.mine / share.total) * 100) : 0;
  const nothing = timeline.phases.every((p) => p.worth === 0) && timeline.untagged.length === 0;

  return (
    <div className="text-dark-slate">
      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label={t("viewLabel")} className="flex w-full max-w-[440px] gap-1 rounded-full bg-[#EEF1EF] p-1 sm:w-auto sm:min-w-[340px]">
          {(["weeks", "steps"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => show(v)} className={`min-h-11 flex-1 rounded-full px-3 text-[15px] font-bold ${view === v ? "bg-white text-[#1D2B26] shadow-sm" : "text-[#56605B] hover:text-[#1D2B26]"}`}>{t(`view.${v}`)}</button>
          ))}
        </div>
        {isMember && (
          <button type="button" data-new-decision onClick={() => { if (beside) closeDecision(); setCreating(true); }} className="min-h-11 rounded-full border-2 border-[var(--c)] bg-white px-4 text-[15px] font-bold text-[var(--c)] hover:bg-[var(--t)] sm:ml-auto">
            + {t("newDecision")}
          </button>
        )}
      </div>

      {view === "weeks" && <TimelineWeeks slug={slug} data={weeks} onOpen={canOpen ? setTarget : undefined} covered={(!!target && !beside) || creating} />}

      {view === "steps" && (
        <div className="mt-5 max-w-3xl">
          <p data-flat className="m-0 rounded-xl bg-[#F6F6F3] px-4 py-3 text-sm text-dark-slate/70">
            {share.mine > 0 && (
              <>
                {t.rich("share", { pct, mine: Math.round(share.mine), total: Math.round(share.total), strong: (c) => <strong className="text-dark-slate">{c}</strong> })}{" "}
              </>
            )}
            {commercial ? t("tokensCommercial") : t("tokensNonprofit")}
          </p>

          <Milestones milestones={timeline.milestones} isLead={isLead} projectId={projectId} slug={slug} />

          {nothing && (
            <p className="mt-6 text-sm text-dark-slate/60">
              {t("empty")}{" "}
              <Link href={`/projects/${slug}/tasks`} className="font-semibold text-[var(--tl-ink,#C2410C)] hover:underline">
                {t("toBoard")}
              </Link>
            </p>
          )}

          <ol className="m-0 mt-6 list-none space-y-4 p-0">
            {timeline.phases.map((p) => (
              <Phase key={p.phase} phase={p} slug={slug} onOpen={canOpen ? setTarget : undefined} isLead={isLead} projectId={projectId} />
            ))}
          </ol>

          {timeline.untagged.length > 0 && <Untagged cards={timeline.untagged} slug={slug} />}

          {timeline.wishlist > 0 && (
            <p className="mt-4 text-xs text-dark-slate/60">
              {t("wishlist", { count: timeline.wishlist })}{" "}
              <Link href={`/projects/${slug}/tasks`} className="font-semibold text-[var(--tl-ink,#C2410C)] hover:underline">
                {t("toBoard")}
              </Link>
            </p>
          )}
        </div>
      )}

      {target && <DecisionDialog key={slot ? JSON.stringify(target) : undefined} slug={slug} target={target} onClose={closeDecision} slot={slot} />}
      {notLinked.length > 0 && (
        <div role="status" className="mt-4 rounded-xl border border-[#F4C9A8] bg-[#FFF7F0] px-4 py-3 text-sm">
          <p className="m-0 font-semibold">{t("notLinkedTitle")}</p>
          <ul className="m-0 mt-1 list-disc pl-5">
            {notLinked.map((c) => (
              <li key={c.id}>
                <Link href={`/projects/${slug}/tasks?card=${c.id}`} className="text-[var(--tl-ink,#C2410C)] hover:underline">{c.title || t("notLinkedCard")}</Link>
              </li>
            ))}
          </ul>
          <p className="m-0 mt-1 text-xs text-dark-slate/60">{t("notLinkedHint")}</p>
        </div>
      )}
      {creating && (
        <NewDecision
          slug={slug}
          steps={currentSteps}
          awaitingCards={awaitingCards}
          answerCard={answerCard}
          onClose={() => {
            setCreating(false);
            // Opened from a card (?kort=): a reload after Avbryt doesn't reopen the form.
            if (answerCard) router.replace(`/projects/${slug}/tidslinje`);
          }}
          onCreated={(id, failed) => {
            setCreating(false);
            setNotLinked(failed);
            setTarget({ decisionId: id });
          }}
        />
      )}
    </div>
  );
}

function Phase({ phase: p, slug, onOpen, isLead, projectId }: { phase: TimelinePhase; slug: string; onOpen?: (t: DecisionTarget) => void; isLead: boolean; projectId: string }) {
  const t = useTranslations("ProjectTimeline");
  const tPhase = useTranslations("ProjectPhase");
  const tStep = useTranslations("ProjectPhaseChecklist");
  const tGate = useTranslations("PhaseGate");
  const [open, setOpen] = useState(p.status === "current");
  // Back from one of this phase's cards: its row must be there to come back to.
  useEffect(() => {
    const id = returningTo();
    if (id && [...p.steps.flatMap((s) => s.cards), ...p.loose].some((c) => `rad-${c.id}` === id)) setOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const doneSteps = p.steps.filter((s) => s.done).length;
  const Icon = PHASE_ICONS[p.phase as keyof typeof PHASE_ICONS];

  return (
    <li>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-2 text-left">
        <span className="-ml-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white" style={{ background: p.status === "current" ? ACCENT : p.status === "done" ? GREEN : GREY }}>
          <Icon aria-hidden className="h-4 w-4" />
        </span>
        <span className="text-base font-bold">{tPhase(p.phase)}</span>
        <span
          className="rounded-full px-2 py-0.5 text-[11px] font-bold"
          style={p.status === "current" ? { background: "var(--tl-soft,#FDEEE7)", color: "var(--tl-ink,#C2410C)" } : p.status === "done" ? { background: "var(--tl-soft,#E7F3E8)", color: GREEN } : { background: "#EEEBE4", color: "#6B6F6C" }}
        >
          {t(`status.${p.status}`)}
        </span>
        {p.late && <span className="rounded-full bg-[#FDE8E8] px-2 py-0.5 text-[11px] font-bold text-[#B42318]">{t("late")}</span>}
        <span className="ml-auto text-right text-xs text-dark-slate/60">
          {p.target && <>{t("targetDate", { date: p.target })} · </>}
          {t("phaseDetail", { done: doneSteps, steps: p.steps.length })}
          {p.worth > 0 && <> · {t("earnedOf", { earned: Math.round(p.earned), worth: Math.round(p.worth) })}</>}
        </span>
        <span className="w-4 text-xs text-dark-slate/50" aria-hidden="true">{open ? "▾" : "▸"}</span>
      </button>

      {open && (
        <ol className="m-0 ml-[11px] mt-2 list-none border-l-2 p-0 pl-4" style={{ borderColor: p.status === "current" ? "var(--tl-line,#F4C6B3)" : "#E4E4DF" }}>
          {isLead && p.status !== "done" && <PhaseDates phase={p} projectId={projectId} slug={slug} />}
          {p.steps.map((s) => {
            const status = s.done ? "done" : s.here || s.cards.some((c) => !c.done) ? "active" : "todo";
            const earned = s.cards.reduce((n, c) => n + c.earned.reduce((m, e) => m + e.tokens, 0), 0);
            const worth = s.cards.reduce((n, c) => n + c.worth, 0);
            return (
              <li key={s.key} className="relative py-2">
                <span
                  className="absolute -left-[25px] top-3 flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold text-white"
                  style={{ background: status === "done" ? GREEN : status === "active" ? ACCENT : GREY, boxShadow: s.here ? "0 0 0 3px var(--tl-soft,#FDEEE7)" : "none" }}
                  aria-hidden="true"
                >
                  {status === "done" ? "✓" : ""}
                </span>
                <div className="flex items-baseline gap-2">
                  <p className="m-0 text-sm font-bold">{tStep.has(s.key) ? tStep(s.key) : s.key}</p>
                  {s.here && <span className="text-[11px] font-bold" style={{ color: ACCENT }}>{t("here")}</span>}
                  {worth > 0 && <span className="ml-auto text-[11px] text-dark-slate/60">{t("earnedOf", { earned: Math.round(earned), worth: Math.round(worth) })}</span>}
                </div>
                {s.cards.length > 0 && <Cards cards={s.cards} slug={slug} />}
                {s.decisions.length > 0 && <Decisions decisions={s.decisions} onOpen={onOpen} />}
              </li>
            );
          })}
          {(p.loose.length > 0 || p.looseDecisions.length > 0) && (
            <li className="py-2">
              <p className="m-0 text-xs font-semibold text-dark-slate/60">{t("loose")}</p>
              {p.loose.length > 0 && <Cards cards={p.loose} slug={slug} />}
              {p.looseDecisions.length > 0 && <Decisions decisions={p.looseDecisions} onOpen={onOpen} />}
            </li>
          )}
          <li className="relative py-2">
            <span className="absolute -left-[27px] top-2.5 flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold text-white" style={{ background: p.status === "coming" ? GREY : ACCENT }} aria-hidden="true">
              ⬢
            </span>
            <p className="m-0 text-sm font-bold">{t("gate")}</p>
            {p.gates.length === 0 ? (
              <p className="m-0 text-xs text-dark-slate/60">{t("gateNone")}</p>
            ) : (
              <ul className="m-0 mt-1 list-none space-y-1 p-0">
                {p.gates.map((g) => (
                  <li key={g.id}>
                    <DecisionRow target={`grind:${g.id}`} onOpen={onOpen && g.readable ? () => onOpen({ gateDecisionId: g.id }) : undefined}>
                      <span className="shrink-0 rounded-full bg-[#12486C] px-2 py-0.5 text-[11px] font-bold text-white">{tGate(`outcome_${g.outcome}`)}</span>
                      <span className="min-w-0 flex-1">
                        {g.note && <span className="block">{g.note}</span>}
                        <span className="block text-xs text-dark-slate/60">
                          {g.by ?? ""}
                          {g.openTaskCount ? ` · ${t("openAtGate", { count: g.openTaskCount })}` : ""}
                          {g.bonus && (
                            <span className={g.bonus.status === "PAID" ? "text-seagrass" : ""}>
                              {" · "}
                              {g.bonus.status === "PAID" ? t("bonusPaid", { total: g.bonus.total ?? 0 }) : g.bonus.status === "CANCELLED" ? t("bonusCancelled") : t("bonusPending", { date: g.bonus.dueAt })}
                            </span>
                          )}
                          <Reactions support={g.support} objections={g.objections} open={g.open} />
                        </span>
                      </span>
                      <span className="shrink-0 text-[11px] text-dark-slate/60">{g.date}</span>
                    </DecisionRow>
                  </li>
                ))}
              </ul>
            )}
          </li>
        </ol>
      )}
    </li>
  );
}

function Cards({ cards, slug }: { cards: TimelineCard[]; slug: string }) {
  const t = useTranslations("ProjectTimeline");
  return (
    <ul className="m-0 mt-1 list-none space-y-0.5 p-0">
      {cards.map((c) => {
        const earned = c.earned.reduce((n, e) => n + e.tokens, 0);
        return (
          <li key={c.id}>
            <ReturnFocusLink id={`rad-${c.id}`} href={`/projects/${slug}/tasks?card=${c.id}&fran=faser`} className="flex items-start gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-[#F6F6F3]">
              <Column column={c.column} />
              <span className={`min-w-0 flex-1 ${c.done ? "text-dark-slate/50 line-through" : ""}`}>{c.title}</span>
              <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-dark-slate/60">
                {c.done ? (
                  earned > 0 && <span className="font-bold" style={{ color: GREEN }} title={t("earnedTitle")}>+{Math.round(earned)} ✦</span>
                ) : (
                  <span className="rounded-full bg-[#FDF1E2] px-1.5 py-px font-bold text-[#9A5B10]" title={t("worthTitle")}>{Math.round(c.worth)} ✦</span>
                )}
                {c.due && !c.done && <span>{c.due}</span>}
                {c.done && c.earned.length > 0 ? (
                  <span className="flex -space-x-1">{c.earned.map((e) => <Face key={e.person.id} person={e.person} />)}</span>
                ) : c.assignee ? (
                  <Face person={c.assignee} />
                ) : (
                  <span className="h-5 w-5 rounded-full border border-dashed" style={{ borderColor: GREY }} title={t("unclaimed")} />
                )}
              </span>
            </ReturnFocusLink>
          </li>
        );
      })}
    </ul>
  );
}

function Decisions({ decisions, onOpen }: { decisions: TimelineDecision[]; onOpen?: (t: DecisionTarget) => void }) {
  const t = useTranslations("ProjectTimeline");
  return (
    <ul className="m-0 mt-1 list-none space-y-0.5 p-0">
      {decisions.map((d) => (
        <li key={d.id}>
          <DecisionRow target={`beslut:${d.id}`} onOpen={onOpen && d.readable ? () => onOpen({ decisionId: d.id }) : undefined}>
            <span className="mt-0.5 shrink-0 rounded-full bg-[#12486C] px-2 py-0.5 text-[10px] font-bold text-white">{t("decision")}</span>
            <span className="min-w-0 flex-1">
              {d.title}
              <span className="block text-xs text-dark-slate/60">
                {d.by ?? ""}
                <Reactions support={d.support} objections={d.objections} open={d.open} />
              </span>
            </span>
            <span className="shrink-0 text-[11px] text-dark-slate/60">{d.date}</span>
          </DecisionRow>
        </li>
      ))}
    </ul>
  );
}

function DecisionRow({ target, onOpen, children }: { target: string; onOpen?: () => void; children: ReactNode }) {
  const row = "flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-sm";
  return onOpen ? <button type="button" data-decision-target={target} onClick={onOpen} className={`${row} hover:bg-[#F6F6F3]`}>{children}</button> : <div className={row}>{children}</div>;
}

function Reactions({ support, objections, open }: { support: number; objections: number; open: number }) {
  const t = useTranslations("ProjectTimeline");
  return (
    <>
      {support > 0 && <> · 👍 {support}</>}
      {open > 0 ? (
        <span className="font-bold text-[#B42318]"> · {t("openReactions", { count: open })}</span>
      ) : objections > 0 ? (
        <> · {t("objectionsAnswered", { count: objections })}</>
      ) : null}
    </>
  );
}

export type AwaitingCard = { id: string; title: string; note: string | null; since: string };

export function NewDecision({
  slug,
  steps,
  awaitingCards,
  answerCard,
  onClose,
  onCreated,
}: {
  slug: string;
  steps: string[];
  awaitingCards: AwaitingCard[];
  answerCard: string | null;
  onClose: () => void;
  onCreated: (id: string, notLinked: { id: string; title: string }[]) => void;
}) {
  const t = useTranslations("ProjectTimeline");
  const tStep = useTranslations("ProjectPhaseChecklist");
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [why, setWhy] = useState("");
  const [step, setStep] = useState("");
  const [answers, setAnswers] = useState<string[]>(answerCard ? [answerCard] : []);
  // A real modal (Codex, df571457): focus in, Tab kept inside, Escape closes,
  // and focus back to "+ Nytt beslut" (also when opened from a card's link).
  const formRef = useRef<HTMLFormElement>(null);
  useDialogFocus(formRef, onClose, () => document.querySelector<HTMLElement>("[data-new-decision]"));
  const [error, setError] = useState(false);
  const [pending, start] = useTransition();
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-[rgba(37,51,49,.18)] sm:items-center" onClick={onClose}>
      <form
        ref={formRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={t("newDecision")}
        data-decision=""
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const res = await newDecision(slug, {
              title,
              why,
              stepKey: step || null,
              answersCards: awaitingCards.filter((c) => answers.includes(c.id)).map((c) => ({ id: c.id, since: c.since })),
            });
            if (!res.ok || !res.id) return setError(true);
            // Opened from a card (?kort=): leave the decision open, not the form, on reload.
            if (answerCard) router.replace(`/projects/${slug}/tidslinje?beslut=${res.id}`);
            else router.refresh();
            onCreated(res.id, res.notLinked ?? []);
          });
        }}
        className="max-h-[92dvh] w-full max-w-lg space-y-3 overflow-y-auto rounded-t-2xl bg-white p-5 text-dark-slate shadow-[0_24px_60px_-16px_rgba(37,51,49,.3)] sm:rounded-2xl"
      >
        <div className="flex items-center">
          <p className="m-0 text-base font-bold">{t("newDecision")}</p>
          <button type="button" onClick={onClose} aria-label={t("close")} className="ml-auto text-xl leading-none text-dark-slate/50">×</button>
        </div>
        <p className="m-0 text-xs text-dark-slate/60">{t("newDecisionHint")}</p>
        <label className="block space-y-1 text-xs font-semibold text-dark-slate/70">
          <span>{t("titleLabel")}</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} placeholder={t("titlePlaceholder")} className="w-full rounded-lg border border-[#E4E4DF] px-3 py-2 text-sm font-normal text-dark-slate outline-none focus:border-[#E8531F]" />
        </label>
        <label className="block space-y-1 text-xs font-semibold text-dark-slate/70">
          <span>{t("whyLabel")}</span>
          <textarea value={why} onChange={(e) => setWhy(e.target.value)} rows={3} maxLength={2000} placeholder={t("whyPlaceholder")} className="w-full resize-none rounded-lg border border-[#E4E4DF] px-3 py-2 text-sm font-normal text-dark-slate outline-none focus:border-[#E8531F]" />
        </label>
        <OpenNote />
        <label className="block space-y-1 text-xs font-semibold text-dark-slate/70">
          <span>{t("stepLabel")}</span>
        <select value={step} onChange={(e) => setStep(e.target.value)} className="w-full rounded-lg border border-[#E4E4DF] px-3 py-2 text-sm font-normal text-dark-slate">
          <option value="">{t("noStep")}</option>
          {steps.map((k) => (
            <option key={k} value={k}>{tStep.has(k) ? tStep(k) : k}</option>
          ))}
        </select>
        </label>
        {awaitingCards.length > 0 && (
          <fieldset className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-[#E4E4DF] px-3 py-2">
            <legend className="px-1 text-xs font-semibold text-dark-slate/70">{t("answersCards")}</legend>
            {awaitingCards.map((c) => (
              <label key={c.id} className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={answers.includes(c.id)}
                  onChange={(e) => setAnswers((a) => (e.target.checked ? [...a, c.id] : a.filter((x) => x !== c.id)))}
                  className="mt-1 h-4 w-4 accent-[#E8531F]"
                />
                <span>
                  {c.title}
                  {c.note && <span className="block text-xs text-dark-slate/60">{c.note}</span>}
                </span>
              </label>
            ))}
          </fieldset>
        )}
        {error && <p className="m-0 text-xs text-[#B42318]">{t("newDecisionError")}</p>}
        <button type="submit" disabled={pending || !title.trim()} className="rounded-full bg-[#E8531F] px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">
          {t("decide")}
        </button>
      </form>
    </div>
  );
}

function Untagged({ cards, slug }: { cards: TimelineCard[]; slug: string }) {
  const t = useTranslations("ProjectTimeline");
  const [open, setOpen] = useState(false);
  return (
    <section data-flat className="mt-6 rounded-xl border border-[#E4E4DF] px-4 py-3">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-2 text-left text-sm">
        <span className="font-bold">{t("untagged", { count: cards.length })}</span>
        <span className="ml-auto text-xs text-dark-slate/50" aria-hidden="true">{open ? "▾" : "▸"}</span>
      </button>
      {open && (
        <>
          <p className="m-0 mt-1 text-xs text-dark-slate/60">{t("untaggedHint")}</p>
          <Cards cards={cards} slug={slug} />
        </>
      )}
    </section>
  );
}

function Column({ column }: { column: string }) {
  const t = useTranslations("ProjectTimeline");
  const s = column === "DONE" ? { bg: "var(--tl-soft,#E7F3E8)", fg: GREEN } : column === "TODO" ? { bg: "#EEEBE4", fg: "#6B6F6C" } : { bg: "var(--tl-soft,#FDEEE7)", fg: "var(--tl-ink,#C2410C)" };
  return (
    <span className="mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: s.bg, color: s.fg }}>
      {t.has(`column.${column}`) ? t(`column.${column}`) : column}
    </span>
  );
}

function Face({ person }: { person: TimelinePerson }) {
  if (person.image) return <img src={person.image} alt={person.name ?? ""} title={person.name ?? ""} className="h-5 w-5 rounded-full object-cover ring-2 ring-white" />;
  return (
    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#12486C] text-[10px] font-bold text-white ring-2 ring-white" title={person.name ?? ""}>
      {(person.name?.trim()[0] ?? "?").toUpperCase()}
    </span>
  );
}

// The phase's planned dates (was Färdplanen, #697): leads set them here, the
// same PhaseTarget the roadmap used. The first dates also schedule the
// phase's steps, as before.
function PhaseDates({ phase: p, projectId, slug }: { phase: TimelinePhase; projectId: string; slug: string }) {
  const t = useTranslations("ProjectTimeline");
  const router = useRouter();
  const [start, setStart] = useState(p.start ?? "");
  const [target, setTarget] = useState(p.target ?? "");
  const [pending, run] = useTransition();
  const changed = start !== (p.start ?? "") || target !== (p.target ?? "");
  return (
    <li className="flex flex-wrap items-center gap-2 py-1 text-xs text-dark-slate/70">
      <label className="flex items-center gap-1">
        {t("startLabel")}
        <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className="rounded-md border border-[#E4E4DF] px-1.5 py-0.5" />
      </label>
      <label className="flex items-center gap-1">
        {t("targetLabel")}
        <input type="date" value={target} onChange={(e) => setTarget(e.target.value)} className="rounded-md border border-[#E4E4DF] px-1.5 py-0.5" />
      </label>
      {changed && (
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            run(async () => {
              await upsertPhaseTarget(projectId, slug, p.phase, start || null, target || null);
              router.refresh();
            })
          }
          className="rounded-full bg-[#E8531F] px-3 py-0.5 font-semibold text-white disabled:opacity-40"
        >
          {t("saveDates")}
        </button>
      )}
    </li>
  );
}

// Milestones (was on Färdplanen, #697): everyone sees them, leads tick them
// off and add new ones. The calendar shows the same rows.
function Milestones({ milestones, isLead, projectId, slug }: { milestones: TimelineMilestone[]; isLead: boolean; projectId: string; slug: string }) {
  const t = useTranslations("ProjectTimeline");
  const router = useRouter();
  const [pending, run] = useTransition();
  const [adding, setAdding] = useState(false);
  if (milestones.length === 0 && !isLead) return null;
  return (
    <section data-flat className="mt-6 rounded-xl border border-[#E4E4DF] px-4 py-3">
      <div className="flex items-center gap-2">
        <h2 className="m-0 text-sm font-bold">{t("milestones")}</h2>
        {isLead && !adding && (
          <button type="button" onClick={() => setAdding(true)} className="ml-auto text-xs font-semibold text-[var(--tl-ink,#C2410C)] hover:underline">
            + {t("newMilestone")}
          </button>
        )}
      </div>
      {milestones.length === 0 && !adding && <p className="m-0 mt-1 text-xs text-dark-slate/60">{t("noMilestones")}</p>}
      {milestones.length > 0 && (
        <ul className="m-0 mt-2 list-none space-y-1 p-0">
          {milestones.map((m) => (
            <li key={m.id} className="flex items-center gap-2 text-sm">
              {isLead ? (
                <input
                  type="checkbox"
                  checked={m.status === "done"}
                  disabled={pending}
                  aria-label={m.title}
                  onChange={() =>
                    run(async () => {
                      await toggleMilestone(m.id, slug);
                      router.refresh();
                    })
                  }
                  className="h-4 w-4 accent-[#2F6B35]"
                />
              ) : (
                <span className="flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold text-white" style={{ background: m.status === "done" ? GREEN : m.status === "overdue" ? "#B42318" : GREY }} aria-hidden="true">
                  {m.status === "done" ? "✓" : ""}
                </span>
              )}
              <span className={`min-w-0 flex-1 ${m.status === "done" ? "text-dark-slate/50 line-through" : ""}`}>{m.title}</span>
              {m.due && <span className={`shrink-0 text-[11px] ${m.status === "overdue" ? "font-bold text-[#B42318]" : "text-dark-slate/60"}`}>{m.status === "overdue" ? t("overdue", { date: m.due }) : m.due}</span>}
            </li>
          ))}
        </ul>
      )}
      {adding && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            run(async () => {
              await createMilestone(projectId, slug, data);
              setAdding(false);
              router.refresh();
            });
          }}
          className="mt-2 flex flex-wrap items-center gap-2"
        >
          <input name="title" required maxLength={200} placeholder={t("milestonePlaceholder")} className="min-w-0 flex-1 rounded-lg border border-[#E4E4DF] px-3 py-1.5 text-sm outline-none focus:border-[#E8531F]" />
          <input name="dueDate" type="date" className="rounded-lg border border-[#E4E4DF] px-2 py-1.5 text-sm" />
          <button type="submit" disabled={pending} className="rounded-full bg-[#E8531F] px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-40">
            {t("addMilestone")}
          </button>
          <button type="button" onClick={() => setAdding(false)} className="text-xs text-dark-slate/60 hover:underline">
            {t("cancel")}
          </button>
        </form>
      )}
    </section>
  );
}
