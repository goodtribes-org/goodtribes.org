"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { maxStartAnswer, type StartArea } from "@/lib/startQuestionRules";
import type { OpenStartQuestion } from "@/lib/startNowRules";
import { confirmStartAnswer, saveStartAnswer, type StartResult } from "./actions";

const PRIMARY = "inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[var(--c,#115C43)] px-7 text-base font-semibold text-white hover:opacity-90 disabled:opacity-60";
const LINK = "inline-flex min-h-11 items-center text-sm font-semibold text-[var(--c,#115C43)] underline underline-offset-4";

/**
 * One open question from the start (#984), on its own page and on Hem (#1000).
 * Key it by `q.area`, so the words never follow along to the next question.
 */
export default function StartQuestionForm({ slug, q, submit, onSending, onConflict, onSaved, onLater }: {
  slug: string;
  q: OpenStartQuestion;
  submit: string;
  onSending?: () => void;
  /** Someone else wrote meanwhile. Said by the parent: this question may be gone by then. */
  onConflict: (kind: "changed" | "taken") => void;
  onSaved: (area: StartArea) => void;
  onLater: () => void | Promise<void>;
}) {
  const t = useTranslations("ProjectStart");
  const tGuide = useTranslations("DreamGuide");
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<"error" | "tooLong" | null>(null);
  const [pending, start] = useTransition();
  const draft = q.state === "draft" ? q.text : null;

  function send(action: () => Promise<StartResult>) {
    setProblem(null);
    onSending?.();
    start(async () => {
      const res = await action().catch((): StartResult => ({ error: "invalid" }));
      if ("ok" in res) {
        setText("");
        onSaved(q.area);
      } else if ("taken" in res) onConflict("taken");
      else if ("changed" in res) onConflict("changed");
      else setProblem(res.error === "tooLong" ? "tooLong" : "error");
    });
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) send(() => saveStartAnswer(slug, q.area, text, draft)); }}>
      <label htmlFor="start-answer" className="block text-lg font-bold">{t(`ask.${q.area}`)}</label>
      <p id="start-help" className="mb-3 mt-1 text-[15px] text-[#4B5F57]">
        {q.area === "why_you" ? t("whyPublic") : tGuide(`questions.${q.area}.help`)}
      </p>
      {draft && (
        <div className="mb-4 rounded-2xl border border-[#B9CBC2] bg-white p-4 text-[15px]">
          <p className="m-0 text-sm font-semibold text-[#4B5F57]">{t("draftHeading")}</p>
          <p className="mb-0 mt-1 whitespace-pre-line [overflow-wrap:anywhere]">{draft}</p>
          <button type="button" disabled={pending} onClick={() => send(() => confirmStartAnswer(slug, q.area, draft))} className={`${LINK} mt-1`}>{t("draftRight")}</button>
        </div>
      )}
      <textarea
        id="start-answer"
        readOnly={pending}
        aria-describedby="start-help"
        rows={4}
        maxLength={maxStartAnswer(q.area)}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={tGuide("examplePrefix", { example: tGuide(`questions.${q.area}.example`) })}
        className="w-full rounded-2xl border border-[#7F9A8E] bg-white p-4 text-base placeholder:text-[#5E726A]"
      />
      {draft && <p className="mb-0 mt-1 text-sm text-[#4B5F57]">{t("draftReplaced")}</p>}
      {(problem === "error" || problem === "tooLong") && <p role="alert" className="mb-0 mt-2 text-sm font-semibold text-[#8A2A0B]">{t(problem)}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
        <button type="submit" disabled={pending || !text.trim()} className={PRIMARY}>{pending ? t("saving") : submit}</button>
        <button type="button" disabled={pending} onClick={() => start(async () => { await onLater(); })} className={LINK}>{t("skip")}</button>
      </div>
    </form>
  );
}
