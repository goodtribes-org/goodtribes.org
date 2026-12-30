"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { LIGHT } from "@/components/resan/styles";
import { reactToDecision } from "../../tidslinje/decision-actions";
import { confirmRethink } from "../actions";

// What someone else in the team can say (#1100): it's true, or a question,
// which goes to the decision so it is answered like any other.
export default function ReadIt({ slug, id, decisionHref, tokens, button }: { slug: string; id: string; decisionHref: string; tokens: number; button: string }) {
  const t = useTranslations("Rethink");
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [sent, setSent] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<"failed" | "gone">();
  const [busy, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, then?: () => void) => {
    setError(undefined);
    start(async () => {
      const res = await fn().catch(() => ({ ok: false, error: "failed" }));
      if (!res.ok && res.error !== "gone") return setError("failed");
      if (!res.ok) setError("gone");
      then?.();
      router.refresh();
    });
  };
  const decisionId = new URLSearchParams(decisionHref.split("?")[1]).get("beslut")!;
  return (
    <div className="mt-5">
      {!sent && <div className="flex flex-wrap gap-3">
        <button type="button" disabled={busy} onClick={() => run(() => confirmRethink(id))} className={`${button} disabled:opacity-50`}>{t("itIsTrue", { n: tokens })}</button>
        <button type="button" aria-expanded={asking} onClick={() => setAsking(!asking)} className={LIGHT}>{t("iWonder")}</button>
      </div>}
      {sent ? (
        <p role="status" className="m-0 rounded-2xl bg-[var(--t)] px-4 py-3 text-[16px] text-dark-slate">{t("questionSent")} <Link href={decisionHref} className="font-semibold text-[var(--c)] underline underline-offset-4">{t("seeQuestions")}</Link></p>
      ) : asking && (
        <form className="mt-4" onSubmit={(e) => { e.preventDefault(); if (text.trim()) run(() => reactToDecision(slug, { decisionId }, "QUESTION", text), () => setSent(true)); }}>
          <label className="block text-[16px] font-semibold text-dark-slate">{t("wonderQ")}
            <textarea autoFocus value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={2000} className="mt-1.5 block w-full rounded-xl border border-[#7C8781] bg-white p-3 text-[16px] font-normal outline-none focus:border-[var(--c)] focus:ring-1 focus:ring-[var(--c)]" />
          </label>
          <button type="submit" disabled={busy || !text.trim()} className={`${LIGHT} mt-2 disabled:opacity-50`}>{t("sendQuestion")}</button>
        </form>
      )}
      {error && <p role="alert" className="m-0 mt-3 text-[16px] font-semibold text-[#A3260F]">{t(`error.${error}`)}</p>}
    </div>
  );
}
