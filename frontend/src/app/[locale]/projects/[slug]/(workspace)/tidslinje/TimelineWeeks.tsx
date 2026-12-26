"use client";

// The timeline week by week (#996): the phases' symbols where they began, a
// dot for everything that happened, and one week at a time below. Someone who
// comes back after a while starts at what is new since last time.

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { CalendarDays, Check, ChevronLeft, ChevronRight, Flag, Megaphone, Scale, Sparkles, Sprout, UserPlus, type LucideIcon } from "lucide-react";
import ReturnFocusLink from "@/components/ReturnFocusLink";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { PHASE_ICONS } from "@/components/phaseIcons";
import type { DecisionTarget } from "@/lib/decisions";
import VisitMark from "../../VisitMark";
import { addDays, buildWeeks, countKinds, newsSince, nextWeek, placePhases, swedishDay, utc, weekOf, type EventKind, type TimelineEvent, type TimelinePhaseMark } from "@/lib/timelineRules";

const display = newHomeDisplayFont.className;
const INK = "text-[#1D2B26]";
const QUIET = "text-[#56605B]";
const FOCUS = "focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-navy";
const COL = 40;
const DOTS = 5;
const ICON: Record<EventKind, LucideIcon> = { start: Sprout, done: Check, decision: Scale, person: UserPlus, event: CalendarDays, milestone: Flag, result: Sparkles, update: Megaphone };

export type WeeksData = { events: TimelineEvent[]; phases: TimelinePhaseMark[]; start: string; today: string; since: string | null; me: string | null };

function Row({ e, week, fresh, onOpen }: { e: TimelineEvent; week: string | null; fresh: boolean; onOpen?: (t: DecisionTarget) => void }) {
  const t = useTranslations("TimelineWeeks");
  const locale = useLocale() === "en" ? "en-GB" : "sv-SE";
  const Icon = ICON[e.kind];
  const ahead = !e.at;
  const turned = e.kind === "decision";
  const names = e.who.map((w) => w.name?.split(" ")[0] ?? "?");
  const title = `text-left text-[18px] font-bold leading-snug ${INK}`;
  return (
    <li className="flex gap-4 py-3.5">
      <span aria-hidden className={`mt-0.5 grid h-10 w-10 shrink-0 place-items-center border-2 border-[var(--c)] ${turned ? "rotate-45 scale-90 rounded-lg" : "rounded-full"} ${ahead ? "border-dashed bg-white text-[var(--c)]" : "bg-[var(--c)] text-white"}`}>
        <Icon className={`h-5 w-5 ${turned ? "-rotate-45" : ""}`} strokeWidth={2.4} />
      </span>
      <div className="min-w-0 flex-1">
        <p className={`m-0 text-[14px] font-semibold ${QUIET}`}>
          {new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(utc(e.day))} · {ahead ? t(turned ? "toDecide" : "planned") : t(`kind.${e.kind}`)}
          {fresh && <span className="ml-2 whitespace-nowrap rounded-full bg-[#FFE9C2] px-2 py-0.5 text-[13px] font-bold text-[#6B4200]">{t("new")}</span>}
        </p>
        {e.target && onOpen ? (
          <button type="button" data-decision-target={"decisionId" in e.target ? `beslut:${e.target.decisionId}` : `grind:${e.target.gateDecisionId}`} onClick={() => onOpen(e.target!)} className={`${title} rounded underline-offset-4 hover:underline ${FOCUS}`}>{e.title}</button>
        ) : e.href ? (
          <ReturnFocusLink id={`rad-${e.id}`} href={week && e.href.includes("fran=tidslinje") ? `${e.href}&vecka=${week}` : e.href} className={`${title} rounded underline-offset-4 hover:underline ${FOCUS}`}>{e.title}</ReturnFocusLink>
        ) : (
          <p className={`m-0 ${title}`}>{e.title}</p>
        )}
        {e.note && <p className={`m-0 line-clamp-3 whitespace-pre-line text-[16px] leading-snug ${INK}`}>{e.note}</p>}
        {names.length > 0 && e.kind !== "person" && (
          <p className={`m-0 mt-1.5 flex items-center gap-2 text-[14px] ${QUIET}`}>
            {e.who.map((w) => (
              <span key={w.id} aria-hidden className="relative grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-full bg-[#DCE6DD] text-[12px] font-bold text-[#1D2B26]">
                {w.image ? <Image src={w.image} alt="" fill className="object-cover" unoptimized /> : (w.name ?? "?").charAt(0).toUpperCase()}
              </span>
            ))}
            {new Intl.ListFormat(locale).format(names)}
          </p>
        )}
      </div>
    </li>
  );
}

// Before the first paint in the browser; nothing to do on the server.
const useBrowserLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export default function TimelineWeeks({ slug, data, onOpen, covered }: { slug: string; data: WeeksData; covered: boolean; onOpen?: (t: DecisionTarget) => void }) {
  const t = useTranslations("TimelineWeeks");
  const tPhase = useTranslations("ProjectPhase");
  const locale = useLocale() === "en" ? "en-GB" : "sv-SE";
  const { events, phases, start, today, since, me } = data;
  const { first, now, weeks } = buildWeeks(events, start, today, phases);
  const news = newsSince(events, since, me);
  const sinceDay = since ? swedishDay(new Date(since)) : null;
  const sinceWeek = sinceDay ? Math.max(0, weekOf(first, sinceDay)) : 0;
  // null = everything since last time.
  const [week, showWeek] = useState<number | null>(news.length ? null : now);
  // The week is in the address, so the way back from a task leads to it.
  const setWeek = (w: number | null) => {
    showWeek(w);
    const url = new URL(window.location.href);
    if (w === null) url.searchParams.delete("vecka");
    else url.searchParams.set("vecka", addDays(first, w * 7));
    window.history.replaceState(null, "", url.pathname + url.search);
  };
  useBrowserLayoutEffect(() => {
    const day = new URL(window.location.href).searchParams.get("vecka") ?? "";
    const w = /^\d{4}-\d{2}-\d{2}$/.test(day) ? weekOf(first, day) : -1;
    if (w >= 0 && w < weeks.length) showWeek(w);
  }, []);

  // What is new counts as seen once the greeting has been on the screen for a
  // moment: not in a tab in the background, nor behind a dialog.
  const greeting = useRef<HTMLDivElement>(null);
  const [read, setRead] = useState(false);
  useEffect(() => {
    if (covered || read || !greeting.current) return;
    let timer = 0;
    let inView = false;
    const look = () => {
      clearTimeout(timer);
      if (inView && document.visibilityState === "visible") timer = window.setTimeout(() => setRead(true), 1500);
    };
    const io = new IntersectionObserver((xs) => {
      inView = xs[xs.length - 1].isIntersecting;
      look();
    }, { threshold: 0.7 });
    io.observe(greeting.current);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearTimeout(timer);
      io.disconnect();
      document.removeEventListener("visibilitychange", look);
    };
  }, [covered, read]);
  const strip = useRef<HTMLDivElement>(null);
  const touch = useRef<[number, number]>([0, 0]);

  const shown = week ?? now;
  const prev = week === null ? sinceWeek : nextWeek(weeks, week, -1, now);
  const next = nextWeek(weeks, shown, 1, now);
  const go = (w: number | null) => { if (w !== null) setWeek(w); };
  const { lead, width, at } = placePhases(phases, first, weeks.length, COL, 78);

  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const left = (el.querySelector<HTMLElement>(`[data-week="${shown}"]`)?.offsetLeft ?? 0) - el.clientWidth / 2 + COL / 2;
    el.scrollTo({ left, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [shown]);

  const fmt = (day: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...o }).format(utc(day));
  const dayOf = (day: string) => fmt(day, { day: "numeric", month: "long", ...(day.slice(0, 4) !== today.slice(0, 4) ? { year: "numeric" } : {}) });
  const mon = (w: number) => addDays(first, w * 7);
  const span = (w: number) => {
    const [a, b] = [mon(w), addDays(mon(w), 6)];
    return a.slice(0, 7) === b.slice(0, 7) ? `${fmt(a, { day: "numeric" })}–${dayOf(b)}` : `${fmt(a, { day: "numeric", month: "long" })} – ${dayOf(b)}`;
  };
  // The phase the project was in that week.
  const phaseAt = [...phases].reverse().find((p) => p.day && weekOf(first, p.day) <= shown) ?? phases[0];
  const Here = PHASE_ICONS[phaseAt.phase as keyof typeof PHASE_ICONS];
  const list = week === null ? news : weeks[week];
  const quiet = week === null || next === null ? 0 : next - week - 1;
  const summary = new Intl.ListFormat(locale).format(countKinds(news).map(({ kind, n }) => t(`count.${kind}`, { n })));
  const decided = news.find((e) => e.kind === "decision" && e.target && "decisionId" in e.target);

  const keys = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    go(e.key === "ArrowLeft" ? prev : next);
  };
  // In the row of weeks the keys go one week at a time, quiet ones too, and
  // the focus goes along, so Enter never jumps back to the week before.
  const weekKeys = (e: React.KeyboardEvent) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const w = e.key === "ArrowLeft" ? shown - 1 : e.key === "ArrowRight" ? shown + 1 : e.key === "Home" ? 0 : weeks.length - 1;
    if (w < 0 || w >= weeks.length) return;
    setWeek(w);
    strip.current?.querySelector<HTMLElement>(`[data-week="${w}"]`)?.focus({ preventScroll: true });
  };
  const arrow = `grid h-12 w-12 shrink-0 place-items-center rounded-full border-2 border-[var(--c)] bg-white text-[var(--c)] hover:bg-[var(--t)] aria-disabled:border-[#D5DCD8] aria-disabled:text-[#A9B3AE] aria-disabled:hover:bg-white ${FOCUS}`;

  const symbol = (p: TimelinePhaseMark, small: boolean) => {
    const Icon = PHASE_ICONS[p.phase as keyof typeof PHASE_ICONS];
    const look = p.state === "done" ? "bg-[var(--c)] text-white" : p.state === "current" ? "bg-white text-[var(--c)] ring-[3px] ring-[var(--c)]" : "bg-white text-[#56605B] ring-2 ring-[#C5CEC9]";
    const inner = (
      <>
        <span className={`grid place-items-center rounded-full ${small ? "h-11 w-11" : "h-12 w-12"} ${look}`}><Icon aria-hidden className={small ? "h-5 w-5" : "h-6 w-6"} /></span>
        <span className={`mt-1.5 whitespace-nowrap font-bold ${small ? `text-[11px] min-[420px]:text-[12px] ${p === phaseAt ? "" : "max-[374px]:sr-only"}` : "text-[14px]"} ${p.state === "coming" ? QUIET : p === phaseAt ? "text-[var(--c)]" : INK}`}>{tPhase(p.phase)}</span>
        <span className="sr-only">, {t(`phase.${p.state}`)}</span>
      </>
    );
    const w = p.day ? weekOf(first, p.day) : null;
    return w !== null && w < weeks.length ? <button type="button" onClick={() => setWeek(w)} className={`flex flex-col items-center rounded-xl ${FOCUS}`}>{inner}</button> : <span className="flex flex-col items-center">{inner}</span>;
  };

  return (
    <div className="mt-5">
      {read && <VisitMark slug={slug} read />}
      {news.length > 0 && sinceDay && (
        <div ref={greeting} data-since className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl bg-[var(--t)] p-4 sm:p-5">
          <div className="min-w-[220px] flex-1">
            <p className={`m-0 text-[18px] font-bold ${INK}`}>{t("welcome")}{decided && ` ${t("decided", { title: decided.title })}`}</p>
            <p className={`m-0 text-[16px] ${INK}`}>{t("summary", { date: dayOf(sinceDay), list: summary })}</p>
          </div>
          {week !== null && <button type="button" onClick={() => setWeek(null)} className={`min-h-11 rounded-full bg-[var(--c)] px-5 text-[15px] font-bold text-white hover:opacity-90 ${FOCUS}`}>{t("showNew")}</button>}
        </div>
      )}

      {/* On a phone the strip shows a few weeks, so the symbols get a row of their own. */}
      <ol aria-label={t("phases")} className="m-0 mt-6 grid list-none grid-cols-6 p-0 sm:hidden">
        {phases.map((p) => <li key={p.phase} className="flex justify-center">{symbol(p, true)}</li>)}
      </ol>
      <div ref={strip} className="relative mt-3 overflow-x-auto pb-2 pt-1.5 sm:mt-6">
        <div className="relative w-max">
          <ol aria-label={t("phases")} style={{ width }} className="relative m-0 hidden h-[86px] list-none p-0 sm:block">
            <span aria-hidden className="absolute top-[23px] h-1 rounded bg-[var(--c)]" style={{ left: at[0], width: Math.max(0, lead + (now + 0.5) * COL - at[0]) }} />
            <span aria-hidden className="absolute top-[24px] border-t-2 border-dashed border-[#A9B3AE]" style={{ left: lead + (now + 0.5) * COL, width: Math.max(0, at[at.length - 1] - lead - (now + 0.5) * COL) }} />
            {phases.map((p, i) => <li key={p.phase} style={{ left: at[i] }} className="absolute top-0 -translate-x-1/2">{symbol(p, false)}</li>)}
          </ol>
          <div role="group" aria-label={t("weeks")} onKeyDown={weekKeys} className="flex sm:pl-[var(--lead)]" style={{ "--lead": `${lead}px` } as React.CSSProperties}>
            {weeks.map((xs, w) => {
              const on = week === null ? w >= sinceWeek && w <= now : w === week;
              const month = w === 0 || mon(w).slice(0, 7) !== mon(w - 1).slice(0, 7);
              return (
                <button
                  key={w}
                  type="button"
                  data-week={w}
                  tabIndex={w === shown ? 0 : -1}
                  aria-pressed={week === w}
                  aria-label={`${w === now ? `${t("thisWeek")}, ` : ""}${span(w)}, ${t("things", { n: xs.length })}`}
                  onClick={() => setWeek(w)}
                  style={{ width: COL }}
                  className={`flex h-[140px] shrink-0 flex-col items-center justify-end ${on ? "bg-[var(--t)]" : "hover:bg-[#F3F6F4]"} ${week !== null ? "rounded-2xl" : `${w === sinceWeek ? "rounded-l-2xl" : ""} ${w === now ? "rounded-r-2xl" : ""}`} focus-visible:outline focus-visible:outline-[3px] focus-visible:-outline-offset-[3px] focus-visible:outline-navy`}
                >
                  <span aria-hidden className="flex flex-1 flex-col-reverse items-center gap-1.5 pb-1.5">
                    {xs.length === 0 && <span className="h-1 w-3 rounded bg-[#C5CEC9]" />}
                    {xs.slice(0, xs.length > DOTS ? DOTS - 1 : DOTS).map((e) => <span key={e.id} data-dot className={`h-3 w-3 border-2 border-[var(--c)] ${e.kind === "decision" ? "rotate-45 rounded-[2px]" : "rounded-full"} ${e.at ? "bg-[var(--c)]" : "border-dashed bg-white"}`} />)}
                    {xs.length > DOTS && <span className="text-[12px] font-bold leading-3 text-[var(--c)]">+{xs.length - DOTS + 1}</span>}
                  </span>
                  <span className={`text-[13px] ${w === now ? "font-bold text-[var(--c)]" : QUIET}`}>{w === now ? t("now") : fmt(mon(w), { day: "numeric" })}</span>
                  <span className={`h-5 text-[13px] font-bold ${INK}`}>{month ? fmt(mon(w), { month: "short" }).replace(".", "") : ""}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <p className={`m-0 mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] ${QUIET}`}>
        <span className="flex items-center gap-1.5"><span aria-hidden className="h-3 w-3 rounded-full bg-[var(--c)]" /> {t("legendHappened")}</span>
        <span className="flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rotate-45 rounded-[2px] bg-[var(--c)]" /> {t("legendDecision")}</span>
        <span className="flex items-center gap-1.5"><span aria-hidden className="h-3 w-3 rounded-full border-2 border-dashed border-[var(--c)]" /> {t("legendPlanned")}</span>
      </p>

      <section
        aria-label={t("weekLabel")}
        className="mt-6 border-t border-[#E3E8E5] pt-5"
        onTouchStart={(e) => { touch.current = [e.touches[0].clientX, e.touches[0].clientY]; }}
        onTouchEnd={(e) => {
          const [dx, dy] = [e.changedTouches[0].clientX - touch.current[0], e.changedTouches[0].clientY - touch.current[1]];
          if (Math.abs(dx) > 70 && Math.abs(dx) > 2 * Math.abs(dy)) go(dx > 0 ? prev : next);
        }}
      >
        <div onKeyDown={keys} className="flex items-center gap-3">
          <button type="button" aria-label={t("back")} aria-disabled={prev === null} onClick={() => go(prev)} className={arrow}><ChevronLeft aria-hidden className="h-6 w-6" /></button>
          <div aria-live="polite" aria-atomic="true" className="min-w-0 flex-1 text-center">
            <h2 className={`${display} m-0 text-[22px] font-bold leading-tight sm:text-[28px] ${INK}`}>{week === null ? t("sinceTitle", { date: sinceDay ? dayOf(sinceDay) : "" }) : week === now ? t("thisWeek") : span(week)}</h2>
            <p className={`m-0 mt-0.5 text-[15px] ${QUIET}`}>
              <Here aria-hidden className="mr-1.5 inline h-4 w-4 align-[-2px]" />
              {tPhase(phaseAt.phase)}
              {week === now ? ` · ${span(now)}` : ""}
              <span className="sr-only">, {t("things", { n: list.length })}</span>
            </p>
          </div>
          <button type="button" aria-label={t("forward")} aria-disabled={next === null} onClick={() => go(next)} className={arrow}><ChevronRight aria-hidden className="h-6 w-6" /></button>
        </div>
        <div className="mx-auto mt-3 max-w-[720px]">
          {list.length > 0 ? (
            <ul className="m-0 list-none divide-y divide-[#EDF1EE] p-0">{list.map((e) => <Row key={e.id} e={e} week={week === null ? null : mon(week)} fresh={week !== null && news.includes(e)} onOpen={onOpen} />)}</ul>
          ) : (
            <p className={`m-0 py-8 text-center text-[17px] ${QUIET}`}>{t("quiet")}</p>
          )}
          {quiet > 0 && <p className={`m-0 pt-3 text-center text-[14px] ${QUIET}`}>{t("skips", { n: quiet })}</p>}
          {week !== null && week !== now && (
            <p className="m-0 pt-3 text-center"><button type="button" onClick={() => setWeek(now)} className={`min-h-11 rounded-full px-4 text-[15px] font-bold text-[var(--c)] underline underline-offset-4 ${FOCUS}`}>{t("toNow")}</button></p>
          )}
        </div>
      </section>
    </div>
  );
}
