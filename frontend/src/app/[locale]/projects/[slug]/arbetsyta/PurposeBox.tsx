"use client";

// Vision, mission, mål (#435 del 2): what the whole path is for, above it.
// The team writes them; a visitor sees what's written, and nothing when
// nothing is. Saved when you leave the field, through savePurpose.

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Compass, Eye, Pencil, Target } from "lucide-react";
import { savePurpose, type PurposeField } from "./plan-actions";

const INK = "#1B1F1D";
const SUB = "#6B726E";
const LINE = "#E4E4DF";
const ACCENT = "#E8531F";

export type Purpose = Record<PurposeField, string>;

export default function PurposeBox({ slug, purpose, canEdit, solo }: { slug: string; purpose: Purpose; canEdit: boolean; solo: boolean }) {
  const t = useTranslations("WorkspacePath");
  const router = useRouter();
  const [values, setValues] = useState<Purpose>(purpose);
  const [editing, setEditing] = useState<PurposeField | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const items = [
    { key: "vision" as const, Icon: Eye },
    { key: "mission" as const, Icon: Compass },
    { key: "goals" as const, Icon: Target },
  ].filter((i) => canEdit || values[i.key]);
  if (items.length === 0) return null;

  const save = (key: PurposeField, value: string) => {
    const text = value.trim();
    setEditing(null);
    if (text === values[key]) return;
    const before = values[key];
    setValues((v) => ({ ...v, [key]: text }));
    startTransition(async () => {
      const res = await savePurpose(slug, key, text);
      if (!res.ok) { setValues((v) => ({ ...v, [key]: before })); setError(res.error); return; }
      setError(null);
      router.refresh();
    });
  };

  return (
    <section className="mb-7">
      <div className={`grid gap-3 ${items.length === 3 ? "sm:grid-cols-3" : items.length === 2 ? "sm:grid-cols-2" : ""}`}>
        {items.map(({ key, Icon }) => {
          const value = values[key];
          const title = t(`purpose_${key}`);
          return (
            <div key={key} className="flex flex-col rounded-2xl border bg-white p-4" style={{ borderColor: LINE, color: INK }}>
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-full" style={{ background: `${ACCENT}18`, color: ACCENT }}><Icon size={15} /></span>
                <h2 className="m-0 flex-1 text-[14px] font-extrabold">{title}</h2>
                {canEdit && editing !== key && (
                  <button onClick={() => setEditing(key)} aria-label={t("purposeEdit", { title })} className="rounded-md p-1" style={{ color: SUB }}><Pencil size={13} /></button>
                )}
              </div>
              {editing === key ? (
                <>
                  <textarea
                    autoFocus
                    defaultValue={value}
                    placeholder={t(`purposeHint_${key}`, { solo: String(solo) })}
                    rows={key === "goals" ? 4 : 3}
                    maxLength={2000}
                    aria-label={title}
                    className="mt-2 w-full resize-none rounded-lg border p-2 text-[13px] outline-none focus:border-[#B9B5AC]"
                    style={{ borderColor: LINE }}
                    onBlur={(e) => save(key, e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Escape") setEditing(null); }}
                  />
                  <p className="m-0 mt-1 text-[11px]" style={{ color: SUB }}>{key === "goals" ? t("purposeGoalsNote") : t("purposeSaveNote")}</p>
                </>
              ) : value ? (
                key === "goals" ? (
                  <ul className="m-0 mt-2 flex list-none flex-col gap-1 p-0 text-[13px] leading-snug">
                    {value.split("\n").map((g) => g.replace(/^\s*[-•*]\s*/, "").trim()).filter(Boolean).map((g, i) => (
                      <li key={i} className="flex gap-2"><span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: ACCENT }} />{g}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="m-0 mt-2 whitespace-pre-line text-[13px] leading-snug">{value}</p>
                )
              ) : (
                <button onClick={() => setEditing(key)} className="mt-2 text-left text-[13px] italic" style={{ color: SUB }}>{t(`purposeHint_${key}`, { solo: String(solo) })}</button>
              )}
            </div>
          );
        })}
      </div>
      {error && <p role="alert" className="m-0 mt-2 text-[12px]" style={{ color: ACCENT }}>{t("error", { error })}</p>}
    </section>
  );
}
