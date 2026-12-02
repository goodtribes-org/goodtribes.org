"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { addInterviewLogEntry } from "../interviews/actions";
import { synthesizeInterviews } from "./actions";

// Log an interview right in the Målgruppsintervjuer step (#274), with the
// guide's questions beside it, and afterwards the next step: summarise what
// the interviews say, or log the next one. The same InterviewLogEntry as the
// separate interviews page, which stays for the full list.
export default function InterviewQuickLog({
  slug,
  guideHtml,
  canSynthesize,
}: {
  slug: string;
  // Already sanitized on the server.
  guideHtml: string | null;
  canSynthesize: boolean;
}) {
  const t = useTranslations("InterviewQuickLog");
  const router = useRouter();
  const today = new Date().toISOString().slice(0, 10);
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(today);
  const [person, setPerson] = useState("");
  const [said, setSaid] = useState("");
  const [quotes, setQuotes] = useState("");
  const [validated, setValidated] = useState<boolean | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [summarized, setSummarized] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const [summarizing, startSummarizing] = useTransition();

  function reset() {
    setDate(today);
    setPerson("");
    setSaid("");
    setQuotes("");
    setValidated(null);
    setError(null);
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (!person.trim() || !said.trim() || validated === null) return setError(t("missing"));
    setError(null);
    startSaving(async () => {
      const res = await addInterviewLogEntry(slug, { date, personaName: person, painPoint: said, validated, quotes });
      if ("error" in res) return setError(t("saveFailed"));
      setSaved(person.trim());
      setSummarized(false);
      reset();
      setOpen(false);
      router.refresh();
    });
  }

  function summarize() {
    setError(null);
    startSummarizing(async () => {
      const res = await synthesizeInterviews(slug);
      if (res.error) return setError(res.error);
      setSummarized(true);
      router.refresh();
    });
  }

  const input = "w-full rounded-lg border border-muted-teal/50 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-coral";
  const choice = (on: boolean) =>
    `rounded-full border px-3 py-1.5 text-sm font-medium ${on ? "border-seagrass bg-seagrass text-white" : "border-muted-teal/50 bg-white text-dark-slate hover:border-seagrass"}`;

  return (
    <div className="mt-3">
      {/* After saving: what comes next */}
      {saved && !open && (
        <div className="mb-3 rounded-xl border border-seagrass/40 bg-seagrass/5 p-4" role="status">
          <p className="text-sm font-semibold text-dark-slate">✓ {t("savedHeading", { name: saved })}</p>
          <p className="mt-1 text-sm text-dark-slate/70">{summarized ? t("summarizedBody") : canSynthesize ? t("nextBody") : t("nextBodyNoSummary")}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {canSynthesize && !summarized && (
              <button type="button" onClick={summarize} disabled={summarizing} className="rounded-lg bg-seagrass px-3 py-1.5 text-sm font-semibold text-white hover:bg-seagrass/90 disabled:opacity-60">
                {summarizing ? t("summarizing") : t("summarize")}
              </button>
            )}
            <button type="button" onClick={() => { setSaved(null); setOpen(true); }} className="rounded-lg border border-muted-teal/50 bg-white px-3 py-1.5 text-sm font-medium text-dark-slate hover:border-coral hover:text-coral">
              {t("logNext")}
            </button>
          </div>
        </div>
      )}

      {!open ? (
        !saved && (
          <button type="button" onClick={() => setOpen(true)} className="rounded-lg bg-coral px-3 py-1.5 text-sm font-semibold text-white hover:bg-watermelon">
            + {t("open")}
          </button>
        )
      ) : (
        <form onSubmit={save} className="rounded-2xl border border-coral/30 bg-white p-4 sm:p-5">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-base font-semibold text-dark-slate">{t("heading")}</h3>
            <button type="button" onClick={() => { setOpen(false); reset(); }} className="text-sm text-dark-slate/50 hover:text-dark-slate">{t("cancel")}</button>
          </div>

          {guideHtml && (
            <details className="mt-3 rounded-xl bg-dry-sage/10 px-4 py-2 text-sm">
              <summary className="cursor-pointer font-medium text-dark-slate/80">{t("guideToggle")}</summary>
              <div className="prose prose-sm mt-2 max-w-none text-dark-slate/80 prose-h2:mt-3 prose-h2:text-sm" dangerouslySetInnerHTML={{ __html: guideHtml }} />
            </details>
          )}

          <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_10rem]">
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-dark-slate">{t("person")}</span>
              <input value={person} onChange={(e) => setPerson(e.target.value)} placeholder={t("personPlaceholder")} maxLength={120} className={input} />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-dark-slate">{t("date")}</span>
              <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} className={input} />
            </label>
          </div>
          <label className="mt-3 block text-sm">
            <span className="mb-1 block font-medium text-dark-slate">{t("said")}</span>
            <textarea value={said} onChange={(e) => setSaid(e.target.value)} placeholder={t("saidPlaceholder")} rows={4} maxLength={4000} className={input} />
          </label>
          <label className="mt-3 block text-sm">
            <span className="mb-1 block font-medium text-dark-slate">{t("quotes")} <span className="font-normal text-dark-slate/50">{t("optional")}</span></span>
            <textarea value={quotes} onChange={(e) => setQuotes(e.target.value)} placeholder={t("quotesPlaceholder")} rows={2} maxLength={2000} className={input} />
          </label>
          <fieldset className="mt-3">
            <legend className="mb-1.5 text-sm font-medium text-dark-slate">{t("validated")}</legend>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setValidated(true)} className={choice(validated === true)} aria-pressed={validated === true}>{t("validatedYes")}</button>
              <button type="button" onClick={() => setValidated(false)} className={choice(validated === false)} aria-pressed={validated === false}>{t("validatedNo")}</button>
            </div>
          </fieldset>

          {error && <p className="mt-3 text-sm text-watermelon">{error}</p>}
          <button type="submit" disabled={saving} className="mt-4 rounded-lg bg-coral px-4 py-2 text-sm font-semibold text-white hover:bg-watermelon disabled:opacity-60">
            {saving ? t("saving") : t("save")}
          </button>
        </form>
      )}
      {error && !open && <p className="mt-2 text-sm text-watermelon">{error}</p>}
    </div>
  );
}
