"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { releaseDreamAction } from "./release-actions";
import { publishProject } from "../../publish-actions";
import { unmarkProjectAbandoned } from "../../ownership-actions";

// "Släpp drömmen" vid Drömfasens grind (#618), for the founder: next to the
// gate's decision, not one of its outcomes. A released dream stays public,
// marked as looking for someone to drive it; others ask to take it over or
// copy it, and the founder picks (a site admin may after 30 days).
export default function ReleaseDream({
  slug,
  published,
  released,
}: {
  slug: string;
  published: boolean;
  released: { since: string; interested: number; adminInDays: number } | null;
}) {
  const t = useTranslations("ReleaseDream");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function release() {
    setError(null);
    start(async () => {
      if (!published) {
        const pub = await publishProject(slug);
        if ("error" in pub) {
          setError(pub.error === "missing" ? t("errorMissing") : t("error"));
          return;
        }
      }
      const res = await releaseDreamAction(slug, note);
      if ("error" in res) setError(t("error"));
      else {
        setOpen(false);
        router.refresh();
      }
    });
  }

  function takeBack() {
    if (!confirm(t("confirmTakeBack"))) return;
    setError(null);
    start(async () => {
      const res = await unmarkProjectAbandoned(slug);
      if ("error" in res) setError(t("error"));
      else router.refresh();
    });
  }

  if (released) {
    return (
      <section className="rounded-2xl border border-amber-300 bg-amber-50/60 p-4 text-sm text-dark-slate/80">
        <p className="font-semibold text-dark-slate">{t("releasedHeading")}</p>
        <p className="mt-1">{t("releasedBody", { since: released.since })}</p>
        <p className="mt-1">
          {t("interested", { count: released.interested })}{" "}
          {released.interested > 0 && (
            <Link href={`/projects/${slug}/edit`} className="font-medium text-coral hover:underline">
              {t("chooseLink")}
            </Link>
          )}
        </p>
        <p className="mt-1 text-xs text-dark-slate/55">
          {released.adminInDays > 0 ? t("adminLater", { days: released.adminInDays }) : t("adminNow")}
        </p>
        <button type="button" disabled={pending} onClick={takeBack} className="mt-3 rounded-full border border-dark-slate/20 px-3 py-1 text-xs font-medium text-dark-slate/70 hover:border-coral hover:text-coral disabled:opacity-50">
          {t("takeBack")}
        </button>
        {error && <p role="alert" className="mt-2 text-xs text-watermelon">{error}</p>}
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-dark-slate/10 bg-white p-4 text-sm text-dark-slate/80">
      <p className="font-semibold text-dark-slate">{t("heading")}</p>
      <p className="mt-1">{t("intro")}</p>
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="mt-3 rounded-full border border-dark-slate/20 px-3 py-1.5 text-xs font-medium text-dark-slate/70 hover:border-coral hover:text-coral">
          {t("open")}
        </button>
      ) : (
        <div className="mt-3 flex flex-col gap-2">
          <ul className="list-disc pl-5 text-xs text-dark-slate/70">
            <li>{t("pointPublic")}</li>
            <li>{t("pointChoose")}</li>
            <li>{t("pointCredit")}</li>
            {!published && <li className="font-medium text-dark-slate">{t("pointPublish")}</li>}
          </ul>
          <label className="text-xs text-dark-slate/70">
            {t("noteLabel")}
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500} className="mt-1 w-full rounded-md border border-muted-teal px-3 py-2 text-sm" />
          </label>
          <div className="flex gap-3">
            <button type="button" disabled={pending} onClick={release} className="rounded-lg bg-coral px-4 py-2 text-sm font-semibold text-white hover:bg-watermelon disabled:opacity-60">
              {pending ? t("working") : published ? t("confirm") : t("confirmPublish")}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="text-sm text-dark-slate/60 hover:text-dark-slate">
              {t("cancel")}
            </button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-xs text-watermelon">{error}</p>}
    </section>
  );
}
