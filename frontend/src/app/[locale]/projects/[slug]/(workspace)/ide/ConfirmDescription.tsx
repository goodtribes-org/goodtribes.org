"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { setStepDone } from "./actions";

// The first win on Hem (#706, målbilden steg A): the description is written,
// does it hold? "Ja" ticks the first Idé step (setStepDone) and nothing else:
// no token, the progress is the reward (the sketch). The step's cards stay
// where they are; "Klar" at the step still moves them through the board.
export default function ConfirmDescription({ slug }: { slug: string }) {
  const t = useTranslations("NextStepBox");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function confirm() {
    setError(null);
    startTransition(async () => {
      const res = await setStepDone(slug, "dream_defined", true, false);
      if ("error" in res) {
        setError(res.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="mt-1">
      <p className="font-semibold text-dark-slate">{t("confirmQuestion")}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={confirm}
          disabled={pending}
          className="rounded-full bg-seagrass px-4 py-1.5 text-sm font-semibold text-white hover:bg-seagrass/90 disabled:opacity-60"
        >
          {pending ? t("confirming") : t("confirmYes")}
        </button>
        <Link href={`/projects/${slug}/ide?step=dream_defined`} className="text-sm font-medium text-seagrass hover:underline">
          {t("confirmEdit")}
        </Link>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}
