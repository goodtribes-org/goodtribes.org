"use client";

// A decision, opened from the timeline (#380). It holds from the moment it's
// taken: members can support it, ask, or object, and the one who decided
// answers (or changes it). A meter shows how close objections are to a third
// of the project's tokens — the line where it becomes a vote.

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useDialogFocus } from "@/lib/useDialogFocus";
import { useLocale, useTranslations } from "next-intl";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import OpenNote from "@/components/OpenNote";
import { useOnePlace } from "@/components/workspace/WorkspaceMode";
import { Link, useRouter } from "@/i18n/navigation";
import type { DecisionTarget, DecisionView } from "@/lib/decisions";
import { answerToDecision, cardFromDecision, loadDecision, reactToDecision, supportDecision, updateDecision, vetoDecision } from "./decision-actions";

const GREEN = "#2F6B35";
const RED = "#B42318";
const BLUE = "#12486C";

type Mode = "COMMENT" | "QUESTION" | "OBJECTION" | "ANSWER" | "VETO";
const VETO_COLOR = "#5B3E8C";

// name (#1073): what the list calls it, for a gate decision, which has no words of its own.
// slot (#1073): the right column to stand in, beside the timeline, instead of over it.
export default function DecisionDialog({ slug, target, onClose, slot = null, name }: { slug: string; target: DecisionTarget; onClose: () => void; slot?: HTMLElement | null; name?: string }) {
  const t = useTranslations("Decisions");
  const to = useTranslations("OnePlace.decisions");
  const onePlace = useOnePlace();
  const locale = useLocale();
  const day = (d: string) => (onePlace ? new Date(d).toLocaleDateString(locale === "en" ? "en-GB" : "sv-SE", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : d);
  const router = useRouter();
  const [view, setView] = useState<DecisionView | null>(null);
  const [failed, setFailed] = useState(false);
  const [mode, setMode] = useState<Mode>("COMMENT");
  const [text, setText] = useState("");
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState("");
  const [why, setWhy] = useState("");
  const [cardTitle, setCardTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const reload = useCallback(() => {
    loadDecision(target)
      .then((v) => {
        if (!v) return setFailed(true);
        setView(v);
        if (v.canAnswer && v.openObjections > 0) setMode((m) => (m === "COMMENT" ? "ANSWER" : m));
      })
      .catch(() => setFailed(true));
  }, [target]);

  useEffect(() => reload(), [reload]);

  // A real modal (Codex, f053e24b): focus in, Tab kept inside, Escape
  // closes, and focus back to what opened it. Opened from a link (a
  // notification, the support's waiting decisions), it goes to the
  // decision's own row in the timeline, or else the page's heading.
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef, onClose, () => {
    const key = "decisionId" in target && target.decisionId ? `beslut:${target.decisionId}` : "gateDecisionId" in target && target.gateDecisionId ? `grind:${target.gateDecisionId}` : null;
    const row = key ? document.querySelector<HTMLElement>(`[data-decision-target="${CSS.escape(key)}"]`) : null;
    if (row?.offsetParent) return row;
    const heading = document.querySelector<HTMLElement>("main h1");
    if (heading && !heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
    return heading;
  }, !!slot);

  function run(action: () => Promise<{ ok: boolean; reason?: string }>, after?: () => void) {
    setError(null);
    start(async () => {
      const res = await action();
      if (!res.ok) return setError(t(`error.${res.reason ?? "invalid"}`));
      after?.();
      reload();
      router.refresh();
    });
  }

  function send() {
    const body = text.trim();
    if (!body || !view) return;
    if (mode === "VETO") {
      if ("decisionId" in target) run(() => vetoDecision(slug, target.decisionId, body), () => { setText(""); setMode("COMMENT"); });
      return;
    }
    if (mode === "ANSWER") run(() => answerToDecision(slug, target, body), () => { setText(""); setMode("COMMENT"); });
    else run(() => reactToDecision(slug, target, mode, body), () => { setText(""); setMode("COMMENT"); });
  }

  const KIND: Record<string, { label: string; bg: string; fg: string } | null> = {
    COMMENT: null,
    QUESTION: { label: t("kind.QUESTION"), bg: "#EEF3F8", fg: BLUE },
    OBJECTION: { label: t("kind.OBJECTION"), bg: "#FBE9E7", fg: RED },
    ANSWER: { label: t("kind.ANSWER"), bg: "#E7F3E8", fg: GREEN },
    CHANGE: { label: t("kind.CHANGE"), bg: "#FDEEE7", fg: "#C2410C" },
    VETO: { label: t("kind.VETO"), bg: "#EFEAF7", fg: VETO_COLOR },
  };
  // Grundarens veto (#917): what the founder chose, said on every project decision.
  const vetoLine = !view?.founderVeto
    ? null
    : view.vetoed
      ? t("veto.vetoed")
      : view.founderVeto.mode === "WHILE_MAJORITY"
        ? t(view.founderVeto.holds ? "veto.WHILE_MAJORITY_holds" : "veto.WHILE_MAJORITY_off")
        : t(`veto.${view.founderVeto.mode}`);

  const box = (
    <div className={slot ? "contents" : "fixed inset-0 z-[70] flex items-end justify-center bg-[rgba(37,51,49,.18)] sm:items-center"} onClick={slot ? undefined : onClose}>
      <div
        ref={dialogRef}
        role={slot ? "region" : "dialog"}
        aria-modal={slot ? undefined : "true"}
        data-decision-beside={slot ? "" : undefined}
        tabIndex={-1}
        aria-label={name ?? view?.title ?? t("label")}
        data-decision=""
        className={`flex w-full flex-col overflow-hidden bg-white text-dark-slate focus:outline-none ${slot ? "max-h-[calc(var(--column-h,100vh)-24px)] rounded-[22px]" : "max-h-[88dvh] max-w-lg rounded-t-2xl shadow-[0_24px_60px_-16px_rgba(37,51,49,.3)] sm:rounded-2xl"}`}
        onClick={(e) => e.stopPropagation()}
      >
        {!view ? (
          <div className="flex items-center justify-between p-5 text-sm text-dark-slate/60">
            {failed ? t("notFound") : t("loading")}
            <button type="button" onClick={onClose} aria-label={t("close")} className="text-xl leading-none">×</button>
          </div>
        ) : (
          <>
            <div className="border-b border-[#E4E4DF] px-5 py-4">
              <div className="flex items-center gap-2">
                <span className="rounded-full px-2 py-0.5 text-[11px] font-bold text-white" style={{ background: BLUE }}>{view.gate ? t("gate") : t("decision")}</span>
                <span className="text-xs text-dark-slate/60">{day(view.date)}</span>
                <button type="button" onClick={onClose} aria-label={t("close")} className="ml-auto text-xl leading-none text-dark-slate/50 hover:text-dark-slate">×</button>
              </div>
              {editing ? (
                <div className="mt-2 space-y-2">
                  <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} className="w-full rounded-lg border border-[#E4E4DF] px-3 py-2 text-base font-bold outline-none focus:border-[#E8531F]" />
                  <textarea value={why} onChange={(e) => setWhy(e.target.value)} rows={2} maxLength={2000} placeholder={t("whyPlaceholder")} className="w-full resize-none rounded-lg border border-[#E4E4DF] px-3 py-2 text-sm outline-none focus:border-[#E8531F]" />
                  <div className="flex gap-2">
                    <button type="button" disabled={pending || !title.trim()} onClick={() => "decisionId" in target && run(() => updateDecision(slug, target.decisionId, { title, why }), () => setEditing(false))} className="rounded-full bg-[#E8531F] px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-40">
                      {t("saveChange")}
                    </button>
                    <button type="button" onClick={() => setEditing(false)} className="rounded-full border border-[#E4E4DF] px-4 py-1.5 text-sm">{t("cancel")}</button>
                  </div>
                  <p className="m-0 text-xs text-dark-slate/60">{t("changeHint")}</p>
                </div>
              ) : (
                <>
                  <h2 className="m-0 mt-2 text-xl font-bold" style={onePlace ? { fontFamily: newHomeDisplayFont.style.fontFamily, fontWeight: 600 } : undefined}>{name ?? view.title}</h2>
                  {view.why && <p className="m-0 mt-1 whitespace-pre-wrap text-sm text-dark-slate/70">{view.why}</p>}
                  {view.rethinkId && <Link href={`/projects/${slug}/tankt-om/${view.rethinkId}`} className="mt-1 inline-flex min-h-11 items-center text-[15px] font-semibold text-dark-slate underline underline-offset-4">{t("rethink")}</Link>}
                </>
              )}
              <p className="m-0 mt-2 text-xs text-dark-slate/60">
                {t("decidedBy", { name: view.decidedBy.name ?? "?" })}
                {view.canAnswer && !view.gate && !editing && (
                  <>
                    {" · "}
                    <button type="button" onClick={() => { setTitle(view.title); setWhy(view.why ?? ""); setEditing(true); }} className="font-semibold text-[#C2410C] hover:underline">
                      {t("change")}
                    </button>
                  </>
                )}
              </p>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4">
              <div className="flex flex-wrap gap-2 text-sm">
                <button
                  type="button"
                  disabled={!view.canReact || pending}
                  onClick={() => run(() => supportDecision(slug, target))}
                  aria-pressed={view.mySupport}
                  className="rounded-full border px-3 py-1 disabled:cursor-default"
                  style={view.mySupport ? { borderColor: GREEN, background: "#E7F3E8", color: GREEN, fontWeight: 600 } : { borderColor: "#E4E4DF" }}
                >
                  👍 {t("support")} {view.support}
                </button>
                {view.canReact && (
                  <>
                    <button type="button" onClick={() => setMode("QUESTION")} className="rounded-full border px-3 py-1" style={mode === "QUESTION" ? { borderColor: BLUE, color: BLUE, fontWeight: 600 } : { borderColor: "#E4E4DF" }}>
                      ❓ {t("question")}
                    </button>
                    <button type="button" onClick={() => setMode("OBJECTION")} className="rounded-full border px-3 py-1" style={mode === "OBJECTION" ? { borderColor: RED, color: RED, fontWeight: 600 } : { borderColor: "#E4E4DF" }}>
                      ✋ {t("objection")}
                    </button>
                  </>
                )}
              </div>

              {view.bonus && <BonusPanel bonus={view.bonus} />}

              {(!view.gate || view.bonus?.status === "PENDING") && (
                <div className="mt-3 rounded-lg bg-[#F6F6F3] px-3 py-2 text-xs text-dark-slate/60">
                  {view.status.total > 0 ? (
                    <>
                      <div className="flex items-center justify-between">
                        <span>{t.rich("meter", { tokens: view.status.objectionTokens, total: view.status.total, strong: (c) => <strong className="text-dark-slate">{c}</strong> })}</span>
                        <span>{t("voteAt", { threshold: view.status.threshold })}</span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white">
                        <div className="h-full rounded-full" style={{ width: `${Math.min(100, view.status.threshold ? (view.status.objectionTokens / view.status.threshold) * 100 : 0)}%`, background: view.status.reached ? RED : "#F39A3D" }} />
                      </div>
                    </>
                  ) : null}
                  <p className="m-0 mt-1.5">{view.gate ? t("bonus.voteHint") : t("holds")}</p>
                  {vetoLine && (
                    <p className="m-0 mt-1.5" style={view.vetoed ? { color: VETO_COLOR, fontWeight: 600 } : undefined} data-founder-veto={view.founderVeto?.mode}>
                      {vetoLine}
                    </p>
                  )}
                  {view.canVeto && mode !== "VETO" && (
                    <button type="button" onClick={() => setMode("VETO")} className="mt-1.5 block font-semibold hover:underline" style={{ color: VETO_COLOR }}>
                      {t("veto.button")}
                    </button>
                  )}
                  {view.poll && (
                    <Link href={`/projects/${slug}/polls/${view.poll.id}`} className="mt-1.5 inline-block font-semibold text-[#C2410C] hover:underline">
                      {t("toVote")}
                    </Link>
                  )}
                </div>
              )}

              <ul className="m-0 mt-4 list-none space-y-3 p-0">
                {view.reactions.length === 0 && <li className="text-sm text-dark-slate/60">{t("noTalk")}</li>}
                {view.reactions.map((r) => {
                  const k = KIND[r.kind];
                  return (
                    <li key={r.id} className="flex gap-2 text-sm">
                      <Avatar person={r.user} />
                      <div className="min-w-0 flex-1">
                        <p className="m-0 text-xs font-semibold">
                          {r.user.name ?? "?"}
                          {k && <span className="ml-2 rounded-full px-1.5 py-px text-[10px] font-bold" style={{ background: k.bg, color: k.fg }}>{k.label}</span>}
                          {(r.kind === "OBJECTION" || r.kind === "QUESTION") && (
                            <span className="ml-2 text-[10px] font-normal text-dark-slate/50">{r.answered ? t("answered") : t("waiting")}</span>
                          )}
                          <span className="ml-2 text-[10px] font-normal text-dark-slate/40">{day(r.date)}</span>
                        </p>
                        <p className="m-0 mt-0.5 whitespace-pre-wrap leading-snug">{r.kind === "CHANGE" ? t("changedFrom", { title: r.text ?? "" }) : r.text}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>

              {!view.gate && (view.cards.length > 0 || view.canReact) && (
                <div className="mt-5">
                  <p className="m-0 text-xs font-bold uppercase tracking-wide text-dark-slate/60">{onePlace ? to("cards") : t("cards")}</p>
                  <ul className="m-0 mt-1 list-none space-y-1 p-0">
                    {view.cards.map((c) => (
                      <li key={c.id}>
                        <Link href={`/projects/${slug}/tasks?card=${c.id}`} className={`text-sm hover:underline ${c.column === "DONE" ? "text-dark-slate/50 line-through" : ""}`}>
                          {c.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                  {view.canReact && "decisionId" in target && (
                    <div className="mt-2 flex gap-2">
                      <input value={cardTitle} onChange={(e) => setCardTitle(e.target.value)} maxLength={200} placeholder={onePlace ? to("cardPlaceholder") : t("cardPlaceholder")} className="min-w-0 flex-1 rounded-lg border border-[#E4E4DF] px-3 py-1.5 text-sm outline-none focus:border-[#E8531F]" />
                      <button type="button" disabled={pending || !cardTitle.trim()} onClick={() => run(() => cardFromDecision(slug, target.decisionId, cardTitle), () => setCardTitle(""))} className="rounded-full border border-[#E4E4DF] px-3 py-1.5 text-sm disabled:opacity-40">
                        {t("addCard")}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {(view.canReact || view.canAnswer) && (
              <div className="border-t border-[#E4E4DF] px-5 py-3">
                {view.canAnswer && view.openObjections > 0 && (
                  <p className="m-0 mb-2 text-xs font-semibold" style={{ color: RED }}>{t("waitingForYou", { count: view.openObjections })}</p>
                )}
                <OpenNote since={view.madeAt} className="mb-2" />
                {error && <p className="m-0 mb-2 text-xs" style={{ color: RED }}>{error}</p>}
                <div className="flex items-end gap-2">
                  <textarea
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    rows={2}
                    maxLength={mode === "VETO" ? 1000 : 2000}
                    placeholder={t(`placeholder.${mode}`)}
                    className="min-h-[44px] flex-1 resize-none rounded-xl border border-[#E4E4DF] px-3 py-2 text-sm outline-none focus:border-[#E8531F]"
                  />
                  <button type="button" disabled={pending || !text.trim()} onClick={send} className="rounded-full px-4 py-2 text-sm font-semibold text-white disabled:opacity-40" style={{ background: mode === "OBJECTION" ? RED : mode === "VETO" ? VETO_COLOR : "#E8531F" }}>
                    {t(`send.${mode}`)}
                  </button>
                </div>
                {mode !== "COMMENT" && (
                  <button type="button" onClick={() => setMode("COMMENT")} className="mt-1.5 text-xs text-dark-slate/60 hover:underline">{t("asComment")}</button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
  return slot ? createPortal(box, slot) : box;
}

function Avatar({ person }: { person: { name: string | null; image: string | null } }) {
  if (person.image) return <img src={person.image} alt="" className="h-6 w-6 shrink-0 rounded-full object-cover" />;
  return <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#12486C] text-[11px] font-bold text-white">{(person.name?.trim()[0] ?? "?").toUpperCase()}</span>;
}

// Fasbonusen vid en grind (#535): waiting until a date, paid, or cancelled
// by a vote. People first; the agents in lighter grey, their part to the
// stewardship account.
function BonusPanel({ bonus }: { bonus: NonNullable<DecisionView["bonus"]> }) {
  const t = useTranslations("Decisions");
  const head =
    bonus.status === "PAID" ? t("bonus.paid", { rate: bonus.ratePercent })
    : bonus.status === "CANCELLED" ? t("bonus.cancelled")
    : bonus.voteOpen ? t("bonus.voting", { rate: bonus.ratePercent })
    : t("bonus.pending", { date: bonus.dueAt, rate: bonus.ratePercent });
  return (
    <div className="mt-3 rounded-lg border border-[#E4E4DF] px-3 py-2">
      <p className="m-0 text-xs font-bold uppercase tracking-wide text-dark-slate/60">{t("bonus.title")}</p>
      <p className="m-0 mt-1 text-sm text-dark-slate">{head}</p>
      {bonus.lines.length > 0 && (
        <ul className="m-0 mt-2 list-none space-y-1 p-0 text-sm">
          {bonus.lines.map((l) => (
            <li key={l.earnerId} className={`flex items-baseline justify-between gap-2 ${l.agent ? "text-dark-slate/35" : "text-dark-slate"}`}>
              <span>
                {l.name ?? "?"}
                {l.agent && <span className="ml-1 text-[11px]">{t("bonus.toSteward")}</span>}
              </span>
              <span className="tabular-nums">
                <span className="text-xs">{t("bonus.earned", { tokens: l.earned })}</span>{" "}
                <strong className={l.agent ? "" : bonus.status === "PAID" ? "text-seagrass" : ""}>+{l.bonus}</strong>
              </span>
            </li>
          ))}
        </ul>
      )}
      {bonus.status !== "CANCELLED" && bonus.lines.length === 0 && <p className="m-0 mt-1 text-xs text-dark-slate/60">{t("bonus.noWork")}</p>}
    </div>
  );
}
