"use client";

import { useEffect, useRef, useState, useTransition, type MouseEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { signOut } from "next-auth/react";
import { Check, ChevronDown } from "lucide-react";
import { acceptAgreements, acceptAgreementsFromSignup } from "@/app/[locale]/agreements-actions";
import { hasSignupConsentCookie } from "@/lib/signupConsent";
import LocaleSwitcher from "@/components/LocaleSwitcher";
import { useWaiting } from "@/components/ConsentWaits";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";

// Paths a logged-in user must still be able to reach without the gate
// blocking them — most importantly the two agreement pages themselves
// (opened in a new tab from the signup checkboxes, but also reachable this
// way for an existing user re-reading them) plus the auth entry points.
// Matched against the pathname with the locale prefix stripped.
const EXEMPT_PATHS = ["/participant-agreement", "/code-of-conduct", "/login", "/signup", "/privacy", "/terms"];

const display = newHomeDisplayFont.className;
const INK = "text-[#1D2B26]";
const QUIET = "text-[#56605B]";
const SKY = "bg-[url(/img/projekt/himmel.webp)] bg-[#C6E5FD] bg-cover bg-top";
const FULL_TEXT = "[&_a]:underline [&_h2]:mb-1 [&_h2]:mt-4 [&_h2]:text-[16px] [&_h2]:font-bold [&_li]:mb-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-2 [&_ul]:list-disc [&_ul]:pl-5";

/** The full texts, sanitized on the server; null for anyone who isn't asked. */
export type AgreementTexts = { agreement: string; code: string };

// A link inside a text must not leave the page behind, or the ticks are lost.
function openInNewTab(e: MouseEvent) {
  const a = (e.target as HTMLElement).closest("a");
  if (a) { a.target = "_blank"; a.rel = "noopener noreferrer"; }
}

function Part({ part, html, on, set }: { part: "agreement" | "code"; html: string; on: boolean; set: (v: boolean) => void }) {
  const t = useTranslations("Consent");
  const [open, setOpen] = useState(false);
  return (
    <section className={`mt-4 rounded-[22px] border-2 p-4 sm:p-5 ${on ? "border-[#12486C] bg-[#EEF4F8]" : "border-[#DDE4E0] bg-white"}`}>
      <h2 className={`${display} m-0 text-[21px] font-bold ${INK}`}>{t(`${part}Title`)}</h2>
      <ul className="m-0 mt-2 list-none space-y-2 p-0">
        {([1, 2, 3] as const).map((n) => <li key={n} className={`flex gap-2.5 text-[16px] leading-snug ${INK}`}><span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#12486C]" />{t(`${part}${n}`)}</li>)}
      </ul>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="mt-2 inline-flex min-h-11 items-center gap-1 text-left text-[15px] font-bold text-[#12486C] underline underline-offset-4">
        {open ? t("hide") : t(`${part}Read`)}<ChevronDown aria-hidden className={`h-4 w-4 shrink-0 ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div tabIndex={0} role="region" aria-label={t(`${part}Name`)} onClickCapture={openInNewTab} onAuxClickCapture={openInNewTab} className={`mt-1 max-h-[340px] overflow-y-auto rounded-2xl bg-[#F5F7F6] px-4 py-3 text-[15px] leading-relaxed ${INK} ${FULL_TEXT}`} dangerouslySetInnerHTML={{ __html: html }} />}
      <label className={`mt-2 flex min-h-12 cursor-pointer items-center gap-3 border-t border-[#DDE4E0] pt-3 text-[16px] font-semibold ${INK}`}>
        <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="peer sr-only" />
        <span aria-hidden className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg border-2 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#12486C] ${on ? "border-[#12486C] bg-[#12486C] text-white" : "border-[#7C8883] bg-white"}`}>{on && <Check className="h-5 w-5" />}</span>
        {t(`${part}Agree`)}
      </label>
    </section>
  );
}

// The two agreements, on a page of their own over whatever the person was on
// their way to. That page stays loaded underneath, so they land right in it.
function Consent({ texts }: { texts: AgreementTexts }) {
  const t = useTranslations("Consent");
  const router = useRouter();
  const waiting = useWaiting();
  const [agreement, setAgreement] = useState(false);
  const [code, setCode] = useState(false);
  const [failed, setFailed] = useState(false);
  const [isPending, startTransition] = useTransition();
  const box = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const both = agreement && code;

  // A real modal: nothing behind it can be reached by keyboard or screen reader.
  useEffect(() => {
    const d = box.current;
    d?.showModal();
    heading.current?.focus();
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = "hidden";
    return () => { root.style.overflow = before; d?.close(); };
  }, []);

  const submit = () => {
    setFailed(false);
    startTransition(async () => {
      const result = await acceptAgreements(agreement, code).catch(() => ({ error: "failed" }));
      if ("error" in result) setFailed(true);
      else router.refresh();
    });
  };

  return (
    <dialog
      ref={box}
      aria-labelledby="consent-heading"
      onKeyDown={(e) => { if (e.key === "Escape") e.preventDefault(); }}
      onCancel={(e) => e.preventDefault()}
      // Browsers let a second Escape through: it has to stay until answered.
      onClose={() => { if (box.current?.isConnected && !box.current.open) box.current.showModal(); }}
      className={`m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto border-0 p-0 ${SKY}`}
    >
      <div className="mx-auto max-w-[640px] px-3 py-6 sm:py-12">
        <div className="rounded-[28px] bg-white p-5 shadow-[0_14px_40px_-22px_rgba(18,72,108,.45)] sm:p-8">
          <h1 ref={heading} id="consent-heading" tabIndex={-1} className={`${display} m-0 text-[30px] font-bold leading-tight outline-none ${INK} sm:text-[34px]`}>{t("heading")}</h1>
          <p className={`m-0 mt-1 text-[17px] leading-relaxed ${INK}`}>{t("intro")}</p>
          {waiting && (
            <p className={`m-0 mt-4 rounded-2xl bg-[#FFF1D6] px-4 py-3 text-[16px] ${INK}`}>
              <strong>{t(waiting.kind === "dream" ? "waitsDream" : "waitsInvite")}</strong>
              <span className="mt-0.5 line-clamp-3 [overflow-wrap:anywhere]">{waiting.text}</span>
            </p>
          )}
          <Part part="agreement" html={texts.agreement} on={agreement} set={setAgreement} />
          <Part part="code" html={texts.code} on={code} set={setCode} />
          <button type="button" disabled={!both || isPending} onClick={submit} className="mt-6 inline-flex min-h-[52px] w-full items-center justify-center rounded-full bg-[#12486C] px-6 text-[17px] font-bold text-white hover:opacity-90 disabled:bg-[#D5DCD8] disabled:text-[#56605B]">{isPending ? t("saving") : t("continue")}</button>
          <p role="status" className={`m-0 mt-2 text-center text-[14px] ${failed ? "font-semibold text-[#A3361B]" : QUIET}`}>{failed ? t("failed") : both ? "" : agreement || code ? t("oneLeft") : t("tickBoth")}</p>
          <div className="mt-3 flex min-h-11 items-center justify-between border-t border-[#E3E9E6] pt-2">
            <LocaleSwitcher />
            <button type="button" onClick={() => signOut({ callbackUrl: "/" })} className={`min-h-11 text-[15px] font-semibold underline underline-offset-4 ${QUIET}`}>{t("logOut")}</button>
          </div>
        </div>
      </div>
    </dialog>
  );
}

export default function ConsentGate({ texts }: { texts: AgreementTexts | null }) {
  const needed = !!texts;
  const pathname = usePathname();
  const router = useRouter();
  // A new user who just ticked both boxes on the signup form: record that
  // instead of asking again. Hidden while it's checked, shown if it fails.
  const [checkingSignup, setCheckingSignup] = useState(true);

  useEffect(() => {
    if (!needed || !hasSignupConsentCookie(document.cookie)) {
      setCheckingSignup(false);
      return;
    }
    acceptAgreementsFromSignup()
      .then((result) => {
        if (result.ok) router.refresh();
        else setCheckingSignup(false);
      })
      .catch(() => setCheckingSignup(false));
  }, [needed, router]);

  const strippedPath = pathname.replace(/^\/(sv|en)(?=\/|$)/, "") || "/";
  const isExempt = EXEMPT_PATHS.some((p) => strippedPath === p || strippedPath.startsWith(`${p}/`));

  if (!texts || isExempt || checkingSignup) return null;
  return <Consent texts={texts} />;
}
