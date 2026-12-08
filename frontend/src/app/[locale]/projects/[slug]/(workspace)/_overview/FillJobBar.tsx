import { getTranslations } from "next-intl/server";
import FillPoller from "../ide/FillPoller";
import CancelFillButton from "./CancelFillButton";
import type { FillJobState } from "@/lib/aiJobs";

// A phase page's fill while it runs (steg 9, #552): keeps the page
// refreshing, and lets a lead or site admin stop it. After a fill stopped
// early, one line says why (the stopped sections show "Försök igen" as before).
// data-keep: the one-step-at-a-time view (PhaseSteps) leaves these visible.
export default async function FillJobBar({
  inProgress,
  job,
  canCancel,
  path,
}: {
  inProgress: boolean;
  job: FillJobState;
  canCancel: boolean;
  path: string;
}) {
  const t = await getTranslations("FillJob");
  if (inProgress) {
    return (
      <>
        <FillPoller />
        {job.active && canCancel && (
          <div data-keep className="flex items-center justify-end gap-3 text-sm text-dark-slate/60">
            <span>{t("running")}</span>
            <CancelFillButton jobId={job.active.id} path={path} cancelling={job.active.cancelRequested} />
          </div>
        )}
      </>
    );
  }
  if (!job.stopped || job.stopped === "attempts") return null;
  return <p data-keep className="text-right text-sm text-dark-slate/60">{t(`stopped.${job.stopped}`)}</p>;
}
