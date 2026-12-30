"use client";

import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import * as act from "@/app/[locale]/projects/[slug]/(workspace)/funding-applications/actions";
import { LIGHT, MAIN } from "@/components/resan/styles";
import { HINT, INPUT, LABEL, LINKED, SUMMARY } from "./parts";

export type Entity = { id: string; name: string; kind: string; exists: boolean; suggested: boolean };
export type ApplicationData = {
  id: string; status: string; call: boolean; requirements: string[]; requirementsDone: string[]; applyUrl: string | null;
  entityId: string | null; entityName: string | null; amount: number | null; cofunding: string | null; cofundingNote: string | null;
  reviewBy: string | null; draft: string | null; outcomeNote: string | null; findings: string[]; decision: { ok: boolean; changes: boolean; motivation: string | null } | null;
};

const useRun = () => {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const t = useTranslations("OnePlace.money");
  const run = (fn: () => Promise<unknown>, failed = t("failed")) => start(async () => {
    setError(null);
    try {
      const r = (await fn()) as { error?: string } | void;
      if (r?.error) setError(r.error);
    } catch { setError(failed); }
    router.refresh();
  });
  return { run, pending, error: error && <p role="alert" className="m-0 mt-3 text-[16px] font-semibold text-[#A33B00]">{error}</p> };
};

/** The application one opened (#1073): where it stands, the one next step, and what the team writes in it. */
export default function Application({ app: a, entities, slug, lead, draftHelp }: { app: ApplicationData; entities: Entity[]; slug: string; lead: boolean; draftHelp: boolean }) {
  const t = useTranslations("OnePlace.money");
  const locale = useLocale();
  const { run, pending, error } = useRun();
  const first = { applicantEntityId: a.entityId ?? "", requirementsDone: a.requirementsDone, amountRequestedSek: a.amount?.toString() ?? "", cofundingNote: a.cofundingNote ?? "" };
  const [f, setF] = useState(first);
  const [got, setGot] = useState("");
  const [note, setNote] = useState("");
  const writing = ["draft", "ai_drafted", "changes_requested"].includes(a.status);
  const changed = JSON.stringify(f) !== JSON.stringify(first);
  const partner = entities.find((e) => e.id === f.applicantEntityId)?.kind === "PARTNER";
  const day = (d: string) => new Date(d).toLocaleDateString(locale === "en" ? "en-GB" : "sv-SE", { day: "numeric", month: "long", timeZone: "Europe/Stockholm" });
  const known = ["draft", "ai_drafted", "changes_requested", "in_review", "approved", "review_rejected", "ready_for_review", "submitted", "awarded", "rejected", "withdrawn"].includes(a.status);

  return (
    <div data-application className="mt-3 text-[16px]">
      {known && <p className="m-0 max-w-[62ch] text-[17px] leading-relaxed">{t(`next.${a.call ? "call" : "source"}.${a.status}`)}</p>}
      {a.entityName && <p className="m-0 mt-1">{t("applicantIs", { name: a.entityName })}</p>}
      {a.call && writing && a.reviewBy && !partner && <p className="m-0 mt-1 font-semibold">{t("reviewBy", { date: day(a.reviewBy) })}</p>}
      {a.decision && !a.decision.ok && <div className="mt-4 border-l-[5px] border-[#D14F00] pl-4"><p className="m-0 font-bold">{t(a.decision.changes ? "mustChange" : "turnedDown")}</p>{a.decision.motivation && <p className="m-0 mt-1 whitespace-pre-line">{a.decision.motivation}</p>}</div>}

      {a.draft && <details className="mt-4"><summary className={SUMMARY}>{t("readDraft")}</summary><div className="max-w-[72ch] whitespace-pre-wrap leading-relaxed">{a.draft}</div></details>}

      {lead && a.call && writing && (
        <div className="mt-5 space-y-5 border-t border-dark-slate/15 pt-5">
          <label className={LABEL}>{t("whoApplies")}<select value={f.applicantEntityId} onChange={(e) => setF({ ...f, applicantEntityId: e.target.value })} className={INPUT}><option value="">{t("choose")}</option>{entities.map((e) => <option key={e.id} value={e.id}>{[e.name, !e.exists && t("notFormed"), e.suggested && t("suggested")].filter(Boolean).join(" · ")}</option>)}</select></label>
          {a.requirements.length > 0 && <fieldset className="m-0 border-0 p-0"><legend className="p-0 font-semibold">{t("mustHave")}</legend>{a.requirements.map((r) => <label key={r} className="flex min-h-11 items-start gap-3 py-2"><input type="checkbox" checked={f.requirementsDone.includes(r)} onChange={(e) => setF({ ...f, requirementsDone: e.target.checked ? [...f.requirementsDone, r] : f.requirementsDone.filter((x) => x !== r) })} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--c)]" />{r}</label>)}</fieldset>}
          <label className={LABEL}>{t("weApply")}<input value={f.amountRequestedSek} onChange={(e) => setF({ ...f, amountRequestedSek: e.target.value })} inputMode="numeric" className={`${INPUT} max-w-[220px]`} /></label>
          <label className={LABEL}>{t("ownPart")}<input value={f.cofundingNote} onChange={(e) => setF({ ...f, cofundingNote: e.target.value })} className={INPUT} /><span className={`${HINT} block`}>{a.cofunding ? t("ownPartCall", { text: a.cofunding }) : t("ownPartHint")}</span></label>
          {a.findings.length > 0 && <div className="border-l-[5px] border-[#D14F00] pl-4"><p className="m-0 font-bold">{t("missing")}</p><ul className="m-0 mt-1 list-disc pl-5">{a.findings.map((x) => <li key={x}>{x}</li>)}</ul></div>}
          <div className="flex flex-wrap items-center gap-3">
            {changed ? <button type="button" disabled={pending} onClick={() => run(() => act.saveCallApplication(a.id, slug, f))} className={MAIN}>{t("save")}</button>
              : <button type="button" disabled={pending} onClick={() => run(() => (partner ? act.markSubmitted(a.id, slug) : act.requestReview(a.id, slug)))} className={MAIN}>{t(partner ? "partnerSent" : "askReview")}</button>}
          </div>
        </div>
      )}

      {lead && !a.call && (a.status === "draft" || a.status === "ai_drafted") && (
        <div className="mt-5 flex flex-wrap gap-3">
          {a.status === "draft" && draftHelp && <button type="button" disabled={pending} onClick={() => run(() => act.requestAiDraft(a.id, slug), t("draftFailed"))} className={MAIN}>{pending ? t("drafting") : t("makeDraft")}</button>}
          <button type="button" disabled={pending} onClick={() => run(() => act.approveDraftForSubmission(a.id, slug))} className={a.status === "draft" && draftHelp ? LIGHT : MAIN}>{t(a.status === "draft" ? "wroteOurselves" : "draftGood")}</button>
          {a.status === "ai_drafted" && draftHelp && <button type="button" disabled={pending} onClick={() => run(() => act.requestAiDraft(a.id, slug), t("draftFailed"))} className={LIGHT}>{pending ? t("drafting") : t("draftAgain")}</button>}
        </div>
      )}

      {lead && (a.status === "approved" || a.status === "ready_for_review") && (
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
          {a.applyUrl && <a href={a.applyUrl} target="_blank" rel="noopener noreferrer" className={LINKED}>{t("openPortal")}</a>}
          <button type="button" disabled={pending} onClick={() => run(() => act.markSubmitted(a.id, slug))} className={MAIN}>{t("sentIt")}</button>
        </div>
      )}

      {lead && a.status === "submitted" && (
        <div className="mt-5 space-y-4 border-t border-dark-slate/15 pt-5">
          <label className={LABEL}>{t("gotSum")}<input value={got} onChange={(e) => setGot(e.target.value)} inputMode="numeric" className={`${INPUT} max-w-[220px]`} /></label>
          <label className={LABEL}>{t("gotNote")}<textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} className={INPUT} /></label>
          <div className="flex flex-wrap gap-3">
            <button type="button" disabled={pending || !/^\d+$/.test(got.replace(/\s/g, ""))} onClick={() => run(() => act.recordOutcome(a.id, slug, "awarded", Number(got.replace(/\s/g, "")), note))} className={`${MAIN} disabled:opacity-60`}>{t("gotYes")}</button>
            <button type="button" disabled={pending} onClick={() => run(() => act.recordOutcome(a.id, slug, "rejected", null, note))} className={LIGHT}>{t("gotNo")}</button>
          </div>
        </div>
      )}
      {a.outcomeNote && <p className="m-0 mt-4 whitespace-pre-line">{a.outcomeNote}</p>}
      {error}
    </div>
  );
}

/** The lead's two answers to money that might fit: start, or it doesn't. */
export function MatchButtons({ slug, matchId, callId, sourceId, applied }: { slug: string; matchId?: string; callId?: string; sourceId?: string; applied?: boolean }) {
  const t = useTranslations("OnePlace.money");
  const { run, pending, error } = useRun();
  return (
    <div className="mt-5">
      <div className="flex flex-wrap gap-3">
        {!applied && <button type="button" disabled={pending} onClick={() => run(() => (callId ? act.startCallApplication(slug, callId) : act.startApplication(slug, sourceId!)))} className={MAIN}>{t("startApplication")}</button>}
        {matchId && <button type="button" disabled={pending} onClick={() => run(() => (callId ? act.dismissCallMatch(matchId, slug) : act.dismissMatch(matchId, slug)))} className={LIGHT}>{t("notForUs")}</button>}
      </div>
      {error}
    </div>
  );
}

/** How much the project needs: what the matching goes by. */
export function Need({ slug, value }: { slug: string; value: number | null }) {
  const t = useTranslations("OnePlace.money");
  const { run, pending, error } = useRun();
  const [v, setV] = useState(value?.toString() ?? "");
  const n = v.trim() ? Number(v.replace(/\s/g, "")) : null;
  const fine = n === null || (Number.isInteger(n) && n >= 0);
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (fine) run(() => act.setEstimatedFundingNeed(slug, n)); }} className="mt-9 border-t border-dark-slate/15 pt-5">
      <label className={LABEL}>{t("need")}<span className="mt-1.5 flex flex-wrap items-center gap-3"><input value={v} onChange={(e) => setV(e.target.value)} inputMode="numeric" className={`${INPUT} !mt-0 max-w-[220px]`} />{n !== value && fine && <button type="submit" disabled={pending} className={LIGHT}>{t("save")}</button>}</span></label>
      <p className={HINT}>{t("needHint")}</p>
      {error}
    </form>
  );
}
