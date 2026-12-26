"use client";

// Min dag (#988): what I've taken on, from every project, in four boxes. It is
// my own order and nobody else sees it; the project's board says how a card
// stands. Every row says in words why it lies where it lies.

import { useRef, useState, useTransition, type CSSProperties, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CalendarDays, ChevronDown, Clock, HandHelping, Lock, Star, X, Zap, type LucideIcon } from "lucide-react";
import { Link, useRouter } from "@/i18n/navigation";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import HowDidItGo from "@/components/HowDidItGo";
import { REMINDED_EVENT } from "@/components/RemindLaterButton";
import { remindLater } from "@/app/remind-later-actions";
import { REMIND_CHOICES } from "@/lib/remindLaterRules";
import { DAY_BOXES, dayKey, type Day, type DayBox, type Placed } from "@/lib/myDayRules";
import type { MyDayItem } from "@/lib/myDay";
import type { WaitingRow } from "@/lib/waitingOnMeRules";
import { setTodoDone } from "../projects/[slug]/arbetsyta/todo-actions";
import { askForHelp, bringBack, finishMyCard } from "./day-actions";
import ReturnToRow from "./ReturnToRow";

type Item = Placed<MyDayItem>;
type Props = { day: Day<MyDayItem>; decide: WaitingRow[]; decideTotal: number; request: WaitingRow[]; empty: boolean; projects: { slug: string; title: string; color: string }[] };

const display = newHomeDisplayFont.className;
const INK = "text-[#1D2B26]";
const QUIET = "text-[#56605B]";
const PILL = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full text-[14px] font-bold disabled:opacity-50";
const SOLID = `${PILL} px-3 bg-[#1D2B26] sm:px-4 text-white hover:opacity-90`;
const OUTLINE = `${PILL} px-3 border-2 sm:px-4 border-[#1D2B26] bg-white text-[#1D2B26] hover:bg-[#F1F4F2]`;
const ICON: Record<DayBox, LucideIcon> = { now: Zap, plan: CalendarDays, help: HandHelping, later: Clock };
const FIRST = 5;
// Answers others wait for come first, but never so many that my own hurry is hidden.
const FIRST_ANSWERS = 2;

export default function MyDay({ day, decide, decideTotal, request, empty, projects }: Props) {
  const t = useTranslations("MyDay");
  const tw = useTranslations("WaitingOnMe");
  const tPhase = useTranslations("ProjectPhase");
  const tStep = useTranslations("ProjectPhaseChecklist");
  const locale = useLocale();
  const router = useRouter();
  const [open, setOpen] = useState<{ key: string; what: "later" | "help" }>();
  const [said, setSaid] = useState<{ text: string; bad?: boolean }>();
  const [busy, start] = useTransition();
  const note = useRef<HTMLDivElement>(null);
  const date = (d: Date) => new Intl.DateTimeFormat(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "long", timeZone: "Europe/Stockholm" }).format(d);

  // One press, one answer in words; the row may be gone afterwards, so the
  // keyboard goes to the answer.
  const run = (act: () => Promise<{ text: string } | { bad: string }>) =>
    start(async () => {
      const res = await act().catch(() => ({ bad: "" }));
      setOpen(undefined);
      setSaid("bad" in res ? { text: `${t("failed")} ${res.bad}`.trim(), bad: true } : res);
      window.dispatchEvent(new Event(REMINDED_EVENT));
      router.refresh();
      requestAnimationFrame(() => note.current?.focus());
    });
  // The board's own sentences are Swedish; ours ("gone") isn't one of them.
  const reason = (e: string) => (e === "gone" ? t("gone") : locale === "sv" && /[åäö]| /i.test(e) ? e : "");
  const [finishing, setFinishing] = useState<Item>();
  const finish = (x: Item) => {
    if (x.kind !== "own") return setFinishing(x);
    run(async () => {
      return (await setTodoDone(x.id, true)).ok ? { text: t("noteDone", { title: x.title }) } : { bad: "" };
    });
  };
  const handIn = async (x: Item, text: string): Promise<string | void> => {
    const res = await finishMyCard(x.id, text);
    // Several share the pay: the card shows who gets what first.
    if (!res.ok && res.error === "shared") return router.push(x.href);
    if (!res.ok) return `${t("failed")} ${reason(res.error)}`.trim();
    setFinishing(undefined);
    run(async () => ({ text: t(res.column === "DONE" ? "cardDone" : "cardReview", { title: x.title }) }));
  };
  const later = (x: Item, choice: string) =>
    run(async () => {
      const res = await remindLater({ todoKey: dayKey(x) }, choice);
      return "error" in res ? { bad: "" } : { text: t("putOff", { title: x.title, date: date(new Date(res.until)) }) };
    });
  const help = (x: Item, on: boolean) =>
    run(async () => {
      const res = await askForHelp(x.id, on);
      return res.ok ? { text: t(on ? "helpAsked" : "helpDone", { title: x.title }) } : { bad: reason(res.error) };
    });
  const back = (x: Item) => run(async () => ((await bringBack(dayKey(x))).ok ? { text: t("isBack", { title: x.title }) } : { bad: "" }));

  const why = (x: Item) =>
    x.reason === "putOff" ? t("why.putOff", { date: date(x.until!) })
    : x.due && ["overdue", "dueSoon", "due"].includes(x.reason) ? t(`why.${x.reason as "due"}`, { date: date(x.due) })
    : t(`why.${x.reason as "doing"}`);
  const where = (x: Item) =>
    [x.phase ? tPhase(x.phase as "IDEA") : "", x.stepKey && tStep.has(x.stepKey as "about") ? tStep(x.stepKey as "about") : ""].filter(Boolean).join(", ");

  const row = (x: Item, box: DayBox | "waiting") => {
    const key = dayKey(x);
    const shown = open?.key === key ? open.what : undefined;
    const toggle = (what: "later" | "help") => setOpen(shown === what ? undefined : { key, what });
    const canFinish = box !== "waiting" && (x.kind === "own" || (x.kind === "task" && !x.locked));
    return (
      <li key={key} id={x.kind === "task" ? `kort-${x.id}` : undefined} className="scroll-mt-28 rounded-2xl bg-white p-3 shadow-sm sm:p-3.5">
        <Link href={x.href} className={`block break-words text-[16px] font-bold leading-snug hover:underline ${INK}`}>{x.title}</Link>
        <p className={`m-0 mt-1 text-[14px] leading-snug ${INK}`}>{why(x)}</p>
        <p className={`m-0 mt-1 flex flex-wrap items-center gap-x-2 text-[14px] leading-snug ${QUIET}`}>
          <span className="inline-flex min-w-0 items-center gap-1.5"><span aria-hidden style={{ background: x.project.color }} className="h-2.5 w-2.5 shrink-0 rounded-full" /><span className="min-w-0 break-words">{x.project.title}{where(x) && ` · ${where(x)}`}</span></span>
          {x.worth > 0 && <span className="inline-flex items-center gap-1 whitespace-nowrap font-bold text-[#7A4B00]"><Star aria-hidden className="h-4 w-4 text-[#E39A00]" fill="currentColor" />{x.worth} TT</span>}
        </p>
        {box !== "waiting" && (
          <div className="mt-2.5 flex flex-wrap gap-y-1 sm:gap-2">
            {canFinish && <button type="button" disabled={busy} onClick={() => finish(x)} aria-label={`${t("finish")}: ${x.title}`} className={box === "now" ? SOLID : OUTLINE}>{t("finish")}</button>}
            {x.reason === "putOff"
              ? <Quiet busy={busy} onClick={() => back(x)} label={`${t("back")}: ${x.title}`}>{t("back")}</Quiet>
              : <Quiet busy={busy} open={shown === "later"} onClick={() => toggle("later")} label={`${t("later")}: ${x.title}`}>{t("later")}</Quiet>}
            {x.kind === "task" && !x.locked && (x.needsHelp
              ? <Quiet busy={busy} onClick={() => help(x, false)} label={`${t("noHelp")}: ${x.title}`}>{t("noHelp")}</Quiet>
              : <Quiet busy={busy} open={shown === "help"} onClick={() => toggle("help")} label={`${t("askHelp")}: ${x.title}`}>{t("askHelp")}</Quiet>)}
          </div>
        )}
        {shown === "later" && (
          <div className="mt-2 rounded-xl bg-[#F1F4F2] p-3">
            <p className={`m-0 text-[14px] ${INK}`}>{t("laterWhen")}</p>
            <div className="mt-2 flex flex-wrap gap-2">{REMIND_CHOICES.map((c) => <button key={c} type="button" disabled={busy} onClick={() => later(x, c)} className={OUTLINE}>{t(`when.${c}`)}</button>)}</div>
          </div>
        )}
        {shown === "help" && (
          <div className="mt-2 rounded-xl bg-[#F1F4F2] p-3">
            <p className={`m-0 text-[14px] ${INK}`}>{t("helpMeans", { project: x.project.title })}</p>
            <div className="mt-2 flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={() => help(x, true)} className={SOLID}>{t("helpSend")}</button><button type="button" onClick={() => setOpen(undefined)} className={OUTLINE}>{t("cancel")}</button></div>
          </div>
        )}
      </li>
    );
  };

  const list = (items: ReactNode[], first = FIRST, more: "showMore" | "showAnswers" = "showMore") => (
    <>
      <ul className="m-0 mt-3 grid list-none gap-2 p-0">{items.slice(0, first)}</ul>
      {items.length > first && <More label={t(more, { count: items.length - first })}><ul className="m-0 mt-2 grid list-none gap-2 p-0">{items.slice(first)}</ul></More>}
    </>
  );
  const from = (href: string) => `${href}${href.includes("?") ? "&" : "?"}fran=mitt`;
  const answer = (r: WaitingRow) => (
    <li key={r.key} id={["awaiting", "answered", "review", "help"].includes(r.kind) ? `kort-${r.key.split(":")[1]}` : undefined} className="scroll-mt-28 rounded-2xl bg-white p-3.5 shadow-sm">
      <Link href={r.kind === "invite" ? r.href : from(r.href)} className={`block break-words text-[16px] font-bold leading-snug hover:underline ${INK}`}>{tw(`row.${r.kind}`, { title: r.title, project: r.project, count: r.count ?? 1 })}</Link>
      <p className={`m-0 mt-1 text-[14px] leading-snug ${QUIET}`}>{r.kind === "invite" ? tw("requestNote") : r.project}</p>
    </li>
  );

  return (
    <div className="mx-auto max-w-[1180px]">
      <ReturnToRow />
      <p className={`m-0 flex items-center gap-2 text-[15px] ${QUIET}`}><Lock aria-hidden className="h-4 w-4 shrink-0" />{t("onlyYou")}</p>
      <div ref={note} role="status" tabIndex={-1} className="outline-none">
        {said && (
          <div className={`mt-3 flex items-center gap-3 rounded-2xl py-1.5 pl-4 pr-1.5 text-[15px] font-semibold ${said.bad ? "bg-[#FDECE8] text-[#8E2410]" : "bg-[#E3F1E6] text-[#17502A]"}`}>
            <p className="m-0 min-w-0 flex-1 break-words">{said.text}</p>
            <button type="button" onClick={() => setSaid(undefined)} aria-label={t("close")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-white/60"><X aria-hidden className="h-5 w-5" /></button>
          </div>
        )}
      </div>

      {empty ? (
        <section className="mt-4 rounded-[24px] bg-[#E2E8E4] p-6 sm:p-8">
          <h2 className={`${display} m-0 text-[24px] font-bold leading-tight ${INK}`}>{t(projects.length ? "emptyMineTitle" : "emptyTitle")}</h2>
          <p className={`m-0 mt-2 max-w-[60ch] text-[16px] leading-relaxed ${INK}`}>{t(projects.length ? "emptyMineText" : "emptyText")}</p>
          {projects.length > 0 && (
            <ul className="m-0 mt-4 grid list-none gap-2 p-0 sm:grid-cols-2 lg:grid-cols-3">
              {projects.map((p) => <li key={p.slug}><Link href={`/projects/${p.slug}/arbetsyta`} className={`flex min-h-14 items-center gap-3 rounded-2xl bg-white px-4 py-3 text-[16px] font-bold leading-snug shadow-sm hover:underline ${INK}`}><span aria-hidden style={{ background: p.color }} className="h-3 w-3 shrink-0 rounded-full" /><span className="min-w-0 break-words">{p.title}</span></Link></li>)}
            </ul>
          )}
          <div className="mt-4 flex flex-wrap gap-2"><Link href="/micro-tasks" className={projects.length ? OUTLINE : SOLID}>{t("findTask")}</Link><Link href="/projects/new" className={OUTLINE}>{t("shareDream")}</Link></div>
        </section>
      ) : (
        <div className="mt-4 grid items-start gap-3 lg:grid-cols-2">
          {DAY_BOXES.map((box) => {
            const Icon = ICON[box];
            const answers = box === "now" ? decide.map(answer) : [];
            const rows = day[box].map((x) => row(x, box));
            return (
              <section key={box} data-box={box} aria-labelledby={`dag-${box}`} className={`min-w-0 rounded-[24px] p-2 pt-3 sm:p-4 ${box === "now" ? "bg-[#DCE6E0]" : "bg-[#EEF2EF]"}`}>
                <h2 id={`dag-${box}`} className={`${display} m-0 flex items-center gap-2 px-1 text-[21px] font-bold leading-tight ${INK}`}><Icon aria-hidden className="h-5 w-5 shrink-0" />{t(`box.${box}`)}</h2>
                <p className={`m-0 mt-0.5 px-1 text-[14px] ${QUIET}`}>{box === "now" && decideTotal > 0 ? t("waitsForYou", { count: decideTotal }) : t(`sub.${box}`)}</p>
                {answers.length > 0 && list(answers, rows.length ? FIRST_ANSWERS : FIRST, "showAnswers")}
                {rows.length ? list(rows) : answers.length ? null : <p className={`m-0 mt-3 px-1 text-[15px] ${INK}`}>{t(`none.${box}`)}</p>}
              </section>
            );
          })}
        </div>
      )}

      {request.length > 0 && (
        <section aria-labelledby="dag-request" className="mt-3 rounded-[24px] bg-[#EEF2EF] p-3 sm:p-4">
          <h2 id="dag-request" className={`${display} m-0 px-1 text-[21px] font-bold ${INK}`}>{tw("requestHeading")}</h2>
          {list(request.map(answer))}
        </section>
      )}
      {day.waiting.length > 0 && (
        <div className="mt-3 rounded-[24px] bg-[#EEF2EF] p-3 sm:px-4">
          <More label={t("waitingOnOthers", { count: day.waiting.length })} big><ul className="m-0 mt-2 grid list-none gap-2 p-0 lg:grid-cols-2">{day.waiting.map((x) => row(x, "waiting"))}</ul></More>
        </div>
      )}
      {finishing && (
        <div className="contents" style={{ "--c": finishing.project.color, "--t": `color-mix(in oklab, ${finishing.project.color} 12%, white)` } as CSSProperties}>
          <HowDidItGo title={finishing.title} isLead={finishing.isLead} onClose={() => setFinishing(undefined)} send={(text) => handIn(finishing, text)} />
        </div>
      )}
      {!empty && <p className={`m-0 mt-4 text-[14px] ${QUIET}`}>{t("ttMeans")} <Link href="/how-it-works" className="font-semibold underline underline-offset-2">{t("ttMore")}</Link></p>}
    </div>
  );
}

function Quiet({ busy, open, onClick, label, children }: { busy: boolean; open?: boolean; onClick: () => void; label: string; children: ReactNode }) {
  return <button type="button" disabled={busy} aria-expanded={open} aria-label={label} onClick={onClick} className={`${PILL} px-2 sm:px-3 ${INK} ${open ? "bg-[#E2E8E4]" : "hover:bg-[#F1F4F2]"}`}>{children}</button>;
}

function More({ label, big, children }: { label: string; big?: boolean; children: ReactNode }) {
  return (
    <details className="group mt-1">
      <summary className={`flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl px-2 font-bold hover:bg-white [&::-webkit-details-marker]:hidden ${big ? "text-[16px]" : "text-[14px]"} ${INK}`}>{label}<ChevronDown aria-hidden className="ml-auto h-4 w-4 group-open:rotate-180" /></summary>
      {children}
    </details>
  );
}
