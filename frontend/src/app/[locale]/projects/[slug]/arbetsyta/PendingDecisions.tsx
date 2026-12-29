"use client";

// Väntande beslut with Tidsplanen (#435 del 2). Every decision still to take,
// now and later. With a schedule they get dates: anyone in the team can
// propose them (by rules, "Föreslå en tidsplan", or by hand), and they hold
// once a lead approves. Approved dates sort the list and mark what's due
// within three days. A date never takes or changes a decision.

import { useState, useTransition } from "react";
import { Link } from "@/i18n/navigation";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ArrowRight } from "lucide-react";
import { DISPLAY } from "@/components/resan/styles";
import { useOnePlace } from "@/components/workspace/WorkspaceMode";
import { daysUntil, SOON_DAYS, sortByDate } from "@/lib/decisionDates";
import { approveDecisionSchedule, discardProposedDates, proposeDecisionSchedule, setDecisionDate } from "./plan-actions";

const SUB = "#6B726E";
const LINE = "#E4E4DF";
// In one place (#1073) the project's own colour (onePlaceCss).
const ACCENT = "var(--tl-now,#E8531F)";
const GREEN = "var(--tl-done,#2F6B35)";
const DRAFT_BG = "#FFF6DC";

export type PendingItem = { id: string; key?: string; title: string; now: boolean; note: string; href?: string };
export type DecisionDates = Record<string, { day: string; approved: boolean }>;

export default function PendingDecisions({ slug, base, items, dates, today, canAct, isLead, solo }: {
  slug: string;
  base: string;
  items: PendingItem[];
  dates: DecisionDates;
  today: string;
  canAct: boolean;
  isLead: boolean;
  solo: boolean;
}) {
  const t = useTranslations("WorkspacePath");
  const onePlace = useOnePlace();
  const locale = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [editDates, setEditDates] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [y, m, d] = today.split("-").map(Number);
  const todayDate = new Date(y, m - 1, d);
  // Only dates for decisions still on the list count; one for a decision already taken is left alone.
  const keyed = items.filter((i) => i.key);
  const shown = Object.fromEntries(keyed.flatMap((i) => (dates[i.key!] ? [[i.key!, dates[i.key!]]] : [])));
  const drafts = Object.values(shown).filter((v) => !v.approved).length;
  const dated = Object.keys(shown).length;
  const undated = keyed.length - dated;
  const sorted = sortByDate(items.map((i) => ({ ...i, key: i.key ?? `~${i.id}` })), Object.fromEntries(Object.entries(shown).map(([k, v]) => [k, v.day])));

  const act = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) { setError(res.error ?? "error"); return; }
      setError(null);
      router.refresh();
    });

  const dayLabel = (day: string) => {
    const [yy, mm, dd] = day.split("-").map(Number);
    const date = new Date(yy, mm - 1, dd);
    const fmt = locale === "sv" ? "sv-SE" : "en-GB";
    return { day: date.toLocaleDateString(fmt, { day: "numeric" }), month: date.toLocaleDateString(fmt, { month: "short" }).replace(".", "") };
  };
  const relative = (day: string) => {
    const n = daysUntil(day, todayDate);
    return n < 0 ? t("daysAgo", { count: -n }) : n === 0 ? t("today") : n === 1 ? t("tomorrow") : t("inDays", { count: n });
  };

  return (
    <section data-pending={onePlace ? "" : undefined} className={onePlace ? "" : "rounded-xl border bg-white p-3"} style={{ borderColor: LINE }}>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h3 className={onePlace ? `${DISPLAY} text-[21px] leading-tight` : "m-0 text-[14px] font-bold"}>{t("pendingTitle")} <span className="font-semibold" style={{ color: SUB }}>{items.length}</span></h3>
        <Link href={`${base}/tidslinje`} className="inline-flex items-center gap-0.5 text-[12px] font-semibold" style={{ color: GREEN }}>{t("timeline")} <ArrowRight size={12} /></Link>
      </div>
      {drafts > 0 && (
        <div className="mb-2 rounded-lg p-2 text-[12px]" style={{ background: DRAFT_BG }}>
          <b>{t("planDraftTitle")}</b> {isLead ? t("planDraftLead", { solo: String(solo) }) : t("planDraftMember")}
          {canAct && (
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 font-bold">
              {isLead && <button disabled={pending} onClick={() => act(() => approveDecisionSchedule(slug))} style={{ color: ACCENT }}>{t("planApprove")}</button>}
              <button onClick={() => setEditDates(!editDates)} style={{ color: SUB }}>{editDates ? t("planEditDone") : t("planEdit")}</button>
              <button disabled={pending} onClick={() => { setEditDates(false); act(() => discardProposedDates(slug)); }} style={{ color: SUB }}>{t("planDiscard")}</button>
            </div>
          )}
        </div>
      )}
      {items.length === 0 ? (
        <p className="m-0 text-[13px]" style={{ color: SUB }}>{t("noPending")}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {sorted.map((d) => {
            const date = shown[d.key];
            const soon = !!date?.approved && daysUntil(date.day, todayDate) <= SOON_DAYS;
            const label = date ? dayLabel(date.day) : null;
            return (
              <li key={d.id} className="flex items-start gap-2.5 border-t py-2 text-[13px] first:border-t-0" style={{ borderColor: "#F1EFE9" }}>
                {(!onePlace || date) && <span
                  className="flex w-[42px] shrink-0 flex-col items-center rounded-md py-0.5 text-center leading-tight"
                  title={date && !date.approved ? t("planDraftTitle") : undefined}
                  style={{ background: !date ? "#F6F5F1" : !date.approved ? DRAFT_BG : soon ? "#FDEEE7" : "#F1EFE9", color: soon ? ACCENT : SUB }}
                >
                  {label ? <><b className="text-[13px]">{label.day}</b><span className="text-[10px]">{label.month}</span></> : <span className="py-1 text-[10px]">–</span>}
                </span>}
                <div className="min-w-0 flex-1">
                  {d.href ? <Link href={d.href} className="leading-snug hover:underline">{d.title}</Link> : <p className="m-0 leading-snug">{d.title}</p>}
                  <p className="m-0 text-[11px]" style={{ color: SUB }}>{d.note}{date ? ` · ${relative(date.day)}` : ""}</p>
                  {editDates && canAct && !d.key.startsWith("~") && (
                    <span className="mt-1 flex items-center gap-2">
                      <input
                        type="date"
                        defaultValue={date?.day ?? ""}
                        aria-label={t("planDateFor", { title: d.title })}
                        onChange={(e) => { const v = e.target.value; if (v) act(() => setDecisionDate(slug, d.key, v)); }}
                        className="rounded-md border px-1.5 py-0.5 text-[12px]"
                        style={{ borderColor: LINE }}
                      />
                      {date && <button disabled={pending} onClick={() => act(() => setDecisionDate(slug, d.key, null))} className="text-[11px] font-semibold" style={{ color: SUB }}>{t("planRemoveDate")}</button>}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {canAct && keyed.length > 0 && drafts === 0 && (
        <div className="mt-2 border-t pt-2 text-[12px]" style={{ borderColor: LINE }}>
          {undated > 0 && <p className="m-0" style={{ color: SUB }}>{dated === 0 ? t("planNone") : t("planSome", { count: undated })}</p>}
          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 font-bold">
            {undated > 0 && (
              <button disabled={pending} onClick={() => act(() => proposeDecisionSchedule(slug, keyed.map((i) => ({ key: i.key!, now: i.now }))))} style={{ color: ACCENT }}>{t("planPropose")}</button>
            )}
            <button onClick={() => setEditDates(!editDates)} style={{ color: SUB }}>{editDates ? t("planEditDone") : dated === 0 ? t("planSetOwn") : t("planEdit")}</button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="m-0 mt-2 text-[12px]" style={{ color: ACCENT }}>{t("error", { error })}</p>}
    </section>
  );
}
