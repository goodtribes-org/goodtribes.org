"use client";

import { createContext, useContext, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { respondToJoinRequest } from "@/app/[locale]/projects/[slug]/join-actions";
import { chooseOffer, declineOffer } from "@/app/[locale]/projects/[slug]/first-task-actions";
import { setResponseHandled } from "@/app/[locale]/projects/[slug]/(workspace)/formular/actions";
import { answerToDecision } from "@/app/[locale]/projects/[slug]/(workspace)/tidslinje/decision-actions";
import { INPUT, LABEL } from "@/components/ekonomi/parts";
import { LIGHT, MAIN } from "@/components/resan/styles";
import { useRouter } from "@/i18n/navigation";
import { respondToPartnership } from "@/lib/actions/partnerships";

const Answered = createContext<() => void>(() => {});

/** Around the rows: when one is answered it goes, and focus and the count land here. */
export function WaitingList({ count, children }: { count: number; children: ReactNode }) {
  const t = useTranslations("OnePlace.waiting");
  const top = useRef<HTMLDivElement>(null);
  const before = useRef(count);
  const [said, setSaid] = useState(false);
  useEffect(() => {
    if (count < before.current) { setSaid(true); top.current?.focus(); }
    before.current = count;
  }, [count]);
  const router = useRouter();
  return (
    <Answered.Provider value={() => router.refresh()}>
      <div ref={top} tabIndex={-1} className="outline-none"><p role="status" className={said ? "m-0 mt-5 border-l-[5px] border-[var(--c)] py-0.5 pl-4 text-[17px] font-semibold" : "sr-only"}>{said && t("left", { count })}</p></div>
      {children}
    </Answered.Provider>
  );
}

function useAnswer() {
  const done = useContext(Answered);
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  const run = (action: () => Promise<unknown>) => {
    setFailed(false);
    start(async () => {
      try {
        const res = await action();
        if (res && typeof res === "object" && ("error" in res || ("ok" in res && !res.ok))) setFailed(true);
        else done();
      } catch {
        setFailed(true);
      }
    });
  };
  return { pending, failed, run };
}

/** Yes or no to a person or an organisation. */
export function YesNo({ kind, id, slug, yes, no, label }: { kind: "join" | "offer" | "partner"; id: string; slug: string; yes: string; no: string; /** Whom it is about, for a screen reader. */ label: string }) {
  const t = useTranslations("OnePlace.waiting");
  const { pending, failed, run } = useAnswer();
  const say = (ok: boolean) => run(() => (kind === "join" ? respondToJoinRequest(id, ok ? "approved" : "rejected", slug) : kind === "offer" ? (ok ? chooseOffer(id) : declineOffer(id)) : respondToPartnership(id, ok ? "active" : "declined")));
  return (
    <div className="mt-4">
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={pending} onClick={() => say(true)} aria-label={`${yes}: ${label}`} className={`${MAIN} disabled:opacity-60`}>{pending ? t("sending") : yes}</button>
        <button type="button" disabled={pending} onClick={() => say(false)} aria-label={`${no}: ${label}`} className={`${LIGHT} !min-h-12 disabled:opacity-60`}>{no}</button>
      </div>
      {failed && <p role="alert" className="m-0 mt-3 text-[16px] font-semibold text-[#A83A00]">{t("failed")}</p>}
    </div>
  );
}

/** The answer to a question or an objection, written here. */
export function AnswerDecision({ slug, target, id }: { slug: string; target: { decisionId: string } | { gateDecisionId: string }; id: string }) {
  const t = useTranslations("OnePlace.waiting");
  const [text, setText] = useState("");
  const { pending, failed, run } = useAnswer();
  return (
    <form className="mt-4 max-w-[62ch]" onSubmit={(e) => { e.preventDefault(); run(() => answerToDecision(slug, target, text)); }}>
      <label className={LABEL} htmlFor={`svar-${id}`}>{t("answerLabel")}</label>
      <textarea id={`svar-${id}`} rows={3} maxLength={2000} required value={text} onChange={(e) => setText(e.target.value)} className={INPUT} />
      <button type="submit" disabled={pending || !text.trim()} className={`${MAIN} mt-3 disabled:opacity-60`}>{pending ? t("sending") : t("answerSend")}</button>
      {failed && <p role="alert" className="m-0 mt-3 text-[16px] font-semibold text-[#A83A00]">{t("failed")}</p>}
    </form>
  );
}

export function FormDone({ id, label }: { id: string; label: string }) {
  const t = useTranslations("OnePlace.waiting");
  const { pending, failed, run } = useAnswer();
  return (
    <>
      <button type="button" disabled={pending} onClick={() => run(() => setResponseHandled(id, true))} aria-label={`${t("formDone")}: ${label}`} className={`${LIGHT} !min-h-12 disabled:opacity-60`}>{pending ? t("sending") : t("formDone")}</button>
      {failed && <p role="alert" className="m-0 w-full text-[16px] font-semibold text-[#A83A00]">{t("failed")}</p>}
    </>
  );
}
