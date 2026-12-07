"use client";

// The project timeline (#379): phases and their steps in order, the board's
// cards under the step they're work for, with what each is worth in tokens
// (open) or who got them (done). The current phase is open, the others fold.
// A card opens on the board, so a change there shows here too.

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import type { Timeline, TimelineCard, TimelineDecision, TimelinePerson, TimelinePhase } from "@/lib/projectTimeline";
import type { DecisionTarget } from "@/lib/decisions";
import DecisionDialog from "./DecisionDialog";
import { newDecision } from "./decision-actions";

const ACCENT = "#E8531F";
const GREEN = "#2F6B35";
const GREY = "#C9C5BC";

export default function TimelineView({
  slug,
  timeline,
  commercial,
  isMember,
  currentSteps,
  initialTarget,
}: {
  slug: string;
  timeline: Timeline;
  commercial: boolean;
  isMember: boolean;
  /** The current phase's step keys, for "Nytt beslut". */
  currentSteps: string[];
  /** Opened from a link (?beslut= / ?grind=), e.g. a notification. */
  initialTarget: DecisionTarget | null;
}) {
  const t = useTranslations("ProjectTimeline");
  const [target, setTarget] = useState<DecisionTarget | null>(initialTarget);
  const [creating, setCreating] = useState(false);
  const { share } = timeline;
  const pct = share.total > 0 ? Math.round((share.mine / share.total) * 100) : 0;
  const nothing = timeline.phases.every((p) => p.worth === 0) && timeline.untagged.length === 0;

  return (
    <div className="text-dark-slate">
      <p className="m-0 rounded-xl bg-[#F6F6F3] px-4 py-3 text-sm text-dark-slate/70">
        {share.mine > 0 && (
          <>
            {t.rich("share", { pct, mine: Math.round(share.mine), total: Math.round(share.total), strong: (c) => <strong className="text-dark-slate">{c}</strong> })}{" "}
          </>
        )}
        {commercial ? t("tokensCommercial") : t("tokensNonprofit")}
      </p>

      {isMember && (
        <div className="mt-4">
          <button type="button" onClick={() => setCreating(true)} className="rounded-full border border-[#E4E4DF] bg-white px-4 py-1.5 text-sm font-semibold hover:border-[#E8531F]">
            + {t("newDecision")}
          </button>
        </div>
      )}

      {nothing && (
        <p className="mt-6 text-sm text-dark-slate/60">
          {t("empty")}{" "}
          <Link href={`/projects/${slug}/tasks`} className="font-semibold text-[#C2410C] hover:underline">
            {t("toBoard")}
          </Link>
        </p>
      )}

      <ol className="m-0 mt-6 list-none space-y-4 p-0">
        {timeline.phases.map((p) => (
          <Phase key={p.phase} phase={p} slug={slug} onOpen={setTarget} />
        ))}
      </ol>

      {timeline.untagged.length > 0 && <Untagged cards={timeline.untagged} slug={slug} />}

      {timeline.wishlist > 0 && (
        <p className="mt-4 text-xs text-dark-slate/60">
          {t("wishlist", { count: timeline.wishlist })}{" "}
          <Link href={`/projects/${slug}/tasks`} className="font-semibold text-[#C2410C] hover:underline">
            {t("toBoard")}
          </Link>
        </p>
      )}

      {target && <DecisionDialog slug={slug} target={target} onClose={() => setTarget(null)} />}
      {creating && <NewDecision slug={slug} steps={currentSteps} onClose={() => setCreating(false)} onCreated={(id) => { setCreating(false); setTarget({ decisionId: id }); }} />}
    </div>
  );
}

function Phase({ phase: p, slug, onOpen }: { phase: TimelinePhase; slug: string; onOpen: (t: DecisionTarget) => void }) {
  const t = useTranslations("ProjectTimeline");
  const tPhase = useTranslations("ProjectPhase");
  const tStep = useTranslations("ProjectPhaseChecklist");
  const tGate = useTranslations("PhaseGate");
  const [open, setOpen] = useState(p.status === "current");
  const doneSteps = p.steps.filter((s) => s.done).length;

  return (
    <li>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-2 text-left">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white" style={{ background: p.status === "current" ? ACCENT : p.status === "done" ? GREEN : GREY }}>
          {p.status === "done" ? "✓" : tPhase(p.phase)[0]}
        </span>
        <span className="text-base font-bold">{tPhase(p.phase)}</span>
        <span
          className="rounded-full px-2 py-0.5 text-[11px] font-bold"
          style={p.status === "current" ? { background: "#FDEEE7", color: "#C2410C" } : p.status === "done" ? { background: "#E7F3E8", color: GREEN } : { background: "#EEEBE4", color: "#6B6F6C" }}
        >
          {t(`status.${p.status}`)}
        </span>
        <span className="ml-auto text-right text-xs text-dark-slate/60">
          {t("phaseDetail", { done: doneSteps, steps: p.steps.length })}
          {p.worth > 0 && <> · {t("earnedOf", { earned: Math.round(p.earned), worth: Math.round(p.worth) })}</>}
        </span>
        <span className="w-4 text-xs text-dark-slate/50" aria-hidden="true">{open ? "▾" : "▸"}</span>
      </button>

      {open && (
        <ol className="m-0 ml-[11px] mt-2 list-none border-l-2 p-0 pl-4" style={{ borderColor: p.status === "current" ? "#F4C6B3" : "#E4E4DF" }}>
          {p.steps.map((s) => {
            const status = s.done ? "done" : s.here || s.cards.some((c) => !c.done) ? "active" : "todo";
            const earned = s.cards.reduce((n, c) => n + c.earned.reduce((m, e) => m + e.tokens, 0), 0);
            const worth = s.cards.reduce((n, c) => n + c.worth, 0);
            return (
              <li key={s.key} className="relative py-2">
                <span
                  className="absolute -left-[25px] top-3 flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold text-white"
                  style={{ background: status === "done" ? GREEN : status === "active" ? ACCENT : GREY, boxShadow: s.here ? "0 0 0 3px #FDEEE7" : "none" }}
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
                    <button type="button" onClick={() => onOpen({ gateDecisionId: g.id })} className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-[#F6F6F3]">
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
                    </button>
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
            <Link href={`/projects/${slug}/tasks?card=${c.id}`} className="flex items-start gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-[#F6F6F3]">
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
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Decisions({ decisions, onOpen }: { decisions: TimelineDecision[]; onOpen: (t: DecisionTarget) => void }) {
  const t = useTranslations("ProjectTimeline");
  return (
    <ul className="m-0 mt-1 list-none space-y-0.5 p-0">
      {decisions.map((d) => (
        <li key={d.id}>
          <button type="button" onClick={() => onOpen({ decisionId: d.id })} className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-[#F6F6F3]">
            <span className="mt-0.5 shrink-0 rounded-full bg-[#12486C] px-2 py-0.5 text-[10px] font-bold text-white">{t("decision")}</span>
            <span className="min-w-0 flex-1">
              {d.title}
              <span className="block text-xs text-dark-slate/60">
                {d.by ?? ""}
                <Reactions support={d.support} objections={d.objections} open={d.open} />
              </span>
            </span>
            <span className="shrink-0 text-[11px] text-dark-slate/60">{d.date}</span>
          </button>
        </li>
      ))}
    </ul>
  );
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

function NewDecision({ slug, steps, onClose, onCreated }: { slug: string; steps: string[]; onClose: () => void; onCreated: (id: string) => void }) {
  const t = useTranslations("ProjectTimeline");
  const tStep = useTranslations("ProjectPhaseChecklist");
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [why, setWhy] = useState("");
  const [step, setStep] = useState("");
  const [error, setError] = useState(false);
  const [pending, start] = useTransition();
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-[rgba(37,51,49,.18)] sm:items-center" onClick={onClose}>
      <form
        role="dialog"
        aria-label={t("newDecision")}
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const res = await newDecision(slug, { title, why, stepKey: step || null });
            if (!res.ok || !res.id) return setError(true);
            router.refresh();
            onCreated(res.id);
          });
        }}
        className="w-full max-w-lg space-y-3 rounded-t-2xl bg-white p-5 text-dark-slate shadow-[0_24px_60px_-16px_rgba(37,51,49,.3)] sm:rounded-2xl"
      >
        <div className="flex items-center">
          <p className="m-0 text-base font-bold">{t("newDecision")}</p>
          <button type="button" onClick={onClose} aria-label={t("close")} className="ml-auto text-xl leading-none text-dark-slate/50">×</button>
        </div>
        <p className="m-0 text-xs text-dark-slate/60">{t("newDecisionHint")}</p>
        <input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} placeholder={t("titlePlaceholder")} className="w-full rounded-lg border border-[#E4E4DF] px-3 py-2 text-sm outline-none focus:border-[#E8531F]" />
        <textarea value={why} onChange={(e) => setWhy(e.target.value)} rows={3} maxLength={2000} placeholder={t("whyPlaceholder")} className="w-full resize-none rounded-lg border border-[#E4E4DF] px-3 py-2 text-sm outline-none focus:border-[#E8531F]" />
        <select value={step} onChange={(e) => setStep(e.target.value)} className="w-full rounded-lg border border-[#E4E4DF] px-3 py-2 text-sm">
          <option value="">{t("noStep")}</option>
          {steps.map((k) => (
            <option key={k} value={k}>{tStep.has(k) ? tStep(k) : k}</option>
          ))}
        </select>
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
    <section className="mt-6 rounded-xl border border-[#E4E4DF] px-4 py-3">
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
  const s = column === "DONE" ? { bg: "#E7F3E8", fg: GREEN } : column === "TODO" ? { bg: "#EEEBE4", fg: "#6B6F6C" } : { bg: "#FDEEE7", fg: "#C2410C" };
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
