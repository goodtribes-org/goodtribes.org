"use client";

// Kartan (#988): the project's Hem. The dream, the one thing to do now, the
// journey over the hills, and the phase's steps with their tasks. The board
// and the timeline are two other views of the same cards, so nothing is kept
// here: a button goes through the board's own paths (path-actions.ts).

import { useState, useTransition, type ReactNode } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check, ChevronDown, Plus, Star, X } from "lucide-react";
import { Link } from "@/i18n/navigation";
import ReturnFocusLink from "@/components/ReturnFocusLink";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import type { Recommendation } from "@/lib/homeRecommendation";
import { createStepCard } from "../(workspace)/ide/actions";
import { approveCard, finishCard, takeCard, type PathResult } from "./path-actions";
import type { PathCard, PathPerson, PathPhase } from "./WorkspacePath";

export type MapData = {
  base: string;
  slug: string;
  title: string;
  dream: string | null;
  main: Recommendation | null;
  me: string | null;
  canAct: boolean;
  isLead: boolean;
  phases: (PathPhase & { loose: PathCard[] })[];
  /** Cards that belong to no phase: shown with the phase the project is in. */
  untagged: PathCard[];
  team: PathPerson[];
};

const display = newHomeDisplayFont.className;
const INK = "text-[#1D2B26]";
const QUIET = "text-[#56605B]";
const SOLID = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[var(--c)] px-5 text-[15px] font-bold text-white hover:opacity-90 disabled:opacity-50";
const LINE_BTN = "inline-flex min-h-11 items-center justify-center rounded-full border-2 border-[var(--c)] px-4 text-[14px] font-bold text-[var(--c)] hover:bg-[var(--t)] disabled:opacity-50";

// Where each phase stands on the hills, in percent, and the path between them.
const POS = [[8, 62], [25, 40], [42, 60], [59, 36], [76, 54], [92, 28]];
const curve = (to: number) =>
  POS.slice(1, to + 1).reduce((d, [x, y], i) => {
    const [a, b] = POS[i];
    const m = (a + x) / 2;
    return `${d} C ${m} ${b} ${m} ${y} ${x} ${y}`;
  }, `M ${POS[0][0]} ${POS[0][1]}`);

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

function Journey({ data, shown, pick }: { data: MapData; shown: number; pick: (i: number) => void }) {
  const t = useTranslations("ProjectMap");
  const at = data.phases.findIndex((p) => p.state === "current");
  return (
    <div className="relative h-[190px] overflow-hidden rounded-[24px] bg-[#DCEFFB] sm:h-[250px]">
      <Image src="/img/arbetsyta/kullar.webp" alt="" width={2400} height={600} unoptimized className="absolute bottom-0 left-0 h-[165px] w-full max-w-none object-cover object-left [mask-image:linear-gradient(transparent,black_35%)] sm:h-[210px]" />
      <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        <path d={curve(5)} fill="none" stroke="#fff" strokeWidth="12" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        <path d={curve(5)} fill="none" stroke="#8FA39A" strokeWidth="3" strokeDasharray="2 9" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        {at > 0 && <path d={curve(at)} fill="none" stroke="var(--c)" strokeWidth="7" strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
      </svg>
      <ol aria-label={t("journey")} className="m-0 list-none p-0">
        {data.phases.map((p, i) => {
          const past = i < at;
          const now = i === at;
          return (
            <li key={p.key} style={{ left: `${POS[i][0]}%`, top: `${POS[i][1]}%` }} className="absolute -translate-x-1/2 -translate-y-[22px]">
              {now && data.team.length > 0 && <span className="absolute bottom-full left-1/2 mb-1 -translate-x-1/2"><Faces who={data.team.slice(0, 4)} size={28} /></span>}
              <button type="button" aria-current={now ? "step" : undefined} aria-pressed={shown === i} onClick={() => pick(i)} className="group flex min-w-11 flex-col items-center gap-1 rounded-2xl focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-navy">
                <span className={`grid h-11 w-11 place-items-center rounded-full border-4 text-[17px] font-bold shadow-md group-hover:scale-105 ${past ? "border-white bg-[var(--c)] text-white" : now ? "border-[var(--c)] bg-white text-[var(--c)]" : "border-white bg-[#EEF1EF] text-[#56605B]"}`}>
                  {past ? <Check aria-label={t("done")} className="h-5 w-5" strokeWidth={3} /> : i + 1}
                </span>
                <span className={`whitespace-nowrap rounded-full px-1.5 text-[11px] font-bold leading-5 shadow-sm sm:px-3 sm:text-[14px] sm:leading-6 ${shown === i ? "bg-[var(--c)] text-white" : `bg-white ${INK}`}`}>{p.label}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export default function ProjectMap({ data, now, tail }: { data: MapData; now?: ReactNode; tail?: ReactNode }) {
  const t = useTranslations("ProjectMap");
  const tPath = useTranslations("WorkspacePath");
  const router = useRouter();
  const [pending, start] = useTransition();
  const at = Math.max(0, data.phases.findIndex((p) => p.state === "current"));
  const [shown, setShown] = useState(at);
  const [said, setSaid] = useState<{ text: string; bad?: boolean } | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const { base } = data;
  const phase = data.phases[shown];
  const steps = phase.steps;
  const hereIdx = steps.findIndex((s) => s.here);
  const isNow = shown === at;
  const doneSteps = steps.filter((s) => s.done).length;
  const rest = isNow ? [...phase.loose, ...data.untagged] : phase.loose;
  const cards = [...steps.flatMap((s) => s.cards), ...rest];
  const doneCards = cards.filter((c) => c.done).length;
  const cardHref = (id: string) => `${base}/tasks?card=${id}&fran=karta`;

  const run = (fn: () => Promise<PathResult>, worth = 0) => {
    setSaid(null);
    start(async () => {
      try {
        const res = await fn();
        if (!res.ok) setSaid({ bad: true, text: tPath("error", { error: ["not_allowed", "not_yours", "taken"].includes(res.error) ? t(`error_${res.error}` as "error_taken") : res.error }) });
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
    if (c.column === "REVIEW") return data.isLead ? <button type="button" disabled={pending} aria-label={t("approveAria", { title: c.title })} onClick={() => run(() => approveCard(c.id))} className={LINE_BTN}>{t("approve")}</button> : null;
    if (mine) return <button type="button" disabled={pending} aria-label={t("finishAria", { title: c.title })} onClick={() => run(() => finishCard(c.id), c.worth)} className={LINE_BTN}>{t("finish")}</button>;
    if (!c.assignee) return <button type="button" disabled={pending} aria-label={t("takeAria", { title: c.title })} onClick={() => run(() => takeCard(c.id))} className={LINE_BTN}>{t("take")}</button>;
    return null;
  };

  // The state in words, never by colour alone.
  const state = (c: PathCard) => {
    const who = c.assignee ? (c.assignee.id === data.me ? t("you") : first(c.assignee.name)) : null;
    const word = c.column === "REVIEW" ? t("inReview") : c.column === "DOING" ? t("doing") : who ? null : t("free");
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
  const after = data.phases[at + 1];
  const left = data.phases[at].steps.filter((s) => !s.done).length;

  return (
    <div data-project-map>
      <header>
        {/* A new project is often named after its dream: said once. */}
        <h1 className={sameWords ? "sr-only" : "m-0 text-[15px] font-bold text-[var(--c)]"}>{data.title}</h1>
        {data.dream ? (
          <p aria-hidden={sameWords || undefined} className={`${display} m-0 mt-1 break-words font-bold leading-[1.15] ${INK} ${data.dream.length > 110 ? "text-[20px] sm:text-[26px]" : "text-[23px] sm:text-[32px]"}`}>{data.dream}</p>
        ) : data.canAct ? (
          <Link href={`${base}/edit`} className="mt-1 inline-flex min-h-11 items-center text-[15px] font-semibold text-[var(--c)] underline">{tPath("introAdd")}</Link>
        ) : null}
      </header>

      {now ? <div className="mt-4">{now}</div> : main && (
        <section id="nu" tabIndex={-1} aria-labelledby="nu-rubrik" className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-[22px] bg-[var(--t)] px-5 py-4 outline-none">
          <div className="min-w-[200px] flex-1">
            <h2 id="nu-rubrik" className={`m-0 text-[14px] font-bold ${INK}`}>{tPath("mainTitle")}</h2>
            <p className={`${display} m-0 mt-0.5 break-words text-[20px] font-bold leading-tight ${INK}`}>{main.title}</p>
            <p className={`m-0 mt-1 text-[14px] ${INK}`}>{t(`why.${main.reason}`, { due: main.due ?? "" })}</p>
          </div>
          <Link href={main.href} className={SOLID}>{t(main.source.kind === "step" ? "goStep" : main.source.kind === "card" ? "goCard" : "goAnswer")}</Link>
        </section>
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
          <span className={`text-[14px] ${QUIET}`}>{cards.length ? t("progress", { steps: doneSteps, allSteps: steps.length, cards: doneCards, allCards: cards.length }) : t("progressSteps", { steps: doneSteps, allSteps: steps.length })}</span>
          {!isNow && <button type="button" onClick={() => setShown(at)} className={`${LINE_BTN} ml-auto`}>{t("backToNow")}</button>}
        </div>
        <div role="status" className="empty:hidden">
          {said && <p className={`m-0 mt-3 flex items-center gap-3 rounded-2xl px-4 py-3 text-[15px] font-semibold ${INK} ${said.bad ? "bg-[#FDECE6]" : "bg-[#FFF1D6]"}`}><span className="flex-1">{said.text}</span><button type="button" onClick={() => setSaid(null)} aria-label={tPath("close")} className="grid h-11 w-11 place-items-center rounded-full hover:bg-white/60"><X aria-hidden className="h-4 w-4" /></button></p>}
        </div>

        <ol className="m-0 mt-4 grid list-none gap-3 p-0 md:grid-cols-[repeat(auto-fit,minmax(230px,1fr))]">
          {steps.map((s, i) => (
            <li key={s.key} className={`min-w-0 rounded-[22px] p-3.5 ${s.done ? "bg-[var(--t)]" : "bg-[#F1F4F2]"} ${s.here ? "ring-2 ring-[var(--c)]" : ""}`}>
              <div className="flex items-start gap-2.5 px-1">
                <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-[14px] font-bold ${s.done ? "bg-[var(--c)] text-white" : `bg-white ${INK}`}`}>{s.done ? <Check aria-label={t("done")} className="h-4 w-4" strokeWidth={3} /> : i + 1}</span>
                <h3 className={`m-0 min-w-0 break-words pt-0.5 text-[16px] font-bold leading-snug ${INK}`}>{s.label}</h3>
              </div>
              <Link href={`${base}/${phase.guide}?step=${encodeURIComponent(s.key)}`} aria-label={`${t(s.done ? "seeStep" : "openStep")}: ${s.label}`} className={`flex min-h-11 items-center text-[14px] font-bold ${s.done ? "mt-0.5 pl-[42px] text-[var(--c)] underline" : "mt-3 justify-center rounded-full px-4"} ${s.done ? "" : s.here ? "bg-[var(--c)] text-white hover:opacity-90" : "bg-white text-[var(--c)] hover:underline"}`}>{t(s.done ? "seeStep" : "openStep")}</Link>
              {list(s.cards)}
              {data.canAct && shown >= at && !s.done && (adding === s.key ? (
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
              ) : (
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
    </div>
  );
}
