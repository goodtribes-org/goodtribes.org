import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { PendingCount } from "@/lib/pendingWorkRules";

// The marker next to a field (#597): "1 förslag · 2 kommentarer". Proposals
// open on /changes, comments in the thread further down the same page (#595).
// label: the field's name, where the marker doesn't sit on the field itself.
// commentsOn: the document page, when the marker isn't on it (on /changes).
export default function PendingMarker({ slug, pending, label, small = false, commentsOn, proposalsHere = false }: { slug: string; pending: PendingCount; label?: string; small?: boolean; commentsOn?: string; /** The proposals are on this page too (DocTools, #1073). */ proposalsHere?: boolean }) {
  const t = useTranslations("ProjectRevisions");
  if (!pending.proposals && !pending.comments) return null;
  const chip = `rounded-full font-semibold ${small ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-0.5 text-xs"}`;
  return (
    <span className="inline-flex shrink-0 flex-wrap items-center gap-1" data-pending-marker>
      {label && <span className={`${small ? "text-[11px]" : "text-xs"} font-medium text-dark-slate/70`}>{label}</span>}
      {pending.proposals > 0 && pending.firstProposalId && (
        proposalsHere ? (
          <a href={`#r-${pending.firstProposalId}`} title={t("blockPendingHelp")} className={`${chip} bg-coral/10 text-coral hover:bg-coral/20`}>
            {t("blockPending", { count: pending.proposals })}
          </a>
        ) : (
          <Link href={`/projects/${slug}/changes#r-${pending.firstProposalId}`} title={t("blockPendingHelp")} className={`${chip} bg-coral/10 text-coral hover:bg-coral/20`}>
            {t("blockPending", { count: pending.proposals })}
          </Link>
        )
      )}
      {pending.comments > 0 && pending.firstThreadId && (
        commentsOn ? (
          <Link href={`${commentsOn}#c-${pending.firstThreadId}`} title={t("commentsPendingHelp")} className={`${chip} bg-muted-teal/15 text-muted-teal hover:bg-muted-teal/25`}>
            {t("commentsPending", { count: pending.comments })}
          </Link>
        ) : (
          <a href={`#c-${pending.firstThreadId}`} title={t("commentsPendingHelp")} className={`${chip} bg-muted-teal/15 text-muted-teal hover:bg-muted-teal/25`}>
            {t("commentsPending", { count: pending.comments })}
          </a>
        )
      )}
    </span>
  );
}
