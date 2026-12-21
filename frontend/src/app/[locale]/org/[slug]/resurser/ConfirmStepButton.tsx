"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { confirmResourceDelivery } from "./actions";

// "Stämmer": the organisation agrees with a step the project recorded. It is
// a confirmation of that row, never a second count of it.
export default function ConfirmStepButton({ orgSlug, deliveryId, confirmed }: { orgSlug: string; deliveryId: string; confirmed: boolean }) {
  const t = useTranslations("OrgResources");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  return (
    <span className="flex items-center gap-2">
      {confirmed && <span className="text-xs font-semibold text-seagrass">✓ {t("confirmed")}</span>}
      <button
        type="button"
        disabled={pending}
        aria-pressed={confirmed}
        onClick={() =>
          start(async () => {
            const r = await confirmResourceDelivery(orgSlug, deliveryId, !confirmed);
            setFailed("error" in r);
            router.refresh();
          })
        }
        className="rounded-lg border border-[#E4E4DF] bg-white px-2.5 py-1 text-xs font-semibold text-dark-slate hover:bg-[#F6F6F3] disabled:opacity-50"
      >
        {confirmed ? t("unconfirm") : t("confirm")}
      </button>
      {failed && <span role="alert" className="text-xs text-[#C8553D]">{t("failed")}</span>}
    </span>
  );
}
