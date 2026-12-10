"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { startApplicationAction } from "@/app/[locale]/projects/[slug]/dream-application-actions";

// A dream shared to an open funding call (#620): whoever wants to apply
// starts their own private application project from it.
export default function StartApplicationButton({ slug, callTitle, loggedIn }: { slug: string; callTitle: string; loggedIn: boolean }) {
  const t = useTranslations("OpenDream");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="rounded-2xl border border-seagrass/40 bg-seagrass/5 p-4 text-sm text-dark-slate/80">
      <p className="font-semibold text-dark-slate">{t("applyHeading", { call: callTitle })}</p>
      <p className="mt-1">{t("applyBody")}</p>
      {loggedIn ? (
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setError(null);
              const r = await startApplicationAction(slug);
              if (r.ok) router.push(`/projects/${r.slug}`);
              else setError(r.reason === "closed" ? t("applyClosed") : t("applyError"));
            })
          }
          className="mt-3 rounded-full bg-coral px-4 py-2 text-sm font-semibold text-white hover:bg-watermelon disabled:opacity-60"
        >
          {pending ? t("applyPending") : t("applyButton")}
        </button>
      ) : (
        <Link href={`/login?callbackUrl=/projects/${slug}`} className="mt-3 inline-block rounded-full bg-coral px-4 py-2 text-sm font-semibold text-white hover:bg-watermelon">
          {t("applyLogin")}
        </Link>
      )}
      {error && <p className="mt-2 text-xs text-watermelon">{error}</p>}
    </div>
  );
}
