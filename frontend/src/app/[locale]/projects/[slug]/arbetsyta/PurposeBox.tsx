"use client";

// Vision, mission, mål (#435 del 2, compact since #443): why the project
// exists, above the path, as a line rather than three cards. The vision reads
// as a sentence, the mission under it, the goals (1–3 years) as short chips.
// Empty, members see one dashed line: "Föreslå" asks the coach (its own
// budget, nothing written until the team writes it) and "Skriv själv" opens
// the form. A visitor sees what's written, and nothing when nothing is.

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Pencil } from "lucide-react";
import { openCoachDock } from "@/components/CoachDock";
import { savePurpose, type PurposeField } from "./plan-actions";

const INK = "#1B1F1D";
const SUB = "#6B726E";
const LINE = "#E4E4DF";
const ACCENT = "#E8531F";

export type Purpose = Record<PurposeField, string>;

const FIELDS: PurposeField[] = ["vision", "mission", "goals"];

export function goalList(goals: string): string[] {
  return goals.split("\n").map((g) => g.replace(/^\s*[-•*]\s*/, "").trim()).filter(Boolean);
}

export default function PurposeBox({ slug, purpose, canEdit, canSuggest, solo }: { slug: string; purpose: Purpose; canEdit: boolean; canSuggest: boolean; solo: boolean }) {
  const t = useTranslations("WorkspacePath");
  const router = useRouter();
  const [values, setValues] = useState<Purpose>(purpose);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const empty = FIELDS.every((k) => !values[k]);
  if (empty && !canEdit) return null;

  const save = (form: HTMLFormElement) => {
    const data = new FormData(form);
    const next = Object.fromEntries(FIELDS.map((k) => [k, String(data.get(k) ?? "").replace(/\r\n/g, "\n").trim()])) as Purpose;
    const changed = FIELDS.filter((k) => next[k] !== values[k]);
    setEditing(false);
    if (changed.length === 0) return;
    const before = values;
    setValues(next);
    startTransition(async () => {
      for (const k of changed) {
        const res = await savePurpose(slug, k, next[k]);
        if (!res.ok) { setValues(before); setError(res.error); return; }
      }
      setError(null);
      router.refresh();
    });
  };

  const goals = goalList(values.goals);

  return (
    <section className="mb-7" style={{ color: INK }}>
      {editing ? (
        <form
          onSubmit={(e) => { e.preventDefault(); save(e.currentTarget); }}
          onKeyDown={(e) => { if (e.key === "Escape") setEditing(false); }}
          className="grid max-w-[760px] gap-2 rounded-2xl border bg-white p-3 text-[13px]"
          style={{ borderColor: LINE }}
        >
          {FIELDS.map((k, i) => (
            <label key={k} className="block">
              <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: SUB }}>{t(`purpose_${k}`)}</span>
              <textarea
                name={k}
                autoFocus={i === 0}
                defaultValue={values[k]}
                placeholder={t(`purposeHint_${k}`, { solo: String(solo) })}
                rows={k === "goals" ? 3 : 2}
                maxLength={2000}
                className="mt-0.5 w-full resize-none rounded-lg border p-2 outline-none focus:border-[#B9B5AC]"
                style={{ borderColor: LINE }}
              />
              {k === "goals" && <span className="text-[11px]" style={{ color: SUB }}>{t("purposeGoalsNote")}</span>}
            </label>
          ))}
          <div className="flex items-center gap-3 text-[12px] font-bold">
            <button type="submit" className="rounded-full px-3 py-1 text-white" style={{ background: ACCENT }}>{t("purposeSave")}</button>
            <button type="button" onClick={() => setEditing(false)} style={{ color: SUB }}>{t("purposeCancel")}</button>
          </div>
        </form>
      ) : empty ? (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl border border-dashed bg-white px-4 py-2.5 text-[14px]" style={{ borderColor: "#D9D5CC", color: SUB }}>
          <span>{t("purposeEmpty")}</span>
          {canSuggest && (
            <button onClick={() => openCoachDock(t("purposeAsk"))} className="rounded-full px-2.5 py-0.5 text-[12px] font-bold text-white" style={{ background: ACCENT }}>{t("purposeSuggest")}</button>
          )}
          <button onClick={() => setEditing(true)} className="text-[12px] font-bold" style={{ color: ACCENT }}>{t("purposeWrite")}</button>
        </div>
      ) : (
        <div className="group py-1">
          {values.vision && <p className="m-0 max-w-[760px] text-[19px] font-semibold leading-snug">{values.vision}</p>}
          {values.mission && <p className={`m-0 max-w-[760px] whitespace-pre-line text-[14px] ${values.vision ? "mt-1" : ""}`} style={{ color: SUB }}>{values.mission}</p>}
          {(goals.length > 0 || canEdit) && (
            <p className="m-0 mt-2 flex flex-wrap items-center gap-1.5 text-[13px]">
              {goals.length > 0 && <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: SUB }}>{t("purposeGoalsLabel")}</span>}
              {goals.map((g, i) => <span key={i} className="rounded-full px-2.5 py-0.5 font-semibold" style={{ background: "#FFF3DF", color: "#7A4B00" }}>{g}</span>)}
              {canEdit && (
                <button onClick={() => setEditing(true)} disabled={pending} className="ml-1 inline-flex items-center gap-1 text-[12px] opacity-60 hover:opacity-100 focus:opacity-100 group-hover:opacity-100" style={{ color: SUB }}>
                  <Pencil size={12} /> {goals.length > 0 ? t("purposeChange") : t("purposeAddGoals")}
                </button>
              )}
            </p>
          )}
        </div>
      )}
      {error && <p role="alert" className="m-0 mt-2 text-[12px]" style={{ color: ACCENT }}>{t("error", { error })}</p>}
    </section>
  );
}
