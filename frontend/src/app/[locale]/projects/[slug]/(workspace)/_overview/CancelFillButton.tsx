"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { cancelFillJob } from "../fill-job-actions";

export default function CancelFillButton({ jobId, path, cancelling }: { jobId: string; path: string; cancelling: boolean }) {
  const t = useTranslations("FillJob");
  const router = useRouter();
  const [pending, start] = useTransition();
  if (cancelling) return <span className="text-sm text-dark-slate/60">{t("cancelling")}</span>;
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(async () => { await cancelFillJob(jobId, path); router.refresh(); })}
      className="rounded-lg border border-dark-slate/20 px-3 py-1 text-sm font-medium text-dark-slate/70 hover:border-coral hover:text-coral disabled:opacity-50"
    >
      {pending ? t("cancelling") : t("cancel")}
    </button>
  );
}
