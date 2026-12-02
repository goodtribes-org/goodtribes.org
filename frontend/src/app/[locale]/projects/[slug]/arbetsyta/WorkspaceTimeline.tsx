"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { COACH_CORNER_EVENT, isCoachDockAvailable, openCoachDock } from "@/components/CoachDock";
import { CoachMark } from "@/components/CoachThread";

// Arbetsytans tidslinje (#384): the project's phases and steps in one list
// that scrolls up into what's done and down into what's ahead, opening at
// "Nu". Built server-side from lib/projectTimeline.ts; this only scrolls.
// For members, an open card in "Nu" can start the work with the coach
// (#385): "Ska vi jobba med …?" is sent as the person's own message, and the
// coach answers with its usual buttons (Ta kortet, Markera klart).

export type WsCard = { id: string; title: string; status: string; statusTone: "free" | "doing" | "review" | "done"; who: string | null; worth: number; href: string };
export type WsEntry =
  | { kind: "phase"; key: string; num: number; title: string; detail?: string; color: string }
  | { kind: "done" | "step"; key: string; title: string; detail?: string }
  | { kind: "gate"; key: string; title: string; detail?: string; past: boolean }
  | { kind: "now"; key: string; title: string; detail?: string; why?: string; cards: WsCard[]; empty: string };

const LINE = "#E4E4DF";
const SUBTLE = "#6B726E";
const MUTED = "#4A514D";
const INK = "#1B1F1D";
const ACCENT = "#E8531F";
const GREEN = "#2F6B35";
const TONE: Record<WsCard["statusTone"], string> = { free: GREEN, doing: "#36508A", review: ACCENT, done: SUBTLE };

/** Whether the coach (not Hjälp) is there to talk to, kept up to date. */
function useCoachAvailable(): boolean {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    setAvailable(isCoachDockAvailable());
    const on = (e: Event) => setAvailable(!!(e as CustomEvent<{ available?: boolean }>).detail?.available);
    window.addEventListener(COACH_CORNER_EVENT, on);
    return () => window.removeEventListener(COACH_CORNER_EVENT, on);
  }, []);
  return available;
}

export default function WorkspaceTimeline({ title, href, toNowLabel, nowLabel, entries, canAskCoach = false }: { title: string; href: string; toNowLabel: string; nowLabel: string; entries: WsEntry[]; canAskCoach?: boolean }) {
  const tc = useTranslations("Coach");
  const coachAvailable = useCoachAvailable();
  const askCoach = canAskCoach && coachAvailable;
  const listRef = useRef<HTMLOListElement>(null);
  const nowRef = useRef<HTMLLIElement>(null);
  const scrollToNow = (smooth: boolean) => {
    const l = listRef.current, n = nowRef.current;
    if (l && n) l.scrollTo({ top: n.offsetTop - 8, behavior: smooth ? "smooth" : "auto" });
  };
  useEffect(() => scrollToNow(false), []);

  return (
    <div className="sm:col-span-2">
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <Link href={href} className="text-[15px] font-bold hover:underline" style={{ color: ACCENT }}>{title}</Link>
        <button type="button" onClick={() => scrollToNow(true)} className="text-xs font-semibold" style={{ color: SUBTLE }}>{toNowLabel}</button>
      </div>
      <div className="relative h-[320px] overflow-hidden rounded-xl border bg-white" style={{ borderColor: LINE }}>
        <span className="pointer-events-none absolute inset-x-0 top-0 z-20 h-5" style={{ background: "linear-gradient(white, rgba(255,255,255,0))" }} />
        <span className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-8" style={{ background: "linear-gradient(rgba(255,255,255,0), white)" }} />
        <ol ref={listRef} className="relative m-0 h-full list-none overflow-y-auto px-4 py-2" style={{ scrollbarWidth: "thin" }}>
          <span className="absolute bottom-0 left-[25px] top-0 w-0.5" style={{ background: LINE }} aria-hidden="true" />
          {entries.map((e) => {
            if (e.kind === "phase")
              return (
                <li key={e.key} className="relative flex items-center gap-3 pb-1 pt-3">
                  <span className="relative z-10 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white" style={{ background: e.color }}>{e.num}</span>
                  <p className="m-0 text-xs font-bold uppercase tracking-wide" style={{ color: e.color }}>
                    {e.title} {e.detail && <span className="font-normal normal-case tracking-normal" style={{ color: SUBTLE }}>{e.detail}</span>}
                  </p>
                </li>
              );
            if (e.kind === "now")
              return (
                <li key={e.key} ref={nowRef} className="relative flex items-start gap-3 py-2">
                  <span className="relative z-10 mt-1 flex h-5 w-5 shrink-0 rounded-full border-2 bg-white" style={{ borderColor: ACCENT }} />
                  <div className="min-w-0 flex-1 rounded-lg p-2.5" style={{ background: "#FFF8F4" }}>
                    <p className="m-0 flex flex-wrap items-baseline justify-between gap-x-2">
                      <strong>{e.title} <span className="ml-1 text-[11px]" style={{ color: ACCENT }}>{nowLabel}</span></strong>
                      {e.detail && <span className="text-xs" style={{ color: SUBTLE }}>{e.detail}</span>}
                    </p>
                    {e.why && <p className="m-0 mt-0.5 text-xs leading-snug" style={{ color: MUTED }}>{e.why}</p>}
                    {e.cards.length > 0 ? (
                      <ul className="m-0 mt-2 grid list-none gap-1.5 p-0 sm:grid-cols-2">
                        {e.cards.map((c) => (
                          <li key={c.id} className="flex items-stretch gap-1">
                            <Link href={c.href} className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border bg-white px-2.5 py-1.5 text-left text-[13px] hover:border-[#CFCBC2]" style={{ borderColor: LINE }}>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate font-semibold" style={c.statusTone === "done" ? { color: SUBTLE, textDecoration: "line-through" } : { color: INK }}>{c.title}</span>
                                <span className="text-[11px]" style={{ color: TONE[c.statusTone] }}>{c.status}{c.who ? ` · ${c.who}` : ""}</span>
                              </span>
                              <span className="shrink-0 text-[11px] font-semibold" style={{ color: ACCENT }}>{c.worth} ✦</span>
                            </Link>
                            {askCoach && c.statusTone !== "done" && (
                              <button
                                type="button"
                                onClick={() => openCoachDock(tc("askAboutCard", { title: c.title }))}
                                aria-label={tc("askAboutCardAria", { title: c.title })}
                                title={tc("askAboutCardAria", { title: c.title })}
                                className="flex shrink-0 items-center justify-center rounded-lg border bg-white px-1.5 hover:border-[#CFCBC2]"
                                style={{ borderColor: LINE }}
                              >
                                <CoachMark size={20} />
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="m-0 mt-1.5 text-xs" style={{ color: SUBTLE }}>{e.empty}</p>
                    )}
                  </div>
                </li>
              );
            const isDone = e.kind === "done" || (e.kind === "gate" && e.past);
            return (
              <li key={e.key} className="relative flex items-start gap-3 py-1.5">
                <span
                  className="relative z-10 mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 text-[9px]"
                  style={isDone ? { background: GREEN, borderColor: GREEN, color: "white" } : { background: "white", borderColor: e.kind === "gate" ? ACCENT : "#CFCBC2", color: ACCENT }}
                >
                  {isDone ? "✓" : e.kind === "gate" ? "▲" : ""}
                </span>
                <p className="m-0 min-w-0 flex-1 text-sm leading-snug" style={{ color: isDone ? INK : MUTED }}>
                  <strong>{e.title}</strong>
                  {e.detail && <span className="block text-xs" style={{ color: SUBTLE }}>{e.detail}</span>}
                </p>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
