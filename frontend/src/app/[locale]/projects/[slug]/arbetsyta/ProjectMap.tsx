"use client";

// Kartan (#988): the project's Hem. The dream, the one thing to do now, the
// journey with a dot per task, and the phase's steps with their tasks. The board
// and the timeline are two other views of the same cards, so nothing is kept
// here: a button goes through the board's own paths (path-actions.ts).

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check, ChevronDown, Plus, Star, X } from "lucide-react";
import { Link } from "@/i18n/navigation";
import ReturnFocusLink from "@/components/ReturnFocusLink";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { phaseDots } from "@/lib/phaseDots";
import type { Recommendation } from "@/lib/homeRecommendation";
import { createStepCard } from "../(workspace)/ide/actions";
import { finishCard, takeCard, type PathResult } from "./path-actions";
import CardDialog from "@/components/CardDialog";
import HowDidItGo from "@/components/HowDidItGo";
import { createCard } from "../(workspace)/kanban/actions";
import ReviewBox, { type PathReview } from "./ReviewBox";
import type { PathCard, PathPerson, PathPhase } from "./WorkspacePath";
import { useOnePlace } from "@/components/workspace/WorkspaceMode";
import { DISPLAY, LEAD, LIGHT, TITLE } from "@/components/resan/styles";
import type { RethinkHow } from "@/lib/rethinkRules";
import RethinkStory from "../(workspace)/tankt-om/RethinkStory";

export type MapData = {
  base: string;
  slug: string;
  title: string;
  dream: string | null;
  main: Recommendation | null;
  /** The card a lead is asked to approve right now (#1000), when that is the one thing to do. */
  review: (PathCard & { review: PathReview }) | null;
  me: string | null;
  canAct: boolean;
  isLead: boolean;
  phases: (PathPhase & { loose: PathCard[] })[];
  /** Cards that belong to no phase: shown with the phase the project is in. */
  untagged: PathCard[];
  team: PathPerson[];
  /** "Vi har tänkt om" (#1100): may this person write one, and the ones they may read, latest first. */
  canRethink: boolean;
  rethinks: { id: string; phase: string; mine: boolean; believed: string; learned: string; how: RethinkHow; changed: string[]; who: string; day: string }[];
};

const display = newHomeDisplayFont.className;
const INK = "text-[#1D2B26]";
const QUIET = "text-[#56605B]";
const SOLID = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[var(--c)] px-5 text-[15px] font-bold text-white hover:opacity-90 disabled:opacity-50";
const LINE_BTN = "inline-flex min-h-11 items-center justify-center rounded-full border-2 border-[var(--c)] px-4 text-[14px] font-bold text-[var(--c)] hover:bg-[var(--t)] disabled:opacity-50";

// Where the phases stand, in percent, and last the dream they lead to. On a
// narrow screen the path turns at the edge, so there is room for the dots.
const WIDE = { height: 245, at: [[6, 66], [21, 20], [36, 66], [51, 20], [66, 66], [80, 20], [93, 62]] };
const NARROW = { height: 360, at: [[14, 11], [50, 11], [86, 11], [86, 51], [50, 51], [14, 51], [50, 86]] };
const DOT = 11.5;

// Even points along the curve between two places, clear of the circles.
function along([x1, y1]: number[], [x2, y2]: number[], clear: number) {
  const m = (x1 + x2) / 2;
  // Straight down goes past the phase's own name and count first.
  const from = Math.abs(x2 - x1) < clear ? clear + 42 : clear;
  const pts = Array.from({ length: 81 }, (_, i) => {
    const t = i / 80;
    const k = [(1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t * t, t ** 3];
    return [k[0] * x1 + k[1] * m + k[2] * m + k[3] * x2, k[0] * y1 + k[1] * y1 + k[2] * y2 + k[3] * y2];
  }).filter(([x, y]) => Math.hypot(x - x1, y - y1) > from && Math.hypot(x - x2, y - y2) > clear);
  const far = pts.map((_, i) => pts.slice(1, i + 1).reduce((d, q, j) => d + Math.hypot(q[0] - pts[j][0], q[1] - pts[j][1]), 0));
  const length = far.at(-1) ?? 0;
  return { length, place: (i: number, n: number) => pts[far.findIndex((d) => d >= (length * (i + 0.5)) / n)] ?? pts[0] };
}

const first = (n: string | null) => n?.split(" ")[0] ?? "?";

export function Faces({ who, size = 26 }: { who: PathPerson[]; size?: number }) {
  return (
    <span className="flex shrink-0 -space-x-2">
      {who.map((p) => (
        <span key={p.id} title={p.name ?? ""} style={{ width: size, height: size, fontSize: size * 0.42 }} className="relative grid place-items-center overflow-hidden rounded-full bg-[#DCE6DD] font-bold text-[#1D2B26] ring-2 ring-white">
          {p.image ? <Image src={p.image} alt="" fill className="object-cover" unoptimized /> : (p.name ?? "?").charAt(0).toUpperCase()}
        </span>
      ))}
    </span>
  );
}

function Worth({ n }: { n: number }) {
  return n > 0 ? (
    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[14px] font-bold text-[#7A4B00]">
      <Star aria-hidden className="h-4 w-4 text-[#E39A00]" fill="currentColor" />{n} TT
    </span>
  ) : null;
}

// The journey: a dot between two phases is a task in the first of them, and
// it lights when the task is done.
function Journey({ data, shown, pick, flat = false }: { data: MapData; shown: number; pick: (i: number) => void; flat?: boolean }) {
  const t = useTranslations("ProjectMap");
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const at = data.phases.findIndex((p) => p.state === "current");
  const { height, at: places } = width && width < 560 ? NARROW : WIDE;
  const px = places.map(([x, y]) => [(x / 100) * width, (y / 100) * height]);
  const legs = data.phases.map((p, i) => {
    const tasks = [...p.steps.flatMap((s) => s.cards), ...p.loose, ...(i === at ? data.untagged : [])].filter((c) => !c.extra);
    const line = along(px[i], px[i + 1], 28);
    const { dots, shared } = phaseDots(tasks, p.steps.map((s) => ({ done: i < at || (i === at && s.done) })), line.length / DOT);
    return { tasks, line, dots, shared };
  });
  const last = data.phases.length - 1;
  const there = legs[last].dots.every((d) => d === "done") && at === last;
  return (
    <div>
      <div ref={box} style={width ? { height } : undefined} className={`relative h-[360px] sm:h-[245px] ${flat ? "" : "rounded-[24px] bg-[color-mix(in_oklab,var(--c)_6%,white)]"}`}>
        {width > 0 && (
          <>
            <div aria-hidden>
              {legs.map((leg, i) => leg.dots.map((d, j) => {
                const [x, y] = leg.line.place(j, leg.dots.length);
                return <span key={`${i}-${j}`} data-dot={d} style={{ left: x, top: y }} className={`absolute h-[9px] w-[9px] -translate-x-1/2 -translate-y-1/2 rounded-full transition-[background-color,box-shadow,transform] duration-700 motion-reduce:transition-none ${d === "done" ? "scale-110 bg-[var(--c)] shadow-[0_0_0_2px_color-mix(in_oklab,var(--c)_22%,transparent)]" : d === "going" ? "border-2 border-[var(--c)] bg-white" : "bg-[#C3CCC7]"}`} />;
              }))}
            </div>
            <ol aria-label={t("journey")} className="m-0 list-none p-0">
              {data.phases.map((p, i) => {
                const past = i < at;
                const now = i === at;
                const { tasks } = legs[i];
                const done = tasks.filter((c) => c.done).length;
                return (
                  <li key={p.key} style={{ left: px[i][0], top: px[i][1] }} className="absolute -translate-x-1/2 -translate-y-[22px]">
                    <button type="button" aria-current={now ? "step" : undefined} aria-pressed={shown === i} onClick={() => pick(i)} className="group flex min-w-11 flex-col items-center gap-0.5 rounded-2xl focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-navy">
                      <span className={`grid h-11 w-11 place-items-center rounded-full text-[17px] font-bold group-hover:scale-105 ${past ? "bg-[var(--c)] text-white" : now ? "border-4 border-[var(--c)] bg-white text-[var(--c)] shadow-[0_0_0_5px_color-mix(in_oklab,var(--c)_18%,transparent)]" : "border-2 border-[#C3CCC7] bg-white text-[#56605B]"}`}>
                        {past ? <Check aria-label={t("done")} className="h-5 w-5" strokeWidth={3} /> : i + 1}
                      </span>
                      {/* The way turned here (#1100). */}
                      {data.rethinks.some((r) => r.phase === p.key) && (
                        <span className="absolute -top-[34px] left-1/2 flex -translate-x-1/2 flex-col items-center whitespace-nowrap text-[13px] font-bold leading-4 text-[#A83E00]">
                          {t("rethought")}
                          <svg aria-hidden width="30" height="17" viewBox="0 0 30 17" fill="none" stroke="#C94A00" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M4 15C-1 -1 31 -1 26 13M20.5 9.5 26 14l3-6.5" /></svg>
                        </span>
                      )}
                      <span className={`mt-1 whitespace-nowrap rounded-full px-2 text-[14px] font-bold leading-6 ${shown === i ? "bg-[var(--c)] text-white" : INK}`}>{p.label}</span>
                      {tasks.length > 0 && <span className={`whitespace-nowrap text-[12px] leading-4 ${QUIET}`}><span aria-hidden>{t("ofTasks", { done, total: tasks.length })}</span><span className="sr-only">{t("ofTasksRead", { done, total: tasks.length })}</span></span>}
                    </button>
                  </li>
                );
              })}
            </ol>
            <span style={{ left: px[last + 1][0], top: px[last + 1][1] }} className="absolute flex -translate-x-1/2 -translate-y-[22px] flex-col items-center">
              <span className={`grid h-11 w-11 place-items-center rounded-full ${there ? "bg-[#FFF1D6]" : "bg-white"}`}><Star aria-hidden className={`h-7 w-7 ${there ? "text-[#E39A00]" : "text-[#C3CCC7]"}`} fill="currentColor" /></span>
              <span className={`mt-1 text-[14px] font-bold leading-6 ${INK}`}>{t("theDream")}</span>
            </span>
          </>
        )}
      </div>
      <p className={`m-0 mt-2 text-[14px] ${QUIET}`}>{t("dotMeans")}{legs.some((l) => l.shared) ? ` ${t("dotShared")}` : ""}</p>
    </div>
  );
}

export default function ProjectMap({ data, now, news, tail }: { data: MapData; now?: ReactNode; news?: string | null; tail?: ReactNode }) {
  const t = useTranslations("ProjectMap");
  const tPath = useTranslations("WorkspacePath");
  const tRoom = useTranslations("OnePlace.journey");
  const router = useRouter();
  const [pending, start] = useTransition();
  const at = Math.max(0, data.phases.findIndex((p) => p.state === "current"));
  const [shown, setShown] = useState(at);
  const [said, setSaid] = useState<{ text: string; bad?: boolean } | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [finishing, setFinishing] = useState<PathCard | null>(null);
  const [reviewing, setReviewing] = useState<string | null>(null);
  // Kept while the page reloads: the words of what was just approved can become the next task.
  const [approved, setApproved] = useState<{ name: string; worth: number; text: string; next: "ask" | "write" } | null>(null);
  const thanks = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (approved?.next === "ask") thanks.current?.focus(); }, [approved]);
  const { base } = data;
  const onePlace = useOnePlace();
  const phase = data.phases[shown];
  const steps = phase.steps;
  const hereIdx = steps.findIndex((s) => s.here);
  const isNow = shown === at;
  const doneSteps = steps.filter((s) => s.done).length;
  const rest = isNow ? [...phase.loose, ...data.untagged] : phase.loose;
  const cards = [...steps.flatMap((s) => s.cards), ...rest];
  const counted = cards.filter((c) => !c.extra);
  const doneCards = cards.filter((c) => c.done).length;
  const cardHref = (id: string) => `${base}/tasks?card=${id}&fran=karta`;

  const errorText = (error: string) => tPath("error", { error: ["not_allowed", "not_yours", "taken", "gone", "words", "onCard", "changed", "own_dream", "blocked"].includes(error) ? t(`error_${error}` as "error_taken") : error });
  const onApproved = (c: PathCard & { review: PathReview }) => {
    setReviewing(null);
    setSaid(null);
    setApproved({ name: first(c.review.by?.name ?? null), worth: c.review.pays ?? 0, text: c.review.text ?? "", next: "ask" });
    router.refresh();
  };
  const onSentBack = (c: PathCard & { review: PathReview }) => {
    setReviewing(null);
    setSaid({ text: t("sentBack", { name: first(c.review.by?.name ?? null) }) });
    router.refresh();
  };
  const onStale = (gone: boolean) => {
    if (gone) {
      setReviewing(null);
      setSaid({ bad: true, text: errorText("gone") });
    }
    router.refresh();
  };
  const hasReview = (c: PathCard | undefined): c is PathCard & { review: PathReview } => !!c?.review;

  const run = (fn: () => Promise<PathResult>, worth = 0) => {
    setSaid(null);
    start(async () => {
      try {
        const res = await fn();
        if (!res.ok) setSaid({ bad: true, text: errorText(res.error) });
        // Open to several (#1010): one's own card opens.
        else if (res.cardId) router.push(cardHref(res.cardId));
        else {
          if (res.column === "DONE") setSaid({ text: worth > 0 ? t("landedWorth", { worth }) : t("landed") });
          if (res.column === "REVIEW") setSaid({ text: tPath("sentForApproval") });
          router.refresh();
        }
      } catch {
        setSaid({ bad: true, text: t("tryAgain") });
      }
    });
  };

  const action = (c: PathCard) => {
    if (!data.canAct) return null;
    const mine = !!data.me && c.assignee?.id === data.me;
    if (c.column === "REVIEW") return data.isLead && hasReview(c) ? <button type="button" disabled={pending} aria-label={t("approveAria", { title: c.title })} onClick={() => setReviewing(c.id)} className={LINE_BTN}>{t("approve")}</button> : null;
    if (mine) return <button type="button" disabled={pending} aria-label={t("finishAria", { title: c.title })} onClick={() => (c.onCard ? router.push(cardHref(c.id)) : setFinishing(c))} className={LINE_BTN}>{t("finish")}</button>;
    if (c.extra === "own") return null;
    if (!c.assignee) return <button type="button" disabled={pending} aria-label={t("takeAria", { title: c.title })} onClick={() => run(() => takeCard(c.id))} className={LINE_BTN}>{t("take")}</button>;
    return null;
  };

  // The state in words, never by colour alone.
  const state = (c: PathCard) => {
    const who = c.assignee ? (c.assignee.id === data.me ? t("you") : first(c.assignee.name)) : null;
    const word = c.column === "REVIEW" ? t("inReview") : c.column === "DOING" ? t("doing") : who ? null : t(c.extra === "own" ? "forOthers" : data.canAct || c.open ? "free" : "forTeam");
    return [who, word].filter(Boolean).join(" · ");
  };

  const tile = (c: PathCard) => (
    <li key={c.id} className="rounded-2xl bg-white p-3.5 shadow-sm">
      <Link href={cardHref(c.id)} className={`block break-words text-[15px] font-bold leading-snug hover:underline ${INK}`}>{c.title}</Link>
      <div className={`mt-1.5 flex min-h-7 items-center gap-2 text-[14px] ${INK}`}>
        {c.assignee && <Faces who={[c.assignee]} />}
        <span className="min-w-0 flex-1">{state(c)}</span>
        <Worth n={c.worth} />
      </div>
      {action(c) && <div className="mt-2">{action(c)}</div>}
    </li>
  );

  // Open tasks first; the finished ones stay a tap away.
  // A long list shows its first tasks, yours first; the rest a tap away too.
  const list = (all: PathCard[], wide = false) => {
    const rank = (c: PathCard) => (data.me && c.assignee?.id === data.me ? 0 : c.column === "REVIEW" ? 1 : c.column === "DOING" ? 2 : 3);
    const most = wide ? 6 : 4;
    const ul = `m-0 mt-2.5 list-none gap-2 p-0 ${wide ? "grid sm:grid-cols-2 xl:grid-cols-3" : "grid"}`;
    const open = all.filter((c) => !c.done).sort((a, b) => rank(a) - rank(b));
    const done = all.filter((c) => c.done);
    return (
      <>
        {open.length > 0 && <ul className={ul}>{open.slice(0, most).map(tile)}</ul>}
        {open.length > most && (
          <details className="group/fler mt-1.5">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-xl px-2 text-[14px] font-bold text-[var(--c)] hover:bg-white [&::-webkit-details-marker]:hidden">{t("showMore", { count: open.length - most })}<ChevronDown aria-hidden className="ml-auto h-4 w-4 group-open/fler:rotate-180" /></summary>
            <ul className={ul}>{open.slice(most).map(tile)}</ul>
          </details>
        )}
        {done.length > 0 && (
          <details className="group mt-1.5">
            <summary className={`flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-xl px-2 text-[14px] font-semibold ${INK} hover:bg-white [&::-webkit-details-marker]:hidden`}>
              <Check aria-hidden className="h-4 w-4 text-[var(--c)]" strokeWidth={3} />{t("doneCards", { count: done.length })}<ChevronDown aria-hidden className="ml-auto h-4 w-4 group-open:rotate-180" />
            </summary>
            <ul className="m-0 list-none p-0">
              {done.map((c) => {
                const who = c.earned.length ? c.earned.map((e) => e.person) : c.assignee ? [c.assignee] : [];
                return (
                  <li key={c.id}>
                    <Link href={cardHref(c.id)} className={`flex min-h-11 items-center gap-2 rounded-xl px-2 py-1.5 text-[14px] leading-snug hover:bg-white ${INK}`}><span className="min-w-0 flex-1 break-words">{c.title}</span><Faces who={who.slice(0, 3)} size={24} /></Link>
                  </li>
                );
              })}
            </ul>
          </details>
        )}
      </>
    );
  };

  const main = data.main;
  const bare = (x: string) => x.toLowerCase().replace(/[.!…\s]+$/, "");
  const sameWords = !!data.dream && bare(data.dream) === bare(data.title);
  const saidInDream = !!data.dream && bare(data.dream).startsWith(bare(data.title));
  const toReview = reviewing ? [...data.phases.flatMap((p) => [...p.steps.flatMap((x) => x.cards), ...p.loose]), ...data.untagged].find((c) => c.id === reviewing) : undefined;
  const after = data.phases[at + 1];
  const left = data.phases[at].steps.filter((s) => !s.done).length;

  const thanksBox = approved && (
        <section className="mt-4 rounded-[22px] bg-[#FFF1D6] px-5 py-4 sm:px-6">
          <div className="flex items-start gap-3">
            <h2 ref={thanks} tabIndex={-1} className={`${display} m-0 min-w-0 flex-1 break-words text-[20px] font-bold leading-tight outline-none ${INK}`}>{t("thanksApproved", { name: approved.name, worth: approved.worth })}</h2>
            <button type="button" onClick={() => setApproved(null)} aria-label={tPath("close")} className="-mr-2 -mt-2 grid h-11 w-11 place-items-center rounded-full hover:bg-white/60"><X aria-hidden className="h-4 w-4" /></button>
          </div>
          {approved.next === "ask" ? (
            <button type="button" onClick={() => setApproved({ ...approved, next: "write" })} className={`${LINE_BTN} mt-2`}>{t("answerToTask")}</button>
          ) : (
            <form className="mt-2" onSubmit={(e) => {
              e.preventDefault();
              const title = String(new FormData(e.currentTarget).get("title") ?? "").trim();
              if (title) run(async () => {
                const res = await createCard(data.slug, title, "TODO");
                if ("error" in res && res.error) return { ok: false, error: "not_allowed" };
                setApproved(null);
                setSaid({ text: t("taskAdded") });
                return { ok: true };
              });
            }}>
              <label className={`block text-[15px] font-bold ${INK}`}>{t("addLabel")}
                <textarea name="title" autoFocus required rows={2} maxLength={200} defaultValue={approved.text.replace(/\s+/g, " ").slice(0, 200)} className="mt-1.5 w-full rounded-xl border border-[#7C8781] bg-white p-3 text-[16px] font-normal outline-none focus:border-[var(--c)] focus:ring-1 focus:ring-[var(--c)]" />
              </label>
              <div className="mt-2 flex flex-wrap gap-2"><button type="submit" disabled={pending} className={SOLID}>{t("add")}</button><button type="button" onClick={() => setApproved(null)} className={`min-h-11 px-3 text-[14px] font-bold ${INK}`}>{t("cancel")}</button></div>
            </form>
          )}
        </section>
  );
  const toast = (
    <div role="status" className="empty:hidden">
          {said && <p className={`fixed inset-x-4 bottom-20 z-40 m-0 mx-auto flex max-w-[560px] items-center gap-3 rounded-2xl px-4 py-2 text-[15px] font-semibold shadow-lg ${INK} ${said.bad ? "bg-[#FDECE6]" : "bg-[#FFF1D6]"}`}><span className="flex-1">{said.text}</span><button type="button" onClick={() => setSaid(null)} aria-label={tPath("close")} className="grid h-11 w-11 place-items-center rounded-full hover:bg-white/60"><X aria-hidden className="h-4 w-4" /></button></p>}
    </div>
  );
  const dialogs = (
    <>
      {finishing && (
        <HowDidItGo
          cardId={finishing.id}
          href={cardHref(finishing.id)}
          title={finishing.title}
          what={finishing.what}
          alone={!!finishing.alone}
          onClose={() => setFinishing(null)}
          send={async (text) => {
            const c = finishing;
            const res = await finishCard(c.id, text);
            if (!res.ok) return errorText(res.error);
            setFinishing(null);
            run(async () => res, c.worth);
          }}
        />
      )}
      {hasReview(toReview) && (
        <CardDialog label={t("approveAria", { title: toReview.title })} panel={false} onClose={() => setReviewing(null)}>
          <div className="overflow-y-auto bg-[var(--t)] p-5 pt-3 sm:p-8 sm:pt-4">
            <div className="flex justify-end"><button type="button" onClick={() => setReviewing(null)} aria-label={tPath("close")} className="-mr-2 grid h-11 w-11 place-items-center rounded-full bg-white hover:bg-white/60"><X aria-hidden className="h-5 w-5" /></button></div>
            <ReviewBox card={toReview} href={cardHref(toReview.id)} onApproved={() => onApproved(toReview)} onSentBack={() => onSentBack(toReview)} onStale={onStale} />
          </div>
        </CardDialog>
      )}
    </>
  );
  const addForm = (s: { key: string; label: string }) => (
                <form
                  className="mt-2 rounded-2xl bg-white p-3"
                  onKeyDown={(e) => { if (e.key === "Escape") setAdding(null); }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const title = String(new FormData(e.currentTarget).get("title") ?? "").trim();
                    if (title) run(async () => {
                      const res = await createStepCard(data.slug, s.key, title);
                      if ("error" in res && res.error) return { ok: false, error: String(res.error) };
                      setAdding(null);
                      return { ok: true };
                    });
                  }}
                >
                  <label className={`block text-[14px] font-bold ${INK}`}>{t("addLabel")}
                    <input name="title" autoFocus required maxLength={200} className="mt-1.5 min-h-11 w-full rounded-xl border border-[#7C8781] px-3 text-[16px] font-normal outline-none focus:border-[var(--c)] focus:ring-1 focus:ring-[var(--c)]" />
                  </label>
                  <div className="mt-2 flex flex-wrap gap-2"><button type="submit" disabled={pending} className={SOLID}>{t("add")}</button><button type="button" onClick={() => setAdding(null)} className={`min-h-11 px-3 text-[14px] font-bold ${INK}`}>{t("cancel")}</button></div>
                </form>
  );
  const pick = (i: number) => { setShown(i); setAdding(null); setSaid(null); };

  // One place (#1073): the map as one surface. The project's name, its tasks and
  // its timeline are in the menu, so here are the way, and the steps as rows.
  if (onePlace) {
    const row = (c: PathCard) => (
      <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5">
        <Link href={cardHref(c.id)} className={`min-w-0 flex-[1_1_220px] break-words text-[16px] leading-snug hover:underline ${c.done ? "text-dark-slate/75" : "font-semibold text-dark-slate"}`}>{c.done && <Check aria-label={t("done")} className="mr-1.5 inline h-4 w-4 align-[-2px] text-[var(--c)]" strokeWidth={3} />}{c.title}</Link>
        {!c.done && <span className="inline-flex items-center gap-2 text-[14.5px] text-dark-slate/85">{c.assignee && <Faces who={[c.assignee]} />}{state(c)}</span>}
        {!c.done && <Worth n={c.worth} />}
        {!c.done && action(c)}
      </li>
    );
    const rows = (all: PathCard[], most: number) => {
      const rank = (c: PathCard) => (data.me && c.assignee?.id === data.me ? 0 : c.column === "REVIEW" ? 1 : c.column === "DOING" ? 2 : 3);
      const sorted = [...all.filter((c) => !c.done).sort((a, b) => rank(a) - rank(b)), ...all.filter((c) => c.done)];
      const first = sorted.filter((c) => !c.done).slice(0, most);
      const more = sorted.filter((c) => !first.includes(c));
      const ul = "m-0 list-none divide-y divide-dark-slate/10 p-0";
      return (
        <>
          {first.length > 0 && <ul className={`${ul} mt-1`}>{first.map(row)}</ul>}
          {more.length > 0 && (
            <details className="group/fler">
              <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-[15px] font-semibold text-[var(--c)] hover:underline [&::-webkit-details-marker]:hidden">{more.every((c) => c.done) ? t("doneCards", { count: more.length }) : t("showMore", { count: more.length })}<ChevronDown aria-hidden className="h-4 w-4 group-open/fler:rotate-180" /></summary>
              <ul className={ul}>{more.map(row)}</ul>
            </details>
          )}
        </>
      );
    };
    const open = "inline-flex min-h-11 items-center justify-center rounded-full px-5 text-[15px] font-semibold";
    const toRead = data.rethinks.find((r) => r.mine);
    const turned = data.rethinks.filter((r) => data.phases.some((p) => p.key === r.phase));
    const here = turned.filter((r) => r.phase === phase.key);
    return (
      <div data-project-map className="pt-3 sm:px-2 sm:pt-5">
        <header>
          <h1 className={TITLE}>{tRoom("title")}</h1>
          {data.dream ? <p className={LEAD}>{tRoom("towards", { dream: data.dream })}</p> : data.canAct && <Link href={`${base}/edit`} className="mt-1 inline-flex min-h-11 items-center text-[15px] font-semibold text-[var(--c)] underline underline-offset-4">{tPath("introAdd")}</Link>}
        </header>
        {thanksBox}
        {now || data.review ? (
          <div data-now className="mt-6">
            {now || <section id="nu" tabIndex={-1} className="outline-none"><ReviewBox key={data.review!.id} card={data.review!} href={cardHref(data.review!.id)} onApproved={() => onApproved(data.review!)} onSentBack={() => onSentBack(data.review!)} onStale={onStale} /></section>}
          </div>
        ) : main && (
          <div data-now className="mt-6">
            <section id="nu" tabIndex={-1} aria-labelledby="nu-rubrik" className="flex flex-wrap items-center gap-x-6 gap-y-3 outline-none">
              <div className="min-w-[200px] flex-1">
                <h2 id="nu-rubrik" className="m-0 text-[15px] font-semibold text-dark-slate/80">{tPath("mainTitle")}</h2>
                <p className={`${DISPLAY} break-words text-[23px] leading-tight`}>{main.title}</p>
                <p className="m-0 mt-1 text-[16px] text-dark-slate/85">{t(`why.${main.reason}`, { due: main.due ?? "" })}</p>
              </div>
              <Link href={main.href} className="inline-flex min-h-12 items-center justify-center rounded-full bg-[#D14F00] px-6 text-[16px] font-bold text-white hover:bg-[#B84500]">{t(main.source.kind === "step" ? "goStep" : main.source.kind === "card" ? "goCard" : "goAnswer")}</Link>
            </section>
          </div>
        )}
        {news && <p data-news className="m-0 mt-5 text-[16px] text-dark-slate">{news} <Link href={`${base}/tidslinje`} className="font-semibold text-[var(--c)] underline underline-offset-4">{t("seeNews")}</Link></p>}

        {toRead && (
          <section aria-labelledby="las-omtanket" className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl bg-[#FFF1D6] px-5 py-4">
            <div className="min-w-[200px] flex-1">
              <h2 id="las-omtanket" className={`${DISPLAY} break-words text-[21px] leading-tight`}>{t("rethinkToRead", { names: toRead.who })}</h2>
              <p className="m-0 mt-1 text-[16px] text-dark-slate/85">{t("rethinkToReadWhy")}</p>
            </div>
            <Link href={`${base}/tankt-om/${toRead.id}`} className={LIGHT}>{t("rethinkRead")}</Link>
          </section>
        )}

        <div className={turned.length ? "mt-11" : "mt-7"}><Journey data={data} shown={shown} pick={pick} flat /></div>

        {here.length > 0 && (
          <section aria-labelledby="omtankt" className="mt-7 border-l-4 border-[#C94A00] pl-4 sm:pl-5">
            <h2 id="omtankt" className={`${DISPLAY} text-[23px] leading-tight`}>{t("rethought")}</h2>
            {here.map((r, i) => (
              <div key={r.id} className={i ? "mt-6 border-t border-dark-slate/15 pt-5" : ""}>
                <p className="m-0 mt-1 text-[15px] text-dark-slate/80">{r.day} · {r.who}</p>
                <RethinkStory believed={r.believed} learned={r.learned} how={r.how} changed={r.changed} />
                <Link href={`${base}/tankt-om/${r.id}`} aria-label={t("rethinkBeforeAria", { day: r.day })} className="inline-flex min-h-11 items-center text-[15px] font-semibold text-[var(--c)] underline underline-offset-4">{t("rethinkBefore")}</Link>
              </div>
            ))}
          </section>
        )}
        {data.canRethink && (
          <section aria-labelledby="tankt-om" className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
            <div className="min-w-[200px] flex-1">
              <h2 id="tankt-om" className={`${DISPLAY} text-[21px] leading-tight`}>{t("rethinkQ")}</h2>
              <p className="m-0 mt-1 text-[16px] text-dark-slate/85">{t("rethinkWhy")}</p>
            </div>
            <Link href={`${base}/tankt-om`} className={LIGHT}>{t("rethinkGo")}</Link>
          </section>
        )}

        <section aria-labelledby="fas-rubrik" className="mt-9">
          <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
            <div className="min-w-0 flex-1">
              <p className="m-0 text-[15px] font-semibold text-dark-slate/80">{t("phaseOf", { n: shown + 1, total: data.phases.length, phase: phase.label })}{!isNow && `, ${t(shown < at ? "phasePast" : "phaseAhead")}`}</p>
              <h2 id="fas-rubrik" className={`${DISPLAY} text-[26px] leading-tight`}>{tPath(`q_${phase.key}` as "q_IDEA")}</h2>
              {isNow && <p className="m-0 mt-1.5 text-[16px] font-semibold text-dark-slate">{hereIdx >= 0 ? t("stepNow", { step: hereIdx + 1, total: steps.length, name: steps[hereIdx].label }) : t("allSteps")}</p>}
              <p className="m-0 mt-1 text-[15px] text-dark-slate/80">{counted.length ? t("progress", { steps: doneSteps, allSteps: steps.length, cards: doneCards, allCards: counted.length }) : t("progressSteps", { steps: doneSteps, allSteps: steps.length })}</p>
            </div>
            {!isNow && <button type="button" onClick={() => setShown(at)} className={`${open} text-dark-slate ring-1 ring-dark-slate/20 hover:bg-[var(--t)]`}>{t("backToNow")}</button>}
          </div>
          {toast}
          <ol className="m-0 mt-4 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">
            {steps.map((s, i) => (
              <li key={s.key} className="grid grid-cols-[34px_minmax(0,1fr)] gap-x-3 py-4 sm:grid-cols-[40px_minmax(0,1fr)]">
                <span className={`mt-1.5 grid h-8 w-8 place-items-center rounded-full text-[15px] font-bold ${s.done ? "bg-[var(--c)] text-white" : s.here ? "bg-white text-[var(--c)] ring-[3px] ring-[var(--c)]" : "bg-white text-dark-slate ring-1 ring-dark-slate/30"}`}>{s.done ? <Check aria-label={t("done")} className="h-4 w-4" strokeWidth={3} /> : i + 1}</span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <h3 className={`${DISPLAY} min-w-0 flex-[1_1_100%] break-words text-[20px] sm:flex-[1_1_180px] leading-tight`}>{s.label}{s.here && <span className="ml-2 whitespace-nowrap font-sans text-[14.5px] font-semibold tracking-normal text-[var(--c)]">{tRoom("here")}</span>}</h3>
                    {data.canAct && shown >= at && !s.done && adding !== s.key && <button type="button" aria-label={t("addAria", { step: s.label })} onClick={() => setAdding(s.key)} className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold text-[var(--c)] hover:underline"><Plus aria-hidden className="h-4 w-4" />{t("addTask")}</button>}
                    {/* The steps' pages ask for a login, so a guest reads the map without them. */}
                    {data.me && <Link href={`${base}/${phase.guide}?step=${encodeURIComponent(s.key)}`} aria-label={`${t(s.done ? "seeStep" : "openStep")}: ${s.label}`} className={`${open} ${s.here ? "bg-[var(--c)] text-white hover:opacity-90" : "text-dark-slate ring-1 ring-dark-slate/20 hover:bg-[var(--t)]"}`}>{t(s.done ? "seeStep" : "openStep")}</Link>}
                  </div>
                  {rows(s.cards, 3)}
                  {adding === s.key && addForm(s)}
                </div>
              </li>
            ))}
          </ol>
          {isNow && after && <p className="m-0 mt-5 text-[16px] text-dark-slate">{left > 0 ? t("gateAhead", { count: left, phase: after.label }) : <Link href={`${base}/${phase.guide}?step=gate`} className={SOLID}>{t("gateNow", { phase: after.label })}</Link>}</p>}
          {rest.length > 0 && <div className="mt-9"><h3 className={`${DISPLAY} text-[21px] leading-tight`}>{t("more")}</h3><div className="mt-2 border-y border-dark-slate/15">{rows(rest, 5)}</div></div>}
          {cards.some((c) => c.worth > 0) && <p className="m-0 mt-4 text-[14.5px] text-dark-slate/80">{t("ttMeans")} <Link href={`${base}/tokens`} className="font-semibold underline">{t("ttMore")}</Link></p>}
        </section>
        {tail}
        {dialogs}
      </div>
    );
  }

  return (
    <div data-project-map>
      <header>
        {/* A new project is often named after its dream: said once. */}
        <h1 className={saidInDream ? "sr-only" : "m-0 text-[15px] font-bold text-[var(--c)]"}>{data.title}</h1>
        {data.dream ? (
          <p aria-hidden={sameWords || undefined} className={`${display} m-0 mt-1 break-words font-bold leading-[1.15] ${INK} ${data.dream.length > 110 ? "text-[20px] sm:text-[26px]" : "text-[23px] sm:text-[32px]"}`}>{data.dream}</p>
        ) : data.canAct ? (
          <Link href={`${base}/edit`} className="mt-1 inline-flex min-h-11 items-center text-[15px] font-semibold text-[var(--c)] underline">{tPath("introAdd")}</Link>
        ) : null}
      </header>

      {thanksBox}
      {now ? <div className="mt-4">{now}</div> : data.review ? (
        <section id="nu" tabIndex={-1} className="mt-4 rounded-[22px] bg-[var(--t)] px-5 py-5 outline-none sm:px-6">
          <ReviewBox key={data.review.id} card={data.review} href={cardHref(data.review.id)} onApproved={() => onApproved(data.review!)} onSentBack={() => onSentBack(data.review!)} onStale={onStale} />
        </section>
      ) : main && (
        <section id="nu" tabIndex={-1} aria-labelledby="nu-rubrik" className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-[22px] bg-[var(--t)] px-5 py-4 outline-none">
          <div className="min-w-[200px] flex-1">
            <h2 id="nu-rubrik" className={`m-0 text-[14px] font-bold ${INK}`}>{tPath("mainTitle")}</h2>
            <p className={`${display} m-0 mt-0.5 break-words text-[20px] font-bold leading-tight ${INK}`}>{main.title}</p>
            <p className={`m-0 mt-1 text-[14px] ${INK}`}>{t(`why.${main.reason}`, { due: main.due ?? "" })}</p>
          </div>
          <Link href={main.href} className={SOLID}>{t(main.source.kind === "step" ? "goStep" : main.source.kind === "card" ? "goCard" : "goAnswer")}</Link>
        </section>
      )}

      {news && (
        <p data-news className={`m-0 mt-3 px-1 text-[16px] ${INK}`}>
          {news} <Link href={`${base}/tidslinje`} className="inline-block py-1 font-bold text-[var(--c)] underline underline-offset-4">{t("seeNews")}</Link>
        </p>
      )}

      <nav aria-label={t("views")} className="mt-4 grid grid-cols-3 rounded-full bg-[#EEF1EF] p-1 text-center text-[15px] font-bold">
        <Link href={`${base}/arbetsyta`} aria-current="page" className={`grid min-h-11 place-items-center rounded-full bg-white shadow-sm ${INK}`}>{t("viewMap")}</Link>
        <ReturnFocusLink id="visa-uppgifter" href={`${base}/tasks`} className={`grid min-h-11 place-items-center rounded-full hover:bg-white/60 ${INK}`}>{t("viewBoard")}</ReturnFocusLink>
        <Link href={`${base}/tidslinje`} className={`grid min-h-11 place-items-center rounded-full hover:bg-white/60 ${INK}`}>{t("viewTimeline")}</Link>
      </nav>

      <div className="mt-4"><Journey data={data} shown={shown} pick={(i) => { setShown(i); setAdding(null); setSaid(null); }} /></div>

      <section aria-labelledby="fas-rubrik" className="mt-5">
        <p className={`m-0 text-[14px] font-bold ${QUIET}`}>
          {phase.label} · {isNow ? (hereIdx >= 0 ? t("stepOf", { step: hereIdx + 1, total: steps.length }) : t("allSteps")) : shown < at ? t("phasePast") : t("phaseAhead")}
        </p>
        <h2 id="fas-rubrik" className={`${display} m-0 mt-0.5 text-[24px] font-bold leading-tight ${INK}`}>{tPath(`q_${phase.key}` as "q_IDEA")}</h2>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span aria-hidden className="flex w-[130px] gap-1">{steps.map((s) => <span key={s.key} className={`h-2.5 flex-1 rounded-full ${s.done ? "bg-[var(--c)]" : "bg-[#D5DCD8]"}`} />)}</span>
          <span className={`text-[14px] ${QUIET}`}>{counted.length ? t("progress", { steps: doneSteps, allSteps: steps.length, cards: doneCards, allCards: counted.length }) : t("progressSteps", { steps: doneSteps, allSteps: steps.length })}</span>
          {!isNow && <button type="button" onClick={() => setShown(at)} className={`${LINE_BTN} ml-auto`}>{t("backToNow")}</button>}
        </div>
        {toast}

        <ol className="m-0 mt-4 grid list-none gap-3 p-0 md:grid-cols-[repeat(auto-fit,minmax(230px,1fr))]">
          {steps.map((s, i) => (
            <li key={s.key} className={`min-w-0 rounded-[22px] p-3.5 ${s.done ? "bg-[var(--t)]" : "bg-[#F1F4F2]"} ${s.here ? "ring-2 ring-[var(--c)]" : ""}`}>
              <div className="flex items-start gap-2.5 px-1">
                <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-[14px] font-bold ${s.done ? "bg-[var(--c)] text-white" : `bg-white ${INK}`}`}>{s.done ? <Check aria-label={t("done")} className="h-4 w-4" strokeWidth={3} /> : i + 1}</span>
                <h3 className={`m-0 min-w-0 break-words pt-0.5 text-[16px] font-bold leading-snug ${INK}`}>{s.label}</h3>
              </div>
              <Link href={`${base}/${phase.guide}?step=${encodeURIComponent(s.key)}`} aria-label={`${t(s.done ? "seeStep" : "openStep")}: ${s.label}`} className={`flex min-h-11 items-center text-[14px] font-bold ${s.done ? "mt-0.5 pl-[42px] text-[var(--c)] underline" : "mt-3 justify-center rounded-full px-4"} ${s.done ? "" : s.here ? "bg-[var(--c)] text-white hover:opacity-90" : "bg-white text-[var(--c)] hover:underline"}`}>{t(s.done ? "seeStep" : "openStep")}</Link>
              {list(s.cards)}
              {data.canAct && shown >= at && !s.done && (adding === s.key ? addForm(s) : (
                <button type="button" aria-label={t("addAria", { step: s.label })} onClick={() => setAdding(s.key)} className="mt-1.5 flex min-h-11 w-full items-center gap-2 rounded-xl px-2 text-[14px] font-bold text-[var(--c)] hover:bg-white"><Plus aria-hidden className="h-4 w-4" />{t("addTask")}</button>
              ))}
            </li>
          ))}
        </ol>
        {rest.length > 0 && <div className="mt-3 rounded-[22px] bg-[#F1F4F2] p-3.5"><h3 className={`m-0 px-1 text-[16px] font-bold ${INK}`}>{t("more")}</h3>{list(rest, true)}</div>}
        {isNow && after && (
          <p className={`m-0 mt-4 text-[15px] ${INK}`}>
            {left > 0 ? t("gateAhead", { count: left, phase: after.label }) : <Link href={`${base}/${phase.guide}?step=gate`} className={SOLID}>{t("gateNow", { phase: after.label })}</Link>}
          </p>
        )}
        {cards.some((c) => c.worth > 0) && <p className={`m-0 mt-4 text-[14px] ${QUIET}`}>{t("ttMeans")} <Link href={`${base}/tokens`} className="font-semibold underline">{t("ttMore")}</Link></p>}
      </section>
      {tail}
      {dialogs}
    </div>
  );
}
