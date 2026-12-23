"use client";

// Coachen (#367): the coach's conversation with you, its quick replies and
// drafts, and how much it brings up on its own. Since #377 it lives in the
// corner dialog (CoachDock), and it's told which page you're on. "Jag vill
// prata med en människa" is always there and takes you to your people in the
// conversation panel — never "call us".

import AgentFace from "@/components/ai/AgentFace";
import { AGENT_LOOKS } from "@/lib/agentLooks";
import { getOpenCard } from "@/lib/openCard";
import { useEffect, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import type { CoachLevel } from "@prisma/client";
import { changeCoachLevel, pressCoachAction, sendToCoach } from "@/app/coach-actions";
import type { CoachMessageView, CoachState, CoachTurnResult } from "@/lib/coach";
import type { CoachAction } from "@/lib/coachActions";

const LEVELS: CoachLevel[] = ["OFF", "CALM", "DIRECT", "PUSHY"];
const FIGURE = AGENT_LOOKS.coach;

/** The coach's face (#942): the blue leaf figure. */
export function CoachMark({ size = 36 }: { size?: number }) {
  return <AgentFace role="coach" size={size} />;
}

// One button: what it does and which card, or, once pressed, what happened
// with a link to the card.
function ActionButton({ action, busy, disabled, onPress }: { action: CoachAction; busy: boolean; disabled: boolean; onPress: () => void }) {
  const t = useTranslations("Coach.action");
  const what = action.kind === "mark_done" && action.review ? "review" : action.kind;
  const href = action.kind === "add_todo" ? `/projects/${action.projectSlug}/arbetsyta` : `/projects/${action.projectSlug}/tasks?card=${action.cardId}`;
  if (action.doneAt) {
    return (
      <Link href={href} className="max-w-full truncate rounded-full bg-[#E7F2EC] px-3 py-1.5 text-xs text-[#1F6B47] hover:underline">
        {t(`done.${what}`)} · {action.title}
      </Link>
    );
  }
  return (
    <button
      type="button"
      onClick={onPress}
      disabled={disabled}
      className="max-w-full truncate rounded-full border border-action bg-white px-3 py-1.5 text-left text-xs text-dark-slate hover:bg-[#EFFAD3] disabled:opacity-50"
    >
      <span className="font-semibold text-action">{busy ? t("busy") : t(what)}</span> · {action.title}
    </button>
  );
}

export default function CoachThread({
  state,
  onState,
  onHuman,
  thinking,
}: {
  state: CoachState;
  onState: (s: CoachState) => void;
  onHuman: () => void;
  /** The coach is taking the initiative right now (opening the panel). */
  thinking: boolean;
}) {
  const t = useTranslations("Coach");
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const endRef = useRef<HTMLDivElement>(null);
  const timeFmt = new Intl.DateTimeFormat(locale === "sv" ? "sv-SE" : "en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" });

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [state.messages.length, pending, thinking]);

  function handle(res: CoachTurnResult) {
    if (res.ok) {
      onState(res.state);
      setError(null);
    } else setError(t(`error.${res.reason}`));
  }

  function send(body: string) {
    const value = body.trim();
    if (!value || pending) return;
    setText("");
    // Show your words right away; the coach's answer follows.
    onState({ ...state, messages: [...state.messages, { id: `local-${Date.now()}`, role: "USER", body: value, quickReplies: [], draft: null, actions: [], createdAt: new Date().toISOString() }] });
    startTransition(async () => handle(await sendToCoach(value, locale, pathname, getOpenCard())));
  }

  // A button under the coach's reply (#385): it only does something when
  // you press it, through the board's own rules, and the page behind shows
  // the result at once.
  const [pressing, setPressing] = useState<string | null>(null);
  function press(m: CoachMessageView, index: number) {
    if (pressing) return;
    const key = `${m.id}:${index}`;
    setPressing(key);
    startTransition(async () => {
      const res = await pressCoachAction(m.id, index);
      setPressing(null);
      if (res.ok) {
        onState(res.state);
        setError(null);
        router.refresh();
      } else setError(t(`action.error.${res.reason}`));
    });
  }

  function level(l: CoachLevel) {
    startTransition(async () => {
      const s = await changeCoachLevel(l);
      if (s) onState(s);
    });
  }

  const last = state.messages[state.messages.length - 1];
  const offers = last?.role === "COACH" && !pending ? last.quickReplies : [];

  return (
    <>
      {/* Who the coach is, honestly: a role, not a made-up person — and yours to tune */}
      <div className="relative h-[132px] shrink-0 overflow-hidden [@media(max-height:600px)]:h-auto" style={{ background: FIGURE.tint }}>
        {FIGURE.figure && <img {...FIGURE.figure} alt="" className="absolute bottom-0 right-4 h-[118px] w-auto [@media(max-height:600px)]:hidden" />}
        <div className="relative w-1/2 px-4 py-3 [@media(max-height:600px)]:w-auto">
          <h2 className="m-0 text-xl font-bold leading-tight">{t("corner")}</h2>
          {/* Said once, where it's seen: the coach isn't a person (EU AI Act, art. 50). */}
          <p className="m-0 mt-1 text-[13px] leading-snug">{t("notHuman")}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 px-4 pt-3 text-[11px] text-dark-slate/60">
        <span className="flex-1">{t("about")}</span>
        <span className="flex items-center gap-0.5 rounded-full bg-[#F3F1EC] p-0.5" role="radiogroup" aria-label={t("levelLabel")}>
          {LEVELS.map((l) => (
            <button
              key={l}
              type="button"
              role="radio"
              aria-checked={state.level === l}
              onClick={() => level(l)}
              className={`rounded-full px-2 py-0.5 ${state.level === l ? "bg-white font-bold text-dark-slate shadow-sm" : "hover:text-dark-slate"}`}
            >
              {t(`level.${l}`)}
            </button>
          ))}
        </span>
      </div>
      <p className="m-0 px-4 pb-2 pt-1 text-[11px] text-dark-slate/50">{t(`levelHelp.${state.level}`)}</p>

      <div className="flex-1 space-y-3 overflow-y-auto border-t border-[#E4E4DF] p-4 text-sm">
        {state.messages.length === 0 && !thinking && !pending && <p className="m-0 text-dark-slate/60">{t("empty")}</p>}
        {state.messages.map((m) =>
          m.role === "USER" ? (
            <div key={m.id} className="flex justify-end">
              <div className="max-w-[85%]">
                <p className="m-0 whitespace-pre-wrap rounded-2xl rounded-br-sm bg-[#12486C] px-3 py-2 text-white">{m.body}</p>
                <p className="mt-1 text-right text-[11px] text-dark-slate/50">{timeFmt.format(new Date(m.createdAt))}</p>
              </div>
            </div>
          ) : (
            <div key={m.id} className="flex items-end gap-2">
              <CoachMark size={36} />
              <div className="max-w-[85%]">
                <div className={`rounded-2xl rounded-bl-sm px-3 py-2 ${m === last ? "bg-[#D3E6F5]" : "bg-[#EAF3FA]"}`}>
                  <p className="m-0 whitespace-pre-wrap">{m.body}</p>
                  {m.draft && (
                    <div className="mt-2 rounded-lg bg-white px-3 py-2 text-[13px] text-dark-slate/80">
                      <p className="m-0 whitespace-pre-wrap">{m.draft}</p>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(m.draft ?? "").then(() => setCopied(m.id)).catch(() => {});
                        }}
                        className="mt-1.5 text-xs font-semibold text-action hover:underline"
                      >
                        {copied === m.id ? t("copied") : t("copy")}
                      </button>
                    </div>
                  )}
                </div>
                {m.actions.length > 0 && (
                  <div className="mt-2 flex flex-col items-start gap-1.5">
                    {m.actions.map((a, i) => (
                      <ActionButton key={`${a.kind}:${a.cardId ?? a.title}`} action={a} busy={pressing === `${m.id}:${i}`} disabled={!!pressing} onPress={() => press(m, i)} />
                    ))}
                  </div>
                )}
                <p className="mt-1 text-[11px] text-dark-slate/50">{timeFmt.format(new Date(m.createdAt))}</p>
              </div>
            </div>
          ),
        )}
        {(pending || thinking) && (
          <div className="flex items-end gap-2">
            <CoachMark size={36} />
            <p className="m-0 rounded-2xl rounded-bl-sm bg-[#EAF3FA] px-3 py-2 text-dark-slate/60">{t("thinking")}</p>
          </div>
        )}
        {error && <p className="m-0 text-xs text-[#B42318]">{error}</p>}

        <div className="flex flex-wrap gap-2 pl-11 text-xs">
          {offers.map((q, i) => (
            <button
              key={q}
              type="button"
              onClick={() => send(q)}
              className={`rounded-full px-3 py-1.5 ${i === 0 ? "bg-action font-semibold text-white hover:bg-action-hover" : "border border-[#E4E4DF] hover:bg-[#F6F6F3]"}`}
            >
              {q}
            </button>
          ))}
          {/* Always here: a person, in the same panel */}
          <button type="button" onClick={onHuman} className="rounded-full border border-[#E4E4DF] px-3 py-1.5 hover:bg-[#F6F6F3]">
            {t("human")}
          </button>
        </div>
        <div ref={endRef} />
      </div>

      {/* What the coach is told (lib/coach.ts coachTurn, lib/coachTools.ts),
          so a person can say what it sees and do it without it (Codex H3). */}
      <details className="border-t border-[#E4E4DF] px-4 pt-1 text-[11px] text-dark-slate/60">
        <summary className="inline-flex min-h-6 cursor-pointer items-center font-semibold hover:text-dark-slate">{t("sees.summary")}</summary>
        <ul className="m-0 mt-1 list-disc space-y-0.5 pl-4">
          <li>{t("sees.page", { page: pathname.replace(/^\/(sv|en)(?=\/|$)/, "") || "/" })}</li>
          {getOpenCard() && <li>{t("sees.card")}</li>}
          <li>{t("sees.yours")}</li>
          <li>{t("sees.read")}</li>
          <li>{t("sees.never")}</li>
          <li>{t("sees.manual")}</li>
        </ul>
      </details>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
        className="flex gap-2 p-3"
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t("placeholder")}
          maxLength={2000}
          className="min-w-0 flex-1 rounded-full bg-[#F3F1EC] px-4 py-2 text-sm outline-none focus:ring-2 focus:ring-action/40"
        />
        <button type="submit" disabled={pending || !text.trim()} className="rounded-full bg-action px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">
          {t("send")}
        </button>
      </form>
    </>
  );
}
