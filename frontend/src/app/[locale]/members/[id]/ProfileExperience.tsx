"use client";

// Experience that shows (PRD 4i): what the person is looking for, what they
// learned per project, and recommendations from people they worked with.
// The person edits their own words in place on their profile.

import { useState, useTransition } from "react";
import { Link } from "@/i18n/navigation";
import { useLocale, useTranslations } from "next-intl";
import { deleteRecommendation, setLesson, setLookingFor, setRecommendationHidden, writeRecommendation } from "./actions";

export function LookingFor({ value, isSelf }: { value: string | null; isSelf: boolean }) {
  const t = useTranslations("Recommendations");
  const [editing, setEditing] = useState(false);
  const [pending, start] = useTransition();
  if (!isSelf && !value) return null;
  if (editing) {
    return (
      <form
        action={(fd) => start(async () => { await setLookingFor(String(fd.get("lookingFor") ?? "")); setEditing(false); })}
        className="mt-2 flex flex-wrap items-center gap-2"
      >
        <input name="lookingFor" defaultValue={value ?? ""} maxLength={140} autoFocus placeholder={t("lookingForPlaceholder")}
          className="min-w-0 flex-1 rounded border border-muted-teal/50 px-3 py-1.5 text-sm" />
        <button type="submit" disabled={pending} className="rounded bg-coral px-3 py-1.5 text-sm font-semibold text-white hover:bg-watermelon disabled:opacity-50">{t("save")}</button>
        <button type="button" onClick={() => setEditing(false)} className="text-sm text-dark-slate/60">{t("cancel")}</button>
      </form>
    );
  }
  return (
    <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
      {value && <span className="rounded-full bg-seagrass/10 px-3 py-1 font-medium text-seagrass">{t("lookingFor", { text: value })}</span>}
      {isSelf && (
        <button onClick={() => setEditing(true)} className="text-xs font-medium text-dark-slate/50 hover:text-dark-slate">
          {value ? t("edit") : t("addLookingFor")}
        </button>
      )}
    </p>
  );
}

export function Lesson({ projectSlug, value, isSelf }: { projectSlug: string; value: string | null; isSelf: boolean }) {
  const t = useTranslations("Recommendations");
  const [editing, setEditing] = useState(false);
  const [pending, start] = useTransition();
  if (!isSelf && !value) return null;
  if (editing) {
    return (
      <form action={(fd) => start(async () => { await setLesson(projectSlug, String(fd.get("lesson") ?? "")); setEditing(false); })} className="mt-2 flex flex-col gap-2">
        <textarea name="lesson" rows={2} maxLength={500} defaultValue={value ?? ""} autoFocus placeholder={t("lessonPlaceholder")}
          className="rounded border border-muted-teal/50 px-3 py-2 text-sm" />
        <div className="flex gap-2">
          <button type="submit" disabled={pending} className="rounded bg-coral px-3 py-1 text-sm font-semibold text-white hover:bg-watermelon disabled:opacity-50">{t("save")}</button>
          <button type="button" onClick={() => setEditing(false)} className="text-sm text-dark-slate/60">{t("cancel")}</button>
        </div>
      </form>
    );
  }
  return (
    <div className="mt-2 text-sm">
      {value && <p className="text-dark-slate/80"><b className="text-dark-slate">{t("lessonLabel")}</b> {value}</p>}
      {isSelf && (
        <button onClick={() => setEditing(true)} className="text-xs font-medium text-dark-slate/50 hover:text-dark-slate">
          {value ? t("edit") : t("addLesson")}
        </button>
      )}
    </div>
  );
}

type Rec = {
  id: string; text: string; at: string; hidden: boolean;
  author: { id: string; name: string | null; showProfile: boolean };
  project: { slug: string; title: string } | null;
};

export function Recommendations({ recipientId, recipientName, items, isSelf, viewerId, writable }: {
  recipientId: string; recipientName: string; items: Rec[]; isSelf: boolean; viewerId: string | null;
  writable: { id: string; title: string }[];
}) {
  const t = useTranslations("Recommendations");
  const locale = useLocale();
  const [writing, setWriting] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  if (!items.length && !writable.length && !isSelf) return null;
  return (
    <section id="rekommendationer" className="mb-8 scroll-mt-24">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-sm font-medium uppercase tracking-wide text-dark-slate/60">{t("heading")}</h2>
        {writable.length > 0 && !writing && (
          <button onClick={() => setWriting(true)} className="text-sm font-medium text-coral hover:underline">{t("write")}</button>
        )}
      </div>
      {writing && (
        <form
          action={(fd) => start(async () => {
            const res = await writeRecommendation(recipientId, String(fd.get("projectId")), String(fd.get("text") ?? ""));
            if ("error" in res) { setError(t(`error.${res.error}`)); return; }
            setError(null); setWriting(false);
          })}
          className="mb-3 flex flex-col gap-2 rounded-lg border border-muted-teal/40 bg-white p-4"
        >
          <p className="text-xs text-dark-slate/60">{t("writeIntro", { name: recipientName })}</p>
          <select name="projectId" className="rounded border border-muted-teal/50 bg-white px-2 py-1.5 text-sm">
            {writable.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
          <textarea name="text" rows={4} maxLength={800} required placeholder={t("writePlaceholder")} className="rounded border border-muted-teal/50 px-3 py-2 text-sm" />
          {error && <p className="text-xs text-watermelon">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" disabled={pending} className="rounded bg-coral px-4 py-1.5 text-sm font-semibold text-white hover:bg-watermelon disabled:opacity-50">{t("send")}</button>
            <button type="button" onClick={() => setWriting(false)} className="text-sm text-dark-slate/60">{t("cancel")}</button>
          </div>
        </form>
      )}
      {!items.length ? (
        <p className="text-sm text-dark-slate/50">{isSelf ? t("emptySelf") : t("empty")}</p>
      ) : (
        <div className="flex flex-col gap-3">
          {items.map((r) => (
            <blockquote key={r.id} className={`rounded-lg border border-muted-teal/40 bg-white p-4 ${r.hidden ? "opacity-60" : ""}`}>
              <p className="whitespace-pre-line text-sm text-dark-slate">&ldquo;{r.text}&rdquo;</p>
              <footer className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-dark-slate/60">
                <span>
                  —{" "}
                  {r.author.showProfile
                    ? <Link href={`/members/${r.author.id}`} className="font-semibold text-dark-slate hover:underline">{r.author.name ?? t("someone")}</Link>
                    : <b className="text-dark-slate">{r.author.name ?? t("someone")}</b>}
                  {r.project && <> {t("inProject")} <Link href={`/projects/${r.project.slug}`} className="hover:underline">{r.project.title}</Link></>}
                  {" · "}{new Date(r.at).toLocaleDateString(locale, { timeZone: "Europe/Stockholm", month: "long", year: "numeric" })}
                </span>
                {r.hidden && <span className="rounded bg-dry-sage px-1.5 py-0.5">{t("hiddenBadge")}</span>}
                {isSelf && (
                  <button disabled={pending} onClick={() => start(() => setRecommendationHidden(r.id, !r.hidden))} className="font-medium text-dark-slate/50 hover:text-dark-slate">
                    {r.hidden ? t("show") : t("hide")}
                  </button>
                )}
                {viewerId === r.author.id && (
                  <button disabled={pending} onClick={() => { if (confirm(t("deleteConfirm"))) start(() => deleteRecommendation(r.id)); }} className="text-dark-slate/40 hover:text-watermelon">
                    {t("delete")}
                  </button>
                )}
              </footer>
            </blockquote>
          ))}
        </div>
      )}
    </section>
  );
}
