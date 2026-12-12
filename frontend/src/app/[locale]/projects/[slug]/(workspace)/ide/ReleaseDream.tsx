"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { releaseDreamAction } from "./release-actions";
import { publishProject } from "../../publish-actions";
import { askToTakeOver, unmarkProjectAbandoned } from "../../ownership-actions";

// "Släpp drömmen" vid Drömfasens grind (#618), for the founder: next to the
// gate's decision, not one of its outcomes. A released dream stays public,
// marked as looking for someone to drive it; others ask to take it over or
// copy it. The founder picks or asks someone; if they ask nobody within a
// week, the token holders are asked in turn, then the first who asked gets it
// (#667, lib/dreamHandoverRules.ts).
export default function ReleaseDream({
  slug,
  published,
  released,
}: {
  slug: string;
  published: boolean;
  released: {
    since: string;
    interested: number;
    open: { name: string | null; askedBy: "FOUNDER" | "TOKENS"; until: string } | null;
    founderUntil: string | null;
    waitingForInterest: boolean;
    targets: { userId: string; name: string | null; interested: boolean }[];
  } | null;
}) {
  const t = useTranslations("ReleaseDream");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [target, setTarget] = useState("");

  function ask() {
    if (!target) return;
    setError(null);
    start(async () => {
      const res = await askToTakeOver(slug, target);
      if ("error" in res) setError(t("error"));
      else {
        setTarget("");
        router.refresh();
      }
    });
  }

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
        <p className="mt-1 text-xs text-dark-slate/65">
          {released.open
            ? t(released.open.askedBy === "FOUNDER" ? "statusOpenFounder" : "statusOpenTokens", { name: released.open.name ?? t("someone"), until: released.open.until })
            : released.founderUntil
              ? t("statusFounder", { until: released.founderUntil })
              : released.waitingForInterest
                ? t("statusWaiting")
                : t("statusNext")}
        </p>
        <div className="mt-3">
          <p className="text-xs font-medium text-dark-slate/75">{t("askLabel")}</p>
          {released.targets.length === 0 ? (
            <p className="mt-1 text-xs text-dark-slate/55">{t("askNobody")}</p>
          ) : (
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <select value={target} onChange={(e) => setTarget(e.target.value)} className="rounded-md border border-muted-teal bg-white px-2 py-1 text-sm">
                <option value="">{t("askChoose")}</option>
                {released.targets.map((p) => (
                  <option key={p.userId} value={p.userId}>
                    {p.interested ? t("askInterested", { name: p.name ?? t("someone") }) : p.name ?? t("someone")}
                  </option>
                ))}
              </select>
              <button type="button" disabled={pending || !target} onClick={ask} className="rounded-full bg-coral px-3 py-1 text-xs font-semibold text-white hover:bg-watermelon disabled:opacity-50">
                {t("askButton")}
              </button>
            </div>
          )}
          {released.open && released.targets.length > 0 && <p className="mt-1 text-xs text-dark-slate/50">{t("askReplaces")}</p>}
        </div>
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
