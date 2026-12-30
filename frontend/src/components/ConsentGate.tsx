"use client";

import { useEffect, useRef, useState, useTransition, type MouseEvent, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { signOut } from "next-auth/react";
import { Check, ChevronDown } from "lucide-react";
import { acceptAgreements, acceptAgreementsFromSignup, whatWaits } from "@/app/[locale]/agreements-actions";
import { handoffFromUrl, peekGuideHandoff } from "@/lib/guideHandoff";
import { GUIDE_KEEP_MS, readGuideProgress } from "@/lib/guideProgress";
import { parseTalk } from "@/lib/dreamTalkRules";
import { ANOTHER_USER, dropSignupConsentCookie, hasSignupConsentCookie, leaveForStart, openedBySomeoneElse, personalAddress, reloadPage, type Waiting } from "@/lib/signupConsent";
import LocaleSwitcher from "@/components/LocaleSwitcher";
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

/** The dream or the invite the address is about; never an older dream than the one the link names. */
async function findWaiting(userId: string): Promise<Waiting | null> {
  const { pathname, searchParams } = new URL(window.location.href);
  const path = pathname.replace(/^\/(sv|en)(?=\/|$)/, "");
  const invite = path.match(/^\/invite\/([^/]+)\/?$/)?.[1];
  if (invite) return whatWaits({ invite });
  if (path !== "/projects/new" || searchParams.has("manual")) return null;
  const guide = searchParams.get("guide");
  const told = (g: Record<string, unknown> | null) =>
    parseTalk(g?.msgs).find((m) => m.from === "you")?.text || (g?.answers as { dream?: string } | undefined)?.dream?.trim() || "";
  const kept = readGuideProgress(userId, GUIDE_KEEP_MS);
  const here = told(peekGuideHandoff()) || (!(guide || handoffFromUrl()) || (!!guide && kept?.stashId === guide) ? told(kept) : "");
  return (guide ? await whatWaits({ guide }) : null) ?? (here ? { kind: "dream", text: here } : null);
}

function Part({ part, html, on, set, busy }: { part: "agreement" | "code"; html: string; on: boolean; busy: boolean; set: (v: boolean) => void }) {
  const t = useTranslations("Consent");
  const [open, setOpen] = useState(false);
  return (
    <section className={`mt-4 rounded-[22px] border-2 p-4 sm:p-5 ${on ? "border-[#12486C] bg-[#EEF4F8]" : "border-[#DDE4E0] bg-white"}`}>
      <h2 className={`${display} m-0 text-[21px] font-bold ${INK}`}>{t(`${part}Title`)}</h2>
      <ul className="m-0 mt-2 list-none space-y-2 p-0">
        {(part === "agreement" ? ([1, 2, 3, 4] as const) : ([1, 2, 3] as const)).map((n) => <li key={n} className={`flex gap-2.5 text-[16px] leading-snug ${INK}`}><span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#12486C]" />{t(`${part}${n}` as "agreement1")}</li>)}
      </ul>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="mt-2 inline-flex min-h-11 items-center gap-1 text-left text-[15px] font-bold text-[#12486C] underline underline-offset-4">
        {open ? t("hide") : t(`${part}Read`)}<ChevronDown aria-hidden className={`h-4 w-4 shrink-0 ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div tabIndex={0} role="region" aria-label={t(`${part}Name`)} onClickCapture={openInNewTab} onAuxClickCapture={openInNewTab} className={`mt-1 max-h-[340px] overflow-y-auto rounded-2xl bg-[#F5F7F6] px-4 py-3 text-[15px] leading-relaxed ${INK} ${FULL_TEXT}`} dangerouslySetInnerHTML={{ __html: html }} />}
      <label className={`mt-2 flex min-h-12 cursor-pointer items-center gap-3 border-t border-[#DDE4E0] pt-3 text-[16px] font-semibold ${INK}`}>
        <input type="checkbox" checked={on} disabled={busy} onChange={(e) => set(e.target.checked)} className="peer sr-only" />
        <span aria-hidden className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg border-2 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#12486C] ${on ? "border-[#12486C] bg-[#12486C] text-white" : "border-[#7C8883] bg-white"}`}>{on && <Check className="h-5 w-5" />}</span>
        {t(`${part}Agree`)}
      </label>
    </section>
  );
}

// The two agreements, on a page of their own.
function Consent({ texts, userId, email }: { texts: AgreementTexts; userId: string; email: string }) {
  const t = useTranslations("Consent");
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  const [agreement, setAgreement] = useState(false);
  const [code, setCode] = useState(false);
  const [failed, setFailed] = useState(false);
  const [isPending, startTransition] = useTransition();
  const box = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const pathname = usePathname();
  const both = agreement && code;

  useEffect(() => {
    let stale = false;
    findWaiting(userId).then((w) => { if (!stale) setWaiting(w); }).catch(() => {});
    return () => { stale = true; };
  }, [userId]);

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
      const result = await acceptAgreements(userId, agreement, code).catch(() => ({ error: "failed" }));
      if (!("error" in result)) reloadPage();
      else if (result.error === ANOTHER_USER) leaveForStart(pathname);
      else setFailed(true);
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
          <Part part="agreement" html={texts.agreement} on={agreement} set={setAgreement} busy={isPending} />
          <Part part="code" html={texts.code} on={code} set={setCode} busy={isPending} />
          <button type="button" disabled={!both || isPending} onClick={submit} className="mt-6 inline-flex min-h-[52px] w-full items-center justify-center rounded-full bg-[#12486C] px-6 text-[17px] font-bold text-white hover:opacity-90 disabled:bg-[#D5DCD8] disabled:text-[#56605B]">{isPending ? t("saving") : t("continue")}</button>
          <p role="status" className={`m-0 mt-2 text-center text-[14px] ${failed ? "font-semibold text-[#A3361B]" : QUIET}`}>{failed ? t("failed") : both ? "" : agreement || code ? t("oneLeft") : t("tickBoth")}</p>
          <p className={`m-0 mt-3 border-t border-[#E3E9E6] pt-3 text-[14px] [overflow-wrap:anywhere] ${QUIET}`}>{t("signedInAs", { email })}</p>
          <div className="flex min-h-11 items-center justify-between">
            <LocaleSwitcher />
            <button type="button" onClick={() => signOut({ callbackUrl: "/" })} className={`min-h-11 text-[15px] font-semibold underline underline-offset-4 ${QUIET}`}>{t("logOut")}</button>
          </div>
        </div>
      </div>
    </dialog>
  );
}

// Who this tab was opened by. It outlives a change of language, which mounts
// the whole layout again.
let openedBy: string | null = null;

// Around every page. For someone who hasn't accepted, the page isn't there at
// all: one that is only covered still likes, follows, marks as read and talks
// to the Coach on its own (Codex, 0814fa3e2).
export default function ConsentGate({ texts, userId, email, children }: { texts: AgreementTexts | null; userId: string | null; email: string; children: ReactNode }) {
  const needed = !!texts;
  const pathname = usePathname();
  // A new user who just ticked both boxes on the signup form: record that
  // instead of asking again. Hidden while it's checked, shown if it fails.
  const [checkingSignup, setCheckingSignup] = useState(true);
  // An address with someone's dream or choice in it: nothing is shown, saved
  // or done until it is known to be this person's.
  const address = personalAddress(pathname, useSearchParams().toString());
  const [own, setOwn] = useState<string | null>(null);
  const unsure = !!userId && !!address && own !== address;
  const started = useRef(false);

  useEffect(() => {
    if (started.current || unsure || (openedBy && openedBy !== userId)) return;
    if (!needed || !hasSignupConsentCookie(document.cookie)) {
      setCheckingSignup(false);
      return;
    }
    started.current = true;
    acceptAgreementsFromSignup()
      .catch(() => ({ ok: false }))
      .then(({ ok }) => {
        dropSignupConsentCookie();
        if (ok) reloadPage();
        else setCheckingSignup(false);
      });
  }, [needed, userId, unsure]);

  const strippedPath = pathname.replace(/^\/(sv|en)(?=\/|$)/, "") || "/";
  const isExempt = EXEMPT_PATHS.some((p) => strippedPath === p || strippedPath.startsWith(`${p}/`));

  const asking = needed && !isExempt;
  // Another account since, from another tab: the page and its address are the
  // first person's (Codex, 3d6ada1b6).
  const switched = !!openedBy && !!userId && openedBy !== userId;
  useEffect(() => {
    if (switched) leaveForStart(pathname);
    else if (userId) {
      openedBy = userId;
      if (!address) return;
      if (openedBySomeoneElse(address, userId)) leaveForStart(pathname);
      else setOwn(address);
    }
  }, [switched, userId, pathname, address]);

  if (switched || unsure) return null;
  if (!texts || !userId || !asking) return children;
  if (checkingSignup) return null;
  return <Consent key={userId} texts={texts} userId={userId} email={email} />;
}
