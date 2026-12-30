import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { Link } from "@/i18n/navigation";
import { loadPendingWork } from "@/lib/pendingWork";
import { isOnePlace } from "@/lib/featureFlags";
import { groupByPhase } from "@/lib/pendingWorkRules";

// Det som väntar per fas (#597), on a phase's overview page: how many
// proposed changes and open comments wait in the phase's documents, with a
// way to /changes. What the viewer may read, like there.
export default async function PhasePendingNote({ projectId, slug, phase }: { projectId: string; slug: string; phase: string }) {
  const userId = (await auth())?.user?.id ?? null;
  const { byField, seeAll, seesComments } = await loadPendingWork(projectId, userId);
  if (!seeAll && !seesComments && !(await isOnePlace(userId))) return null;
  const group = groupByPhase(byField).find((g) => g.phase === phase);
  if (!group) return null;
  const t = await getTranslations("ProjectRevisions");
  return (
    <p data-keep data-phase-pending className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-coral/20 bg-coral/5 px-4 py-2.5 text-sm text-dark-slate">
      <span>{t("phasePending", { proposals: group.proposals, comments: group.comments })}</span>
      <Link href={`/projects/${slug}/changes`} className="font-medium text-coral hover:underline">{t("phasePendingLink")}</Link>
    </p>
  );
}
