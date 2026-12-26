"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import {
  loadCardAwaiting,
  setCardAwaiting,
  linkCardAwaiting,
  loadLinkCandidates,
} from "@/app/[locale]/projects/[slug]/(workspace)/kanban/awaiting-actions";
import type { AwaitingView, LinkCandidate } from "@/lib/cardAwaiting";
import { AWAITING_NOTE_MAX, type AwaitingLinkKind } from "@/lib/cardAwaitingRules";
import type { Card } from "@/components/kanbanShared";

// "Väntar på beslut" in the card dialog (#845). A marker, like "Behöver
// hjälp": the card stays in its column. The answer is a link to a decision, a
// gate decision or a poll that already exists. The box only reports what the
// source says, and offers no way to decide here: that happens where the
// decision lives, by its own rules.
export default function CardAwaitingDecision({ card, onSaved }: { card: Card; onSaved: (patch: Partial<Card>) => void }) {
  const t = useTranslations("CardAwaiting");
  const tPhase = useTranslations("ProjectPhase");
  const [view, setView] = useState<AwaitingView | null>(null);
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<LinkCandidate[] | null>(null);
  const [choice, setChoice] = useState("");

  const reload = useCallback(async () => {
    const v = await loadCardAwaiting(card.id);
    setView(v);
    setNote(v?.note ?? "");
  }, [card.id]);

  useEffect(() => {
    reload();
  }, [reload]);

  if (!view) return null;
  const waiting = view.state !== "none";
  // Someone who may not work on the card still sees that it waits, nothing to press.
  if (!waiting && !view.canWork) return null;

  // keepDraft: a reworded question that met a conflict stays in the field, so
  // the person can weigh it against what is there now (Codex, 5acb6986).
  async function run(fn: () => Promise<{ ok: true } | { error: string }>, patch?: Partial<Card>, keepDraft?: string) {
    setPending(true);
    setError(null);
    const res = await fn();
    setPending(false);
    if ("error" in res) {
      // Someone changed the question meanwhile: show the card as it is now.
      setError(res.error === "changed" ? t("changed") : t("error"));
      if (res.error === "changed") {
        await reload();
        if (keepDraft !== undefined) setNote(keepDraft);
      }
      return;
    }
    if (patch) onSaved(patch);
    await reload();
  }

  // The link this panel shows (null = none): a write checks it is still so.
  const seenLink = view.link ? { kind: view.link.kind, id: view.link.id } : null;
  const toggle = (next: boolean) =>
    run(() => setCardAwaiting(card.projectSlug, card.id, next, note, view.since, next ? undefined : view.link ? { kind: view.link.kind, id: view.link.id } : null), {
      awaitingDecisionAt: next ? new Date().toISOString() : null,
    } as Partial<Card>);

  async function openLink() {
    setCandidates(await loadLinkCandidates(card.id));
  }

  const since = view.since;
  // The link this panel shows: a write only replaces exactly that one.
  const seen = view.link ? { kind: view.link.kind, id: view.link.id } : null;
  function link(value: string) {
    const [kind, id] = value.split(":") as [AwaitingLinkKind, string];
    setCandidates(null);
    setChoice("");
    return run(() => linkCardAwaiting(card.projectSlug, card.id, { kind, id }, since, seen));
  }

  const linkTitle = (kind: AwaitingLinkKind, title: string) => (kind === "gate" ? t("gateTitle", { phase: tPhase.has(title) ? tPhase(title) : title }) : title);
  // A member of the team lands in "Nytt beslut" with this card ticked, while
  // the card has no link yet (a new decision never replaces one). Anyone else
  // just goes to the Overview to read.
  const newDecision = view.isMember && !view.link;
  const overview = newDecision ? `/projects/${card.projectSlug}/tidslinje?kort=${card.id}` : `/projects/${card.projectSlug}/tidslinje`;
  const shown = view.link;
  const pollAnswered = view.state === "answered" && shown?.kind === "poll";

  return (
    <>
      <span className="font-bold text-[#1D2B26]">{t("label")}</span>
      <div className="space-y-1.5">
        {view.canWork && (
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={waiting} disabled={pending} onChange={(e) => toggle(e.target.checked)} className="h-5 w-5 shrink-0 accent-sky-700" />
            <span className="text-[15px] text-[#1D2B26]">{waiting ? t("marked") : t("hint")}</span>
          </label>
        )}

        {waiting && view.canWork && (
          <input
            type="text"
            value={note}
            maxLength={AWAITING_NOTE_MAX}
            placeholder={t("notePlaceholder")}
            aria-label={t("noteLabel")}
            onChange={(e) => setNote(e.target.value)}
            onBlur={() => {
              if (note.trim() !== (view.note ?? "")) run(() => setCardAwaiting(card.projectSlug, card.id, true, note, view.since, seenLink), undefined, note);
            }}
            className="w-full border border-sky-200 rounded-md px-2 py-1 text-[16px] text-[#1D2B26] focus:outline-none focus:border-sky-400 bg-sky-50/40"
          />
        )}

        {/* After a conflict the draft stays in the field: show what is saved now beside it. */}
        {waiting && view.canWork && error && note.trim() !== (view.note ?? "") && (
          <p className="text-[15px] text-[#1D2B26]">{t("savedQuestion", { question: view.note || t("noQuestion") })}</p>
        )}
        {waiting && (
          <div className="rounded-md border border-sky-200 bg-sky-50/60 px-2.5 py-2 text-[15px] text-[#1D2B26] space-y-1.5" role="group" aria-label={t("label")}>
            {!view.canWork && view.note && <p className="font-medium">{view.note}</p>}

            {/* What the source says, nothing more (Codex, 2c658580 point 2). */}
            <p role="status" className="font-medium text-sky-900">
              {view.state === "waiting" && t("stateWaiting")}
              {view.state === "link_gone" && t("stateGone")}
              {view.state === "vote_open" && t("stateVote")}
              {view.state === "answered" && (pollAnswered ? t("statePollClosed") : t("stateLinked"))}
            </p>
            {shown && (
              <p>
                <Link href={shown.href} className="text-sky-800 underline hover:text-sky-950">
                  {linkTitle(shown.kind, shown.title)}
                </Link>
              </p>
            )}
            {view.state === "vote_open" && shown && (
              <p className="text-[#1D2B26]">
                {t("voteNext")}{" "}
                <Link href={shown.kind === "poll" ? shown.href : `/projects/${card.projectSlug}/polls/${shown.poll?.id ?? ""}`} className="font-medium text-sky-800 hover:underline">
                  {t("toVote")}
                </Link>
              </p>
            )}
            {(view.openQuestion || view.objection || (view.voteClosed && !pollAnswered)) && (
              <ul className="flex flex-wrap gap-1.5">
                {view.openQuestion && <li className="rounded-full bg-white px-2 py-0.5 border border-sky-200">{t("openQuestion")}</li>}
                {view.objection && <li className="rounded-full bg-white px-2 py-0.5 border border-amber-300 text-amber-800">{t("objection")}</li>}
                {view.voteClosed && !pollAnswered && <li className="rounded-full bg-white px-2 py-0.5 border border-sky-200">{t("voteClosed")}</li>}
              </ul>
            )}

            {/* Who got the question and who may act (point 1): never "only leads decide". */}
            {view.state !== "answered" && !view.askedLeads && view.markedByMe && <p className="text-[#1D2B26]">{t("askedOutside")}</p>}
            {view.state !== "answered" && view.askedLeads && (
              <p className="text-[#1D2B26]">
                {view.askedLeads.length > 0 ? t("askedLeads", { names: view.askedLeads.join(", ") }) : t("askedNoLeads")} {t("anyMember")}
              </p>
            )}
            {view.state !== "answered" && <p className="text-[#1D2B26]">{t("ownRules")}</p>}

            {view.state === "answered" && view.markedByMe && <p className="text-[#1D2B26]">{pollAnswered ? t("readThenPoll") : t("readThen")}</p>}

            {view.canWork && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5">
                {view.state === "answered" && (
                  <>
                    <button type="button" onClick={() => toggle(false)} disabled={pending} aria-describedby={`awaiting-continue-${card.id}`} className="rounded-full bg-sky-700 px-3 py-0.5 font-semibold text-white hover:bg-sky-800 disabled:opacity-50">
                      {t("continue")}
                    </button>
                    <span id={`awaiting-continue-${card.id}`} className="w-full text-[14px] text-[#1D2B26]">{t("continueHint")}</span>
                  </>
                )}
                {view.state !== "answered" && (
                  <Link href={overview} className="font-medium text-sky-800 hover:underline">
                    {newDecision ? t("newInOverview") : t("toOverview")}
                  </Link>
                )}
                {candidates === null && (
                  <button type="button" onClick={openLink} disabled={pending} className="font-medium text-sky-800 hover:underline">
                    {view.link ? t("changeLink") : t("link")}
                  </button>
                )}
                {view.link && (
                  <button type="button" onClick={() => run(() => linkCardAwaiting(card.projectSlug, card.id, null, view.since, seen))} disabled={pending} className="text-[#1D2B26] hover:text-[#1D2B26]">
                    {t("unlink")}
                  </button>
                )}
              </div>
            )}

            {candidates !== null && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {candidates.length === 0 ? (
                  <p className="text-[#1D2B26]">{t("noCandidates")}</p>
                ) : (
                  <label className="flex items-center gap-1.5">
                    <span className="sr-only">{t("chooseLabel")}</span>
                    <select value={choice} onChange={(e) => setChoice(e.target.value)} className="max-w-[16rem] rounded-md border border-sky-200 bg-white px-1.5 py-0.5 text-[15px] text-[#1D2B26]">
                      <option value="">{t("choose")}</option>
                      {(["decision", "gate", "poll"] as const).map((kind) => {
                        const list = candidates.filter((c) => c.kind === kind);
                        return list.length ? (
                          <optgroup key={kind} label={t(`group.${kind}`)}>
                            {list.map((c) => (
                              <option key={c.id} value={`${c.kind}:${c.id}`}>
                                {linkTitle(c.kind, c.title)} · {c.date}
                              </option>
                            ))}
                          </optgroup>
                        ) : null;
                      })}
                    </select>
                  </label>
                )}
                {choice && (
                  <button type="button" onClick={() => link(choice)} disabled={pending} className="rounded-full bg-sky-700 px-3 py-0.5 font-semibold text-white hover:bg-sky-800 disabled:opacity-50">
                    {t("linkSave")}
                  </button>
                )}
                <button type="button" onClick={() => { setCandidates(null); setChoice(""); }} className="text-[#1D2B26] hover:text-[#1D2B26]">
                  {t("cancel")}
                </button>
              </div>
            )}
          </div>
        )}
        {error && <p role="alert" className="text-[15px] text-red-600">{error}</p>}
      </div>
    </>
  );
}
