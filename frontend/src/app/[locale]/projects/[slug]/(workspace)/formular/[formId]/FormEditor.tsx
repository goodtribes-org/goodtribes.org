"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { MAX_INTRO, MAX_LABEL, MAX_QUESTIONS, MAX_TITLE, newQuestionId, QUESTION_TYPES, type FormQuestion, type QuestionType } from "@/lib/projectFormRules";
import { saveForm } from "../actions";

// Options are edited as one line each; they're split again on save.
type Draft = Omit<FormQuestion, "options"> & { optionsText: string };

const toDraft = (q: FormQuestion): Draft => ({ id: q.id, label: q.label, type: q.type, required: q.required, tests: q.tests ?? "", optionsText: (q.options ?? []).join("\n") });
const fromDraft = (d: Draft): FormQuestion => ({
  id: d.id,
  label: d.label,
  type: d.type,
  required: d.required,
  // An interview question's assumption (#616) is kept through every save.
  ...(d.tests?.trim() ? { tests: d.tests.trim() } : {}),
  ...(d.type === "choice" || d.type === "multi" ? { options: d.optionsText.split("\n").map((o) => o.trim()).filter(Boolean) } : {}),
});


export default function FormEditor({
  formId,
  initial,
}: {
  formId: string;
  initial: { title: string; intro: string; askContact: boolean; questions: FormQuestion[]; isInterview?: boolean };
}) {
  const t = useTranslations("ProjectForms");
  const router = useRouter();
  const [title, setTitle] = useState(initial.title);
  const [intro, setIntro] = useState(initial.intro);
  const [askContact, setAskContact] = useState(initial.askContact);
  const [questions, setQuestions] = useState<Draft[]>(initial.questions.map(toDraft));
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function touch() {
    setDirty(true);
    setSaved(false);
  }
  function update(i: number, patch: Partial<Draft>) {
    setQuestions((qs) => qs.map((q, j) => (j === i ? { ...q, ...patch } : q)));
    touch();
  }
  function move(i: number, by: number) {
    setQuestions((qs) => {
      const j = i + by;
      if (j < 0 || j >= qs.length) return qs;
      const next = [...qs];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
    touch();
  }

  function save() {
    setError(null);
    start(async () => {
      const res = await saveForm(formId, { title, intro, askContact, questions: questions.map(fromDraft) });
      if ("error" in res) setError(res.error);
      else {
        setDirty(false);
        setSaved(true);
        router.refresh();
      }
    });
  }

  const input = "w-full rounded-xl border border-[#E4E4DF] bg-white px-3 py-2 text-sm";
  const small = "rounded-full px-2 py-1 text-xs text-dark-slate/55 hover:bg-dry-sage/30 hover:text-dark-slate disabled:opacity-40";

  return (
    <div className="flex flex-col gap-5">
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-dark-slate">{t("title")}</span>
        <input value={title} maxLength={MAX_TITLE} onChange={(e) => { setTitle(e.target.value); touch(); }} className={input} />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-dark-slate">{t("intro")}</span>
        <textarea
          value={intro}
          maxLength={MAX_INTRO}
          rows={3}
          placeholder={t("introPlaceholder")}
          onChange={(e) => { setIntro(e.target.value); touch(); }}
          className={input}
        />
      </label>
      <label className="flex items-start gap-2">
        <input type="checkbox" checked={askContact} onChange={(e) => { setAskContact(e.target.checked); touch(); }} className="mt-1" />
        <span>
          <span className="block text-sm font-semibold text-dark-slate">{t("askContact")}</span>
          <span className="block text-xs text-dark-slate/55">{t("askContactHelp")}</span>
        </span>
      </label>

      <section>
        <h2 className="mb-2 text-lg font-semibold text-dark-slate">{t("questions")}</h2>
        {questions.length === 0 && <p className="m-0 mb-3 text-sm text-dark-slate/55">{t("noQuestions")}</p>}
        <ol className="m-0 flex list-none flex-col gap-3 p-0">
          {questions.map((q, i) => (
            <li key={q.id} className="rounded-2xl border border-[#E4E4DF] bg-white p-4">
              <div className="flex flex-wrap items-end gap-3">
                <label className="min-w-[14rem] flex-1">
                  <span className="mb-1 block text-xs font-semibold text-dark-slate/60">
                    {t("questionLabel")} {i + 1}
                  </span>
                  <input value={q.label} maxLength={MAX_LABEL} onChange={(e) => update(i, { label: e.target.value })} className={input} />
                </label>
                <label>
                  <span className="mb-1 block text-xs font-semibold text-dark-slate/60">{t("type")}</span>
                  <select value={q.type} onChange={(e) => update(i, { type: e.target.value as QuestionType })} className="rounded-xl border border-[#E4E4DF] bg-white px-3 py-2 text-sm">
                    {QUESTION_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {t(`type_${type}`)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {initial.isInterview && (
                <label className="mt-3 block">
                  <span className="mb-1 block text-xs font-semibold text-dark-slate/60">{t("tests")}</span>
                  <input value={q.tests ?? ""} maxLength={MAX_LABEL} onChange={(e) => update(i, { tests: e.target.value })} className={input} />
                </label>
              )}
              {(q.type === "choice" || q.type === "multi") && (
                <label className="mt-3 block">
                  <span className="mb-1 block text-xs font-semibold text-dark-slate/60">{t("options")}</span>
                  <textarea value={q.optionsText} rows={3} onChange={(e) => update(i, { optionsText: e.target.value })} className={input} />
                </label>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <label className="mr-auto flex items-center gap-2 text-sm text-dark-slate/80">
                  <input type="checkbox" checked={q.required} onChange={(e) => update(i, { required: e.target.checked })} />
                  {t("required")}
                </label>
                <button type="button" className={small} disabled={i === 0} onClick={() => move(i, -1)}>
                  ↑ {t("moveUp")}
                </button>
                <button type="button" className={small} disabled={i === questions.length - 1} onClick={() => move(i, 1)}>
                  ↓ {t("moveDown")}
                </button>
                <button type="button" className={small} onClick={() => { setQuestions((qs) => qs.filter((_, j) => j !== i)); touch(); }}>
                  {t("remove")}
                </button>
              </div>
            </li>
          ))}
        </ol>
        {questions.length < MAX_QUESTIONS && (
          <button
            type="button"
            onClick={() => { setQuestions((qs) => [...qs, { id: newQuestionId(), label: "", type: "text", required: false, optionsText: "" }]); touch(); }}
            className="mt-3 rounded-full border border-dashed border-muted-teal/60 px-4 py-2 text-sm font-semibold text-dark-slate/70 hover:bg-dry-sage/20"
          >
            + {t("addQuestion")}
          </button>
        )}
      </section>

      <div className="sticky bottom-4 flex items-center gap-3 rounded-full border border-[#E4E4DF] bg-white/95 px-4 py-2 shadow-sm">
        <button type="button" disabled={pending || !dirty} onClick={save} className="rounded-full bg-coral px-4 py-1.5 text-sm font-semibold text-white hover:bg-coral/90 disabled:opacity-60">
          {t("save")}
        </button>
        <span className="text-sm text-dark-slate/55">{dirty ? t("unsaved") : saved ? t("saved") : ""}</span>
        {error && <span className="text-sm text-[#92400E]">{t(`error_${error}` as "error_forbidden")}</span>}
      </div>
    </div>
  );
}
