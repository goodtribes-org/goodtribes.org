"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { restoreRemovedProject } from "./leave-actions";

// Shown on every page of a removed project (steg 15, #563), to its members
// and site admins only (the layout 404s everyone else).
export default function RemovedBanner({ slug, canRestore, reason }: { slug: string; canRestore: boolean; reason: string | null }) {
  const t = useTranslations("ProjectRemoved");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);

  function restore() {
    setError(false);
    start(async () => {
      const res = await restoreRemovedProject(slug);
      if ("error" in res) setError(true);
      else router.refresh();
    });
  }

  return (
    <div
      className="relative -mt-8 mb-8 border-b border-gray-300 bg-gray-100"
      style={{ marginLeft: "calc(50% - 50vw)", width: "100vw" }}
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-dark-slate">{t("heading")}</p>
          <p className="text-xs text-dark-slate/70">{t("body")}</p>
          {reason && <p className="mt-1 text-xs text-dark-slate/70">{t("reason", { reason })}</p>}
          {error && <p className="mt-1 text-xs text-red-700">{t("restoreFailed")}</p>}
        </div>
        {canRestore && (
          <button
            type="button"
            onClick={restore}
            disabled={pending}
            className="shrink-0 rounded-md bg-dark-slate px-3 py-1.5 text-sm font-medium text-white hover:bg-dark-slate/90 disabled:opacity-50"
          >
            {t("restore")}
          </button>
        )}
      </div>
    </div>
  );
}
