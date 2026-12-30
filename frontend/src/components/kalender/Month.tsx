"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocale, useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight, Plus, X } from "lucide-react";
import { deleteCalendarEvent } from "@/app/[locale]/projects/[slug]/(workspace)/calendar/actions";
import { Link } from "@/i18n/navigation";
import { DISPLAY, LIGHT, MAIN } from "@/components/resan/styles";
import { pageAsideMounted } from "@/components/workspace/columns";
import { useWideAsideSlot } from "@/components/workspace/WorkspaceAside";
import type { CalendarEntry, CalendarKind } from "@/lib/calendarRoomRules";
import AddEvent from "./AddEvent";
import AskFirst from "./AskFirst";

const KINDS: CalendarKind[] = ["task", "meeting", "event", "milestone", "last"];
// Said in words too, under the month and at every entry.
const DOT: Record<CalendarKind, string> = { task: "bg-[#1F5F9E]", meeting: "bg-[#23803F]", event: "bg-[#6B7F78]", milestone: "bg-[#7A3E9D]", last: "bg-[#D14F00]" };

export default function Month({ slug, at, weeks, today, entries, next, mayAdd, adding }: { slug: string; at: { year: number; month: number }; weeks: string[][]; today: string; entries: CalendarEntry[]; next: CalendarEntry[]; mayAdd: boolean; adding: boolean }) {
  const t = useTranslations("OnePlace.calendar");
  const locale = useLocale() === "en" ? "en-GB" : "sv-SE";
  const [day, setDay] = useState<string | null>(null);
  const [add, setAdd] = useState<string | null>(adding ? today : null);
  const slot = useWideAsideSlot();
  useEffect(() => (slot ? pageAsideMounted() : undefined), [slot]);
  const panel = useRef<HTMLElement>(null);
  const picked = useRef(false);
  useEffect(() => {
    if (!picked.current) return;
    picked.current = false;
    panel.current?.focus({ preventScroll: true });
    panel.current?.scrollIntoView({ block: "nearest" });
  }, [day]);
  const pick = (d: string | null) => { picked.current = !!d; if (!d && day) document.getElementById(`dag-${day}`)?.focus(); setDay(d); };
  const say = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00:00Z`).toLocaleDateString(locale, { ...o, timeZone: "UTC" });
  const long = (d: string) => say(d, { weekday: "long", day: "numeric", month: "long" }).replace(/^./, (c) => c.toUpperCase());
  const on = (d: string) => entries.filter((e) => e.day === d);
  const inMonth = (d: string) => Number(d.slice(5, 7)) === at.month + 1;
  const href = (step: number) => { const x = new Date(Date.UTC(at.year, at.month + step, 1)); return `/projects/${slug}/calendar?year=${x.getUTCFullYear()}&month=${x.getUTCMonth() + 1}`; };
  const arrow = "grid h-11 w-11 place-items-center rounded-full text-dark-slate hover:bg-[var(--t)]";
  const name = say(weeks[1][0], { month: "long", year: "numeric" }).replace(/^./, (c) => c.toUpperCase());

  const list = (rows: CalendarEntry[], dated: boolean) => (
    <ul className="m-0 mt-3 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">
      {rows.map((e) => (
        <li key={`${e.kind}-${e.id}`} className="py-3.5 text-[16px]">
          <p className="m-0 flex items-center gap-2 text-[15px] text-dark-slate/85"><span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${DOT[e.kind]}`} /><span>{[t(`kind.${e.kind}`), dated ? (e.day === today ? t("today") : say(e.day, { weekday: "short", day: "numeric", month: "long" })) : null, e.time].filter(Boolean).join(" · ")}</span></p>
          <p className="m-0 mt-0.5 text-[18px] font-semibold leading-snug [overflow-wrap:anywhere]">{e.href ? <Link href={e.href} className="text-dark-slate underline decoration-dark-slate/30 underline-offset-4 hover:decoration-current">{e.title}</Link> : e.title}{e.done && <span className="text-[15px] font-normal"> · {t("ready")}</span>}</p>
          {e.text && <p className="m-0 mt-0.5 max-w-[62ch] whitespace-pre-line break-words">{e.text}</p>}
          {e.removable && !dated && <AskFirst action={deleteCalendarEvent.bind(null, e.id)} question={t("removeAsk", { title: e.title })} label={t("removeOne", { title: e.title })}>{t("remove")}</AskFirst>}
        </li>
      ))}
    </ul>
  );
  const chosen = day ? on(day) : [];
  const beside = (
    <section ref={panel} tabIndex={-1} aria-label={day ? long(day) : t("next")} onKeyDown={(e) => { if (e.key === "Escape" && day) pick(null); }} className="scroll-mt-28 outline-none">
      <div className="flex items-start gap-3">
        <h2 className={`${DISPLAY} m-0 min-w-0 flex-1 text-[26px] leading-tight`}>{day ? long(day) : t("next")}</h2>
        {day && <button type="button" onClick={() => pick(null)} aria-label={t("closeDay")} className="-mr-2 -mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-full text-dark-slate/75 hover:bg-[var(--t)]"><X aria-hidden className="h-5 w-5" /></button>}
      </div>
      {day ? (
        <>
          {chosen.length > 0 ? list(chosen, false) : <p className="m-0 mt-2 text-[17px]">{t("dayEmpty")}</p>}
          {mayAdd && <button type="button" onClick={() => setAdd(day)} className={`${LIGHT} mt-5`}><Plus aria-hidden className="h-5 w-5" />{t("addDay")}</button>}
        </>
      ) : next.length > 0 ? list(next, true) : <p className="m-0 mt-2 text-[17px]">{t("nextNone")}</p>}
    </section>
  );

  return (
    <>
      <div className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-3">
        <Link href={href(-1)} aria-label={t("prev")} className={`${arrow} -ml-2`}><ChevronLeft aria-hidden className="h-6 w-6" /></Link>
        <h2 aria-live="polite" className={`${DISPLAY} m-0 text-[24px]`}>{name}</h2>
        <Link href={href(1)} aria-label={t("nextMonth")} className={arrow}><ChevronRight aria-hidden className="h-6 w-6" /></Link>
        {!inMonth(today) || !weeks.flat().includes(today) ? <Link href={`/projects/${slug}/calendar`} className="inline-flex min-h-11 items-center text-[16px] font-semibold text-[var(--c)] underline underline-offset-4">{t("toToday")}</Link> : null}
        {mayAdd && !add && <button type="button" onClick={() => setAdd(day ?? today)} className={`${MAIN} ml-auto`}><Plus aria-hidden className="h-5 w-5" />{t("add")}</button>}
      </div>
      {add && <AddEvent key={add} slug={slug} day={add} shown={weeks.flat()} onDone={(d) => { setAdd(null); if (d) pick(d); }} />}

      <div role="group" aria-label={name} className="mt-4">
        <div aria-hidden className="grid grid-cols-7 pb-1.5 text-center text-[14px] font-semibold text-dark-slate/85">{weeks[0].map((d) => <span key={d}>{say(d, { weekday: "short" })}</span>)}</div>
        <div className="grid grid-cols-7 border-l border-t border-dark-slate/15">
          {weeks.flat().map((d) => {
            const has = on(d), more = has.length - 2;
            return (
              <button key={d} id={`dag-${d}`} type="button" aria-pressed={day === d} aria-current={d === today ? "date" : undefined} aria-label={t("dayLabel", { day: long(d), count: has.length })} onClick={() => pick(day === d ? null : d)} className={`flex min-h-[62px] min-w-0 flex-col items-stretch border-b border-r border-dark-slate/15 p-1 text-left outline-offset-[-3px] sm:min-h-[104px] sm:p-1.5 ${day === d ? "bg-[var(--t)]" : "hover:bg-dark-slate/[.04]"}`}>
                <span className={`grid h-7 min-w-7 place-items-center self-center rounded-full text-[15px] sm:self-start ${d === today ? "bg-[var(--c)] font-bold text-white" : inMonth(d) ? "font-semibold text-dark-slate" : "text-dark-slate/70"}`}>{Number(d.slice(8))}</span>
                <span className="mt-1 hidden min-w-0 flex-col gap-0.5 sm:flex">
                  {has.slice(0, more === 1 ? 3 : 2).map((e) => <span key={`${e.kind}-${e.id}`} className="flex min-w-0 items-center gap-1.5 text-[14px] leading-snug text-dark-slate"><span className={`h-2 w-2 shrink-0 rounded-full ${DOT[e.kind]}`} /><span className="truncate">{e.title}</span></span>)}
                  {more > 1 && <span className="text-[14px] text-dark-slate/85">{t("more", { count: more })}</span>}
                </span>
                <span className="mt-1 flex justify-center gap-1 sm:hidden">{[...new Set(has.map((e) => e.kind))].slice(0, 3).map((k) => <span key={k} className={`h-2 w-2 rounded-full ${DOT[k]}`} />)}</span>
              </button>
            );
          })}
        </div>
        {entries.length > 0 && <ul className="m-0 mt-3 flex list-none flex-wrap gap-x-5 gap-y-1 p-0 text-[15px]">{KINDS.filter((k) => entries.some((e) => e.kind === k)).map((k) => <li key={k} className="flex items-center gap-2"><span aria-hidden className={`h-2.5 w-2.5 rounded-full ${DOT[k]}`} />{t(`kind.${k}`)}</li>)}</ul>}
      </div>
      {slot ? createPortal(beside, slot) : <div className="mt-8">{beside}</div>}
    </>
  );
}
