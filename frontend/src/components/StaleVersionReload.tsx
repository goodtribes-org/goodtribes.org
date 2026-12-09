"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { isFailedActionResponse, newVersionDeployed, reloadIfStale, reloadOnce, setLoadedVersion } from "@/lib/staleVersion";

const CHECK_EVERY_MS = 10 * 60_000;

function isActionRequest(init: RequestInit | undefined): boolean {
  const h = init?.headers;
  if (!h) return false;
  if (h instanceof Headers) return h.has("next-action");
  if (Array.isArray(h)) return h.some(([k]) => k.toLowerCase() === "next-action");
  return Object.keys(h).some((k) => k.toLowerCase() === "next-action");
}

/**
 * Old code after a deploy (#577, #611). Errors that name themselves reload the
 * page once. A Server Action that fails, or any other uncaught error, asks the
 * server which version it runs and reloads once if it's newer. And a tab that
 * comes back into view after a deploy shows a line asking for a reload.
 */
export default function StaleVersionReload({ version }: { version?: string | null }) {
  const t = useTranslations("StaleVersion");
  const [stale, setStale] = useState(false);

  useEffect(() => {
    setLoadedVersion(version);
    const reloadIfNewer = () => void newVersionDeployed().then((changed) => changed && reloadOnce());

    const onError = (event: ErrorEvent) => {
      if (!reloadIfStale(event.error ?? event.message)) reloadIfNewer();
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      if (!reloadIfStale(event.reason)) reloadIfNewer();
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);

    // Watch Server Action answers without changing them: many components catch
    // the error themselves, so it never reaches the handlers above.
    const w = window as typeof window & { __gtFetchWatched?: boolean };
    const original = window.fetch;
    if (!w.__gtFetchWatched) {
      w.__gtFetchWatched = true;
      window.fetch = async (input, init) => {
        const res = await original(input, init);
        if (isFailedActionResponse(isActionRequest(init), res.status, res.headers.has("x-nextjs-action-not-found"))) reloadIfNewer();
        return res;
      };
    }

    const check = () => {
      if (document.visibilityState === "visible") void newVersionDeployed().then((changed) => changed && setStale(true));
    };
    document.addEventListener("visibilitychange", check);
    const timer = window.setInterval(check, CHECK_EVERY_MS);

    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
      document.removeEventListener("visibilitychange", check);
      window.clearInterval(timer);
      if (w.__gtFetchWatched) {
        window.fetch = original;
        w.__gtFetchWatched = false;
      }
    };
  }, [version]);

  if (!stale) return null;
  return (
    <div role="status" className="fixed inset-x-0 top-0 z-[10000] flex flex-wrap items-center justify-center gap-3 bg-dark-slate px-4 py-2 text-sm text-white">
      <span>{t("message")}</span>
      <button type="button" onClick={() => window.location.reload()} className="rounded-full bg-white px-3 py-1 font-semibold text-dark-slate">
        {t("reload")}
      </button>
    </div>
  );
}
