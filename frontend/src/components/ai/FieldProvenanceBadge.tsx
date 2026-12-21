"use client";

import { useEffect, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import type { FieldAuthor } from "@prisma/client";
import type { ProvenanceInfo, ProvenanceEntity } from "@/lib/fieldProvenance";
import { confirmAiGuess, recordTest, removeTest, unconfirmField } from "@/lib/actions/fieldProvenance";
import { METHOD_MAX, TEST_OUTCOMES, methodStatus, type FieldTest, type MethodStatus, type TestOutcome } from "@/lib/fieldTestRules";

/**
 * One label per field with its method status (Blueprint "Statusregler"):
 * Utkast, Antagande, Testat or Valt. An empty field has no label. How the
 * text came about (Drömguiden, AI, the founder's confirmation) is shown as
 * information next to the status, never as a status of its own.
 * For those who may edit, the label opens the next step:
 * - Utkast → "Stämmer" makes it the team's assumption (Antagande).
 * - Antagande → "Registrera test" records what was done and the outcome
 *   (Testat), or back to Utkast.
 * - Testat → a new test, or remove the test (recorded by mistake).
 * A test belongs to the text it tested: change the text and the field is an
 * Utkast again, with the test shown as the earlier version's.
 */
export default function FieldProvenanceBadge({
  projectSlug,
  entity,
  field,
  info,
  value,
  hasContent,
  canEdit,
  chosen = false,
  onStatusChange,
}: {
  projectSlug: string;
  entity: ProvenanceEntity;
  field: string;
  info: ProvenanceInfo | undefined;
  /** The field's text, so a test is matched to its version. */
  value?: string | readonly unknown[] | null;
  /** For callers without the text (it counts as content when true). */
  hasContent?: boolean;
  canEdit: boolean;
  /** A choice, not an assumption (the global goals): Valt. */
  chosen?: boolean;
  onStatusChange?: (status: MethodStatus) => void;
}) {
  const t = useTranslations("FieldProvenance");
  const [confirmed, setConfirmed] = useState(info?.status === "VET" || !!info?.confirmedByFounder);
  const [byFounder, setByFounder] = useState(!!info?.confirmedByFounder && info?.status !== "VET");
  const [author, setAuthor] = useState<FieldAuthor | undefined>(info?.author);
  const [test, setTest] = useState<FieldTest | undefined>(info?.test);
  const [open, setOpen] = useState(false);
  const [testing, setTesting] = useState(false);
  const [outcome, setOutcome] = useState<TestOutcome | null>(null);
  const [method, setMethod] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    setConfirmed(info?.status === "VET" || !!info?.confirmedByFounder);
    setByFounder(!!info?.confirmedByFounder && info?.status !== "VET");
    setAuthor(info?.author);
    setTest(info?.test);
  }, [info?.status, info?.confirmedByFounder, info?.author, info?.test]);

  const text = value !== undefined ? value : hasContent ? "x" : null;
  const statusInput = { status: confirmed ? ("VET" as const) : ("ANTAR" as const), confirmedByFounder: byFounder, test };
  // Without the text (hasContent only), a test can't be matched to its
  // version: treat a recorded test as current.
  const status: MethodStatus =
    value === undefined && hasContent && test && !chosen ? "tested" : methodStatus(text, statusInput, { chosen });
  if (status === "empty") return null;

  // A recorded test that no longer matches the text is the earlier version's.
  const earlier = status !== "tested" ? (info?.earlierTest ?? test) : undefined;
  const fromGuide = !!info?.fromGuide && status === "draft";
  // Tests are about the documents' content (canvas, value proposition,
  // impact model), not the project's title or summary.
  const testable = entity !== "project";
  const aiDraft = author === "AI" && status === "draft";

  function apply(next: { confirmed: boolean; byFounder?: boolean; test?: FieldTest; author?: FieldAuthor }, action: () => Promise<unknown>) {
    const prev = { confirmed, byFounder, test, author };
    const nextStatus = methodStatus(text, { status: next.confirmed ? "VET" : "ANTAR", confirmedByFounder: next.byFounder, test: next.test }, { chosen });
    setConfirmed(next.confirmed);
    setByFounder(!!next.byFounder);
    setTest(next.test);
    if (next.author) setAuthor(next.author);
    setOpen(false);
    setTesting(false);
    onStatusChange?.(nextStatus);
    startTransition(async () => {
      try {
        await action();
      } catch {
        setConfirmed(prev.confirmed);
        setByFounder(prev.byFounder);
        setTest(prev.test);
        setAuthor(prev.author);
        onStatusChange?.(status);
      }
    });
  }

  const confirm = () => apply({ confirmed: true, test, author: author === "AI" ? "AI_EDITED" : author }, () => confirmAiGuess(projectSlug, entity, field));
  const backToDraft = () => apply({ confirmed: false, test: undefined }, () => unconfirmField(projectSlug, entity, field));
  const dropTest = () => apply({ confirmed: true, byFounder, test: undefined }, () => removeTest(projectSlug, entity, field));

  function saveTest() {
    if (!outcome) return setError(t("testOutcomeRequired"));
    if (!method.trim()) return setError(t("testMethodRequired"));
    setError(null);
    startTransition(async () => {
      const res = await recordTest(projectSlug, entity, field, outcome, method);
      if (!res.ok) {
        setError(t(`testError_${res.error}`));
        return;
      }
      setTest(res.test);
      setConfirmed(true);
      if (author === "AI") setAuthor("AI_EDITED");
      setTesting(false);
      setOpen(false);
      setOutcome(null);
      setMethod("");
      onStatusChange?.("tested");
    });
  }

  const label =
    status === "tested"
      ? `${t("tested")} · ${t(`outcome_${test!.outcome}`)}`
      : status === "assumption"
        ? byFounder
          ? t("assumptionByFounder")
          : t("assumption")
        : status === "chosen"
          ? t("chosen")
          : fromGuide
            ? t("draftFromGuide")
            : aiDraft
              ? t("draftAi")
              : t("draft");
  const hint =
    status === "tested"
      ? t("testedHint", { method: test!.method, date: test!.at.slice(0, 10) })
      : status === "assumption"
        ? byFounder
          ? t("assumptionByFounderHint")
          : t("assumptionHint")
        : status === "chosen"
          ? t("chosenHint")
          : fromGuide
            ? t("draftFromGuideHint")
            : aiDraft
              ? t("draftAiHint")
              : t("draftHint");
  const pillClass = {
    draft: "bg-white text-dark-slate/75 border-dark-slate/30",
    assumption: "bg-[#EAF0FA] text-[#2F5594] border-[#4A72B0]/50",
    tested: "bg-seagrass/15 text-[#2F6B45] border-seagrass/50",
    chosen: "bg-white text-dark-slate/80 border-dark-slate/30",
    empty: "",
  }[status];
  const pill = `inline-flex min-h-6 items-center gap-1 rounded-full border px-1.5 py-px text-[10px] font-medium ${pillClass}`;
  const mark = status === "tested" || status === "chosen" ? <span aria-hidden>✓</span> : null;
  const earlierLine = earlier ? (
    <span className="text-[10px] text-secondary-ink" title={earlier.method}>
      {t("earlierTest", { outcome: t(`outcome_${earlier.outcome}`), date: earlier.at.slice(0, 10) })}
    </span>
  ) : null;

  if (!canEdit || status === "chosen") {
    return (
      <span className="inline-flex flex-wrap items-center gap-1">
        <span className={pill} title={hint}>
          {mark}
          {label}
        </span>
        {earlierLine}
      </span>
    );
  }

  const small = "rounded-full px-1.5 py-px text-[10px] font-semibold disabled:opacity-50";
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <button
        type="button"
        onClick={() => {
          setOpen((o) => !o);
          setTesting(false);
          setError(null);
        }}
        disabled={pending}
        aria-expanded={open}
        title={hint}
        className={`${pill} transition-colors disabled:opacity-50`}
      >
        {mark}
        {label}
        <span aria-hidden>▾</span>
      </button>
      {earlierLine}
      {open && !testing && (
        <span className="inline-flex flex-wrap items-center gap-1">
          {status === "draft" && (
            <button type="button" onClick={confirm} disabled={pending} title={t("confirmHint")} className={`${small} bg-[#4A72B0] text-white hover:opacity-90`}>
              {t("confirm")}
            </button>
          )}
          {testable && (status === "assumption" || status === "tested") && (
            <button type="button" onClick={() => setTesting(true)} disabled={pending} title={t("recordTestHint")} className={`${small} bg-seagrass text-white hover:opacity-90`}>
              {status === "tested" ? t("recordNewTest") : t("recordTest")}
            </button>
          )}
          {status === "tested" && (
            <button type="button" onClick={dropTest} disabled={pending} title={t("removeTestHint")} className={`${small} border border-muted-teal/60 bg-white text-dark-slate/70 hover:bg-dry-sage/20`}>
              {t("removeTest")}
            </button>
          )}
          {status === "assumption" && (
            <button type="button" onClick={backToDraft} disabled={pending} title={t("backToDraftHint")} className={`${small} border border-muted-teal/60 bg-white text-dark-slate/70 hover:bg-dry-sage/20`}>
              {t("backToDraft")}
            </button>
          )}
        </span>
      )}
      {open && testing && (
        <span className="mt-1 flex w-full flex-col gap-1.5 rounded-lg border border-muted-teal/40 bg-white p-2 text-[11px] text-dark-slate">
          <span className="font-semibold">{t("testHeading")}</span>
          <span className="text-secondary-ink">{t("testIntro")}</span>
          <span role="radiogroup" aria-label={t("testOutcomeLabel")} className="flex flex-wrap gap-1">
            {TEST_OUTCOMES.map((o) => (
              <button
                key={o}
                type="button"
                role="radio"
                aria-checked={outcome === o}
                onClick={() => setOutcome(o)}
                className={`rounded-full border px-2 py-0.5 ${outcome === o ? "border-seagrass bg-seagrass/15 font-semibold" : "border-muted-teal/50 bg-white"}`}
              >
                {t(`outcome_${o}`)}
              </button>
            ))}
          </span>
          <label className="flex flex-col gap-0.5">
            <span>{t("testMethodLabel")}</span>
            <textarea
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              maxLength={METHOD_MAX}
              rows={2}
              placeholder={t("testMethodPlaceholder")}
              className="rounded border border-muted-teal/50 p-1 text-[12px]"
            />
          </label>
          {error && <span className="text-watermelon">{error}</span>}
          <span className="flex gap-1">
            <button type="button" onClick={saveTest} disabled={pending} className={`${small} bg-seagrass text-white`}>
              {t("saveTest")}
            </button>
            <button type="button" onClick={() => setTesting(false)} disabled={pending} className={`${small} border border-muted-teal/60 bg-white text-dark-slate/70`}>
              {t("cancel")}
            </button>
          </span>
        </span>
      )}
    </span>
  );
}
