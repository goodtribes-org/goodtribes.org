"use client";

// AI-krediter (#370) on the project's AI settings: what's left of the
// project's AI credits, and "Sök om mer AI" once they run low. Credits only,
// never dollars (100 credits = $1 behind the scenes).

import CreditEvidence from "@/components/CreditEvidence";
import type { CreditEvidence as CreditEvidenceData } from "@/lib/creditEvidence";
import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { applyForAiCredits } from "@/lib/actions/aiModeSettings";
import type { AiCreditStatus } from "@/lib/aiCredits";

// myShare (steg 8): how much of your own monthly share you've used; null when you're alone in the project.
export default function AiCreditsPanel({ slug, credits, myShare = null, evidence = null }: { slug: string; credits: AiCreditStatus; myShare?: { usedPct: number; sharePct: number } | null; evidence?: CreditEvidenceData | null }) {
  const t = useTranslations("AiCredits");
  const format = useFormatter();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(Math.min(200, credits.grantableThisMonth));
  const [motivation, setMotivation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, startTransition] = useTransition();

  const low = credits.left <= credits.total * 0.2;
  const canApply = !credits.pending && credits.grantableThisMonth > 0;
  const date = (iso: string) => format.dateTime(new Date(iso), { day: "numeric", month: "short" });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await applyForAiCredits(slug, amount, motivation);
      if (res.ok) {
        setSent(true);
        setOpen(false);
        router.refresh();
      } else setError(t(`error.${res.error}`));
    });
  }

  return (
    <div className="mt-3">
      <p className="text-xs text-dark-slate/70">{t("left", { left: credits.left, total: credits.total })}</p>
      <div className="mt-1 h-1.5 w-full max-w-xs rounded-full bg-muted-teal/20" role="progressbar" aria-valuenow={credits.usedPct} aria-valuemin={0} aria-valuemax={100}>
        <div className={`h-full rounded-full ${low ? "bg-red-500" : "bg-seagrass"}`} style={{ width: `${credits.usedPct}%` }} />
      </div>
      <p className="mt-1 text-xs text-dark-slate/60">{credits.left === 0 ? t("empty") : low ? t("low") : t("about")}</p>
      {myShare && <p className="mt-1 text-xs text-dark-slate/60">{t("myShare", { used: myShare.usedPct, share: myShare.sharePct })}</p>}

      {credits.pending && <p className="mt-2 text-xs text-dark-slate/70">{t("pending", { credits: credits.pending.credits, date: date(credits.pending.createdAt) })}</p>}
      {!credits.pending && credits.lastDecision && (
        <p className="mt-2 text-xs text-dark-slate/70">
          {credits.lastDecision.status === "APPROVED"
            ? t("approved", { credits: credits.lastDecision.grantedCredits ?? 0, date: date(credits.lastDecision.decidedAt) })
            : t("rejected", { date: date(credits.lastDecision.decidedAt) })}
          {credits.lastDecision.note && <> · {credits.lastDecision.note}</>}
        </p>
      )}
      {sent && !credits.pending && <p className="mt-2 text-xs text-seagrass">{t("sent")}</p>}

      {canApply && !open && (
        <button type="button" onClick={() => setOpen(true)} className="mt-2 text-xs font-semibold text-coral hover:underline">
          {t("apply")}
        </button>
      )}
      {!credits.pending && credits.grantableThisMonth === 0 && <p className="mt-2 text-xs text-dark-slate/60">{t("capReached")}</p>}

      {open && (
        <form onSubmit={submit} className="mt-3 max-w-md space-y-2 rounded-lg border border-muted-teal/30 bg-white p-3">
          <label className="block text-xs font-semibold text-dark-slate">
            {t("amountLabel", { max: credits.grantableThisMonth })}
            <input
              type="number"
              min={1}
              max={credits.grantableThisMonth}
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              className="mt-1 block w-28 rounded border border-muted-teal/50 px-2 py-1 text-sm font-normal"
            />
          </label>
          {evidence && (
            <div>
              <p className="m-0 mb-1 text-xs font-semibold text-dark-slate">{t("evidenceLabel")}</p>
              <CreditEvidence evidence={evidence} />
            </div>
          )}
          <label className="block text-xs font-semibold text-dark-slate">
            {t("motivationLabel")}
            <textarea
              value={motivation}
              onChange={(e) => setMotivation(e.target.value)}
              rows={3}
              maxLength={2000}
              placeholder={t("motivationPlaceholder")}
              className="mt-1 block w-full rounded border border-muted-teal/50 px-2 py-1 text-sm font-normal"
            />
          </label>
          {error && <p className="text-xs text-red-700">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" disabled={pending} className="rounded bg-coral px-3 py-1.5 text-xs font-medium text-white hover:bg-watermelon disabled:opacity-50">
              {t("send")}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="rounded px-3 py-1.5 text-xs text-dark-slate/60 hover:text-dark-slate">
              {t("cancel")}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
