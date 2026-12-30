"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useOnePlace } from "@/components/workspace/WorkspaceMode";
import { Link } from "@/i18n/navigation";
import { saveNeed } from "../../need-actions";
import { NEED_DURATIONS, NEED_FORMS, NEED_NOTE_MAX, type NeedDuration, type NeedForm } from "@/lib/projectNeedRules";

export type NeedRow = { skillId: string; name: string; form: NeedForm | null; duration: NeedDuration | null; note: string | null };

// "Vem vi söker" in Teamet (#708): per sought skill, in what form and for how
// long, and a line about it. Shown on the project's public page.
export default function NeedsEditor({ slug, needs }: { slug: string; needs: NeedRow[] }) {
  const t = useTranslations("ProjectNeeds");
  const skills = `/projects/${slug}/edit${useOnePlace() ? "#behov" : ""}`;
  return (
    <section className="rounded-2xl border border-muted-teal/30 bg-white p-5">
      <h2 className="text-lg font-bold text-dark-slate">{t("heading")}</h2>
      <p className="mt-1 text-sm text-dark-slate/65">{t("intro")}</p>
      {needs.length === 0 ? (
        <p className="mt-3 text-sm text-dark-slate/70">
          {t("empty")}{" "}
          <Link href={skills} className="font-medium text-seagrass hover:underline">{t("addSkills")}</Link>
        </p>
      ) : (
        <>
          <ul className="mt-4 flex flex-col gap-3">
            {needs.map((n) => <NeedItem key={n.skillId} slug={slug} need={n} />)}
          </ul>
          <p className="mt-3 text-xs text-dark-slate/55">
            <Link href={skills} className="font-medium text-seagrass hover:underline">{t("changeSkills")}</Link>
          </p>
        </>
      )}
    </section>
  );
}

function NeedItem({ slug, need }: { slug: string; need: NeedRow }) {
  const t = useTranslations("ProjectNeeds");
  const [form, setForm] = useState<string>(need.form ?? "");
  const [duration, setDuration] = useState<string>(need.duration ?? "");
  const [note, setNote] = useState(need.note ?? "");
  const [status, setStatus] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, startTransition] = useTransition();
  // What is stored now: the page's values, then what the last save wrote.
  const [stored, setStored] = useState({ form: need.form ?? "", duration: need.duration ?? "", note: need.note ?? "" });
  const dirty = form !== stored.form || duration !== stored.duration || note.replace(/\s+/g, " ").trim() !== stored.note;

  function save() {
    setStatus(null);
    startTransition(async () => {
      const res = await saveNeed(slug, need.skillId, { form: form || null, duration: duration || null, note });
      if ("error" in res) return setStatus({ text: res.error, error: true });
      setStored({ form, duration, note: note.replace(/\s+/g, " ").trim() });
      setStatus({ text: t("saved"), error: false });
    });
  }

  const select = "rounded-lg border border-muted-teal/40 bg-white px-2 py-1.5 text-sm text-dark-slate";
  return (
    <li className="rounded-xl border border-muted-teal/20 bg-dry-sage/10 p-3">
      <p className="font-semibold text-dark-slate">{need.name}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor={`form-${need.skillId}`}>{t("formLabel")}</label>
        <select id={`form-${need.skillId}`} value={form} onChange={(e) => setForm(e.target.value)} className={select}>
          <option value="">{t("formAny")}</option>
          {NEED_FORMS.map((f) => <option key={f} value={f}>{t(`form_${f}`)}</option>)}
        </select>
        <label className="sr-only" htmlFor={`duration-${need.skillId}`}>{t("durationLabel")}</label>
        <select id={`duration-${need.skillId}`} value={duration} onChange={(e) => setDuration(e.target.value)} className={select}>
          <option value="">{t("durationAny")}</option>
          {NEED_DURATIONS.map((d) => <option key={d} value={d}>{t(`duration_${d}`)}</option>)}
        </select>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={NEED_NOTE_MAX}
          placeholder={t("notePlaceholder")}
          aria-label={t("noteLabel")}
          className="min-w-[12rem] flex-1 rounded-lg border border-muted-teal/40 bg-white px-2 py-1.5 text-sm text-dark-slate"
        />
        <button
          type="button"
          onClick={save}
          disabled={pending || !dirty}
          className="rounded-full bg-seagrass px-4 py-1.5 text-sm font-semibold text-white hover:bg-seagrass/90 disabled:opacity-50"
        >
          {pending ? t("saving") : t("save")}
        </button>
      </div>
      {status && <p role={status.error ? "alert" : "status"} className={`mt-2 text-xs ${status.error ? "text-red-700" : "text-seagrass"}`}>{status.text}</p>}
    </li>
  );
}
