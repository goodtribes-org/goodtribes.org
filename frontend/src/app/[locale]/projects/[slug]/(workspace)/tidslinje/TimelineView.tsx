"use client";

// The project timeline (#379): phases and their steps in order, the board's
// cards under the step they're work for, with what each is worth in tokens
// (open) or who got them (done). The current phase is open, the others fold.
// A card opens on the board, so a change there shows here too.

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { Timeline, TimelineCard, TimelinePerson, TimelinePhase } from "@/lib/projectTimeline";

const ACCENT = "#E8531F";
const GREEN = "#2F6B35";
const GREY = "#C9C5BC";

export default function TimelineView({ slug, timeline, commercial }: { slug: string; timeline: Timeline; commercial: boolean }) {
  const t = useTranslations("ProjectTimeline");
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
          <Phase key={p.phase} phase={p} slug={slug} />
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
    </div>
  );
}

function Phase({ phase: p, slug }: { phase: TimelinePhase; slug: string }) {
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
              </li>
            );
          })}
          {p.loose.length > 0 && (
            <li className="py-2">
              <p className="m-0 text-xs font-semibold text-dark-slate/60">{t("loose")}</p>
              <Cards cards={p.loose} slug={slug} />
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
                {p.gates.map((g, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm">
                    <span className="shrink-0 rounded-full bg-[#12486C] px-2 py-0.5 text-[11px] font-bold text-white">{tGate(`outcome_${g.outcome}`)}</span>
                    <span className="min-w-0 flex-1">
                      {g.note && <span className="block">{g.note}</span>}
                      <span className="block text-xs text-dark-slate/60">
                        {g.by ?? ""}
                        {g.openTaskCount ? ` · ${t("openAtGate", { count: g.openTaskCount })}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-[11px] text-dark-slate/60">{g.date}</span>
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
