"use client";

// Coachens erbjudanden och "Coachen har gjort" (#435 del 3), inside the coach
// box. Which offers show is decided by rules (lib/coachOffers.ts) and by the
// person's coach level; nothing happens until someone presses one. What the
// coach did shows below, with a link to the document and Ångra. "Inte nu"
// is remembered on this device only.

import { useEffect, useState, useTransition } from "react";
import { Link } from "@/i18n/navigation";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import type { CoachDeedKind, CoachLevel } from "@prisma/client";
import { Check } from "lucide-react";
import { offerId, pickOffers, type Offer } from "@/lib/coachOffers";
import type { PlannedDecision } from "@/lib/decisionDates";
import { coachProposeSchedule, pressCoachOffer, undoCoachDeed } from "./coach-offer-actions";

const SUB = "#6B726E";
const LINE = "#E4E4DF";
const ACCENT = "#E8531F";
const GREEN = "#2F6B35";

export type CoachDeedView = { id: string; kind: CoachDeedKind; subject: string; by: string | null; canUndo: boolean; href: string | null };
export type OffersData = { canWrite: boolean; done: string[]; deeds: CoachDeedView[] };

export default function CoachOffers({ slug, level, solo, data, currentStep, nextDecision, plan }: {
  slug: string;
  level: CoachLevel;
  solo: boolean;
  data: OffersData;
  currentStep: { key: string; label: string } | null;
  nextDecision: string | null;
  /** Decisions still to take, for the schedule offer. */
  plan: { items: PlannedDecision[]; undated: number; hasDates: boolean };
}) {
  const t = useTranslations("CoachOffers");
  const locale = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [request, setRequest] = useState("");
  const storeKey = `gt:coach-skip:${slug}`;
  const [skipped, setSkipped] = useState<string[]>([]);
  useEffect(() => {
    try { setSkipped(JSON.parse(localStorage.getItem(storeKey) ?? "[]")); } catch { /* ignore */ }
  }, [storeKey]);
  const skip = (id: string) => {
    const next = [...skipped, id];
    setSkipped(next);
    try { localStorage.setItem(storeKey, JSON.stringify(next.slice(-40))); } catch { /* ignore */ }
  };

  const offers = pickOffers({
    level,
    canWrite: data.canWrite,
    solo,
    currentStep,
    nextDecision,
    undatedDecisions: plan.undated,
    hasDates: plan.hasDates,
    skip: new Set([...data.done, ...skipped]),
  });

  const run = (o: Offer) => {
    const id = offerId(o);
    setBusy(id);
    setError(null);
    startTransition(async () => {
      const res = o.kind === "SCHEDULE"
        ? await coachProposeSchedule(slug, plan.items)
        : await pressCoachOffer(slug, { kind: o.kind, subject: o.subject, stepKey: o.stepKey, request: o.needsInput ? request : undefined, locale });
      setBusy(null);
      if (!res.ok) { setError(t.has(`error_${res.error}`) ? t(`error_${res.error}` as never) : t("error_failed")); return; }
      setAsking(null);
      setRequest("");
      router.refresh();
    });
  };
  const undo = (id: string) => startTransition(async () => {
    const res = await undoCoachDeed(id);
    if (!res.ok) { setError(t.has(`undo_${res.error}`) ? t(`undo_${res.error}` as never) : t("error_failed")); return; }
    setError(null);
    router.refresh();
  });

  const text = (o: Offer) => {
    const vars = { subject: o.subject, count: o.count ?? 0, solo: String(solo) };
    return t(`offer_${o.kind}`, vars);
  };

  return (
    <>
      {offers.length > 0 && (
        <ul className="m-0 mt-2 flex list-none flex-col gap-2 p-0">
          {offers.map((o) => {
            const id = offerId(o);
            const working = busy === id;
            return (
              <li key={id} className="rounded-xl p-2.5 text-[13px]" style={{ background: o.human ? "#FFF6DC" : "#F6F5F1" }}>
                <p className="m-0">{text(o)}</p>
                {asking === id && (
                  <textarea
                    autoFocus
                    value={request}
                    onChange={(e) => setRequest(e.target.value)}
                    maxLength={600}
                    rows={2}
                    placeholder={t("emailAsk")}
                    aria-label={t("emailAsk")}
                    className="mt-2 w-full resize-none rounded-lg border bg-white p-2 text-[13px] outline-none"
                    style={{ borderColor: LINE }}
                  />
                )}
                <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[12px] font-bold">
                  {working ? (
                    <span style={{ color: SUB }}>{o.kind === "SCHEDULE" ? t("planning") : t("writing")}</span>
                  ) : o.needsInput && asking !== id ? (
                    <button disabled={pending} onClick={() => setAsking(id)} style={{ color: ACCENT }}>{t(`action_${o.kind}`)}</button>
                  ) : (
                    <button disabled={pending || (o.needsInput && !request.trim())} onClick={() => run(o)} style={{ color: ACCENT, opacity: o.needsInput && !request.trim() ? 0.5 : 1 }}>
                      {o.needsInput ? t("emailGo") : t(`action_${o.kind}`)}
                    </button>
                  )}
                  {!working && <button disabled={pending} onClick={() => { if (asking === id) setAsking(null); skip(id); }} style={{ color: SUB }}>{t("notNow")}</button>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {error && <p role="alert" className="m-0 mt-2 text-[12px]" style={{ color: ACCENT }}>{error}</p>}
      {data.deeds.length > 0 && (
        <>
          <p className="m-0 mb-1 mt-3 text-[11px] font-bold uppercase tracking-wider" style={{ color: SUB }}>{t("didTitle")}</p>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {data.deeds.map((d) => (
              <li key={d.id} className="flex items-start gap-2 text-[12px]">
                <Check size={14} className="mt-0.5 shrink-0" color={GREEN} />
                <span className="min-w-0 flex-1">
                  {t(`did_${d.kind}`, { subject: d.subject, count: Number(d.subject) || 0 })}
                  {d.by ? <span style={{ color: SUB }}> {t("askedBy", { name: d.by.split(" ")[0] })}</span> : null}
                  {d.href && <> <Link href={d.href} className="font-semibold" style={{ color: ACCENT }}>{t("open")}</Link></>}
                </span>
                {d.canUndo && <button disabled={pending} onClick={() => undo(d.id)} className="shrink-0 font-semibold" style={{ color: SUB }}>{t("undo")}</button>}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
