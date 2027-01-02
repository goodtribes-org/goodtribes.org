"use client";

// Arbetsytan as a path (#435, sketch v6, docs/utkast/arbetsyta-brief.md §9).
// The journey runs down the page: each phase starts with a flag, its steps
// are numbered circles, an Impact moment sits before every decision point,
// and only the step you're on (and the next) step out of the line. Between
// them: the latest win, what to do and decide now, and what's coming. The
// coach and the pending decisions sit first in the right column (on a phone,
// above the path). Everything here is the project's real data; a tick or a
// "Ta" goes through the board's own paths (path-actions.ts).

import { useOnePlace } from "@/components/workspace/WorkspaceMode";
import { DISPLAY } from "@/components/resan/styles";
import WorkspaceAside, { useCloseAside } from "@/components/workspace/WorkspaceAside";
import { useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import type { CoachLevel } from "@prisma/client";
import AgentFace from "@/components/ai/AgentFace";
import { Check, ChevronDown, ChevronUp, Flag, Lock, Sparkles, Sprout, Trophy, Vote, X } from "lucide-react";
import { openCoachDock, setCoachNudgeOnPage } from "@/components/CoachDock";
import type { CoachCorner } from "@/app/coach-actions";
import HowDidItGo from "@/components/HowDidItGo";
import type { PathReview } from "./ReviewBox";
import { finishCard, takeCard } from "./path-actions";
import PendingDecisions, { type DecisionDates } from "./PendingDecisions";
import CoachOffers, { type OffersData } from "./CoachOffers";
import type { Recommendation } from "@/lib/homeRecommendation";

export type PathPerson = { id: string; name: string | null; image: string | null };
export type PathCard = { id: string; title: string; column: string; done: boolean; worth: number; assignee: PathPerson | null; earned: { person: PathPerson; tokens: number }[]; review?: PathReview; /** What is to be done, on my own open cards. */ what?: string | null; /** Finishing is asked on the card itself (finishOnCard). */ onCard?: boolean; /** Done at once when I finish it; otherwise someone else approves it (#1113). */ alone?: boolean; extra?: "own" | "free"; open?: boolean };
export type PathStep = { key: string; label: string; done: boolean; here: boolean; cards: PathCard[]; decision: string | null };
export type PathPhase = { key: string; label: string; color: string; state: "done" | "current" | "next"; steps: PathStep[]; guide: string };
/** key: the decision's key in Tidsplanen (lib/decisionDates.ts); none for a card to approve. */
export type PathDecision = { id: string; key?: string; kind: "poll" | "decision" | "review" | "gate"; title: string; why: string; href: string; cardId?: string };
export type PathData = {
  /** Hem's one main recommendation with its reason (#768), for a member. */
  main: Recommendation | null;
  base: string;
  me: PathPerson | null;
  canAct: boolean;
  isLead: boolean;
  solo: boolean;
  phases: PathPhase[];
  decisions: PathDecision[];
  /** My open cards outside the step I'm on, with the step they belong to. */
  mineElsewhere: (PathCard & { step: string | null })[];
  coach: CoachCorner | null;
  /** What else waits for a member (#275): offers to help, join requests. */
  waiting: { key: string; label: string; href: string; cta: string }[];
  /** The project's name and a sentence or two about it, at the top (#445). */
  intro: { title: string; text: string | null };
  /** Today as YYYY-MM-DD, from the server, so dates read the same on both sides. */
  today: string;
  /** Tidsplanen: a date per decision key, proposed or approved. */
  dates: DecisionDates;
  /** What each phase added to the impact: metrics, reported figures and the latest one. */
  impact: Record<string, { metrics: number; updates: number; latest: string | null }>;
  /** The coach's offers and what it has done here (#435 del 3). */
  offers: OffersData;
};

type Node =
  | { kind: "step"; id: string; num: number; label: string; state: "done" | "current" | "next"; goals: PathCard[]; who: PathPerson[] }
  | { kind: "impact"; id: string; state: "done" | "current" | "next"; label: string; question: string; phase: string }
  | { kind: "gate"; id: string; state: "done" | "current" | "next"; label: string };

const INK = "#1B1F1D";
const SUB = "#6B726E";
const LINE = "#E4E4DF";
const ACCENT = "#E8531F";
const GREEN = "#2F6B35";
const GREY = "#B5B0A5";
// The path between the numbers is drawn as dots, not a solid line.
const DOT = "#C9C5BC";
const dotsV = (c: string = DOT) => ({ backgroundImage: `radial-gradient(circle, ${c} 1.6px, transparent 1.9px)`, backgroundSize: "4px 9px", backgroundRepeat: "repeat-y" }) as const;
const DOTS_H = { backgroundImage: `radial-gradient(circle, ${DOT} 1.6px, transparent 1.9px)`, backgroundSize: "9px 4px", backgroundRepeat: "repeat-x" } as const;
const DOT_STROKE = { stroke: DOT, strokeWidth: 3.2, strokeLinecap: "round", strokeDasharray: "0 9", vectorEffect: "non-scaling-stroke" } as const;
const first = (n: string | null | undefined, fallback: string) => n?.split(" ")[0] ?? fallback;

function Face({ p, size = 20 }: { p: PathPerson; size?: number }) {
  return (
    <span title={p.name ?? ""} className="relative flex shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-[#DCE6DD] font-bold text-dark-slate" style={{ width: size, height: size, fontSize: size * 0.42 }}>
      {p.image ? <Image src={p.image} alt={p.name ?? ""} fill className="object-cover" unoptimized /> : (p.name ?? "?").charAt(0).toUpperCase()}
    </span>
  );
}

// A button inside the right column's sheet that closes the sheet before it
// acts: it must render inside the sheet to reach its close (useCloseAside).
function CloseAsideFirst({ onClick, children, className, style }: { onClick: () => void; children: React.ReactNode; className?: string; style?: React.CSSProperties }) {
  const closeAside = useCloseAside();
  return (
    <button type="button" onClick={() => { closeAside(); onClick(); }} className={className} style={style}>
      {children}
    </button>
  );
}

// asideTitle (#840): in the three-column workspace the coach, the decisions
// and the tiles go to the real right column (WorkspaceAside), and the path
// gets the middle to itself.
export default function WorkspacePath({ data, aside, below, asideTitle, asideOpenLabel, asideFocusOnHash, map, asideTop }: { data: PathData; aside: React.ReactNode; below?: React.ReactNode; asideTitle?: string; asideOpenLabel?: string; asideFocusOnHash?: string; /** Kartan (#988) in the three-column workspace: takes the middle instead of the path. */ map?: React.ReactNode; /** First in the right column: what the team is doing now. */ asideTop?: React.ReactNode }) {
  const t = useTranslations("WorkspacePath");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const { base, me, solo } = data;
  const [open, setOpen] = useState<string | null>(null);
  const [pop, setPop] = useState<{ id: number; text: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const toggle = (k: string) => setShown((x) => ({ ...x, [k]: !x[k] }));
  // Phases you're not in start folded; a tap flips one.
  const [flipped, setFlipped] = useState<Set<number>>(new Set());
  const flip = (i: number) => setFlipped((f) => { const n = new Set(f); if (n.has(i)) n.delete(i); else n.add(i); return n; });
  // The level is set in the coach's own panel; here it only decides what the box offers.
  const level: CoachLevel = data.coach?.level ?? "CALM";
  const nowRef = useRef<HTMLDivElement>(null);
  // From the coach (also in the sheet on narrower screens): the sheet is
  // closed by CloseAsideFirst, then this scrolls to and focuses the step
  // that waits (Codex, a5b6dd08).
  const toNow = () => {
    window.setTimeout(() => {
      const el = map ? document.getElementById("nu") : nowRef.current;
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      el?.focus({ preventScroll: true });
    }, 60);
  };
  const pathRef = useRef<HTMLDivElement>(null);
  const [geo, setGeo] = useState<{ x2: number; y2: number; x3: number; y3: number } | null>(null);
  // On a phone the path is a plain list, 1, 2, 3, with no steps stepping out.
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(max-width: 639px)");
    const f = () => setNarrow(m.matches);
    f();
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);

  const curIdx = Math.max(0, data.phases.findIndex((p) => p.state === "current"));
  const curPhase = data.phases[curIdx];
  const steps = curPhase.steps;
  const current = steps.find((s) => s.here);
  const curPos = current ? steps.indexOf(current) : -1;
  const upNextId = current ? steps[curPos + 1]?.key : undefined;
  const prevId = current ? steps[curPos - 1]?.key : undefined;
  const doneCount = steps.filter((s) => s.done).length;
  const left = steps.length - doneCount;
  const nextPhase = data.phases[curIdx + 1];

  // Your step steps out of the line; the path runs from it straight back to the next step: measure where the circles are.
  useLayoutEffect(() => {
    const box = pathRef.current;
    if (narrow || !box || !current || !upNextId) { setGeo(null); return; }
    const measure = () => {
      const b = box.getBoundingClientRect();
      const at = (id: string) => {
        const el = box.querySelector(`[data-node="${CSS.escape(id)}"] [data-circle]`);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width / 2 - b.left, y: r.top + r.height / 2 - b.top };
      };
      const a = at(current.key), c = at(upNextId);
      if (!a || !c) return setGeo(null);
      setGeo((g) => (g && g.x2 === a.x && g.y2 === a.y && g.x3 === c.x && g.y3 === c.y ? g : { x2: a.x, y2: a.y, x3: c.x, y3: c.y }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => ro.disconnect();
  }, [current, upNextId, narrow]);

  // Each phase's path: (Impact gathers what earlier phases added), steps, its Impact moment, the decision point.
  const units = data.phases.map((p, pi) => {
    const nodes: Node[] = [];
    if (p.key === "IMPACT") data.phases.slice(0, pi).forEach((q, qi) => nodes.push({ kind: "impact", id: `IMPACT-from-${q.key}`, state: qi < curIdx ? "done" : "next", label: t("impactFrom", { phase: q.label }), question: t(`impactQ_${q.key}` as never), phase: q.key }));
    p.steps.forEach((s, i) => {
      const who = Array.from(new Map(s.cards.filter((c) => c.assignee).map((c) => [c.assignee!.id, c.assignee!])).values());
      nodes.push({ kind: "step", id: s.key, num: i + 1, label: s.label, state: s.done || p.state === "done" ? "done" : s.here ? "current" : "next", goals: s.cards, who });
    });
    if (p.key !== "IMPACT") nodes.push({ kind: "impact", id: `${p.key}-impact`, state: pi < curIdx ? "done" : "next", label: t("impactIn", { phase: p.label }), question: t(`impactQ_${p.key}` as never), phase: p.key });
    const after = data.phases[pi + 1];
    nodes.push({ kind: "gate", id: `${p.key}-gate`, state: pi < curIdx ? "done" : pi === curIdx && !current ? "current" : "next", label: after ? t("gateTo", { phase: after.label }) : t("gateLast") });
    return { phase: p, idx: pi, nodes };
  });

  const run = (fn: () => Promise<{ ok: boolean; error?: string; column?: string; cardId?: string }>, worth?: number) => {
    setError(null);
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) { setError(res.error ?? "error"); return; }
      // Open to several (#1010): one's own card opens.
      if (res.cardId) return router.push(`${base}/tasks?card=${res.cardId}`);
      if (worth && res.column === "DONE") { setPop({ id: Date.now(), text: `+${worth} ✦` }); setTimeout(() => setPop(null), 1300); }
      if (res.column === "REVIEW") { setPop({ id: Date.now(), text: t("sentForApproval") }); setTimeout(() => setPop(null), 1600); }
      router.refresh();
    });
  };
  const [finishing, setFinishing] = useState<PathCard | null>(null);
  const finish = (c: PathCard) => (c.onCard ? router.push(`${base}/tasks?card=${c.id}`) : setFinishing(c));
  const handIn = async (c: PathCard, text: string) => {
    const res = await finishCard(c.id, text);
    if (!res.ok) return t("error", { error: res.error });
    setFinishing(null);
    run(async () => res, c.worth);
  };
  const take = (c: PathCard) => run(() => takeCard(c.id));

  // One row for a card: tick, title, worth, who (or "Ta").
  const GoalRow = ({ g, size = 14, note }: { g: PathCard; size?: number; note?: string }) => {
    const mine = !!me && g.assignee?.id === me.id;
    const review = g.column === "REVIEW";
    const canTick = data.canAct && !g.done && !review && (!g.assignee || mine);
    return (
      <li className="flex items-center gap-2.5 py-1.5" style={{ fontSize: size }}>
        <button
          disabled={!canTick || pending}
          onClick={() => finish(g)}
          title={g.done ? undefined : review ? t("waitingApproval") : g.assignee && !mine ? t("someoneDoing", { name: first(g.assignee.name, t("someone")) }) : t("markDone")}
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2"
          style={{ borderColor: g.done ? GREEN : review ? ACCENT : "#C9C5BC", background: g.done ? GREEN : "white" }}
        >
          {g.done && <Check size={12} color="white" strokeWidth={3} />}
          {review && <span className="h-2 w-2 rounded-full" style={{ background: ACCENT }} />}
        </button>
        <span className={`min-w-0 flex-1 ${g.done ? "line-through" : ""}`} style={g.done ? { color: SUB } : undefined}>
          <Link href={`${base}/tasks?card=${g.id}`} className="hover:underline">{g.title}</Link>
          {note && <span className="text-[12px]" style={{ color: SUB }}> · {note}</span>}
          {review && <span className="block text-[11px]" style={{ color: ACCENT }}>{t("waitingApproval")}</span>}
        </span>
        {g.worth > 0 && <span className="text-[12px] font-bold" style={{ color: g.done ? GREEN : "#9A5B10" }}>{g.worth} ✦</span>}
        {g.assignee ? <Face p={g.assignee} /> : data.canAct && !g.done && g.extra !== "own" ? <button disabled={pending} onClick={() => take(g)} className="text-[12px] font-bold" style={{ color: ACCENT }}>{t("take")}</button> : null}
      </li>
    );
  };

  // A circle with its name beside it. The step you're on (and the next) step out of the line, bigger.
  // On a wide screen a step's box (what's done, what to do now, what's ahead) sits beside it, after its name.
  // The name is a link to that step's page in the guide; the circle opens the summary.
  const NodeButton = ({ n, color, panel, href }: { n: Node; color: string; panel?: React.ReactNode; href: string }) => {
    const box = panel ? <div className="min-w-0 flex-1">{panel}</div> : null;
    const wrap = (inner: React.ReactNode, name: React.ReactNode, sub?: React.ReactNode, side?: React.ReactNode, out = 0, noStub = false, shift = 0) => {
      const label = <Link href={href} className="hover:underline" style={{ color: INK }}>{name}</Link>;
      return out ? (
      // The circle's centre stays where it was (130px in), so the lines between the steps still meet it.
      <div className={`relative flex items-start gap-3 ${box ? "mb-2" : ""}`} style={{ marginLeft: shift, paddingLeft: 130 - out / 2 }}>
        {!noStub && <span className="absolute left-[30px] h-[4px]" style={{ top: out / 2 - 2, width: 100 - out / 2, ...DOTS_H }} />}
        <div className="relative z-[1] flex shrink-0 justify-center" style={{ width: out }}>{inner}</div>
        <div className={`${box ? "w-[130px] shrink-0 hyphens-auto break-words" : "min-w-0"} text-left`} style={{ marginTop: out / 2 - 14 }}>
          <p className="m-0 text-[14px] font-bold leading-tight" style={{ color: INK }}>{label}</p>
          {sub && <p className="m-0 text-[11px]" style={{ color: SUB }}>{sub}</p>}
          {side && <span className="mt-1 flex items-center gap-1.5">{side}</span>}
        </div>
        {box}
      </div>
    ) : (
      <div className={`flex gap-3 ${box ? "mb-2 items-start" : "items-center"}`}>
        <div className="relative z-[1] flex w-[56px] shrink-0 justify-center">{inner}</div>
        <div className={`${box ? "mt-[12px] w-[130px] shrink-0 hyphens-auto break-words" : "min-w-0"} text-left`}>
          <p className="m-0 text-[13px] font-bold leading-tight" style={{ color: INK }}>{label}</p>
          {sub && <p className="m-0 text-[11px]" style={{ color: SUB }}>{sub}</p>}
        </div>
        {side && <span className={`flex items-center gap-1.5 ${box ? "mt-[12px]" : ""}`}>{side}</span>}
        {box}
      </div>
    );
    };
    const state = n.state;
    const isNow = state === "current";
    const isOpen = open === n.id;
    if (n.kind === "impact") {
      const filled = state === "done";
      return wrap(
        <button data-circle onClick={() => setOpen(isOpen ? null : n.id)} aria-label={n.label} className="flex h-[46px] w-[46px] items-center justify-center rounded-full bg-white transition" style={{ border: `5px solid ${filled ? color : color === GREY ? "#E6E3DC" : color + "55"}` }}>
          <Sprout size={20} color={filled ? color : "#8F8A80"} />
        </button>,
        n.label,
        n.question,
      );
    }
    if (n.kind === "gate") {
      const reached = state !== "next";
      return wrap(
        <button data-circle onClick={() => setOpen(isOpen ? null : n.id)} aria-label={n.label} className="my-1 flex h-[46px] w-[46px] rotate-45 items-center justify-center rounded-xl transition" style={{ background: reached ? "#FFC83D" : "#DDD9D0" }}>
          <span className="-rotate-45">{reached ? <Trophy size={20} color="#7A4B00" /> : <Lock size={18} color="white" />}</span>
        </button>,
        n.label,
        n.id === `${curPhase.key}-gate` && left > 0 ? t("stepsLeft", { count: left, solo: String(solo) }) : undefined,
      );
    }
    const total = n.goals.reduce((s, g) => s + g.worth, 0);
    const got = n.goals.filter((g) => g.done).reduce((s, g) => s + g.worth, 0);
    const sub = state === "done" ? (total ? t("doneWorth", { worth: total }) : t("doneOnly")) : total ? t("progress", { got, total }) : undefined;
    const size = narrow ? (isNow ? 56 : 46) : isNow ? 68 : 46;
    const fs = narrow ? (isNow ? 19 : 16) : isNow ? 22 : 16;
    const ring = narrow ? (isNow ? 6 : 5) : isNow ? 7 : 5;
    const pct = state === "done" ? 100 : n.goals.length ? (100 * n.goals.filter((g) => g.done).length) / n.goals.length : 0;
    return wrap(
      // The ring fills with the phase colour as the step's cards get done; full circle, the number takes the colour too.
      <button
        data-circle
        onClick={() => setOpen(isOpen ? null : n.id)}
        title={t("pctDone", { pct: Math.round(pct) })}
        className="flex items-center justify-center rounded-full font-extrabold transition active:translate-y-[2px]"
        style={{ width: size, height: size, padding: ring, background: `conic-gradient(${color} ${pct}%, #E6E3DC 0)`, boxShadow: isNow ? `0 0 0 8px ${color}1F` : undefined }}
      >
        <span className="flex h-full w-full items-center justify-center rounded-full bg-white" style={{ color: pct >= 100 ? color : isNow ? "#8F8A80" : GREY, fontSize: fs }}>{n.num}</span>
      </button>,
      n.label,
      sub,
      // Where you are shows in the circle itself (bigger, with a halo); no label needed.
      n.who.length > 0 && <span className="inline-flex">{n.who.slice(0, 3).map((p) => <span key={p.id} className="-ml-1.5 first:ml-0"><Face p={p} /></span>)}</span>,
      !narrow && isNow ? size : 0,
      isNow && !!prevId,
      0,
    );
  };

  const Popover = ({ n, color, phaseIdx }: { n: Node; color: string; phaseIdx: number }) => {
    const goals = n.kind === "step" ? n.goals : [];
    const guide = data.phases[phaseIdx].guide;
    const btn = "mt-2 block rounded-lg bg-white py-1.5 text-center text-[12px] font-extrabold uppercase no-underline";
    return (
      <div className="relative w-full max-w-[380px] rounded-xl p-3 text-white" style={{ background: n.state === "next" && !(n.kind === "impact" && phaseIdx === curIdx) ? "#8F8A80" : color }}>
        <button onClick={() => setOpen(null)} className="absolute right-2 top-2 opacity-70" aria-label={t("close")}><X size={16} /></button>
        <p className="m-0 pr-5 text-[14px] font-extrabold">{n.label}</p>
        {n.kind === "impact" ? (
          <>
            <p className="m-0 mt-1 text-[13px] opacity-90">{t("impactText", { question: n.question, solo: String(solo) })}</p>
            {(() => {
              // What this phase has added so far: metrics and reported figures, shown as reported (never summed).
              const added = data.impact[n.phase];
              if (!added) return <p className="m-0 mt-2 text-[12px] opacity-80">{t("impactNoneYet")}</p>;
              return (
                <div className="mt-2 rounded-lg bg-white/15 px-2.5 py-1.5 text-[12px]">
                  <p className="m-0 font-bold">{t("impactAdded", { metrics: added.metrics, updates: added.updates })}</p>
                  {added.latest && <p className="m-0 opacity-90">{t("impactLatest", { latest: added.latest })}</p>}
                </div>
              );
            })()}
            <Link href={`${base}/impact`} className={btn} style={{ color }}>{n.state === "done" ? t("impactSee") : t("impactFill")}</Link>
          </>
        ) : n.kind === "gate" ? (
          <>
            <p className="m-0 mt-1 text-[13px] opacity-90">{t("gateText", { solo: String(solo) })}</p>
            <Link href={`${base}/${guide}?step=gate`} className={btn} style={{ color }}>{t("openDecision")}</Link>
          </>
        ) : goals.length === 0 ? (
          <>
            <p className="m-0 mt-1 text-[13px] opacity-90">{n.state === "done" ? t("noGoalsDone") : phaseIdx > curIdx ? t("laterPhase") : t("noGoals")}</p>
            <Link href={`${base}/${guide}?step=${encodeURIComponent(n.id)}`} className={btn} style={{ color }}>{t("openStep")}</Link>
          </>
        ) : (
          <>
            <p className="m-0 mt-1 text-[13px] opacity-90">{t("goalsSummary", { done: goals.filter((g) => g.done).length, total: goals.length, worth: goals.reduce((s, g) => s + g.worth, 0) })}</p>
            <ul className="m-0 mt-3 flex list-none flex-col rounded-xl bg-white px-2 py-1" style={{ color: INK }}>
              {goals.map((g) => <GoalRow key={g.id} g={g} size={13} />)}
            </ul>
            <Link href={`${base}/${guide}?step=${encodeURIComponent(n.id)}`} className={btn} style={{ color }}>{t("openStep")}</Link>
          </>
        )}
      </div>
    );
  };

  const Fold = ({ k, title, summary }: { k: string; title: string; summary: string }) => (
    <button onClick={() => toggle(k)} className="flex w-full items-center gap-2 text-left">
      <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: SUB }}>{title}</span>
      {!shown[k] && <span className="min-w-0 flex-1 truncate text-[12px]" style={{ color: SUB }}>· {summary}</span>}
      <span className="ml-auto shrink-0" style={{ color: SUB }}>{shown[k] ? <ChevronUp size={16} /> : <ChevronDown size={16} />}</span>
    </button>
  );

  // ── Klart: the latest win, the done step closest before where you are ──
  const lastDone = (curPos > 0 ? steps.slice(0, curPos).reverse() : current ? [] : steps.slice().reverse()).find((s) => s.done);
  const winGoals = lastDone ? lastDone.cards.filter((g) => g.done) : [];
  const winPanel = () => lastDone && (
    <div className="rounded-2xl border bg-white px-4 py-2.5" style={{ borderColor: LINE }}>
      <Fold k="win" title={t("winTitle", { step: lastDone.label })} summary={winGoals.length ? t("winSummary", { count: winGoals.length, worth: winGoals.reduce((s, g) => s + g.worth, 0) }) : t("winNoCards")} />
      {shown.win && (
        <ul className="m-0 mt-1.5 flex list-none flex-col p-0">
          {winGoals.map((g) => (
            <li key={g.id} className="flex items-center gap-2.5 py-1 text-[14px]">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full" style={{ background: GREEN }}><Check size={12} color="white" strokeWidth={3} /></span>
              <span className="min-w-0 flex-1">{g.title}</span>
              {g.worth > 0 && <span className="text-[12px] font-bold" style={{ color: GREEN }}>+{g.worth} ✦</span>}
              {(g.earned[0]?.person ?? g.assignee) && <Face p={(g.earned[0]?.person ?? g.assignee)!} />}
            </li>
          ))}
          {winGoals.length === 0 && <li className="py-1 text-[13px]" style={{ color: SUB }}>{t("winNoCards")}</li>}
          {lastDone.decision && <li className="py-1 text-[13px]" style={{ color: SUB }}>{t("decisionOnWay", { title: lastDone.decision })}</li>}
        </ul>
      )}
    </div>
  );

  // ── Nu: what to do in your step, your cards elsewhere, and the decisions to take ──
  const decisionAction = (d: PathDecision) => d.kind === "poll" ? t("vote") : d.kind === "review" ? t("approve") : d.kind === "gate" ? t("takeGate") : t("answer");
  const nowPanel = () => (
    <div className="rounded-2xl border bg-white px-4 py-3" style={{ borderColor: LINE }}>
      <p className="m-0 mb-1 text-[11px] font-bold uppercase tracking-wider" style={{ color: SUB }}>{current ? t("goalsIn", { step: current.label }) : t("allDone")}</p>
      {(current?.cards.length ?? 0) > 0 && (
        <ul className="m-0 flex list-none flex-col p-0">
          {current!.cards.map((g) => <GoalRow key={g.id} g={g} />)}
        </ul>
      )}
      {current && current.cards.length === 0 && (
        <p className="m-0 py-1 text-[13px]" style={{ color: SUB }}>
          {t("noGoals")} {data.canAct && <Link href={`${base}/tasks`} className="font-bold" style={{ color: ACCENT }}>{t("addOnBoard")}</Link>}
        </p>
      )}
      {/* Your own cards that aren't tagged with this step: under their own heading, so the step's list stays the step's. */}
      {data.mineElsewhere.length > 0 && (
        <>
          <p className="m-0 mb-1 mt-3 border-t pt-3 text-[11px] font-bold uppercase tracking-wider" style={{ borderColor: LINE, color: SUB }}>{t("yourCardsElsewhere")}</p>
          <ul className="m-0 flex list-none flex-col p-0">
            {data.mineElsewhere.map((c) => <GoalRow key={c.id} g={c} note={c.step ?? undefined} />)}
          </ul>
        </>
      )}
      {data.decisions.length > 0 && (
        <>
          <p className="m-0 mb-1 mt-3 border-t pt-3 text-[11px] font-bold uppercase tracking-wider" style={{ borderColor: LINE, color: SUB }}>{t("decisionsToTake")}</p>
          <ul className="m-0 flex list-none flex-col p-0">
            {data.decisions.map((d) => (
              <li key={d.id} className="py-1.5">
                <div className="flex items-start gap-2.5 text-[14px]">
                  <Vote size={16} className="mt-0.5 shrink-0" color={SUB} />
                  <span className="min-w-0 flex-1">{d.title}<span className="block text-[12px]" style={{ color: SUB }}>{d.why}</span></span>
                </div>
                <div className="mt-1 flex flex-wrap gap-3 pl-[26px] text-[12px] font-semibold">
                  {d.kind === "review" && d.cardId && data.isLead ? (
                    <>
                      <Link href={`${base}/tasks?card=${d.cardId}`} style={{ color: ACCENT }}>{t("approve")}</Link>
                      <Link href={d.href} style={{ color: SUB }}>{t("open")}</Link>
                    </>
                  ) : (
                    <Link href={d.href} style={{ color: ACCENT }}>{decisionAction(d)}</Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );

  // ── Längre fram: the steps after next and the decision point. Listed once, under Väntande beslut
  // (with Tidsplanen's dates), not again in the path. ──
  const laterSteps = current ? steps.slice(curPos + 2).filter((s) => !s.done) : [];
  const upcoming = [
    ...laterSteps.map((s) => ({ id: `u-${s.key}`, key: `step:${s.key}`, title: t("laterStep", { step: s.label.toLowerCase() }), when: s.label })),
    ...(nextPhase ? [{ id: "u-gate", key: `gate:${curPhase.key}`, title: t("laterGate", { phase: nextPhase.label }), when: t("theGate") }] : []),
  ];
  // ── Väntande beslut: everything still to decide, now and later, with Tidsplanen's dates ──
  const pendingList = [
    ...data.decisions.map((d) => ({ id: d.id, key: d.key, title: d.title, now: true, note: t("canNow"), href: d.href })),
    // The decision point shows up once, either as waiting now or as coming later.
    ...upcoming.filter((u) => !data.decisions.some((d) => d.key === u.key)).map((d) => ({ id: d.id, key: d.key, title: d.title, now: false, note: t("takenAt", { when: d.when }) })),
  ];
  const decisionsBox = () => (
    <PendingDecisions slug={base.split("/").pop()!} base={base} items={pendingList} dates={data.dates} today={data.today} canAct={data.canAct} isLead={data.isLead} solo={solo} />
  );

  // What the project is, above everything: its name and its short description.
  // Without one, members get a way to write it; visitors just see the name.
  const intro = (
    <header className="mb-7 max-w-[760px]" style={{ color: INK }}>
      <h1 className="m-0 text-[26px] font-extrabold leading-tight">{data.intro.title}</h1>
      {data.intro.text ? (
        <p className="m-0 mt-1.5 text-[15px] leading-snug" style={{ color: SUB }}>{data.intro.text}</p>
      ) : data.canAct ? (
        <Link href={`${base}/edit`} className="mt-1.5 inline-block text-[14px] font-semibold" style={{ color: ACCENT }}>{t("introAdd")}</Link>
      ) : null}
    </header>
  );

  // ── Coachen: lifted to the top; what it says here is built by rules, no model call ──
  // Without the coach (AI off for the site), the box still shows what waits for you.
  const waiting = data.decisions.length;
  // In the project's one frame the coach is in the corner only (#1073); the box keeps what waits.
  const onePlace = useOnePlace();
  const hasCoach = !!data.coach?.available && !onePlace;
  const nudge = hasCoach && level !== "OFF" ? data.coach!.nudge : null;
  const nudgeWaits = nudge?.kind === "waiting";
  const showsCoach = !!(me && data.canAct) && !onePlace;
  // The box says the coach's sentence, so the corner bubble doesn't say it again.
  useEffect(() => {
    if (!showsCoach) return;
    setCoachNudgeOnPage(true);
    return () => setCoachNudgeOnPage(false);
  }, [showsCoach]);
  // One place (#1073): what waits for you is said under the map's heading and in the menu;
  // only the rest is listed here.
  const coachBox = () => onePlace ? (data.waiting.length > 0 ? (
    <section>
      <h3 className={`${DISPLAY} text-[21px] leading-tight`}>{t("waitingTitle")}</h3>
      <ul className="m-0 mt-2 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">
        {data.waiting.map((w) => <li key={w.key} className="py-3 text-[16px] text-dark-slate">{w.label} <Link href={w.href} className="font-semibold text-[var(--c)] underline underline-offset-4">{w.cta}</Link></li>)}
      </ul>
    </section>
  ) : null) : me && data.canAct ? (
    <section className="rounded-xl border bg-white p-3.5" style={{ borderColor: LINE }}>
      <div className="mb-2 flex items-center gap-2">
        {hasCoach ? <AgentFace role="coach" size={40} /> : <span className="flex h-7 w-7 items-center justify-center rounded-full text-white" style={{ background: INK }}><Sparkles size={14} /></span>}
        <h3 className="m-0 text-[15px] font-bold">{hasCoach ? t("coachTitle") : t("waitingTitle")}</h3>
      </div>
      {/* On the map the next step stands under the dream already. */}
      {data.main && !map && (
        <div className="mb-3 rounded-xl border p-3" style={{ borderColor: "#B9DCC9", background: "#EEF8F2" }}>
          <p className="m-0 text-[11px] font-bold uppercase tracking-wider" style={{ color: SUB }}>{t("mainTitle")}</p>
          <Link href={data.main.href} className="mt-1 block text-[15px] font-bold leading-snug hover:underline" style={{ color: INK }}>{data.main.title} →</Link>
          <p className="m-0 mt-1 text-[13px]" style={{ color: SUB }}>{t("mainBecause", { reason: t(`mainReason.${data.main.reason}`, { due: data.main.due ?? "" }) })}</p>
        </div>
      )}
      <p className="m-0 text-[13px]">
        {t("hello", { name: first(me.name, "") })}{" "}
        {waiting > 0 ? (
          <><CloseAsideFirst onClick={toNow} className="font-bold underline" style={{ color: ACCENT }}>{t("decisionsCount", { count: waiting })}</CloseAsideFirst> {t("waitingFor", { solo: String(solo) })}</>
        ) : data.waiting.length === 0 && !nudgeWaits ? t("nothingWaiting") : null}
      </p>
      {data.waiting.length > 0 && (
        <ul className="m-0 mt-2 flex list-none flex-col gap-2 p-0">
          {data.waiting.map((w) => (
            <li key={w.key} className="rounded-xl p-2.5 text-[13px]" style={{ background: "#FFF6DC" }}>
              {w.label} <Link href={w.href} className="whitespace-nowrap font-bold" style={{ color: ACCENT }}>{w.cta} →</Link>
            </li>
          ))}
        </ul>
      )}
      {nudge && (nudge.question ? (
        // The coach asked something: the question itself, and its quick replies, answered right here.
        <div className="mt-2 rounded-xl p-2.5 text-[13px]" style={{ background: "#FFF6DC" }}>
          <p className="m-0 text-[11px] font-bold uppercase tracking-wider" style={{ color: SUB }}>{t("coachAsked")}</p>
          <p className="m-0 mt-0.5">{nudge.question}</p>
          <div className="mt-2 flex flex-wrap gap-1.5 text-[12px]">
            {(nudge.replies ?? []).map((q, i) => (
              <button key={q} onClick={() => openCoachDock(q)} className={`rounded-full px-2.5 py-1 ${i === 0 ? "font-semibold text-white" : "border bg-white"}`} style={i === 0 ? { background: ACCENT } : { borderColor: LINE }}>{q}</button>
            ))}
            <button onClick={() => openCoachDock()} className="px-1 py-1 font-bold" style={{ color: ACCENT }}>{t("answerYourself")}</button>
          </div>
        </div>
      ) : (
        <p className="m-0 mt-2 rounded-xl p-2.5 text-[13px]" style={{ background: "#F6F5F1" }}>
          {nudge.href ? <Link href={nudge.href} className="hover:underline">{nudge.text}</Link> : nudge.text}
        </p>
      ))}
      {hasCoach && (
        <CoachOffers
          slug={base.split("/").pop()!}
          level={level}
          solo={solo}
          data={data.offers}
          currentStep={current ? { key: current.key, label: current.label } : null}
          nextDecision={upcoming[0]?.title ?? null}
          plan={{
            items: pendingList.flatMap((d) => (d.key ? [{ key: d.key, now: d.now }] : [])),
            undated: pendingList.filter((d) => d.key && !data.dates[d.key]).length,
            hasDates: pendingList.some((d) => d.key && data.dates[d.key]),
          }}
        />
      )}
      {hasCoach && (
        <>
          <button onClick={() => openCoachDock()} className="mt-3 text-[12px] font-bold" style={{ color: ACCENT }}>{t("talkCoach")}</button>
          <p className="m-0 mt-2 text-[11px]" style={{ color: SUB }}>{t("notHuman", { solo: String(solo) })}</p>
        </>
      )}
    </section>
  ) : null;

  return (
    <>
      <style>{`@keyframes gtfloat{0%{opacity:0;transform:translate(-50%,10px) scale(.8)}20%{opacity:1;transform:translate(-50%,0) scale(1.1)}100%{opacity:0;transform:translate(-50%,-40px)}}`}</style>
      {pop && <div key={pop.id} className="pointer-events-none fixed left-1/2 top-24 z-50 animate-[gtfloat_1.4s_ease-out_forwards] whitespace-nowrap text-[28px] font-extrabold" style={{ color: "#E09A1A" }}>{pop.text}</div>}
      {error && (
        <div role="alert" className="mb-4 flex items-start gap-2 rounded-xl border px-3 py-2 text-[13px]" style={{ borderColor: "#F3C6B5", background: "#FDF1EC", color: INK }}>
          <span className="flex-1">{t("error", { error })}</span>
          <button onClick={() => setError(null)} aria-label={t("close")}><X size={14} /></button>
        </div>
      )}
      {!map && intro}
      <div className={asideTitle ? "grid gap-6" : "grid gap-6 lg:grid-cols-[1fr_300px]"}>
        <div className="min-w-0">
          {map}
          <div className={`${map ? "mt-8" : "mb-6"} flex flex-col gap-3 lg:hidden`}>{coachBox()}{decisionsBox()}</div>
          {/* The path itself, on white in its own frame, like the boxes beside it. */}
          {!map && <div className="rounded-xl border bg-white px-3 py-5 sm:px-5" style={{ borderColor: LINE }}>
          {units.map((u) => {
            const color = u.phase.state === "next" ? GREY : u.phase.color;
            const folded = (i: number) => (i === curIdx) === flipped.has(i);
            const isFolded = folded(u.idx);
            // Lines in and out of the phase's flag, in pixels. On a phone the flag sits in the line.
            const fx = narrow ? 28 : 94;
            const from = u.idx > 0 && (folded(u.idx - 1) ? { x: fx, y: -64 } : { x: 28, y: -59 });
            const reached = u.idx <= curIdx;
            const isImpact = u.phase.key === "IMPACT";
            return (
              <section key={u.phase.key} className="relative mb-8">
                {narrow && isFolded && u.idx < units.length - 1 && <span className="absolute left-[26px] w-[4px]" style={{ top: 32, bottom: -64, ...dotsV(u.idx + 1 <= curIdx ? u.phase.color : undefined) }} />}
                <div className={`relative flex gap-3 ${narrow ? "min-h-[64px] items-start pt-[2px]" : "h-[64px] items-center"}`}>
                  <svg className="pointer-events-none absolute left-0 top-0 h-px w-px overflow-visible" aria-hidden>
                    {from && !(narrow && folded(u.idx - 1)) && <line x1={from.x} y1={from.y} x2={fx} y2={32} {...DOT_STROKE} {...(reached ? { stroke: units[u.idx - 1].phase.color, strokeWidth: 3.6 } : {})} />}
                    {!isFolded && <line x1={fx} y1={32} x2={28} y2={103} {...DOT_STROKE} {...(reached ? { stroke: u.phase.color, strokeWidth: 3.6 } : {})} />}
                  </svg>
                  <Link href={`${base}/${u.phase.guide}`} title={t("openGuide", { phase: u.phase.label })} className={`relative z-[1] flex w-[60px] shrink-0 justify-center ${narrow ? "-ml-[2px]" : "ml-[64px]"}`}>
                    <span className="flex h-[60px] w-[60px] items-center justify-center rounded-[18px] bg-white transition hover:scale-105" style={{ border: `5px solid ${u.phase.color}` }}>
                      <Flag size={26} color={u.phase.color} strokeWidth={2.5} />
                    </span>
                  </Link>
                  <div className={`min-w-0 flex-1 ${narrow ? "pt-1.5" : ""}`}>
                    <h2 className={`m-0 text-[14px] font-bold leading-tight ${narrow ? "" : "truncate"}`} style={{ color: u.phase.state === "next" ? SUB : INK }}>
                      {t("phaseHeading", { num: u.idx + 1, phase: u.phase.label })}{isImpact ? t("impactGoal") : ""}:{" "}
                      <span className="font-semibold" style={{ color: SUB }}>{t(`q_${u.phase.key}` as never)}{isImpact ? ` ${t("impactFilled", { done: curIdx, total: data.phases.length - 1 })}` : ""}</span>
                    </h2>
                    {isFolded ? (
                      // A folded phase shows its steps as a row of numbered bubbles; a tap opens the phase.
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <button onClick={() => flip(u.idx)} title={t("showSteps", { phase: u.phase.label })} className="flex flex-wrap items-center gap-y-1">
                          {u.nodes.map((m, mi) => {
                            const isDone = m.state === "done" || (m.kind === "gate" && u.idx < curIdx);
                            const c = u.phase.state === "next" ? DOT : u.phase.color;
                            return (
                              <span key={m.id} className="flex items-center">
                                {mi > 0 && <span className="h-[3px] w-[10px]" style={{ ...DOTS_H, backgroundSize: "5px 3px", backgroundImage: `radial-gradient(circle, ${isDone ? c : DOT} 1.2px, transparent 1.5px)` }} />}
                                {m.kind === "impact"
                                  ? <span className="flex h-[26px] w-[26px] items-center justify-center rounded-full bg-white" title={m.label} style={{ border: `3px solid ${isDone ? c : u.phase.color + "55"}` }}><Sprout size={12} color={isDone ? c : "#8F8A80"} /></span>
                                  : m.kind === "gate"
                                  ? <span className="mx-[3px] flex h-[18px] w-[18px] rotate-45 items-center justify-center rounded-[4px]" title={m.label} style={{ background: isDone ? "#FFC83D" : "#DDD9D0" }}><span className="-rotate-45">{isDone ? <Trophy size={9} color="#7A4B00" /> : <Lock size={8} color="white" />}</span></span>
                                  : <span className="flex h-[26px] w-[26px] items-center justify-center rounded-full bg-white text-[12px] font-extrabold" title={m.label} style={{ border: `3px solid ${isDone || m.state === "current" ? c : u.phase.color + "55"}`, color: isDone ? c : "#8F8A80" }}>{m.kind === "step" ? m.num : ""}</span>}
                              </span>
                            );
                          })}
                        </button>
                        <Link href={`${base}/${u.phase.guide}`} className="text-[11px] font-semibold" style={{ color: u.phase.state === "next" ? SUB : GREEN }}>
                          {u.phase.state === "done" ? t("guideDone") : u.phase.state === "current" ? t("guideCurrent", { done: doneCount, total: steps.length }) : t("guide")} →
                        </Link>
                      </div>
                    ) : (
                      <p className="m-0 flex flex-wrap gap-x-3 text-[11px] font-semibold">
                        <Link href={`${base}/${u.phase.guide}`} style={{ color: u.phase.state === "next" ? SUB : GREEN }}>
                          {u.phase.state === "done" ? t("guideOpenDone") : u.phase.state === "current" ? t("guideOpenCurrent", { done: doneCount, total: steps.length }) : t("guideStart")} →
                        </Link>
                        <button onClick={() => flip(u.idx)} className="inline-flex items-center gap-0.5" style={{ color: SUB }}>{t("fold")} <ChevronUp size={12} /></button>
                      </p>
                    )}
                  </div>
                </div>

                {!isFolded && (
                  <div className="relative mt-4 flex flex-col gap-3" ref={u.phase.state === "current" ? pathRef : undefined}>
                    {/* From your step, stepped out, straight back to the next step on the line. */}
                    {u.phase.state === "current" && geo && !narrow && (
                      <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden>
                        <line x1={geo.x2} y1={geo.y2} x2={geo.x3} y2={geo.y3} {...DOT_STROKE} />
                      </svg>
                    )}
                    {u.nodes.map((n, ni) => {
                      // The path is drawn one stretch per symbol, from its centre to the next one's, so each
                      // stretch takes the colour of the step it leaves. Steps stepping out draw their own.
                      const centre = (m: Node) => (m.state === "current" && u.phase.state === "current" ? 34 : m.kind === "gate" ? 27 : 23);
                      const after = u.nodes[ni + 1];
                      const outOfLine = !narrow && u.phase.state === "current" && (n.id === prevId || (n.state === "current" && !!upNextId));
                      const doneHere = n.state === "done" || (n.kind === "gate" && u.idx < curIdx);
                      const inCurrent = u.phase.state === "current";
                      return (
                        <div key={n.id} data-node={n.id} className="relative" ref={n.state === "current" && inCurrent ? nowRef : undefined} tabIndex={n.state === "current" && inCurrent ? -1 : undefined}>
                          {!outOfLine && after && <span className="absolute left-[26px] w-[4px]" style={{ top: centre(n), bottom: -(12 + centre(after)), ...dotsV(doneHere ? color : undefined) }} />}
                          {(() => {
                            // The box that belongs to this step: the latest win after the step before yours,
                            // what to do and decide by yours.
                            const panel = !inCurrent ? null
                              : n.kind === "step" && n.id === lastDone?.key ? winPanel()
                              : n.state === "current" ? nowPanel()
                              : null;
                            return (
                              <>
                                {inCurrent && n.kind === "step" && n.id === lastDone?.key && n.id === prevId && !narrow && (
                                  <svg className="absolute left-[28px] top-[23px] h-[calc(100%+23px)] w-[102px] overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
                                    <line x1="0" y1="0" x2="100" y2="100" {...DOT_STROKE} stroke={color} strokeWidth={3.6} />
                                  </svg>
                                )}
                                <NodeButton n={n} color={color} panel={narrow ? undefined : panel} href={n.kind === "impact" ? `${base}/impact` : `${base}/${u.phase.guide}?step=${n.kind === "gate" ? "gate" : encodeURIComponent(n.id)}`} />
                                {narrow && panel && <div className="relative mb-4 mt-3 pl-[68px]">{panel}</div>}
                              </>
                            );
                          })()}
                          {open === n.id && !(n.state === "current" && inCurrent) && <div className="relative mt-5 max-w-[520px] pl-[68px]"><Popover n={n} color={color} phaseIdx={u.idx} /></div>}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
          </div>}
          {below}
        </div>
        {asideTitle ? (
          <WorkspaceAside title={asideTitle} openLabel={asideOpenLabel} focusOnHash={asideFocusOnHash}>
            {/* Under lg the coach and the decisions are already in the middle
                (above the path): only one copy at a time (Codex, 1e30ee99). */}
            {asideTop}
            <div className={onePlace ? "hidden flex-col gap-8 lg:flex" : "hidden flex-col gap-3 lg:flex"}>{coachBox()}{decisionsBox()}</div>
            {aside}
          </WorkspaceAside>
        ) : (
          <aside className="flex min-w-0 flex-col gap-4">
            <div className="hidden flex-col gap-3 lg:flex">{coachBox()}{decisionsBox()}</div>
            {aside}
          </aside>
        )}
      </div>
      {finishing && <HowDidItGo cardId={finishing.id} href={`${base}/tasks?card=${finishing.id}`} title={finishing.title} what={finishing.what} alone={!!finishing.alone} onClose={() => setFinishing(null)} send={(text) => handIn(finishing, text)} />}
    </>
  );
}
