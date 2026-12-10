"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { transferOwnership } from "@/app/[locale]/projects/[slug]/ownership-actions";

// A released dream (#618) whose founder hasn't picked anyone: after 30 days a
// site admin may give it to one of those who asked. Before that, the list
// only shows who is waiting.
export default function ReleasedDreamPanel({
  slug,
  since,
  adminInDays,
  interested,
}: {
  slug: string;
  since: string;
  adminInDays: number;
  interested: { userId: string; name: string | null; message: string | null; at: string }[];
}) {
  const t = useTranslations("ReleaseDream");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function give(userId: string, name: string | null) {
    if (!confirm(t("adminConfirm", { name: name ?? t("someone") }))) return;
    setError(null);
    start(async () => {
      const res = await transferOwnership(slug, userId, t("adminReason", { days: 30 }));
      if ("error" in res) setError(t("error"));
      else router.refresh();
    });
  }

  return (
    <section className="mb-6 rounded-xl border border-amber-300 bg-amber-50/60 p-4 text-sm text-dark-slate/80">
      <p className="font-semibold text-dark-slate">{t("adminHeading")}</p>
      <p className="mt-1">{t("releasedBody", { since })}</p>
      <p className="mt-1 text-xs text-dark-slate/60">{adminInDays > 0 ? t("adminWait", { days: adminInDays }) : t("adminMayPick")}</p>
      {interested.length === 0 ? (
        <p className="mt-2 text-xs text-dark-slate/60">{t("interested", { count: 0 })}</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {interested.map((i) => (
            <li key={i.userId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-white px-3 py-2">
              <span className="min-w-0">
                <span className="block font-medium text-dark-slate">{i.name ?? t("someone")} <span className="text-xs font-normal text-dark-slate/50">· {i.at}</span></span>
                {i.message && <span className="block text-xs text-dark-slate/60">{i.message}</span>}
              </span>
              {adminInDays === 0 && (
                <button type="button" disabled={pending} onClick={() => give(i.userId, i.name)} className="rounded-full bg-coral px-3 py-1 text-xs font-semibold text-white hover:bg-watermelon disabled:opacity-50">
                  {t("adminGive")}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert" className="mt-2 text-xs text-watermelon">{error}</p>}
    </section>
  );
}
