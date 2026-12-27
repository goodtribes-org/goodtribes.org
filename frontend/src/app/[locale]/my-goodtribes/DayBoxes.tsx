"use client";

import { useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Check, ChevronDown, Star } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { DAY_BOXES, type DayBox } from "@/lib/myDayRules";
import { REMIND_CHOICES } from "@/lib/remindLaterRules";
import { ICON, INK, LINK, OUTLINE, QUIET, SOFT, SOLID, TINT, Waits, display, type Mine } from "./dayUi";

// The four boxes with one number per thing, and the same things as a list
// under them (#1044, Niklas: "siffror som placeras ut i fyrfältaren och
// uppgifterna under som en todo lista"). Drag a number, or press it and
// choose a box; the keyboard does the latter.

export type DayDo = {
  why: (x: Mine) => string;
  put: (x: Mine, box: DayBox) => void;
  remind: (x: Mine, choice: string) => void;
  back: (x: Mine) => void;
  tick: (x: Mine) => void;
  star: (x: Mine) => void;
  help: (x: Mine, on: boolean) => void;
  stars: string[];
  busy: boolean;
};
type Open = { key: string; list: boolean };
// A long box folds in the list; every number is still in its box above.
const FIRST = 8;

export default function DayBoxes({ all, projects, act, children }: { all: Mine[]; projects: { slug: string; title: string; color: string }[]; act: DayDo; children?: ReactNode }) {
  const t = useTranslations("MyDay");
  const [over, setOver] = useState<string>();
  const [open, setOpen] = useState<Open>();
  const [moved, setMoved] = useState<string>();
  const strip = useRef<HTMLDivElement>(null);
  const chosen = open && !open.list ? all.find((x) => x.key === open.key && !x.done) : undefined;
  const shown = chosen ?? all.find((x) => x.key === over);
  const picked = chosen?.key;
  useEffect(() => { if (picked) strip.current?.scrollIntoView({ block: "nearest" }); }, [picked]);
  const drop = (key: string, box: DayBox) => { const x = all.find((y) => y.key === key); if (x && !x.done && x.box !== box) { setOpen(undefined); act.put(x, box); } };
  const num = (x: Mine, list: boolean): NumProps => ({
    x, list, lit: over === x.key, open: open?.key === x.key && open.list === list, star: act.stars.includes(x.key), focus: list && moved === x.key, focused: () => setMoved(undefined),
    light: (on) => setOver(on ? x.key : undefined),
    press: () => setOpen(open?.key === x.key && open.list === list ? undefined : { key: x.key, list }),
  });

  return (
    <div onKeyDown={(e) => { if (e.key === "Escape" && open) setOpen(undefined); }}>
      <div className="mt-5 grid grid-cols-2 gap-2">
        {DAY_BOXES.map((b) => {
          const Icon = ICON[b];
          return (
            <Drop key={b} box={b} onKey={drop} data-ruta={b} label={t(`box.${b}`)} className="min-h-[124px] min-w-0 rounded-[20px] p-3 sm:p-4">
              <h2 className={`${display} m-0 flex items-center gap-2 text-[18px] font-bold leading-tight ${INK}`}><Icon aria-hidden className="h-5 w-5 shrink-0" />{t(`box.${b}`)}</h2>
              <p className="m-0 text-[13px] text-[#4A544F] sm:text-[14px]">{t(`sub.${b}`)}</p>
              <div className="mt-3 flex flex-wrap gap-1.5 sm:gap-2.5">{all.filter((x) => x.box === b).map((x) => <Num key={x.key} {...num(x, false)} />)}</div>
            </Drop>
          );
        })}
      </div>
      {projects.length > 1 && <ul aria-label={t("colours")} className="m-0 mt-3 flex list-none flex-wrap gap-x-5 gap-y-1.5 p-0 px-1">{projects.map((p) => <li key={p.slug} className={`flex min-w-0 items-center gap-2 text-[14px] font-bold ${INK}`}><span aria-hidden style={{ background: p.color }} className="h-3.5 w-3.5 shrink-0 rounded-full" /><span className="min-w-0 break-words">{p.title}</span></li>)}</ul>}
      <div ref={strip} className="mt-2 min-h-[60px] scroll-mb-4 px-1 py-1.5">
        {shown
          ? <p className={`m-0 break-words text-[16px] leading-snug ${INK}`}><b>{shown.n}. {shown.name}</b><span className={`block text-[14px] ${QUIET}`}><b style={{ color: shown.project.color }}>{shown.project.title}</b> · {act.why(shown)}{shown.worth > 0 && <b className="text-[#7A4B00]"> · {shown.worth} TT</b>}</span></p>
          : <p className={`m-0 text-[15px] leading-snug ${QUIET}`}>{t("suggested")}</p>}
        {chosen && <Move x={chosen} act={act} pick={(to) => act.put(chosen, to)} open />}
      </div>

      {DAY_BOXES.map((b) => {
        const Icon = ICON[b];
        const mine = all.filter((x) => x.box === b);
        const lines = mine.map((x) => <Line key={x.key} num={num(x, true)} act={act} pick={(to) => { setOpen(undefined); if (to !== x.box) { setMoved(x.key); act.put(x, to); } }} />);
        const list = "m-0 list-none divide-y divide-[#E6EAE7] p-0";
        return (
          <Drop key={b} box={b} onKey={drop} data-lista={b} label={t("listOf", { box: t(`box.${b}`) })} className="mt-4 rounded-2xl">
            <h2 style={{ background: TINT[b] }} className={`m-0 flex items-center gap-2 rounded-xl px-3 py-2 text-[16px] font-bold ${INK}`}><Icon aria-hidden className="h-5 w-5" />{t(`box.${b}`)}</h2>
            {lines.length ? <ul className={list}>{lines.slice(0, FIRST)}</ul> : <p className={`m-0 px-3 py-3 text-[15px] ${QUIET}`}>{t(`none.${b}`)}</p>}
            {lines.length > FIRST && <Fold label={t("showMore", { count: lines.length - FIRST })} open={mine.slice(FIRST).some((x) => x.key === moved)}><ul className={list}>{lines.slice(FIRST)}</ul></Fold>}
            {b === "now" && children}
          </Drop>
        );
      })}
    </div>
  );
}

export function Fold({ label, open, children }: { label: string; open?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => { if (open && ref.current) ref.current.open = true; }, [open]);
  return (
    <details ref={ref} className="group">
      <summary className={`flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl px-3 text-[15px] font-bold hover:bg-[#F1F4F2] [&::-webkit-details-marker]:hidden ${INK}`}>{label}<ChevronDown aria-hidden className="ml-auto h-4 w-4 group-open:rotate-180" /></summary>
      {children}
    </details>
  );
}

function Drop({ box, onKey, label, className, children, ...rest }: { box: DayBox; onKey: (key: string, box: DayBox) => void; label: string; className: string; children: ReactNode; "data-ruta"?: DayBox; "data-lista"?: DayBox }) {
  const [over, setOver] = useState(false);
  const leave = (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); };
  return <section {...rest} style={rest["data-ruta"] && { background: TINT[box] }} aria-label={label} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={leave} onDrop={(e) => { e.preventDefault(); setOver(false); onKey(e.dataTransfer.getData("text/plain"), box); }} className={`${className} ${over ? "outline-dashed outline-[3px] -outline-offset-[3px] outline-[#1D2B26]" : ""}`}>{children}</section>;
}

type NumProps = { x: Mine; list: boolean; lit: boolean; open: boolean; star: boolean; focus: boolean; focused: () => void; press: () => void; light: (on: boolean) => void };
function Num({ x, list, lit, open, star, focus, focused, press, light }: NumProps) {
  const t = useTranslations("MyDay");
  const ref = useRef<HTMLButtonElement>(null);
  // Moved from the list the row lies in another part: keep the keyboard on it.
  useEffect(() => { if (focus) { ref.current?.focus(); focused(); } }, [focus, focused]);
  return (
    <button ref={ref} type="button" draggable={!x.done} disabled={x.done} aria-expanded={open} aria-label={t(x.done ? "numberDone" : "move", { n: x.n, title: x.name, project: x.project.title })} title={x.name}
      onClick={press} onMouseEnter={() => light(true)} onMouseLeave={() => light(false)} onFocus={() => light(true)} onBlur={() => light(false)}
      onDragStart={(e) => { e.dataTransfer.setData("text/plain", x.key); e.dataTransfer.effectAllowed = "move"; }}
      style={{ background: x.done ? "#fff" : x.project.color, color: x.done ? x.project.color : "#fff", borderColor: x.project.color }}
      className={`relative grid ${list ? "h-11 w-11" : "h-10 w-10 sm:h-11 sm:w-11"} shrink-0 place-items-center rounded-full border-2 text-[18px] font-bold motion-safe:transition-transform ${x.done ? "" : "cursor-grab active:cursor-grabbing"} ${lit || open ? "scale-110 ring-[3px] ring-[#1D2B26] ring-offset-2" : ""}`}>
      {x.n}
      {x.done ? <Check aria-hidden strokeWidth={4} className="absolute -right-1.5 -top-1.5 h-5 w-5 rounded-full bg-[#1D2B26] p-0.5 text-white" />
        : star && !list ? <Star aria-hidden fill="currentColor" className="absolute -right-1.5 -top-1.5 h-5 w-5 rounded-full bg-[#1D2B26] p-0.5 text-[#FFC93C]" /> : null}
    </button>
  );
}

function Move({ x, act, pick, open }: { x: Mine; act: DayDo; pick: (to: DayBox) => void; open?: boolean }) {
  const t = useTranslations("MyDay");
  return (
    <>
      <div role="group" aria-label={t("moveTo", { title: x.name })} className="mt-2 flex flex-wrap gap-1.5">{DAY_BOXES.map((b) => <button key={b} type="button" aria-pressed={b === x.box} disabled={act.busy} onClick={() => pick(b)} className={b === x.box ? SOLID : SOFT}>{t(`box.${b}`)}</button>)}</div>
      <div className="mt-1 flex flex-wrap items-center gap-x-4">
        {open && <Link href={x.href} className={LINK}>{t("open")}</Link>}
        {x.kind !== "answer" && x.box === "later" && (x.until
          ? <button type="button" disabled={act.busy} onClick={() => act.back(x)} className={LINK}>{t("back")}</button>
          : <span className={`inline-flex flex-wrap items-center gap-x-3 text-[15px] ${QUIET}`}>{t("laterWhen")}{REMIND_CHOICES.map((c) => <button key={c} type="button" disabled={act.busy} onClick={() => act.remind(x, c)} className={LINK}>{t(`when.${c}`)}</button>)}</span>)}
      </div>
    </>
  );
}

function Line({ num, act, pick }: { num: NumProps; act: DayDo; pick: (to: DayBox) => void }) {
  const t = useTranslations("MyDay");
  const [ask, setAsk] = useState(false);
  const { x, star } = num;
  // Someone's question is answered where it is asked, a mirrored GitHub card
  // is done there, and a point on a list is ticked on the list.
  const canTick = x.done ? x.kind === "own" : (x.kind === "task" && !x.locked) || x.kind === "own";
  const canAsk = x.kind === "task" && !x.locked && !x.done;
  const anchor = x.kind === "task" ? x.id : x.answer && ["awaiting", "answered", "review", "help"].includes(x.answer.kind) ? x.id.split(":")[1] : null;
  return (
    <li id={anchor ? `kort-${anchor}` : undefined} onMouseEnter={() => num.light(true)} onMouseLeave={() => num.light(false)} className={`scroll-mt-28 rounded-xl px-1 py-1.5 ${num.lit ? "bg-[#F1F4F2]" : ""}`}>
      <div className="flex items-center gap-1 sm:gap-2">
        {canTick || x.done
          ? <button type="button" role="checkbox" aria-checked={x.done} disabled={!canTick || act.busy} aria-label={t("tick", { title: x.name })} onClick={() => act.tick(x)} className="grid h-11 w-9 shrink-0 place-items-center sm:w-11"><span className={`grid h-6 w-6 place-items-center rounded-md border-2 ${x.done ? "border-[#1D2B26] bg-[#1D2B26] text-white" : "border-[#7C8781] bg-white"}`}>{x.done && <Check aria-hidden strokeWidth={4} className="h-4 w-4" />}</span></button>
          : <span className="grid h-11 w-9 shrink-0 place-items-center sm:w-11">{x.kind === "answer" && <Waits label={t("why.answer")} />}</span>}
        <Num {...num} />
        <Link href={x.href} className="min-w-0 flex-1 rounded-lg px-1.5 py-1 hover:underline"><span className={`block break-words text-[16px] font-bold leading-snug ${x.done ? `line-through ${QUIET}` : INK}`}>{x.name}</span><span className={`block break-words text-[14px] leading-snug ${QUIET}`}><b style={{ color: x.project.color }}>{x.project.title}</b> · {act.why(x)}{x.worth > 0 && <b className="whitespace-nowrap text-[#7A4B00] sm:hidden"> · {x.worth} TT</b>}</span></Link>
        {x.worth > 0 && <span className="hidden w-[46px] shrink-0 text-center leading-none text-[#7A4B00] sm:block"><b className="block text-[18px]">{x.worth}</b><span className="mt-0.5 block text-[13px]">TT</span></span>}
        {!x.done && <button type="button" aria-pressed={star} aria-label={t("star", { title: x.name })} title={t(star ? "unstarHint" : "starHint")} onClick={() => act.star(x)} className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${star ? "bg-[#1D2B26] text-[#FFC93C]" : "text-[#56605B] hover:bg-[#E3E8E5]"}`}><Star aria-hidden className="h-5 w-5" fill={star ? "currentColor" : "none"} /></button>}
      </div>
      {num.open && !x.done && <div className="pb-1.5 pl-2 sm:pl-14"><Move x={x} act={act} pick={pick} /></div>}
      {canAsk && (x.needsHelp || x.box === "help") && (
        <div className="pb-1 pl-2 sm:pl-[116px]">
          {x.needsHelp
            ? <span className={`inline-flex flex-wrap items-center gap-x-4 text-[14px] font-bold ${INK}`}>{t("teamKnows")}<button type="button" disabled={act.busy} onClick={() => act.help(x, false)} className={LINK}>{t("noHelp")}</button></span>
            : ask
              ? <div className="rounded-xl bg-[#F1F4F2] p-3"><p className={`m-0 text-[14px] ${INK}`}>{t("helpMeans", { project: x.project.title })}</p><div className="mt-2 flex flex-wrap gap-2"><button type="button" autoFocus disabled={act.busy} onClick={() => act.help(x, true)} className={SOLID}>{t("helpSend")}</button><button type="button" onClick={() => setAsk(false)} className={OUTLINE}>{t("cancel")}</button></div></div>
              : <button type="button" onClick={() => setAsk(true)} aria-label={`${t("askTeam")}: ${x.name}`} className={OUTLINE}>{t("askTeam")}</button>}
        </div>
      )}
    </li>
  );
}
