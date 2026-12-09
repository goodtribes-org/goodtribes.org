"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import type { FormQuestion } from "@/lib/projectFormRules";
import { DIRECT_MODES, VERDICTS, type DirectMode, type InterviewVerdict } from "@/lib/interviewFormRules";
import { saveDirectInterview } from "./interview-form-actions";

// A direct interview (#616): the interview form's questions one at a time,
// to use during the conversation. The interviewer sees what each question
// tests and can note there and then whether the assumption held. Saved as an
// answer to the form with source DIRECT.
export default function DirectInterview({
  slug,
  questions,
  onDone,
  onCancel,
}: {
  slug: string;
  questions: FormQuestion[];
  onDone: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations("InterviewSharing");
  const [i, setI] = useState(0);
  const [label, setLabel] = useState("");
  const [mode, setMode] = useState<DirectMode>("ON_SITE");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [verdicts, setVerdicts] = useState<Record<string, InterviewVerdict>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const q = questions[i];
  const last = i === questions.length - 1;

  function save() {
    setError(null);
    if (!label.trim()) return setError(t("error_label"));
    start(async () => {
      const res = await saveDirectInterview(slug, { label, mode, answers, verdicts });
      if ("error" in res) return setError(t.has(`error_${res.error}`) ? t(`error_${res.error}` as "error_generic") : t("error_generic"));
      onDone();
    });
  }

  if (!q) return null;
  const input = "rounded-lg border border-dark-slate/15 bg-white p-2 text-sm";
  const ghost = "rounded-full border border-dark-slate/15 px-3 py-1 text-sm text-dark-slate/70 hover:border-seagrass disabled:opacity-40";

  return (
    <div className="mt-4 rounded-xl border border-seagrass/30 bg-seagrass/5 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-[0.1em] text-dark-slate/50">{t("directProgress", { n: i + 1, total: questions.length })}</p>
        <div className="flex flex-wrap gap-2">
          <input value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} placeholder={t("whoPlaceholder")} aria-label={t("whoPlaceholder")} className={`${input} w-60`} />
          <select value={mode} onChange={(e) => setMode(e.target.value as DirectMode)} aria-label={t("modeLabel")} className={input}>
            {DIRECT_MODES.map((m) => (
              <option key={m} value={m}>
                {t(`mode_${m}`)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <p className="mt-4 text-base font-semibold text-dark-slate">{q.label}</p>
      {q.tests && <p className="mt-1 text-xs font-semibold text-seagrass">{t("tests", { what: q.tests })}</p>}
      <textarea
        rows={5}
        value={answers[q.id] ?? ""}
        maxLength={4000}
        onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))}
        placeholder={t("answerPlaceholder")}
        className={`${input} mt-2 w-full`}
      />
      {q.tests && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-dark-slate/60">{t("verdictQuestion")}</span>
          {VERDICTS.map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={verdicts[q.id] === v}
              onClick={() =>
                setVerdicts((cur) => {
                  const next = { ...cur };
                  if (next[q.id] === v) delete next[q.id];
                  else next[q.id] = v;
                  return next;
                })
              }
              className={`rounded-full border px-3 py-1 ${verdicts[q.id] === v ? "border-seagrass bg-seagrass text-white" : "border-dark-slate/15 text-dark-slate/70 hover:border-seagrass"}`}
            >
              {t(`verdict_${v}`)}
            </button>
          ))}
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <button type="button" className={ghost} disabled={i === 0} onClick={() => setI(i - 1)}>
            {t("prev")}
          </button>
          <button type="button" className={ghost} onClick={onCancel}>
            {t("cancel")}
          </button>
        </div>
        {last ? (
          <button type="button" disabled={pending} onClick={save} className="rounded-full bg-coral px-4 py-1.5 text-sm font-semibold text-white hover:bg-watermelon disabled:opacity-50">
            {pending ? t("saving") : t("saveInterview")}
          </button>
        ) : (
          <button type="button" onClick={() => setI(i + 1)} className="rounded-full bg-coral px-4 py-1.5 text-sm font-semibold text-white hover:bg-watermelon">
            {t("next")}
          </button>
        )}
      </div>
      {error && <p className="mt-2 text-sm text-[#92400E]">{error}</p>}
    </div>
  );
}
