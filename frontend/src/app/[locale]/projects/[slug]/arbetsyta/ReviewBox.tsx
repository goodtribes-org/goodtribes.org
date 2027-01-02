"use client";

import { useRef, useState, useTransition } from "react";
import { flushSync } from "react-dom";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { TaskReminder } from "@/components/TaskText";
import { approveHandIn, sendBackCard } from "../(workspace)/kanban/actions";
import type { PathCard, PathPerson } from "./WorkspacePath";
import { Faces } from "./ProjectMap";

const INK = "text-[#1D2B26]";
const SOLID = "inline-flex min-h-12 items-center justify-center rounded-full bg-[var(--c)] px-6 text-[16px] font-bold text-white hover:opacity-90 disabled:opacity-50";
const LINK = "inline-flex min-h-11 items-center text-[15px] font-bold text-[var(--c)] underline underline-offset-4";

/** What a lead sees of a card waiting for approval: what the person wrote, and who gets what when it is one person. */
export type PathReview = { by: PathPerson | null; text: string | null; /** What was asked for, to read the answer against (#1121). */ what: string | null; pays: number | null; seen: string; /** From outside the team: a first task approved lets them in. */ joins: boolean };

// "Visa vad som gjorts" (#1000): the person's own words right above Godkänn.
// Without words, or when several share the pay, the card itself is where to
// look first, and approving is done there.
export default function ReviewBox({ card, href, heading: H = "h2", onApproved, onSentBack, onStale }: {
  card: PathCard & { review: PathReview };
  href: string;
  heading?: "h2" | "h3";
  onApproved: () => void;
  onSentBack: () => void;
  /** Handed in again, or another lead got there first: show what is true now. */
  onStale: (gone: boolean) => void;
}) {
  const t = useTranslations("ProjectMap");
  const tCard = useTranslations("TaskCard");
  const [back, setBack] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<"failed" | "changed">();
  const missing = useRef<HTMLButtonElement>(null);
  const [busy, start] = useTransition();
  const { by, text: said, pays, seen, joins } = card.review;
  const name = by?.name?.split(" ")[0] ?? tCard("someone");
  const act = (fn: () => Promise<object>, then: () => void) => {
    setError(undefined);
    start(async () => {
      const res = await fn().catch(() => ({ error: "x" }));
      const bad = "error" in res ? res.error : undefined;
      if (bad === "gone" || bad === "changed") {
        if (bad === "changed") setError("changed");
        onStale(bad === "gone");
      } else if (bad) setError("failed");
      else then();
    });
  };
  return (
    <div>
      <H className={`${newHomeDisplayFont.className} m-0 break-words text-[22px] font-bold leading-tight ${INK}`}>{t("reviewHeading", { name })}</H>
      <p className={`m-0 mt-1 break-words text-[16px] ${INK}`}>{card.title}</p>
      <TaskReminder html={card.review.what} className="mt-3 max-w-[620px]" />
      {said ? (
        <div className="mt-4 flex items-end gap-2.5">
          {by && <Faces who={[by]} size={40} />}
          <p className={`m-0 max-w-[560px] whitespace-pre-line rounded-[20px] rounded-bl-md bg-white px-5 py-3.5 text-[17px] leading-relaxed shadow-sm [overflow-wrap:anywhere] ${INK}`}>{said}</p>
        </div>
      ) : <p className={`m-0 mt-3 text-[16px] ${INK}`}>{t("reviewNoWords")}</p>}
      {error && <p role="alert" className="m-0 mt-3 text-[15px] font-semibold text-[#A12B1B]">{tCard(error)}</p>}
      {back ? (
        <form className="mt-4" onSubmit={(e) => { e.preventDefault(); if (text.trim()) act(() => sendBackCard(card.id, text, seen), onSentBack); }}>
          <label className={`block text-[16px] font-bold ${INK}`}>{tCard("missingTitle")}
            <textarea autoFocus rows={3} value={text} onChange={(e) => setText(e.target.value)} className="mt-1.5 w-full rounded-2xl border border-[#7C8781] bg-white p-4 text-[16px] font-normal outline-none focus:border-[var(--c)] focus:ring-1 focus:ring-[var(--c)]" />
          </label>
          <p className={`m-0 mt-1 text-[15px] ${INK}`}>{tCard("missingText", { name })}</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
            <button type="submit" disabled={busy || !text.trim()} className={SOLID}>{tCard("sendBack")}</button>
            <button type="button" onClick={() => { flushSync(() => setBack(false)); missing.current?.focus(); }} className={LINK}>{tCard("cancel")}</button>
          </div>
        </form>
      ) : (
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
          {said && pays !== null ? (
            <>
              <button type="button" disabled={busy} onClick={() => act(() => approveHandIn(card.id, seen), onApproved)} className={SOLID}>{tCard("approveOne", { name, count: pays })}</button>
              <button ref={missing} type="button" disabled={busy} onClick={() => setBack(true)} className={LINK}>{tCard("missing")}</button>
              <Link href={href} className={LINK}>{t("goCard")}</Link>
            </>
          ) : <Link href={href} className={SOLID}>{t("reviewOpen")}</Link>}
          {joins && <p className={`m-0 basis-full text-[15px] ${INK}`}>{tCard("approveJoins", { name })}</p>}
        </div>
      )}
    </div>
  );
}
