"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { ArrowRight, Check, Compass, Heart, Plus, Star } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { thankContribution } from "@/app/thanks-actions";
import type { DayAround, DayEvent } from "@/lib/dayAround";
import { DISPLAY_PHASES } from "@/lib/projectPhase";
import { MAX_STARS } from "@/lib/myDayRules";
import { Fold } from "./DayBoxes";
import { Card, Face, H2, INK, QUIET, SOLID, Square, Waits, display, type Mine } from "./dayUi";

// Beside Min dag (#1044). Left: my day and our dreams, with what I'm doing in
// each. Right: today's three, what came of it, and where the dreams are.

type Project = { id: string; slug: string; title: string; color: string };
export type Me = { name: string | null; image: string | null };
const TOP = `${display} m-0 text-[24px] font-bold leading-tight ${INK}`;

export function DayLeft({ me, projects, all, tabs }: { me: Me; projects: Project[]; all: Mine[]; tabs: { href: string; label: string }[] }) {
  const t = useTranslations("MyDay");
  const row = "flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] hover:bg-[#F3F6F3]";
  const groups = projects.map((p) => (
    <div key={p.id} className="shrink-0 lg:mb-1">
      <Link href={`/projects/${p.slug}/arbetsyta`} className={`${row} font-semibold ${INK}`}><Square title={p.title} color={p.color} /><span title={p.title} className="max-w-[12rem] truncate lg:max-w-none">{p.title}</span></Link>
      <ul className="m-0 hidden list-none p-0 pl-[22px] lg:block">
        {all.filter((x) => x.project.slug === p.slug && !x.done).slice(0, 3).map((x) => <li key={x.key}><Link href={x.href} title={x.name} className={`flex min-h-10 items-center gap-2 rounded-xl px-3 text-[14px] hover:bg-[#F3F6F3] ${INK}`}><span className="min-w-0 flex-1 truncate">{x.name}</span>{x.kind === "answer" && <Waits label={t("why.answer")} />}</Link></li>)}
      </ul>
    </div>
  ));
  const many = 8;
  return (
    <Card className="p-2 lg:flex lg:max-h-[var(--col)] lg:flex-col lg:p-3">
      <nav aria-label={t("mineAndOurs")} className="flex gap-1 overflow-x-auto [scrollbar-width:thin] lg:block lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
        <p className={`m-0 hidden px-3 pb-1.5 pt-1 text-[14px] font-bold lg:block ${INK}`}>{t("mine")}</p>
        <span aria-current="page" className={`${row} shrink-0 bg-[#E9EEEB] font-bold hover:bg-[#E9EEEB] ${INK}`}><Face {...me} />{t("myDay")}</span>
        <div className="hidden lg:block"><Fold label={t("moreMine")}><ul className="m-0 list-none p-0">{tabs.map((x) => <li key={x.href}><Link href={x.href} className={`flex min-h-10 items-center rounded-xl px-3 pl-[34px] text-[14px] hover:bg-[#F3F6F3] ${INK}`}>{x.label}</Link></li>)}</ul></Fold></div>
        {projects.length > 0 && <p className={`m-0 mt-3 hidden border-t border-[#E6EAE7] px-3 pb-1.5 pt-4 text-[14px] font-bold lg:block ${INK}`}>{t("ourDreams")}</p>}
        {groups.slice(0, many)}
        {groups.length > many && <div className="hidden lg:block"><Fold label={t("showMore", { count: groups.length - many })}>{groups.slice(many)}</Fold></div>}
      </nav>
      <div className="flex gap-1 border-[#E6EAE7] pt-1 lg:block lg:border-t lg:pt-2">
        <Link href="/projects" className={`${row} ${INK}`}><Compass aria-hidden className="h-5 w-5 shrink-0" />{t("findDream")}</Link>
        <Link href="/projects/new" className={`${row} ${INK}`}><Plus aria-hidden className="h-5 w-5 shrink-0" />{t("shareDream")}</Link>
      </div>
    </Card>
  );
}

/** The things with a star, and room for the rest. */
export function Today({ all, stars }: { all: Mine[]; stars: string[] }) {
  const t = useTranslations("MyDay");
  const mine = stars.flatMap((k) => all.find((x) => x.key === k) ?? []);
  const next = mine.find((x) => !x.done);
  return (
    <section aria-labelledby="dag-idag" className="mb-8">
      <div className="flex items-baseline justify-between gap-3"><h2 id="dag-idag" className={TOP}>{t("today")}</h2>{mine.length > 0 && <span className={`text-[15px] font-bold ${QUIET}`}>{t("todayDone", { done: mine.filter((x) => x.done).length, count: mine.length })}</span>}</div>
      <ul className="m-0 mt-3 list-none space-y-2 p-0">
        {mine.map((x) => <li key={x.key}><Link href={x.href} style={{ background: `color-mix(in oklab, ${x.project.color} 10%, white)` }} className="flex min-h-[60px] items-center gap-3 rounded-2xl px-4 py-3"><span aria-hidden style={{ background: x.project.color }} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[16px] font-bold text-white">{x.done ? <Check className="h-5 w-5" strokeWidth={3} /> : x.n}</span><span className={`min-w-0 flex-1 break-words text-[16px] font-bold leading-snug ${INK} ${x.done ? "line-through" : ""}`}>{x.name}{x.done && <span className="sr-only">, {t("isDone")}</span>}</span>{x.worth > 0 && <span className="shrink-0 text-[15px] font-bold text-[#7A4B00]">{x.worth} TT</span>}</Link></li>)}
        {Array.from({ length: Math.max(0, MAX_STARS - mine.length) }, (_, i) => <li key={i} aria-hidden={i > 0} className={`flex min-h-[60px] items-center gap-3 rounded-2xl border-2 border-dashed border-[#CBD4CF] px-5 text-[15px] ${QUIET}`}><Star aria-hidden className="h-5 w-5 shrink-0" />{i ? "" : t(mine.length ? "roomForMore" : "pressStar")}</li>)}
      </ul>
      {next && <Link href={next.href} className={`${SOLID} mt-4 min-h-12 w-full text-[16px]`}>{t("beginWith", { n: next.n })} <ArrowRight aria-hidden className="h-5 w-5" /></Link>}
    </section>
  );
}

const Points = ({ n }: { n: number }) => <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[14px] font-bold text-[#7A4B00]"><Star aria-hidden className="h-4 w-4 text-[#E39A00]" fill="currentColor" />{n} TT</span>;

export function Around({ around, projects }: { around: DayAround; projects: Project[] }) {
  const t = useTranslations("MyDay");
  const tPhase = useTranslations("ProjectPhase");
  const f = useFormatter();
  const of = (id: string) => projects.find((p) => p.id === id);
  const round = (n: number) => f.number(Math.round(n));
  return (
    <>
      {(around.got.length > 0 || around.thanks) && (
        <section aria-labelledby="dag-blev" className="mb-7">
          <h2 id="dag-blev" className={TOP}>{t("cameOfIt")}</h2>
          {around.got.length > 0 && <ul className="m-0 mt-3 list-none space-y-1 rounded-2xl bg-[#EEF2EF] px-5 py-3 p-0">{around.got.map((x) => <li key={x.id}><Link href={x.href} className={`flex items-center gap-3 py-1.5 text-[16px] font-semibold leading-snug hover:underline ${INK}`}><Check aria-hidden className="h-5 w-5 shrink-0" strokeWidth={3} /><span className="min-w-0 flex-1 break-words">{x.title}</span><Points n={Math.round(x.tokens)} /></Link></li>)}</ul>}
          {around.thanks && <div className="mt-3 flex items-start gap-3 rounded-2xl bg-[#FFF1E3] px-5 py-4"><Face {...around.thanks.fromUser} size={32} /><p className={`m-0 min-w-0 flex-1 break-words text-[16px] leading-relaxed ${INK}`}><b>{around.thanks.fromUser.name ?? t("someone")}:</b> {around.thanks.message}</p></div>}
        </section>
      )}
      {around.events.length > 0 && (
        <section aria-labelledby="dag-hant" className="mb-7">
          <h2 id="dag-hant" className={H2}>{t("happened")}</h2>
          <ul className="m-0 mt-2 list-none p-0">
            {around.events.map((e) => (
              <li key={e.id} className="flex items-center gap-3 py-1.5">
                <Face {...e.who} size={32} />
                <Link href={e.href} className="min-w-0 flex-1 hover:underline"><span className={`block break-words text-[15px] leading-snug ${INK}`}>{t.rich(e.kind, { name: e.who.name ?? t("someone"), title: e.title ?? "", b: (c) => <b>{c}</b> })}</span><span className={`block text-[13px] ${QUIET}`}>{of(e.projectId)?.title} · {f.dateTime(new Date(e.at), { day: "numeric", month: "long", timeZone: "Europe/Stockholm" })}</span></Link>
                {e.tokens > 0 && <Points n={Math.round(e.tokens)} />}
                <Thank e={e} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {around.dreams.length > 0 && (
        <section aria-labelledby="dag-drommar">
          <h2 id="dag-drommar" className={H2}>{t("dreamsNow")}</h2>
          {around.dreams.map((d) => {
            const p = of(d.id);
            if (!p) return null;
            return (
              <Link key={d.id} href={`/projects/${p.slug}/arbetsyta`} className="mt-3 block rounded-2xl border border-[#E1E6E3] px-5 py-4 hover:border-[#1D2B26]">
                <span className="flex justify-between gap-3 text-[16px] font-bold" style={{ color: p.color }}><span className="min-w-0 break-words">{p.title}</span>{d.total > 0 && <Points n={Math.round(d.total)} />}</span>
                {d.text && <span className={`mt-0.5 line-clamp-3 text-[15px] leading-snug ${INK}`}>{d.text}</span>}
                <span aria-hidden className="mt-3 flex gap-1">{DISPLAY_PHASES.map((x, n) => <span key={x.value} style={n <= d.step ? { background: p.color, opacity: n === d.step ? 0.45 : 1 } : undefined} className="h-2 flex-1 rounded-full bg-[#E6EAE7]" />)}</span>
                <span className={`mt-1.5 block text-[14px] ${QUIET}`}>{d.total > 0 ? t("dreamShare", { phase: tPhase(d.phase), mine: round(d.mine), total: round(d.total) }) : tPhase(d.phase)}</span>
              </Link>
            );
          })}
        </section>
      )}
    </>
  );
}

// "♥ Tacka" as a heart: the same thanks as everywhere else (Kudos).
function Thank({ e }: { e: DayEvent }) {
  const t = useTranslations("Thanks");
  const [thanked, setThanked] = useState(e.thanked);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const press = () => start(async () => {
    setError("");
    const res = await thankContribution("activityEvent", e.id).catch(() => null);
    if (res?.ok) setThanked(true); else setError(res?.error || t("error"));
  });
  return (
    <span className="relative shrink-0">
      <button type="button" aria-pressed={thanked} aria-disabled={thanked || busy} onClick={() => !thanked && !busy && press()} title={t(thanked ? "thanked" : "thank")} aria-label={`${t(thanked ? "thanked" : "thank")}: ${e.who.name ?? ""}`} className={`grid h-11 w-11 place-items-center rounded-full ${thanked ? "bg-[#B3362B] text-white" : "bg-[#F6F1F0] text-[#B3362B] hover:bg-[#F3E2DF]"}`}><Heart aria-hidden className="h-5 w-5" fill={thanked ? "currentColor" : "none"} /></button>
      {error && <span role="alert" className="absolute right-0 top-full z-10 w-48 rounded-lg bg-white p-2 text-[12px] text-[#B42318] shadow">{error}</span>}
    </span>
  );
}
