"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronRight, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { DISPLAY, LEAD, TITLE } from "@/components/resan/styles";
import { pageAsideMounted } from "@/components/workspace/columns";
import { useWideAsideSlot } from "@/components/workspace/WorkspaceAside";
import type { MoneyPageData, MoneyRow } from "@/lib/moneyRules";
import AddRow from "./AddRow";
import { COLOR } from "./look";
import { RowBody } from "./Row";
import { kr, signed } from "./look";

type Filter = "all" | "questions" | MoneyRow["kind"];

// Översikt in one place (#1073): what came in and what it went to on one
// surface, and the row one opened with its questions in the right column.
// The same data and the same rules as the page before it (MoneyPage).
export default function MoneyRoom({ data, lang, promised }: { data: MoneyPageData; lang: string; promised: number }) {
  const t = useTranslations("Money");
  const to = useTranslations("OnePlace.money");
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<string | null>(null);
  const slot = useWideAsideSlot();
  const { rows, totals } = data;
  const row = rows.find((r) => r.id === open);
  const beside = !!row && !!slot;
  useEffect(() => (beside ? pageAsideMounted() : undefined), [beside]);
  const panel = useRef<HTMLElement>(null);
  useEffect(() => { if (open && beside) panel.current?.focus(); }, [open, beside]);

  const day = (d: string) => new Date(d).toLocaleDateString(lang === "en" ? "en-GB" : "sv-SE", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const out = rows.filter((r) => !r.waiting), waiting = rows.filter((r) => r.waiting);
  const asked = out.flatMap((r) => r.questions.filter((q) => !q.answer).map((q) => ({ q, r })));
  const parts = [...totals.parts.map((p) => ({ key: p.kind as string, kr: p.kr })), { key: "left", kr: totals.left }];
  const drawn = totals.came > 0 && parts.every((p) => p.kr >= 0) ? parts.filter((p) => p.kr > 0) : [];
  const label = (k: string) => (k === "left" ? t("left") : t(`kind.${k as MoneyRow["kind"]}`));
  const filters = (["all", "IN", ...totals.parts.map((p) => p.kind), "questions"] as Filter[]).filter((k) => k === "all" || (k === "questions" ? out.some((r) => r.questions.length) : out.some((r) => r.kind === k)));
  const shown = out.filter((r) => (filter === "all" ? true : filter === "questions" ? r.questions.length > 0 : r.kind === filter));
  const title = (r: MoneyRow) => (r.fixesId ? t("fixOf", { title: r.title }) : r.title);

  // The address says which row is open: notifications and shared links lead to it.
  const show = (id: string | null) => {
    setOpen(id);
    window.history.replaceState(null, "", window.location.pathname + window.location.search + (id ? `#${id}` : ""));
  };
  const see = (id: string) => {
    setFilter("all");
    show(id);
    setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: "center" }), 60);
  };
  const close = () => { document.getElementById(open ?? "")?.querySelector("button")?.focus(); show(null); };
  useEffect(() => {
    const go = () => { const id = decodeURIComponent(window.location.hash.slice(1)); if (id && document.getElementById(id)) see(id); };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const list = (items: MoneyRow[]) => (
    <ul className="m-0 mt-3 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">
      {items.map((r) => {
        const unanswered = r.questions.some((q) => !q.answer);
        return (
          <li key={r.id} id={r.id} className="scroll-mt-28">
            <button type="button" aria-expanded={open === r.id} onClick={() => show(open === r.id ? null : r.id)} className={`flex w-full items-center gap-3 rounded-lg px-1 py-4 text-left sm:gap-4 sm:px-2 ${open === r.id ? "bg-[var(--t)]" : "hover:bg-dark-slate/[.03]"}`}>
              <span className="min-w-0 flex-1">
                <span className={`${DISPLAY} block text-[20px] leading-tight [overflow-wrap:anywhere]`}>{title(r)}</span>
                <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] text-dark-slate/85">
                  {[day(r.day), t(`kind.${r.kind}`), r.fixedById && t("isFixed"), r.questions.length > 0 && !unanswered && t("questionsAnswered", { count: r.questions.length })].filter(Boolean).join(" · ")}
                  {unanswered && <span className="rounded-full bg-[#FBE0C2] px-2.5 py-0.5 text-[14px] font-semibold text-[#6B3A00]">{t("questionWaits")}</span>}
                </span>
              </span>
              <b className="shrink-0 whitespace-nowrap text-[17px] tabular-nums">{signed(r.amount)}</b>
              <ChevronRight aria-hidden className={`hidden h-6 w-6 shrink-0 text-[var(--c)] sm:block ${open === r.id && !beside ? "rotate-90" : ""}`} />
            </button>
            {open === r.id && !beside && <div className="px-1 pb-6 sm:px-2"><RowBody row={r} data={data} lang={lang} see={see} /></div>}
          </li>
        );
      })}
    </ul>
  );

  return (
    <div data-money className="px-1 pt-3 sm:px-2 sm:pt-5">
      <h1 className={`${TITLE} m-0`}>{t("project.title")}</h1>
      <p className={`${LEAD} m-0`}>{t("project.intro")}</p>

      {out.length === 0 ? <p className="m-0 mt-6 border-t border-dark-slate/15 pt-6 text-[17px]">{t("project.empty")}</p> : (
        <section className="mt-7">
          <h2 className={`${DISPLAY} m-0 text-[22px]`}>{t("came", { sum: kr(totals.came) })}</h2>
          {drawn.length > 0 && <div aria-hidden className="mt-3 flex h-9 gap-0.5 overflow-hidden rounded-lg">{drawn.map((p) => <span key={p.key} style={{ flex: `${p.kr} 1 0`, background: COLOR[p.key] }} className="min-w-[3px]" />)}</div>}
          <dl className="m-0 mt-4 grid gap-3 sm:grid-cols-3">{parts.map((p) => <div key={p.key} className="flex items-start gap-2.5"><span aria-hidden style={{ background: COLOR[p.key] }} className="mt-1.5 h-3.5 w-3.5 shrink-0 rounded" /><div><dt className="text-[16px] text-dark-slate/85">{label(p.key)}</dt><dd className="m-0 text-[21px] font-bold">{kr(p.kr)}</dd></div></div>)}</dl>
          {promised > 0 && <p className="m-0 mt-4 max-w-[62ch] text-[16px] text-dark-slate/90">{to("promisedIn", { sum: kr(promised) })}</p>}
        </section>
      )}

      {data.mayWrite && <AddRow data={data} plain />}

      {waiting.length > 0 && (
        <section className="mt-9">
          <h2 className={`${DISPLAY} m-0 text-[24px]`}>{t("waitingHeading")}</h2>
          <p className="m-0 mt-1 max-w-[62ch] text-[16px] text-dark-slate/85">{t("waitingIntro")}</p>
          {list(waiting)}
        </section>
      )}

      {asked.length > 0 && (
        <section className="mt-9 border-l-[5px] border-[var(--c)] pl-5">
          <h2 className="m-0 text-[17px] font-bold text-[var(--c)]">{t("project.asked", { count: asked.length })}</h2>
          <ul className="m-0 mt-1 list-none p-0">{asked.map(({ q, r }) => <li key={q.id} className="py-1.5"><button type="button" onClick={() => see(r.id)} className="min-h-11 text-left text-[17px] underline underline-offset-4 [overflow-wrap:anywhere]">{q.text}</button><span className="block text-[15px] text-dark-slate/85">{title(r)}</span></li>)}</ul>
        </section>
      )}

      {out.length > 0 && (
        <section className="mt-9">
          <h2 className={`${DISPLAY} m-0 text-[24px]`}>{t("allHeading")}</h2>
          {filters.length > 2 && <div role="group" aria-label={t("show")} className="mt-3 flex flex-wrap gap-2">{filters.map((k) => <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} className={`min-h-11 rounded-full px-4 text-[15px] font-semibold ${filter === k ? "bg-dark-slate text-white" : "ring-1 ring-dark-slate/20 hover:bg-[var(--t)]"}`}>{k === "all" ? t("filterAll") : k === "questions" ? t("filterQuestions") : t(`kind.${k}`)}</button>)}</div>}
          {shown.length ? list(shown) : <p className="m-0 mt-5 text-[17px]">{t("filterEmpty")}</p>}
        </section>
      )}

      <div className="mt-10 grid gap-x-10 gap-y-6 border-t border-dark-slate/15 pt-6 md:grid-cols-2">
        <section><h2 className={`${DISPLAY} m-0 text-[21px]`}>{t("safeHeading")}</h2><ul className="m-0 mt-2 list-disc space-y-2 pl-5 text-[16px] leading-relaxed">{(["safe1", "safe2", "safe3"] as const).map((k) => <li key={k}>{t(k)}</li>)}</ul></section>
        <section><h2 className={`${DISPLAY} m-0 text-[21px]`}>{t("hiddenHeading")}</h2><p className="m-0 mt-2 text-[16px] leading-relaxed">{t("project.hidden")}</p></section>
      </div>

      {row && slot && createPortal(
        <section ref={panel} data-money tabIndex={-1} aria-label={title(row)} onKeyDown={(e) => { if (e.key === "Escape") close(); }} className="outline-none">
          <div className="flex items-start gap-3"><h2 className={`${DISPLAY} m-0 min-w-0 flex-1 text-[26px] leading-tight [overflow-wrap:anywhere]`}>{title(row)}</h2><button type="button" onClick={close} aria-label={t("closeRow")} className="-mr-2 -mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-full text-dark-slate/75 hover:bg-[var(--t)]"><X aria-hidden className="h-5 w-5" /></button></div>
          <p className="m-0 mt-2 text-[21px] font-bold tabular-nums">{signed(row.amount)}</p>
          <p className="m-0 mb-4 text-[15px] text-dark-slate/85">{day(row.day)} · {t(`kind.${row.kind}`)}</p>
          <RowBody key={row.id} row={row} data={data} lang={lang} see={see} />
        </section>, slot)}
    </div>
  );
}
