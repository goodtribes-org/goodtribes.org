"use client";

// The coach in the corner (#377), where "Hjälp" used to be. One way in for
// both: when the coach is available (AI configured and the `coach` flag on)
// the button is "Coachen", otherwise it's "Hjälp" with the help panel as
// before. When the coach has something to say, one sentence shows by the
// button — built by rules from your own data (loadCoachCorner), so it costs
// nothing; the model is only asked when you open it. The level decides what
// may be said (Av: nothing, Lugn: what waits for your answer, Rak: also a
// daily message, Pushig: also promises and still projects), and a dismissed
// sentence stays away for the rest of the day.
// Opened, it's a light, rounded dialog at the right under the top menu on a
// computer, and the full width under the menu on a phone. The page behind
// doesn't move. Help and guides are one tab away. On a phone the bottom bar's
// last tab opens it (openCoachDock).

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import type { CoachState } from "@/lib/coach";
import { loadCoach, loadCoachCorner, openCoach, type CoachCorner } from "@/app/coach-actions";
import CoachThread, { CoachMark } from "./CoachThread";
import HelpPanel from "./HelpPanel";
import { openConversations } from "./ConversationsPanel";

const OPEN_EVENT = "gt:coach:open";
export const COACH_CORNER_EVENT = "gt:coach:corner";
const DISMISSED_KEY = "gt:coach:dismissed";
const REFRESH_MS = 10 * 60 * 1000;

/** Open the coach (or Hjälp, when there's no coach) from anywhere. */
export function openCoachDock() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

const today = () => new Date().toISOString().slice(0, 10);

function readDismissed(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(DISMISSED_KEY) ?? "null") as { day: string; ids: string[] } | null;
    return v && v.day === today() ? v.ids : [];
  } catch {
    return [];
  }
}

function writeDismissed(ids: string[]) {
  try {
    localStorage.setItem(DISMISSED_KEY, JSON.stringify({ day: today(), ids }));
  } catch {
    // Private window or blocked storage: the sentence just comes back next load.
  }
}

export default function CoachDock() {
  const t = useTranslations("Coach");
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const [corner, setCorner] = useState<CoachCorner | null>(null);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"coach" | "help">("coach");
  const [coach, setCoach] = useState<CoachState | null>(null);
  const [thinking, setThinking] = useState(false);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [top, setTop] = useState<number | null>(null);
  const available = !!corner?.available;

  const refresh = useCallback(() => {
    loadCoachCorner(locale)
      .then((c) => {
        setCorner(c);
        window.dispatchEvent(new CustomEvent(COACH_CORNER_EVENT, { detail: { available: !!c?.available } }));
      })
      .catch(() => {});
  }, [locale]);

  useEffect(() => {
    setDismissed(readDismissed());
    refresh();
    const id = setInterval(refresh, REFRESH_MS);
    return () => clearInterval(id);
  }, [refresh]);

  const show = useCallback(() => {
    setOpen(true);
    if (!corner?.available) {
      setTab("help");
      return;
    }
    setTab("coach");
    loadCoach()
      .then((s) => {
        setCoach(s);
        if (!s?.available || s.level === "OFF") return;
        // The coach may open the conversation itself if it's been a while.
        setThinking(true);
        openCoach(locale, pathname)
          .then((res) => res.ok && setCoach(res.state))
          .catch(() => {})
          .finally(() => setThinking(false));
      })
      .catch(() => {});
  }, [corner?.available, locale, pathname]);

  useEffect(() => {
    window.addEventListener(OPEN_EVENT, show);
    return () => window.removeEventListener(OPEN_EVENT, show);
  }, [show]);

  function close() {
    setOpen(false);
    // What you did in the coach may have changed what it would say.
    refresh();
  }

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") close();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  // Always under the top menu; it scrolls away, so follow it.
  useEffect(() => {
    if (!open) return;
    const place = () => {
      const header = [...document.querySelectorAll("header")].find((h) => !h.closest("aside"));
      const bottom = header?.getBoundingClientRect().bottom ?? 0;
      const wide = window.matchMedia("(min-width: 640px)").matches;
      setTop(wide ? Math.max(10, bottom + 10) : Math.max(0, bottom));
    };
    place();
    window.addEventListener("scroll", place, { passive: true });
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
    };
  }, [open]);

  const nudge = corner?.nudge && !dismissed.includes(corner.nudge.id) ? corner.nudge : null;
  // A sentence about something on a page (an objection to your decision)
  // leads there; otherwise it opens the coach.
  const answer = () => (nudge?.href ? router.push(nudge.href) : show());

  function dismiss() {
    if (!nudge) return;
    const ids = [...dismissed, nudge.id];
    setDismissed(ids);
    writeDismissed(ids);
  }

  return (
    <>
      {/* Closed: the sentence and the button in the corner (on a phone, the
          button is the bottom bar's last tab, so only the sentence shows) */}
      {!open && (
        <div className="coach-dock-corner pointer-events-none fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] right-3 z-40 flex flex-col items-end gap-2 md:bottom-4 md:right-4">
          {nudge && (
            <div role="status" className="pointer-events-auto w-[min(300px,calc(100vw-24px))] rounded-2xl rounded-br-sm border border-[#E4E4DF] bg-white p-3.5 text-dark-slate shadow-[0_12px_32px_-12px_rgba(37,51,49,.25)]">
              <div className="flex items-start gap-2">
                <button type="button" onClick={answer} className="flex-1 text-left text-sm leading-snug hover:underline">
                  {nudge.text}
                </button>
                <button type="button" onClick={dismiss} aria-label={t("notNow")} className="-mr-1 -mt-1 px-1 text-lg leading-none text-dark-slate/50 hover:text-dark-slate">
                  ×
                </button>
              </div>
              <button type="button" onClick={answer} className="mt-2.5 rounded-full bg-[#E8531F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#C2410C]">
                {t("answer")}
              </button>
            </div>
          )}
          {available ? (
            <button
              type="button"
              onClick={show}
              aria-label={t("openAria")}
              className="pointer-events-auto hidden items-center gap-2 rounded-full bg-[#253331] py-1.5 pl-1.5 pr-4 text-sm font-semibold text-white shadow-[0_8px_24px_-8px_rgba(37,51,49,.4)] hover:bg-[#1b2624] md:flex"
            >
              <span className="relative">
                <CoachMark size={30} />
                {nudge && <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-[#253331] bg-[#F39A3D]" />}
              </span>
              {t("corner")}
            </button>
          ) : (
            <button
              type="button"
              onClick={show}
              className="pointer-events-auto hidden items-center gap-1.5 rounded-full border border-[#E2E2E0] bg-white px-3 py-2 text-sm text-dark-slate/70 shadow-sm hover:text-dark-slate md:flex"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
                <circle cx="12" cy="12" r="10" />
                <path d="M9.1 9a3 3 0 015.8 1c0 2-3 3-3 3M12 17h.01" />
              </svg>
              {t("cornerHelp")}
            </button>
          )}
        </div>
      )}

      {/* Open: a light dialog under the top menu (full width on a phone) */}
      <aside
        role="dialog"
        aria-label={available ? t("corner") : t("cornerHelp")}
        aria-hidden={!open}
        className={`fixed inset-x-0 bottom-0 z-[58] flex flex-col overflow-hidden border-t border-[#E4E4DF] bg-white text-dark-slate transition duration-200 ease-out sm:inset-x-auto sm:bottom-[10px] sm:right-[10px] sm:w-[400px] sm:rounded-[20px] sm:border sm:shadow-[0_16px_40px_-16px_rgba(37,51,49,.18),0_2px_8px_rgba(37,51,49,.04)] ${open ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0"}`}
        style={{ top: top ?? 75, paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      >
        {available ? (
          <>
            <div className="flex items-center gap-1 border-b border-[#E4E4DF] px-2 py-2">
              {(["coach", "help"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setTab(k)}
                  aria-pressed={tab === k}
                  className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm ${tab === k ? "bg-[#F3F1EC] font-semibold" : "text-dark-slate/70 hover:bg-[#F6F6F3] hover:text-dark-slate"}`}
                >
                  {k === "coach" && <CoachMark size={20} />}
                  {k === "coach" ? t("tabCoach") : t("tabHelp")}
                </button>
              ))}
              <button type="button" onClick={close} aria-label={t("close")} className="ml-auto flex h-8 w-8 items-center justify-center rounded-full text-lg leading-none text-dark-slate/50 hover:bg-black/5 hover:text-dark-slate">
                ×
              </button>
            </div>
            {tab === "coach" ? (
              coach ? (
                <CoachThread
                  state={coach}
                  onState={setCoach}
                  onHuman={() => {
                    close();
                    openConversations();
                  }}
                  thinking={thinking}
                />
              ) : (
                <p className="m-0 p-4 text-sm text-dark-slate/60">{t("thinking")}</p>
              )
            ) : (
              <HelpPanel onClose={close} embedded hideClose />
            )}
          </>
        ) : (
          <HelpPanel onClose={close} embedded />
        )}
      </aside>
    </>
  );
}
