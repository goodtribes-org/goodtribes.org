import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { diffForReview, isRichField, type parseRevisionField } from "@/lib/projectRevisions";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import FlagContentButton from "@/components/FlagContentButton";
import RevisionDecision from "./RevisionDecision";

type Revision = { id: string; field: string; baseValue: string | null; proposedValue: string; reason: string | null; viaAssistant: boolean; createdAt: Date; author: { id: string; name: string | null } };

// One proposed change (#290): what would change, why, and the lead's answer.
// On /changes, and beside the document it is about (#1073).
export default async function RevisionItem({ r, target, label, now, isLead, userId, byAgent, locale }: { r: Revision; target: NonNullable<ReturnType<typeof parseRevisionField>>; label: string; now: string | null; isLead: boolean; userId: string | null; byAgent: boolean; locale: string }) {
  const t = await getTranslations({ locale, namespace: "ProjectRevisions" });
  const date = (d: Date) => d.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "short" });
  return (
    <li data-flat id={`r-${r.id}`} className="scroll-mt-24 rounded-xl border border-muted-teal/30 bg-white p-5 target:ring-2 target:ring-coral/40">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="flex flex-wrap items-center gap-2 font-semibold text-dark-slate">
          {label}
          {byAgent && (
            <span title={t("byAgentHelp")} className="rounded-full bg-muted-teal/15 px-2 py-0.5 text-[11px] font-medium text-muted-teal">{t("byAgent")}</span>
          )}
          {r.viaAssistant && (
            <span title={t("viaAssistantHelp")} className="rounded-full bg-muted-teal/15 px-2 py-0.5 text-[11px] font-medium text-muted-teal">{t("viaAssistant")}</span>
          )}
        </p>
        <p className="text-xs text-dark-slate/60">
          {t("proposedBy", { date: date(r.createdAt) })}{" "}
          <Link href={`/members/${r.author.id}`} className="font-medium text-dark-slate hover:underline">{r.author.name ?? t("someone")}</Link>
        </p>
      </div>
      <RevisionChange r={r} target={target} now={now} isLead={isLead} userId={userId} byAgent={byAgent} locale={locale} />
      {userId && userId !== r.author.id && !byAgent && <div className="mt-2 text-xs"><FlagContentButton targetType="ProjectRevision" targetId={r.id} /></div>}
    </li>
  );
}

/** Before and after, and the lead's answer. Also in Väntar på mig (#1073). */
export async function RevisionChange({ r, target, now, isLead, userId, byAgent, locale }: { r: Revision; target: NonNullable<ReturnType<typeof parseRevisionField>>; now: string | null; isLead: boolean; userId: string | null; byAgent: boolean; locale: string }) {
  const t = await getTranslations({ locale, namespace: "ProjectRevisions" });
  const changedSince = (now ?? "") !== (r.baseValue ?? "");
  const diff = diffForReview(target, r.baseValue, r.proposedValue);
  return (
    <>
      {r.reason && <p className="mt-2 rounded-lg bg-dry-sage/40 px-3 py-2 text-sm text-dark-slate">&ldquo;{r.reason}&rdquo;</p>}
      {changedSince && (
        <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-3">
          <p className="text-xs font-medium text-amber-800">{t(isLead ? "changedSince" : "changedSinceReader")}</p>
          <p className="mt-2 text-[11px] font-semibold uppercase tracking-wide text-amber-800/70">{t("currentHeading")}</p>
          {isRichField(target)
            ? <div className="prose mt-1 max-w-none text-sm text-dark-slate" dangerouslySetInnerHTML={{ __html: sanitizeHtml(now ?? "") }} />
            : <p className="mt-1 whitespace-pre-wrap text-sm text-dark-slate">{now}</p>}
        </div>
      )}
      <p className="mt-3 whitespace-pre-wrap rounded-lg border border-muted-teal/20 bg-gray-50 p-3 text-sm leading-relaxed text-dark-slate">
        {diff.map((part, i) =>
          part.type === "same" ? <span key={i}>{part.text}</span>
            : part.type === "add" ? <ins key={i} className="bg-green-100 text-green-900 no-underline">{part.text}</ins>
              : <del key={i} className="bg-red-100 text-red-900">{part.text}</del>,
        )}
      </p>
      {isRichField(target) && (
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer text-xs text-dark-slate/60">{t("showFormatted")}</summary>
          <div className="prose mt-2 max-w-none text-dark-slate" dangerouslySetInnerHTML={{ __html: sanitizeHtml(r.proposedValue) }} />
        </details>
      )}
      {isLead ? <RevisionDecision revisionId={r.id} changedSince={changedSince} ownProposal={r.author.id === userId} byAgent={byAgent} /> : <p className="mt-3 text-xs text-dark-slate/50">{t("waiting")}</p>}
    </>
  );
}
