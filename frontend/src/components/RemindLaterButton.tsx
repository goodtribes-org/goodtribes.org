"use client";

// Påminn senare (#485): a small clock beside a notification or a row in Att
// göra. "I morgon" or "Om en vecka" hides it until 07:00 that day; then it
// comes back by itself (a notification unread, on top).

import { useEffect, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { REMIND_CHOICES } from "@/lib/remindLaterRules";
import { remindLater, type RemindTarget } from "@/app/remind-later-actions";

export const REMINDED_EVENT = "gt:remind-later";

export default function RemindLaterButton({
  target,
  onDone,
  className = "",
}: {
  target: RemindTarget;
  // Client lists remove the row themselves; without it the page refreshes.
  onDone?: () => void;
  className?: string;
}) {
  const t = useTranslations("RemindLater");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  function pick(choice: string) {
    setFailed(false);
    start(async () => {
      const res = await remindLater(target, choice);
      if ("error" in res) {
        setFailed(true);
        return;
      }
      setOpen(false);
      // Badges (⌂, Att göra) count again.
      window.dispatchEvent(new Event(REMINDED_EVENT));
      if (onDone) onDone();
      else router.refresh();
    });
  }

  // The choices open inline, beside the clock, so they're never clipped by a
  // scrolling panel (the personal bar's list is one).
  return (
    <div ref={ref} className={`flex shrink-0 items-center gap-1 ${className}`}>
      {open &&
        REMIND_CHOICES.map((c) => (
          <button
            key={c}
            type="button"
            disabled={pending}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              pick(c);
            }}
            className="whitespace-nowrap rounded-full border border-[#E4E4DF] bg-white px-2.5 py-1 text-xs font-semibold text-dark-slate hover:border-coral/60 hover:text-[#C2410C] disabled:opacity-50"
          >
            {t(c)}
          </button>
        ))}
      {failed && <span className="text-xs text-[#92400E]">{t("failed")}</span>}
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        aria-label={open ? t("cancel") : t("button")}
        title={open ? t("cancel") : t("button")}
        aria-expanded={open}
        className={`rounded-full p-1.5 hover:bg-dry-sage/40 hover:text-dark-slate ${open ? "text-dark-slate" : "text-dark-slate/40"}`}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
          <circle cx="12" cy="13" r="8" />
          <path d="M12 9v4l2.5 2M5 3 2 6M19 3l3 3" />
        </svg>
      </button>
    </div>
  );
}
