"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { previewStepDone, setStepDone, type StepDonePreview } from "./actions";

// "Klar", at the bottom of each Idé step, at the right of the step's action
// row (StepActions) — so it renders row items: the button in the last
// column, and anything longer (the preview, a note) on a full line. Marks the
// step done everywhere it shows (header bar, step status, phase gate, guide).
// With open cards, "Klar" first shows what would happen to each (moved to
// Done, sent to another lead, or left because of subtasks) and who gets what
// tokens, with the move's own rules; the lead then approves exactly that, or
// marks only the step. If anything changed before the confirmation, nothing
// happens and the new preview is shown (Codex, 1e30ee99). A done step shows
// "Steget är klart" with an Ångra that only un-marks the step.
// `auto`: done because the work itself shows it (e.g. every impact model
// field filled), not by a click — there's nothing to undo then.
export default function StepDone({ slug, stepKey, done, auto, openCards }: { slug: string; stepKey: string; done: boolean; auto: boolean; openCards: number }) {
  const t = useTranslations("StepDone");
  const router = useRouter();
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, startTransition] = useTransition();
  const [preview, setPreview] = useState<StepDonePreview | null>(null);
  const [changed, setChanged] = useState(false);

  function ask() {
    setNote(null);
    setChanged(false);
    startTransition(async () => {
      const res = await previewStepDone(slug, stepKey);
      if ("error" in res) return setNote({ text: res.error, error: true });
      if (res.cards.length === 0) return set(true, false);
      setPreview(res);
    });
  }

  function set(next: boolean, moveCards: boolean) {
    setNote(null);
    startTransition(async () => {
      const res = await setStepDone(slug, stepKey, next, next && moveCards, preview?.signature);
      if ("error" in res) {
        setNote({ text: res.error, error: true });
        return;
      }
      if ("changed" in res) {
        if (res.partial) {
          // A card changed while the others were being approved: the step is
          // done and those cards moved; the changed one stayed, unpaid.
          setPreview(null);
          setChanged(false);
          setNote({ text: t("partial", { moved: res.partial.moved + res.partial.toReview }), error: true });
          router.refresh();
          return;
        }
        // Something changed after the preview: show what holds now, approve again.
        setPreview(res.changed);
        setChanged(true);
        return;
      }
      setPreview(null);
      setChanged(false);
      const parts = [
        res.moved > 0 ? t("moved", { count: res.moved }) : null,
        res.toReview > 0 ? t("toReview", { count: res.toReview }) : null,
      ].filter(Boolean);
      if (res.notMoved.length > 0) setNote({ text: t("notMoved", { titles: res.notMoved.join(", ") }), error: true });
      else if (parts.length) setNote({ text: parts.join(" "), error: false });
      router.refresh();
    });
  }

  const tasksHref = `/projects/${slug}/tasks?steg=${stepKey}&fran=steg`;

  if (done) {
    return (
      <>
        <span className="col-start-3 flex flex-wrap items-center justify-self-end gap-2">
          <p className="inline-flex items-center gap-2 rounded-full bg-seagrass/10 px-4 py-2 text-sm font-semibold text-seagrass">
            <span aria-hidden className="flex h-5 w-5 items-center justify-center rounded-full bg-seagrass text-[11px] text-white">✓</span>
            {t("isDone")}
            {openCards > 0 && (
              <>
                {" · "}
                <Link href={tasksHref} className="underline underline-offset-2">{t("cardsLeft", { count: openCards })}</Link>
              </>
            )}
          </p>
          {!auto && (
            <button type="button" onClick={() => set(false, false)} disabled={pending} title={t("undoHint")} className="text-xs text-dark-slate/50 hover:text-dark-slate">
              {t("undo")}
            </button>
          )}
        </span>
        {!auto && <p className="col-span-3 text-right text-[11px] text-dark-slate/45">{t("undoHint")}</p>}
        {note && <p className={`col-span-3 text-center text-xs ${note.error ? "text-watermelon" : "text-dark-slate/60"}`}>{note.text}</p>}
      </>
    );
  }

  const toDone = preview?.cards.filter((c) => c.outcome === "done").length ?? 0;
  const toReviewCount = preview?.cards.filter((c) => c.outcome === "review").length ?? 0;
  const movable = toDone + toReviewCount;
  // Shares split between several people can have decimals: say they're rounded.
  const rounded = preview?.cards.some((c) => c.payouts.some((p) => !Number.isInteger(p.tokens))) ?? false;

  return (
    <>
      <button
        type="button"
        onClick={() => (openCards > 0 ? ask() : set(true, false))}
        disabled={pending || !!preview}
        aria-expanded={openCards > 0 ? !!preview : undefined}
        data-main-action
        className="col-start-3 inline-flex items-center gap-2 justify-self-end rounded-full bg-seagrass px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-seagrass/90 disabled:opacity-60"
      >
        <span aria-hidden>✓</span>
        {pending ? t("saving") : t("markDone")}
      </button>
      {preview && (
        <div role="group" aria-label={t("previewTitle")} className="col-span-3 rounded-xl border border-seagrass/30 bg-seagrass/5 p-4 text-sm text-dark-slate">
          <p className="m-0 font-semibold">{t("previewTitle")}</p>
          {changed && <p role="alert" className="m-0 mt-1 rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">{t("changed")}</p>}
          <p className="m-0 mt-1 text-xs text-dark-slate/65">{t("previewIntro", { count: preview.cards.length })}</p>
          <ul className="m-0 mt-3 flex list-none flex-col gap-2 p-0">
            {preview.cards.map((c) => (
              <li key={c.id} className="rounded-lg bg-white px-3 py-2">
                <span className="block font-medium">{c.title}</span>
                <span className="block text-xs text-dark-slate/55">{t("column", { column: t(`col.${c.column}` as "col.TODO") })}</span>
                {c.outcome === "done" ? (
                  <ul className="m-0 mt-1 list-none p-0 text-xs text-dark-slate/70">
                    {c.payouts.map((p, i) => (
                      <li key={i}>{t(`payout.${p.kind}`, { name: p.name ?? t("unnamed"), tokens: p.tokens })}</li>
                    ))}
                  </ul>
                ) : (
                  <span className="mt-1 block text-xs text-dark-slate/70">{t(`outcome.${c.outcome}`)}</span>
                )}
                {(c.awaitingDecision || c.needsHelp) && (
                  <span className="mt-1 block text-xs font-semibold text-amber-800">
                    {[c.awaitingDecision && t("awaiting"), c.needsHelp && t("needsHelp")].filter(Boolean).join(" · ")}
                  </span>
                )}
              </li>
            ))}
          </ul>
          {rounded && <p className="m-0 mt-2 text-xs text-dark-slate/55">{t("rounded")}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            {movable > 0 && (
              <button type="button" onClick={() => set(true, true)} disabled={pending} className="rounded-full bg-seagrass px-4 py-2 text-sm font-semibold text-white hover:bg-seagrass/90 disabled:opacity-60">
                {toReviewCount > 0
                  ? toDone > 0
                    ? t("approveAndReview", { count: toDone, review: toReviewCount })
                    : t("sendToReview", { count: toReviewCount })
                  : t("approveAndMove", { count: toDone })}
              </button>
            )}
            <button type="button" onClick={() => set(true, false)} disabled={pending} aria-describedby={`step-only-${stepKey}`} className="rounded-full border border-dark-slate/20 bg-white px-4 py-2 text-sm font-semibold text-dark-slate hover:border-seagrass">
              {t("stepOnly")}
            </button>
            <button type="button" onClick={() => { setPreview(null); setChanged(false); }} disabled={pending} className="px-2 py-2 text-sm text-dark-slate/60 hover:text-dark-slate">
              {t("cancel")}
            </button>
          </div>
          <p id={`step-only-${stepKey}`} className="m-0 mt-2 text-xs text-dark-slate/55">{t("stepOnlyHint")}</p>
        </div>
      )}
      {note && <p className={`col-span-3 text-center text-xs ${note.error ? "text-watermelon" : "text-dark-slate/60"}`}>{note.text}</p>}
    </>
  );
}

// The row under a step: its AI button in the middle, "Klar" at the right.
export function StepActions({ children }: { children: React.ReactNode }) {
  return <div className="mt-6 grid grid-cols-[1fr_auto_1fr] items-center gap-x-3 gap-y-2">{children}</div>;
}
