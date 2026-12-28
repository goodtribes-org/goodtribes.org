"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import type { MoneyPageData, MoneyRow } from "@/lib/moneyRules";
import AddRow from "./AddRow";
import Row from "./Row";
import { CARD, H2, QUIET, kr } from "./look";

// The foundation's money and a project's (Niklas 2026-12-25): the same page,
// with only what someone has written down. Colours belong to the use, never the order.
const COLOR: Record<string, string> = { PROJECTS: "#2A8F4B", RUNNING: "#1F5F9E", ACTIVITIES: "#2A8F4B", WORK: "#1F5F9E", left: "#A9B5AE" };
type Filter = "all" | "questions" | MoneyRow["kind"];

export default function MoneyPage({ data, lang }: { data: MoneyPageData; lang: string }) {
  const t = useTranslations("Money");
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<string>();
  const { rows, totals, projectId } = data;
  const whose = projectId ? "project" : "foundation";
  const out = rows.filter((r) => !r.waiting), waiting = rows.filter((r) => r.waiting);
  const asked = out.flatMap((r) => r.questions.filter((q) => !q.answer).map((q) => ({ q, r })));
  const parts = [...totals.parts.map((p) => ({ key: p.kind as string, kr: p.kr })), { key: "left", kr: totals.left }];
  const drawn = totals.came > 0 && parts.every((p) => p.kr >= 0) ? parts.filter((p) => p.kr > 0) : [];
  const label = (k: string) => (k === "left" ? t("left") : t(`kind.${k as MoneyRow["kind"]}`));
  const filters: Filter[] = ["all", "IN", ...totals.parts.map((p) => p.kind), "questions"];
  const shown = out.filter((r) => (filter === "all" ? true : filter === "questions" ? r.questions.length > 0 : r.kind === filter));

  const see = (id: string) => {
    setFilter("all");
    setOpen(id);
    setTimeout(() => { const row = document.getElementById(id); row?.scrollIntoView({ block: "center" }); row?.querySelector("button")?.focus({ preventScroll: true }); }, 60);
  };
  useEffect(() => {
    const go = () => { const id = decodeURIComponent(window.location.hash.slice(1)); if (id && document.getElementById(id)) see(id); };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, []);
  const list = (items: MoneyRow[]) => <ul className="m-0 mt-3 list-none divide-y divide-[#E3EAE6] p-0">{items.map((r) => <Row key={r.id} row={r} data={data} lang={lang} open={open === r.id} toggle={() => setOpen(open === r.id ? undefined : r.id)} see={see} />)}</ul>;

  return (
    <div className="mx-auto w-full max-w-[964px] space-y-5 px-4 pb-14 pt-5 text-[#1B2F2A] sm:px-8">
      <section className={CARD}>
        <h1 className={`${newHomeDisplayFont.className} m-0 text-balance text-[34px] font-bold leading-[1.1] sm:text-[48px]`}>{t(`${whose}.title`)}</h1>
        <p className="m-0 mt-3 max-w-[60ch] text-[17px] leading-relaxed">{t(`${whose}.intro`)}</p>
        {out.length === 0 ? (
          <p className="m-0 mt-7 rounded-2xl bg-[#EAF5EF] px-5 py-4 text-[17px]">{t(`${whose}.empty`)}</p>
        ) : (
          <>
            <h2 className="m-0 mt-8 text-[19px] font-bold">{t("came", { sum: kr(totals.came) })}</h2>
            {drawn.length > 0 && <div aria-hidden className="mt-3 flex h-10 gap-0.5 overflow-hidden rounded-lg">{drawn.map((p) => <span key={p.key} title={`${label(p.key)}: ${kr(p.kr)}`} style={{ flex: `${p.kr} 1 0`, background: COLOR[p.key] }} className="min-w-[3px] hover:opacity-80" />)}</div>}
            <dl className="m-0 mt-4 grid gap-3 sm:grid-cols-3">{parts.map((p) => <div key={p.key} className="flex items-start gap-2.5"><span aria-hidden style={{ background: COLOR[p.key] }} className="mt-1.5 h-3.5 w-3.5 shrink-0 rounded" /><div><dt className={`text-[15px] ${QUIET}`}>{label(p.key)}</dt><dd className="m-0 text-[20px] font-bold">{kr(p.kr)}</dd></div></div>)}</dl>
          </>
        )}
      </section>

      {data.mayWrite && <AddRow data={data} />}

      {waiting.length > 0 && (
        <section className={CARD}>
          <h2 className={H2}>{t("waitingHeading")}</h2>
          <p className={`m-0 mt-2 text-[16px] ${QUIET}`}>{t("waitingIntro")}</p>
          {list(waiting)}
        </section>
      )}

      {asked.length > 0 && (
        <section className="rounded-[28px] border-2 border-[#B84300] bg-white p-6 sm:px-8">
          <h2 className="m-0 text-[19px] font-bold">{t(`${whose}.asked`, { count: asked.length })}</h2>
          <ul className="m-0 mt-1 list-none p-0">{asked.map(({ q, r }) => <li key={q.id}><button type="button" onClick={() => see(r.id)} className="min-h-11 text-left text-[16px] underline underline-offset-4 [overflow-wrap:anywhere]">{q.text}</button><span className={`block text-[15px] ${QUIET}`}>{r.title}</span></li>)}</ul>
        </section>
      )}

      {out.length > 0 && (
        <section className={CARD}>
          <h2 className={H2}>{t("allHeading")}</h2>
          <div role="group" aria-label={t("show")} className="mt-4 flex flex-wrap gap-2">{filters.map((k) => <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} className={`min-h-11 rounded-full px-4 text-[15px] font-semibold ${filter === k ? "bg-[#1B2F2A] text-white" : "bg-[#EEF1EF] hover:bg-[#E0E6E2]"}`}>{k === "all" ? t("filterAll") : k === "questions" ? t("filterQuestions") : t(`kind.${k}`)}</button>)}</div>
          {shown.length ? list(shown) : <p className={`m-0 mt-5 text-[16px] ${QUIET}`}>{t("filterEmpty")}</p>}
        </section>
      )}

      <div className="grid gap-5 md:grid-cols-2">
        <section className={CARD}>
          <h2 className={H2}>{t("safeHeading")}</h2>
          <ul className="m-0 mt-4 list-none space-y-3 p-0 text-[16px]">{(["safe1", "safe2", "safe3"] as const).map((k) => <li key={k} className="flex gap-3"><Check aria-hidden size={20} className="mt-0.5 shrink-0 text-[#2A8F4B]" strokeWidth={3} />{t(k)}</li>)}</ul>
        </section>
        <section className={CARD}>
          <h2 className={H2}>{t("hiddenHeading")}</h2>
          <p className="m-0 mt-4 text-[16px] leading-relaxed">{t(`${whose}.hidden`)}</p>
        </section>
      </div>
    </div>
  );
}
