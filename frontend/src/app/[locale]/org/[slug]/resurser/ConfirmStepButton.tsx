"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { confirmResourceDelivery } from "./actions";

// "Stämmer": the organisation agrees with a step the project recorded. It is
// a confirmation of that row, never a second count of it. One stable name
// per row (the step it confirms, numbered) with aria-pressed for the state,
// so a screen reader tells the rows apart and hears the change (Codex,
// c51ae719, 9b075e04). While it waits the button stays focusable (a
// disabled button drops focus) and ignores a second press; afterwards focus
// is on it again, unless the person has moved on.
export default function ConfirmStepButton({ orgSlug, deliveryId, confirmed, step }: { orgSlug: string; deliveryId: string; confirmed: boolean; step: string }) {
  const t = useTranslations("OrgResources");
  const router = useRouter();
  const ref = useRef<HTMLButtonElement>(null);
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  const keepFocus = () => {
    const a = document.activeElement;
    if (!a || a === document.body || a === ref.current) ref.current?.focus();
  };
  return (
    <span className="flex items-center gap-2">
      {confirmed && <span aria-hidden className="text-xs font-semibold text-seagrass">✓ {t("confirmed")}</span>}
      <button
        ref={ref}
        type="button"
        aria-disabled={pending}
        aria-pressed={confirmed}
        aria-label={t("confirmStep", { step })}
        onClick={() => {
          if (pending) return;
          start(async () => {
            const r = await confirmResourceDelivery(orgSlug, deliveryId, !confirmed);
            setFailed("error" in r);
            router.refresh();
            window.setTimeout(keepFocus, 0);
          });
        }}
        className={`rounded-lg border px-2.5 py-1 text-xs font-semibold aria-disabled:opacity-50 ${confirmed ? "border-seagrass bg-[#E7F3E8] text-dark-slate" : "border-[#E4E4DF] bg-white text-dark-slate hover:bg-[#F6F6F3]"}`}
      >
        {t("confirm")}
      </button>
      {failed && <span role="alert" className="text-xs text-[#C8553D]">{t("failed")}</span>}
    </span>
  );
}
