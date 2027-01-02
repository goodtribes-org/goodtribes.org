"use client";

// Min dag (#988, as in the sketch since #1044): what I've taken on, from every
// project, in four boxes. It is my own order and nobody else sees it; the
// project's board says how a card stands. Every row says in words why.

import { useEffect, useRef, useState, useTransition, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useLocale, useTranslations } from "next-intl";
import { Lock, Plus, RotateCcw, Star, X } from "lucide-react";
import { Link, useRouter } from "@/i18n/navigation";
import CardDialog from "@/components/CardDialog";
import HowDidItGo from "@/components/HowDidItGo";
import { REMINDED_EVENT } from "@/components/RemindLaterButton";
import { DAY_BOXES, MAX_GOAL, MAX_STARS, dayKey, type DayBox } from "@/lib/myDayRules";
import { MAX_TODO_TEXT } from "@/lib/personalTodoText";
import type { DayAround } from "@/lib/dayAround";
import type { MyDay as Data } from "@/lib/myDay";
import type { WaitingRow } from "@/lib/waitingOnMeRules";
import { addTodo, setTodoDone } from "../projects/[slug]/arbetsyta/todo-actions";
import { askForHelp, bringBack, finishMyCard, placeInDay, remindMe, resetMyDay, saveDayPlan } from "./day-actions";
import DayBoxes, { Fold, type DayDo } from "./DayBoxes";
import { Around, DayLeft, Today, type Me } from "./DaySides";
import ReturnToRow from "./ReturnToRow";
import { Card, Face, H2, INK, LINK, OUTLINE, QUIET, SOLID, display, type Mine } from "./dayUi";

const FIELD = `min-h-12 rounded-2xl border border-[#A9B5AE] bg-white px-4 text-[16px] ${INK} placeholder:text-[#56605B]`;
// The header stays while the page scrolls, and the sides stay under it. In a
// very wide window everything grows, like the project's own page.
const CSS = `[data-min-dag]{--z:1;--col:calc((100vh - var(--header-h) - 99px)/var(--z))}
@media(min-width:1024px){body:has([data-min-dag]) header[data-site-header]{position:sticky;top:0;background:#fff}}
@media(min-width:2200px){[data-min-dag]{--z:1.25;zoom:1.25}}
[data-min-dag] :focus-visible{outline:3px solid #1F5F9E;outline-offset:2px}`;

type Row = Omit<Mine, "n">;
// A number stays with its thing for as long as the page is open, wherever it is moved.
function numbered(have: Record<string, number>, rows: Row[]) {
  const out = { ...have };
  let next = Math.max(0, ...Object.values(out));
  for (const done of [false, true]) for (const b of DAY_BOXES) for (const x of rows) if (x.box === b && x.done === done && !out[x.key]) out[x.key] = ++next;
  return out;
}

export default function MyDay({ data, around, me, tabs }: { data: Data; around: DayAround; me: Me; tabs: { href: string; label: string }[] }) {
  const t = useTranslations("MyDay");
  const tw = useTranslations("WaitingOnMe");
  const tp = useTranslations("WorkplacePage");
  const locale = useLocale();
  const router = useRouter();
  const [said, setSaid] = useState<{ text: string; bad?: boolean }>();
  const [quietly, setQuietly] = useState("");
  const [busy, start] = useTransition();
  const [moves, setMoves] = useState<Record<string, DayBox>>({});
  const [goal, setGoal] = useState(data.goal);
  const [stars, setStars] = useState(data.stars);
  const [finishing, setFinishing] = useState<Mine>();
  const [sheet, setSheet] = useState(false);
  const [making, setMaking] = useState(false);
  const saved = useRef(data.goal);
  const note = useRef<HTMLDivElement>(null);
  const date = (d: Date) => new Intl.DateTimeFormat(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "long", timeZone: "Europe/Stockholm" }).format(d);

  const rows: Row[] = [
    ...DAY_BOXES.flatMap((b) => data.day[b].map((x): Row => ({
      ...x, key: dayKey(x), box: moves[dayKey(x)] ?? b, done: false, review: false,
      name: x.answer ? tw(`row.${x.answer.kind}`, { title: x.title, project: x.project.title, count: x.answer.count }) : x.title,
    }))),
    ...data.finished.map((x): Row => ({ ...x, reason: "first", until: null, key: dayKey(x), name: x.title, done: true })),
  ];
  const [nums, setNums] = useState(() => numbered({}, rows));
  if (rows.some((x) => !nums[x.key])) setNums(numbered(nums, rows));
  const all: Mine[] = rows.map((x) => ({ ...x, n: nums[x.key] ?? 0 })).sort((a, b) => a.n - b.n);
  const left = all.filter((x) => !x.done).length;
  const used = [...new Map(all.map((x) => [x.project.slug, x.project])).values()];
  const chosen = Object.keys(moves).length > 0 || DAY_BOXES.some((b) => data.day[b].some((x) => x.chosen));

  // One press, one answer in words; the row may be gone afterwards, so the
  // keyboard goes to the answer.
  const run = (act: () => Promise<{ text: string } | { bad: string }>) =>
    start(async () => {
      const res = await act().catch(() => ({ bad: "" }));
      setSaid("bad" in res ? { text: `${t("failed")} ${res.bad}`.trim(), bad: true } : res);
      window.dispatchEvent(new Event(REMINDED_EVENT));
      router.refresh();
      requestAnimationFrame(() => note.current?.focus());
    });
  const forget = (key: string) => setMoves((m) => { const rest = { ...m }; delete rest[key]; return rest; });
  // The board's own sentences are Swedish; ours ("gone") isn't one of them.
  const reason = (e: string) => (e === "gone" ? t("gone") : locale === "sv" && /[åäö]| /i.test(e) ? e : "");

  const plan = async (next: { goal?: string; stars?: string[] }, undo: () => void) => {
    const res = await saveDayPlan({ goal: next.goal ?? goal, stars: next.stars ?? stars }).catch(() => null);
    if (res?.ok) return true;
    undo();
    setSaid({ text: t("failed"), bad: true });
    return false;
  };
  const act: DayDo = {
    stars, busy,
    why: (x) =>
      x.done ? t(x.review ? "doneReview" : "isDoneLong")
      : x.reason === "putOff" ? t("why.putOff", { date: date(x.until!) })
      : x.due && ["overdue", "dueSoon", "due"].includes(x.reason) ? t(`why.${x.reason as "due"}`, { date: date(x.due) })
      : t(`why.${x.reason as "doing"}`),
    // Where it lies changes at once; nobody else is told, so no message either.
    put: (x, box) => {
      const before = moves[x.key];
      setMoves((m) => ({ ...m, [x.key]: box }));
      setQuietly(t("isIn", { title: x.name, box: t(`box.${box}`) }));
      placeInDay(x.key, box).catch(() => null).then((res) => {
        if (res?.ok) return router.refresh();
        if (before) setMoves((m) => ({ ...m, [x.key]: before })); else forget(x.key);
        setSaid({ text: t("failed"), bad: true });
      });
    },
    remind: (x, choice) => run(async () => {
      const res = await remindMe(x.key, choice);
      if (!res.ok || !res.until) return { bad: "" };
      forget(x.key);
      return { text: t("putOff", { title: x.name, date: date(new Date(res.until)) }) };
    }),
    back: (x) => run(async () => { const res = await bringBack(x.key); forget(x.key); return res.ok ? { text: t("isBack", { title: x.name }) } : { bad: "" }; }),
    tick: (x) => {
      if (x.kind === "own") return run(async () => ((await setTodoDone(x.id, !x.done)).ok ? { text: t(x.done ? "noteBack" : "noteDone", { title: x.name }) } : { bad: "" }));
      if (x.onCard) return router.push(x.href);
      setFinishing(x);
    },
    star: (x) => {
      const on = stars.includes(x.key);
      // A star on something that is no longer mine doesn't take up a place.
      const live = stars.filter((k) => all.some((y) => y.key === k));
      if (!on && live.length >= MAX_STARS) return setSaid({ text: t("threeIsEnough") });
      const next = on ? live.filter((k) => k !== x.key) : [...live, x.key];
      setStars(next);
      setSaid(undefined);
      setQuietly(t(on ? "unstarred" : "starred", { title: x.name }));
      void plan({ stars: next }, () => setStars(stars));
    },
    help: (x, on) => run(async () => {
      const res = await askForHelp(x.id, on);
      return res.ok ? { text: t(on ? "helpAsked" : "helpDone", { title: x.name }) } : { bad: reason(res.error) };
    }),
  };
  const saveGoal = async () => {
    const text = goal.trim();
    if (text === saved.current) return;
    if (await plan({ goal: text }, () => {})) { saved.current = text; setQuietly(t("goalSaved")); }
  };
  const handIn = async (x: Mine, text: string): Promise<string | void> => {
    const res = await finishMyCard(x.id, text);
    if (!res.ok) return `${t("failed")} ${reason(res.error)}`.trim();
    setFinishing(undefined);
    run(async () => ({ text: t(res.column === "DONE" ? "cardDone" : "cardReview", { title: x.name }) }));
  };

  const first = me.name?.split(" ")[0];
  // Nothing to put a star on: only what the others have done, if anything.
  const beside = !data.empty || around.dreams.length + around.events.length + around.got.length > 0 || !!around.thanks;
  const right = <>{!data.empty && <Today all={all} stars={stars} />}<Around around={around} projects={data.projects} /></>;
  const starred = stars.filter((k) => all.some((x) => x.key === k)).length;

  return (
    <div data-min-dag className="-mt-4 w-full px-3 pb-8 lg:flex lg:items-start lg:gap-3">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <Where me={me} />
      <ReturnToRow />
      <div className="mb-3 lg:sticky lg:top-[calc(86px/var(--z))] lg:mb-0 lg:w-[264px] lg:shrink-0"><DayLeft me={me} projects={data.projects} all={all} tabs={tabs} /></div>
      <Card className="flex-1 px-4 py-6 sm:px-8 sm:py-8">
        <div className="mx-auto max-w-[720px]">
          <h1 className={`${display} m-0 break-words text-[30px] font-bold leading-[1.1] tracking-tight sm:text-[38px] ${INK}`}>{left === 0 && !data.empty ? (first ? t("allDone", { name: first }) : t("allDoneNoName")) : first ? tp("dayWithName", { name: first }) : tp("dayNoName")}</h1>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <p className={`m-0 flex items-center gap-2 text-[15px] ${QUIET}`}><Lock aria-hidden className="h-4 w-4 shrink-0" />{t("onlyYou")}</p>
            {!data.empty && <button type="button" onClick={() => setSheet(true)} className={`${OUTLINE} xl:hidden`}><Star aria-hidden className="h-4 w-4" fill={starred ? "currentColor" : "none"} />{t("todayButton", { count: starred, max: MAX_STARS })}</button>}
          </div>
          <div ref={note} role="status" tabIndex={-1} className="!outline-none">
            {said && (
              <div className={`mt-3 flex items-center gap-3 rounded-2xl py-1.5 pl-4 pr-1.5 text-[15px] font-semibold ${said.bad ? "bg-[#FDECE8] text-[#8E2410]" : "bg-[#E3F1E6] text-[#17502A]"}`}>
                <p className="m-0 min-w-0 flex-1 break-words">{said.text}</p>
                <button type="button" onClick={() => setSaid(undefined)} aria-label={t("close")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-white/60"><X aria-hidden className="h-5 w-5" /></button>
              </div>
            )}
          </div>
          <p role="status" className="sr-only">{quietly}</p>

          <label className="mt-4 block"><span className={H2}>{t("goal")}</span><input value={goal} maxLength={MAX_GOAL} onChange={(e) => setGoal(e.target.value)} onBlur={saveGoal} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} placeholder={t("goalHint")} className={`${FIELD} mt-1.5 w-full font-semibold placeholder:font-normal`} /></label>

          {data.empty ? (
            <section className="mt-5 rounded-[24px] bg-[#EEF2EF] p-6 sm:p-8">
              <h2 className={`${display} m-0 text-[24px] font-bold leading-tight ${INK}`}>{t(data.projects.length ? "emptyMineTitle" : "emptyTitle")}</h2>
              <p className={`m-0 mt-2 max-w-[60ch] text-[16px] leading-relaxed ${INK}`}>{t(data.projects.length ? "emptyMineText" : "emptyText")}</p>
              <div className="mt-4 flex flex-wrap gap-2">{data.projects.slice(0, 6).map((p) => <Link key={p.slug} href={`/projects/${p.slug}/arbetsyta`} className={OUTLINE}><span aria-hidden style={{ background: p.color }} className="h-3 w-3 shrink-0 rounded-full" />{p.title}</Link>)}<Link href="/forverkliga" className={SOLID}>{t("findTask")}</Link></div>
            </section>
          ) : (
            <DayBoxes all={all} projects={used} act={act}>
              {data.decideTotal > data.day.now.concat(data.day.plan, data.day.help, data.day.later).filter((x) => x.kind === "answer").reduce((n, x) => n + (x.answer?.count ?? 1), 0) && <p className={`m-0 px-3 py-2 text-[15px] font-semibold ${INK}`}>{t("waitsForYou", { count: data.decideTotal })}</p>}
            </DayBoxes>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2">
            {data.projects.length > 0 && !making && <button type="button" onClick={() => setMaking(true)} className={OUTLINE}><Plus aria-hidden className="h-5 w-5" />{t("makeOwn")}</button>}
            {chosen && <button type="button" disabled={busy} onClick={() => run(async () => { const res = await resetMyDay(); if (res.ok) setMoves({}); return res.ok ? { text: t("isReset") } : { bad: "" }; })} className={LINK}><RotateCcw aria-hidden className="h-4 w-4" />{t("reset")}</button>}
          </div>
          {making && <Own projects={data.projects} close={() => setMaking(false)} added={(title) => { setMaking(false); run(async () => ({ text: t("ownAdded", { title }) })); }} />}

          {data.request.length > 0 && (
            <section aria-labelledby="dag-request" className="mt-6 rounded-2xl bg-[#EEF2EF] p-4">
              <h2 id="dag-request" className={H2}>{tw("requestHeading")}</h2>
              <ul className="m-0 mt-1 list-none p-0">{data.request.map((r: WaitingRow) => <li key={r.key} className="py-1.5"><Link href={r.href} className={`block break-words text-[16px] font-bold leading-snug hover:underline ${INK}`}>{tw(`row.${r.kind}`, { title: r.title, project: r.project, count: r.count ?? 1 })}</Link><p className={`m-0 text-[14px] ${QUIET}`}>{tw("requestNote")}</p></li>)}</ul>
            </section>
          )}
          {data.day.waiting.length > 0 && (
            <div className="mt-4 rounded-2xl bg-[#EEF2EF] p-1">
              <Fold label={t("waitingOnOthers", { count: data.day.waiting.length })}><ul className="m-0 list-none p-0 px-3 pb-2">{data.day.waiting.map((x) => <li key={x.id} id={`kort-${x.id}`} className="scroll-mt-28 py-1.5"><Link href={x.href} className={`block break-words text-[16px] font-bold leading-snug hover:underline ${INK}`}>{x.title}</Link><p className={`m-0 text-[14px] ${QUIET}`}><b style={{ color: x.project.color }}>{x.project.title}</b> · {t(`why.${x.reason as "review"}`)}</p></li>)}</ul></Fold>
            </div>
          )}
          {!data.empty && <p className={`m-0 mt-6 text-[14px] ${QUIET}`}>{t("ttMeans")} <Link href="/how-it-works" className="font-semibold underline underline-offset-2">{t("ttMore")}</Link></p>}
          <div className="mt-4 rounded-2xl bg-[#EEF2EF] p-1 lg:hidden"><Fold label={t("moreMine")}><ul className="m-0 list-none p-0 px-3 pb-2">{tabs.map((x) => <li key={x.href}><Link href={x.href} className={`flex min-h-11 items-center text-[16px] font-semibold ${INK}`}>{x.label}</Link></li>)}</ul></Fold></div>
        </div>
      </Card>
      {beside && <aside aria-label={t("beside")} className="hidden xl:sticky xl:top-[calc(86px/var(--z))] xl:block xl:w-[clamp(380px,31%,520px)] xl:shrink-0"><Card className="p-6 xl:max-h-[var(--col)] xl:overflow-y-auto xl:[scrollbar-width:thin]">{right}</Card></aside>}
      {sheet && <CardDialog label={t("beside")} panel={false} onClose={() => setSheet(false)}><div className="overflow-y-auto p-5 sm:p-7"><button type="button" onClick={() => setSheet(false)} aria-label={t("close")} className="mb-2 ml-auto grid h-11 w-11 place-items-center rounded-full bg-[#EEF1EF]"><X aria-hidden className="h-5 w-5" /></button>{right}</div></CardDialog>}
      {finishing && (
        <div className="contents" style={{ "--c": finishing.project.color, "--t": `color-mix(in oklab, ${finishing.project.color} 12%, white)` } as CSSProperties}>
          <HowDidItGo cardId={finishing.id} href={finishing.href} title={finishing.name} what={finishing.what} alone={finishing.alone} onClose={() => setFinishing(undefined)} send={(text) => handIn(finishing, text)} />
        </div>
      )}
    </div>
  );
}

/** The middle of the top menu says where I am, as in a project. */
function Where({ me }: { me: Me }) {
  const t = useTranslations("MyDay");
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => setSlot(document.getElementById("project-nav-slot")), []);
  return slot && createPortal(<span aria-hidden className="absolute left-1/2 top-1/2 hidden -translate-x-1/2 -translate-y-1/2 items-center gap-2.5 lg:flex"><Face {...me} size={36} /><span className={`${display} whitespace-nowrap text-[24px] font-bold tracking-tight xl:text-[28px] ${INK}`}>{t("myDay")}</span></span>, slot);
}

/** My own note in one of my projects (Min lista, #421): only I see it, and it pays nothing. */
function Own({ projects, close, added }: { projects: Data["projects"]; close: () => void; added: (title: string) => void }) {
  const t = useTranslations("MyDay");
  const [text, setText] = useState("");
  const [slug, setSlug] = useState(projects[0].slug);
  const [bad, setBad] = useState("");
  const [busy, start] = useTransition();
  const add = () => start(async () => {
    const res = await addTodo(slug, text).catch(() => null);
    if (res?.ok) added(text.trim()); else setBad(t(res?.error === "full" ? "ownFull" : "failed"));
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) add(); }} onKeyDown={(e) => { if (e.key === "Escape") close(); }} className="mt-3 rounded-2xl bg-[#EEF2EF] p-4">
      <label className="block"><span className={H2}>{t("ownWhat")}</span><input autoFocus value={text} maxLength={MAX_TODO_TEXT} onChange={(e) => setText(e.target.value)} className={`${FIELD} mt-1.5 w-full`} /></label>
      {projects.length > 1 && <label className="mt-3 block"><span className={H2}>{t("ownWhere")}</span><select value={slug} onChange={(e) => setSlug(e.target.value)} className={`${FIELD} mt-1.5 w-full`}>{projects.map((p) => <option key={p.slug} value={p.slug}>{p.title}</option>)}</select></label>}
      <p className={`m-0 mt-2 text-[14px] ${QUIET}`}>{t("ownNote")}</p>
      {bad && <p role="alert" className="m-0 mt-2 text-[14px] font-semibold text-[#8E2410]">{bad}</p>}
      <div className="mt-3 flex flex-wrap gap-2"><button type="submit" disabled={busy || !text.trim()} className={SOLID}>{t("ownAdd")}</button><button type="button" onClick={close} className={OUTLINE}>{t("cancel")}</button></div>
    </form>
  );
}
