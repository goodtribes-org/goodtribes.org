"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { closeGuestLinkAction, shareGuestLink } from "./guest-link-actions";

// Gästlänken till Drömfasen (#617): a lead shares one link; whoever opens it
// and logs in can read the phase's pages and comment on the canvas, even on
// a draft. Closing the link shuts everyone who used it out again.
export default function GuestLinkBox({ slug, state, startOpen = false }: { slug: string; state: { url: string | null; guests: string[] }; startOpen?: boolean }) {
  const t = useTranslations("ProjectGuest");
  const router = useRouter();
  const [open, setOpen] = useState(startOpen);
  const [pending, start] = useTransition();
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function act(fn: () => Promise<{ ok: true } | { error: string }>) {
    setError(null);
    start(async () => {
      const res = await fn();
      if ("error" in res) setError(t("error"));
      else router.refresh();
    });
  }

  async function copy() {
    if (!state.url) return;
    await navigator.clipboard.writeText(state.url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const summary = state.url ? t("summaryOpen", { count: state.guests.length }) : t("summaryNone");

  return (
    <section className="rounded-2xl border border-dark-slate/10 bg-white px-4 py-3">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center justify-between gap-3 text-left">
        <span className="text-sm font-semibold text-dark-slate">{t("boxHeading")}</span>
        <span className="text-xs text-dark-slate/60">
          {summary} <span aria-hidden>{open ? "▲" : "▼"}</span>
        </span>
      </button>
      {open && (
        <div className="mt-3 flex flex-col gap-3 text-sm text-dark-slate/80">
          <p>{t("boxIntro")}</p>
          {state.url ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <input readOnly value={state.url} aria-label={t("linkLabel")} className="min-w-0 flex-1 rounded-lg border border-muted-teal/50 bg-dry-sage/5 px-3 py-1.5 text-xs" onFocus={(e) => e.currentTarget.select()} />
                <button type="button" onClick={copy} className="rounded-full bg-coral px-3 py-1.5 text-xs font-semibold text-white hover:bg-watermelon">
                  {copied ? t("copied") : t("copy")}
                </button>
              </div>
              <p className="text-xs text-dark-slate/60">
                {state.guests.length > 0 ? t("guestList", { names: state.guests.join(", ") }) : t("noGuests")}
              </p>
              <div>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => confirm(t("confirmClose")) && act(() => closeGuestLinkAction(slug))}
                  className="rounded-full border border-dark-slate/20 px-3 py-1 text-xs font-medium text-dark-slate/70 hover:border-coral hover:text-coral disabled:opacity-50"
                >
                  {t("close")}
                </button>
              </div>
            </>
          ) : (
            <div>
              <button type="button" disabled={pending} onClick={() => act(() => shareGuestLink(slug))} className="rounded-full bg-coral px-4 py-1.5 text-xs font-semibold text-white hover:bg-watermelon disabled:opacity-50">
                {t("create")}
              </button>
            </div>
          )}
          {error && <p role="alert" className="text-xs text-watermelon">{error}</p>}
        </div>
      )}
    </section>
  );
}
