"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronRight, Plus, Search } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { DISPLAY, LEAD, LIGHT, MAIN, TITLE } from "@/components/resan/styles";
import { pageAsideMounted } from "@/components/workspace/columns";
import { useWideAsideSlot } from "@/components/workspace/WorkspaceAside";
import DecisionDialog from "@/app/[locale]/projects/[slug]/(workspace)/tidslinje/DecisionDialog";
import { NewDecision, type AwaitingCard } from "@/app/[locale]/projects/[slug]/(workspace)/tidslinje/TimelineView";

export type DecisionItem = { key: string; title: string; where: string; date: string; week: string; text: string | null; by: string | null; waits: boolean; /** May be opened by this person: why, and what people answered. */ opens: boolean };

const SEARCH_FROM = 8;

export default function DecisionsRoom({ slug, items, inside, member, polls, steps, awaiting, start }: {
  slug: string; items: DecisionItem[]; inside: boolean; member: boolean; polls: { id: string; title: string }[]; steps: string[]; awaiting: AwaitingCard[]; start: string | null;
}) {
  const t = useTranslations("OnePlace.decisions");
  const tl = useTranslations("ProjectTimeline");
  const [open, setOpen] = useState<string | null>(start);
  const [creating, setCreating] = useState(false);
  const [notLinked, setNotLinked] = useState<{ id: string; title: string }[]>([]);
  const [q, setQ] = useState("");
  const slot = useWideAsideSlot();
  const beside = !!open && !!slot;
  useEffect(() => (beside ? pageAsideMounted() : undefined), [beside]);
  // The address says which decision is open, so it can be shared and reloaded.
  const show = (key: string | null) => {
    setOpen(key);
    const [kind, id] = key?.split(":") ?? [];
    window.history.replaceState(null, "", window.location.pathname + (key ? `?${kind}=${id}` : ""));
  };
  const needle = q.trim().toLowerCase();
  const shown = needle ? items.filter((i) => `${i.title} ${i.text ?? ""} ${i.where} ${i.by ?? ""}`.toLowerCase().includes(needle)) : items;
  const [kind, id] = open?.split(":") ?? [];
  return (
    <div className="px-1 pt-3 sm:px-2 sm:pt-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1 basis-[280px]"><h1 className={`${TITLE} m-0`}>{t("title")}</h1><p className={`${LEAD} m-0`}>{t(inside ? "lead" : "leadOutside")}</p></div>
        {member && <button type="button" data-new-decision onClick={() => { show(null); setCreating(true); }} className={MAIN}><Plus aria-hidden className="h-5 w-5" />{t("new")}</button>}
      </div>
      {polls.length > 0 && (
        <section aria-label={t("voting")} className="mt-6 border-l-[5px] border-[var(--c)] pl-5">
          <h2 className="m-0 text-[16px] font-bold text-[var(--c)]">{t("voting")}</h2>
          <ul className="m-0 list-none p-0">
            {polls.map((p) => <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2"><span className={`${DISPLAY} min-w-0 flex-1 basis-[220px] text-[21px] leading-tight`}>{p.title}</span><Link href={`/projects/${slug}/polls/${p.id}`} className={LIGHT}>{t(member ? "toVote" : "toSee")}</Link></li>)}
          </ul>
        </section>
      )}
      {notLinked.length > 0 && (
        <div role="status" className="mt-6 text-[16px]"><p className="m-0 font-semibold">{tl("notLinkedTitle")}</p><ul className="m-0 mt-1 pl-5">{notLinked.map((c) => <li key={c.id}><Link href={`/projects/${slug}/tasks?card=${c.id}`} className="text-[var(--c)] underline underline-offset-4">{c.title || tl("notLinkedCard")}</Link></li>)}</ul></div>
      )}
      {items.length >= SEARCH_FROM && (
        <div className="mt-6">
          <label className="flex min-h-12 max-w-[420px] items-center gap-2 rounded-full px-4 ring-1 ring-dark-slate/30 focus-within:ring-2 focus-within:ring-[var(--c)]"><Search aria-hidden className="h-5 w-5 shrink-0" /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label={t("search")} placeholder={t("search")} className="min-w-0 flex-1 bg-transparent text-[16px] outline-none" /></label>
          <p aria-live="polite" className="m-0 mt-2 min-h-6 text-[15px] text-dark-slate/85">{needle ? t("found", { count: shown.length }) : ""}</p>
        </div>
      )}
      {items.length === 0 ? (
        <div className="mt-6 border-t border-dark-slate/15 pt-6"><p className="m-0 text-[17px]">{t("empty")}</p>{member && <p className="m-0 mt-1 text-[17px] text-dark-slate/85">{t("emptyTeam")}</p>}</div>
      ) : (
        <>
        <h2 className={`${DISPLAY} m-0 mt-7 text-[23px] leading-tight`}>{t("made")}</h2>
        <ul className="m-0 mt-3 list-none divide-y divide-dark-slate/15 border-y border-dark-slate/15 p-0">
          {shown.map((i) => {
            const body = (
              <>
                <span className="min-w-0 flex-1">
                  <span className={`${DISPLAY} block text-[21px] leading-tight`}>{i.title}</span>
                  {i.text && <span className="mt-1 line-clamp-2 text-[17px] leading-snug text-dark-slate/90">{i.text}</span>}
                  <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] text-dark-slate/85">
                    {[i.date, i.where, i.by && t("by", { name: i.by })].filter(Boolean).join(" · ")}
                    {i.waits && <span className="rounded-full bg-[#FBE0C2] px-2.5 py-0.5 text-[14px] font-semibold text-[#6B3A00]">{t("waits")}</span>}
                  </span>
                  {!i.opens && <span className="mt-1 block text-[15px] font-semibold text-[var(--c)] underline underline-offset-4">{t("week")}</span>}
                </span>
                <ChevronRight aria-hidden className="h-6 w-6 shrink-0 text-[var(--c)]" />
              </>
            );
            const row = `flex w-full items-center gap-4 rounded-lg px-1 py-4 text-left sm:px-2 ${open === i.key ? "bg-[var(--t)]" : "hover:bg-dark-slate/[.03]"}`;
            return (
              <li key={i.key}>
                {i.opens
                  ? <button type="button" data-decision-target={i.key} aria-expanded={open === i.key} onClick={() => show(open === i.key ? null : i.key)} className={row}>{body}</button>
                  : <Link href={i.week} className={row}>{body}</Link>}
              </li>
            );
          })}
        </ul>
        </>
      )}
      {open && id && <DecisionDialog name={kind === "grind" ? items.find((i) => i.key === open)?.title : undefined} key={`${open}-${!!slot}`} slug={slug} target={kind === "grind" ? { gateDecisionId: id } : { decisionId: id }} onClose={() => show(null)} slot={slot} />}
      {creating && <NewDecision slug={slug} steps={steps} awaitingCards={awaiting} answerCard={null} onClose={() => setCreating(false)} onCreated={(made, left) => { setCreating(false); setNotLinked(left); show(`beslut:${made}`); }} />}
    </div>
  );
}
