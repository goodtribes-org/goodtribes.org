"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { MAX_EMAIL, MAX_LONG_ANSWER, MAX_NAME, MAX_SHORT_ANSWER, type FormQuestion } from "@/lib/projectFormRules";
import { submitFormResponse } from "./actions";

export default function PublicForm({
  formSlug,
  questions,
  askContact,
  isInterview = false,
  via = null,
}: {
  formSlug: string;
  questions: FormQuestion[];
  askContact: boolean;
  // An interview (#616): consent is always asked, and the thanks carries the
  // person's own link to remove the answer.
  isInterview?: boolean;
  via?: string | null;
}) {
  const t = useTranslations("PublicForm");
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({});
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [error, setError] = useState<{ key: string; questionId?: string } | null>(null);
  const [sent, setSent] = useState(false);
  const [deleteToken, setDeleteToken] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const set = (id: string, v: string | string[]) => setAnswers((a) => ({ ...a, [id]: v }));
  const toggle = (id: string, option: string) =>
    setAnswers((a) => {
      const cur = Array.isArray(a[id]) ? (a[id] as string[]) : [];
      return { ...a, [id]: cur.includes(option) ? cur.filter((o) => o !== option) : [...cur, option] };
    });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      try {
        const res = await submitFormResponse(formSlug, { answers, name, email, consent, website, via });
        if ("error" in res) setError({ key: res.error, questionId: res.questionId });
        else {
          setDeleteToken(res.deleteToken ?? null);
          setSent(true);
        }
      } catch {
        setError({ key: "generic" });
      }
    });
  }

  if (sent) {
    return (
      <div className="rounded-2xl border border-[#E4E4DF] bg-white p-6">
        <p className="m-0 text-xl font-semibold text-dark-slate">{t("thanks")}</p>
        <p className="m-0 mt-1 text-dark-slate/70">{isInterview ? t("thanksInterview") : t("thanksBody")}</p>
        {deleteToken && (
          <p className="m-0 mt-4 text-sm text-dark-slate/60">
            {t("removeLater")}{" "}
            <Link href={`/f/${formSlug}/ta-bort?k=${deleteToken}`} className="break-all underline">
              {t("removeLink")}
            </Link>
          </p>
        )}
        <button
          type="button"
          onClick={() => { setAnswers({}); setName(""); setEmail(""); setConsent(false); setDeleteToken(null); setSent(false); }}
          className="mt-4 text-sm text-dark-slate/60 underline hover:text-dark-slate"
        >
          {t("another")}
        </button>
      </div>
    );
  }

  const input = "w-full rounded-xl border border-[#E4E4DF] bg-white px-3 py-2";
  const errorFor = (id: string) =>
    error?.questionId === id ? <p className="m-0 mt-1 text-sm text-[#92400E]">{t(`error_${error.key}` as "error_generic")}</p> : null;

  return (
    <form onSubmit={submit} className="flex flex-col gap-6">
      {questions.map((q) => (
        <fieldset key={q.id} className="m-0 border-0 p-0">
          <legend className="mb-2 font-semibold text-dark-slate">
            {q.label}
            {q.required && <span className="ml-1 text-sm font-normal text-dark-slate/50">({t("required")})</span>}
          </legend>
          {q.type === "text" && (
            <input value={(answers[q.id] as string) ?? ""} maxLength={MAX_SHORT_ANSWER} required={q.required} onChange={(e) => set(q.id, e.target.value)} className={input} />
          )}
          {q.type === "longtext" && (
            <textarea value={(answers[q.id] as string) ?? ""} maxLength={MAX_LONG_ANSWER} rows={4} required={q.required} onChange={(e) => set(q.id, e.target.value)} className={input} />
          )}
          {q.type === "choice" && (
            <div className="flex flex-col gap-1.5">
              {q.options?.map((o) => (
                <label key={o} className="flex items-center gap-2 text-dark-slate/85">
                  <input type="radio" name={q.id} value={o} checked={answers[q.id] === o} required={q.required} onChange={() => set(q.id, o)} />
                  {o}
                </label>
              ))}
            </div>
          )}
          {q.type === "multi" && (
            <div className="flex flex-col gap-1.5">
              {q.options?.map((o) => (
                <label key={o} className="flex items-center gap-2 text-dark-slate/85">
                  <input type="checkbox" checked={Array.isArray(answers[q.id]) && (answers[q.id] as string[]).includes(o)} onChange={() => toggle(q.id, o)} />
                  {o}
                </label>
              ))}
            </div>
          )}
          {errorFor(q.id)}
        </fieldset>
      ))}

      {/* Honeypot: hidden from people, filled in by bots. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>
          {t("website")}
          <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} name="website" />
        </label>
      </div>

      {askContact ? (
        <fieldset className="m-0 rounded-2xl border border-[#E4E4DF] bg-white p-4">
          <legend className="px-1 font-semibold text-dark-slate">{t("contactHeading")}</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-sm text-dark-slate/70">{t("name")}</span>
              <input value={name} maxLength={MAX_NAME} autoComplete="name" onChange={(e) => setName(e.target.value)} className={input} />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm text-dark-slate/70">{t("email")}</span>
              <input type="email" value={email} maxLength={MAX_EMAIL} autoComplete="email" onChange={(e) => setEmail(e.target.value)} className={input} />
            </label>
          </div>
          {!isInterview && (name.trim() || email.trim()) && (
            <label className="mt-3 flex items-start gap-2 text-sm text-dark-slate/85">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5" />
              {t("consent")}
            </label>
          )}
          <p className="m-0 mt-3 text-xs text-dark-slate/55">
            {t.rich("privacy", { link: (c) => <Link href="/privacy" className="underline">{c}</Link> })}
          </p>
        </fieldset>
      ) : (
        <p className="m-0 text-xs text-dark-slate/55">{t("anonymousNote")}</p>
      )}

      {isInterview && (
        <label className="flex items-start gap-2 text-sm text-dark-slate/85">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5" />
          <span>
            {t.rich("interviewConsent", { link: (c) => <Link href="/privacy" className="underline">{c}</Link> })}
          </span>
        </label>
      )}

      {error && !error.questionId && <p className="m-0 text-sm text-[#92400E]">{t(`error_${error.key}` as "error_generic")}</p>}
      <div>
        <button type="submit" disabled={pending} className="rounded-full bg-coral px-6 py-2.5 font-semibold text-white hover:bg-coral/90 disabled:opacity-60">
          {pending ? t("sending") : t("submit")}
        </button>
      </div>
    </form>
  );
}
