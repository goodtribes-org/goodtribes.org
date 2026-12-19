"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { confirmDreamPurpose } from "./dream-confirm-actions";

// "Din dröm börjar här" (#766): the founder's own words in Syfte, and one
// question. "Ja, det stämmer" marks the box Vet; "Jag vill ändra" opens the canvas.
export default function DreamConfirm({ slug, purpose, fromGuide = false }: { slug: string; purpose: string; fromGuide?: boolean }) {
  const t = useTranslations("ProjectWorkspace");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  const [changed, setChanged] = useState(false);

  function confirm() {
    setFailed(false);
    setChanged(false);
    start(async () => {
      try {
        // The text shown goes along: only this version is confirmed (#767).
        const res = await confirmDreamPurpose(slug, purpose);
        if ("changed" in res) {
          setChanged(true);
          router.refresh();
          return;
        }
        if ("error" in res) {
          setFailed(true);
          return;
        }
        router.refresh();
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <section aria-labelledby="dream-confirm-title" className="rounded-2xl border border-action/25 bg-mint/50 p-5">
      <h2 id="dream-confirm-title" className="m-0 text-lg font-bold text-dark-slate">{t("dreamConfirmTitle")}</h2>
      <p className="mb-1 mt-3 text-xs font-semibold uppercase tracking-wide text-secondary-ink">{t("dreamConfirmBox")}</p>
      {fromGuide && <p className="mb-2 mt-0 text-xs text-secondary-ink">{t("dreamConfirmFromGuide")}</p>}
      <blockquote className="m-0 whitespace-pre-line rounded-xl bg-white p-4 text-[15px] leading-relaxed text-dark-slate">{purpose}</blockquote>
      <p className="mb-0 mt-4 font-semibold text-dark-slate">{t("dreamConfirmQuestion")}</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" onClick={confirm} disabled={pending} className="gt-control gt-action text-sm disabled:opacity-60">
          {t("dreamConfirmYes")}
        </button>
        <Link href={`/projects/${slug}/lean-canvas`} className="gt-control inline-flex items-center rounded-full border border-action px-4 text-sm font-semibold text-action hover:bg-mint">
          {t("dreamConfirmChange")}
        </Link>
      </div>
      {changed && <p role="status" className="mb-0 mt-2 text-sm text-dark-slate">{t("dreamConfirmChanged")}</p>}
      {failed && <p role="alert" className="mb-0 mt-2 text-sm text-watermelon">{t("dreamConfirmFailed")}</p>}
    </section>
  );
}
