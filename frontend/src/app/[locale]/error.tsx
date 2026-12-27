"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { isCutOffError, reloadIfStale, reloadOnce } from "@/lib/staleVersion";

export default function ErrorPage({ error }: { error: Error & { digest?: string } }) {
  const t = useTranslations("ErrorPage");
  useEffect(() => {
    // Old code after a deploy, or data that stopped halfway: a reload fixes
    // both, so do that (once) instead of leaving the person here.
    if (reloadIfStale(error)) return;
    if (isCutOffError(error) && navigator.onLine && reloadOnce()) return;
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
      <h1 className="mb-2 text-2xl font-bold text-dark-slate">{t("heading")}</h1>
      <p className="mb-8 max-w-md text-[17px] text-dark-slate/80">{t("body")}</p>
      <div className="flex flex-wrap justify-center gap-4">
        {/* A real reload: React's own reset would show the same broken answer again. */}
        <button type="button" onClick={() => window.location.reload()} className="min-h-11 rounded-full bg-action px-6 font-semibold text-white hover:opacity-90">{t("retry")}</button>
        <Link href="/" className="inline-flex min-h-11 items-center rounded-full border border-dark-slate/40 px-6 font-semibold text-dark-slate hover:border-dark-slate">{t("home")}</Link>
      </div>
      {error.digest && <p className="mt-6 text-sm text-dark-slate/70">{t("code", { code: error.digest })}</p>}
    </div>
  );
}
