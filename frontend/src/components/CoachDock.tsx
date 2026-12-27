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
// Opened (#385), it's a panel along the right edge, the full height of the
// window. On a wide screen (lg) it moves the page aside instead of covering
// it (globals.css, .coach-panel-open), narrower it lies over the page, and on
// a phone it fills the screen. It stays open across pages, and whether it was
// open is remembered in this browser — reopened that way it only loads the
// conversation, it never takes the initiative (no model call). Help and guides
// are one tab away. On a phone the bottom bar's last tab opens it
// (openCoachDock).

import { useCallback, useEffect, useRef, useState } from "react";
import { usePanelFocus } from "@/lib/usePanelFocus";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import type { CoachState } from "@/lib/coach";
import { loadCoach, loadCoachCorner, openCoach, sendToCoach, type CoachCorner } from "@/app/coach-actions";
import { getOpenCard } from "@/lib/openCard";
import CoachThread, { CoachMark } from "./CoachThread";
import HelpPanel from "./HelpPanel";
import { openConversations } from "./ConversationsPanel";

const OPEN_EVENT = "gt:coach:open";
const DEFAULT_EVENT = "gt:coach:default-open";
export const COACH_CORNER_EVENT = "gt:coach:corner";
// Whether the coach has a sentence waiting (the bottom bar's dot on a phone).
export const COACH_NUDGE_EVENT = "gt:coach:nudge";
// Coach or Hjälp at the last check, so the button has its right name at once.
const AVAILABLE_KEY = "gt:coach:available";
const DISMISSED_KEY = "gt:coach:dismissed";
const PANEL_KEY = "gt:coach:panel";
const REFRESH_MS = 10 * 60 * 1000;

// A page can ask before the dock has mounted (child effects run first), so
// the request and the last known availability live at module level too.
let defaultOpenRequested = false;
let nudgeOnPage = false;
const NUDGE_ON_PAGE_EVENT = "gt:coach:nudge-on-page";
let lastAvailable = false;

/** Open the coach (or Hjälp, when there's no coach) from anywhere. With
 *  `ask`, that question is sent to the coach as the person's own message. */
export function openCoachDock(ask?: string) {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: { ask } }));
}

/** Arbetsytan (#385): open the panel for a member who has never closed it.
 *  Like a restored panel it only loads the conversation, no model call. */
export function requestCoachOpenByDefault() {
  defaultOpenRequested = true;
  window.dispatchEvent(new Event(DEFAULT_EVENT));
}

/** A page that shows the coach's sentence itself (Arbetsytan's coach box)
 *  turns the corner bubble off while it's open, so it isn't said twice. */
export function setCoachNudgeOnPage(on: boolean) {
  nudgeOnPage = on;
  window.dispatchEvent(new Event(NUDGE_ON_PAGE_EVENT));
}

/** Whether the coach (not just Hjälp) was available at the last check. */
export function isCoachDockAvailable() {
  return lastAvailable;
}

/** The last known answer in this browser; null before the first check. */
export function rememberedCoach(): boolean | null {
  try {
    const v = localStorage.getItem(AVAILABLE_KEY);
    return v === null ? null : v === "1";
  } catch {
    return null;
  }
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

function rememberPanel(open: boolean) {
  try {
    localStorage.setItem(PANEL_KEY, open ? "open" : "closed");
  } catch {
    // Blocked storage: the panel just starts closed next time.
  }
}

function panelChoice(): string | null {
  try {
    return localStorage.getItem(PANEL_KEY);
  } catch {
    // Blocked storage: treat it as chosen, so nothing opens by itself.
    return "closed";
  }
}

function panelWasOpen(): boolean {
  return panelChoice() === "open";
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
  const panelRef = useRef<HTMLElement>(null);
  const cornerRef = useRef<HTMLButtonElement>(null);
  const userOpened = useRef(false);
  usePanelFocus(open, panelRef, { userOpened, returnTo: cornerRef });
  const [tab, setTab] = useState<"coach" | "help">("coach");
  const [coach, setCoach] = useState<CoachState | null>(null);
  const [thinking, setThinking] = useState(false);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [onPage, setOnPage] = useState(nudgeOnPage);
  useEffect(() => {
    const f = () => setOnPage(nudgeOnPage);
    f();
    window.addEventListener(NUDGE_ON_PAGE_EVENT, f);
    return () => window.removeEventListener(NUDGE_ON_PAGE_EVENT, f);
  }, []);
  const available = !!corner?.available;
  // What the button is called: the last known answer until this check is in.
  // Before the very first one it waits, instead of changing its name.
  const [named, setNamed] = useState<boolean | null>(null);

  const refresh = useCallback(() => {
    loadCoachCorner(locale)
      .then((c) => {
        setCorner(c);
        lastAvailable = !!c?.available;
        setNamed(lastAvailable);
        try {
          localStorage.setItem(AVAILABLE_KEY, lastAvailable ? "1" : "0");
        } catch {
          // Blocked storage: the name waits for the check next time too.
        }
        window.dispatchEvent(new CustomEvent(COACH_CORNER_EVENT, { detail: { available: !!c?.available } }));
      })
      .catch(() => {
        setNamed((n) => n ?? false);
        // The phone's tab must not keep waiting either.
        if (rememberedCoach() === null) window.dispatchEvent(new CustomEvent(COACH_CORNER_EVENT, { detail: { available: false } }));
      });
  }, [locale]);

  useEffect(() => {
    setDismissed(readDismissed());
    setNamed((n) => n ?? rememberedCoach());
    refresh();
    const id = setInterval(refresh, REFRESH_MS);
    return () => clearInterval(id);
  }, [refresh]);

  // Open last time: open again with the conversation, without the coach
  // starting on its own (that only happens when someone opens it).
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    if (restored || !corner) return;
    setRestored(true);
    if (!corner.available || !panelWasOpen()) return;
    setOpen(true);
    setTab("coach");
    loadCoach().then(setCoach).catch(() => {});
  }, [corner, restored]);

  // Arbetsytan asks for the panel open by default: only for someone who has
  // never opened or closed it, and only when the coach is available.
  const [wantDefault, setWantDefault] = useState(false);
  useEffect(() => {
    const on = () => setWantDefault(true);
    if (defaultOpenRequested) on();
    window.addEventListener(DEFAULT_EVENT, on);
    return () => window.removeEventListener(DEFAULT_EVENT, on);
  }, []);
  useEffect(() => {
    if (!wantDefault || !corner) return;
    setWantDefault(false);
    defaultOpenRequested = false;
    if (!corner.available || open || panelChoice() !== null) return;
    setOpen(true);
    setTab("coach");
    rememberPanel(true);
    loadCoach().then(setCoach).catch(() => {});
  }, [wantDefault, corner, open]);

  const show = useCallback((ask?: string) => {
    userOpened.current = true;
    setOpen(true);
    rememberPanel(true);
    if (!corner?.available) {
      setTab("help");
      return;
    }
    setTab("coach");
    loadCoach()
      .then((s) => {
        setCoach(s);
        if (!s?.available) return;
        // A question from the page ("Ska vi jobba med …?") is the person's
        // own message, so it's sent at every level.
        if (ask) {
          setCoach({ ...s, messages: [...s.messages, { id: `local-${Date.now()}`, role: "USER", body: ask, quickReplies: [], draft: null, actions: [], createdAt: new Date().toISOString() }] });
          setThinking(true);
          sendToCoach(ask, locale, pathname, getOpenCard())
            .then((res) => res.ok && setCoach(res.state))
            .catch(() => {})
            .finally(() => setThinking(false));
          return;
        }
        if (s.level === "OFF") return;
        // The coach may open the conversation itself if it's been a while.
        setThinking(true);
        openCoach(locale, pathname, getOpenCard())
          .then((res) => res.ok && setCoach(res.state))
          .catch(() => {})
          .finally(() => setThinking(false));
      })
      .catch(() => {});
  }, [corner?.available, locale, pathname]);

  useEffect(() => {
    const onOpen = (e: Event) => {
      const ask = (e as CustomEvent<{ ask?: string } | undefined>).detail?.ask;
      show(typeof ask === "string" && ask.trim() ? ask.trim().slice(0, 500) : undefined);
    };
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, [show]);

  function close() {
    setOpen(false);
    rememberPanel(false);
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

  const nudge = corner?.nudge && !dismissed.includes(corner.nudge.id) && !onPage ? corner.nudge : null;
  // On a phone the sentence would cover the page's own list and buttons, so
  // there a dot on the bottom bar's Coach tab says it's there, and it stands
  // first when the coach is opened.
  useEffect(() => {
    window.dispatchEvent(new CustomEvent(COACH_NUDGE_EVENT, { detail: { waiting: !!nudge } }));
  }, [nudge]);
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
          button is the bottom bar's last tab, so only the sentence shows).
          Above a dialog's backdrop (z-50), so it can be pressed with a card
          open and the coach is told about that card (#663); below the panel. */}
      {!open && (
        <div className="coach-dock-corner pointer-events-none fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] right-3 z-[55] flex flex-col items-end gap-2 md:bottom-4 md:right-4">
          {nudge && (
            <div role="status" className="pointer-events-auto hidden md:block w-[min(300px,calc(100vw-24px))] rounded-2xl rounded-br-sm border border-[#E4E4DF] bg-white p-3.5 text-dark-slate shadow-[0_12px_32px_-12px_rgba(37,51,49,.25)]">
              <div className="flex items-start gap-2">
                {nudge.doItHref ? (
                  <Link href={nudge.doItHref} className="flex-1 text-left text-sm leading-snug underline decoration-dark-slate/30 underline-offset-2 hover:decoration-dark-slate">
                    {nudge.text}
                  </Link>
                ) : (
                  <button type="button" onClick={answer} className="flex-1 text-left text-sm leading-snug hover:underline">
                    {nudge.text}
                  </button>
                )}
                <button type="button" onClick={dismiss} aria-label={t("notNow")} className="-mr-2 -mt-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-lg leading-none text-dark-slate/50 hover:text-dark-slate">
                  ×
                </button>
              </div>
              <button type="button" onClick={answer} className="mt-2.5 rounded-full bg-action px-3 py-1.5 text-xs font-semibold text-white hover:bg-action-hover">
                {t("answer")}
              </button>
            </div>
          )}
          {named === null ? null : named ? (
            <button
              ref={cornerRef}
              type="button"
              onClick={() => show()}
              aria-label={t("openAria")}
              className="pointer-events-auto hidden items-center gap-2 rounded-full border border-[#E4E4DF] bg-white py-1.5 pl-1.5 pr-5 text-[15px] font-semibold text-dark-slate shadow-[0_8px_24px_-8px_rgba(37,51,49,.4)] hover:bg-[#F4FAFF] md:flex"
            >
              <span className="relative">
                <CoachMark size={44} />
                {nudge && <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-white bg-[#ff6600]" />}
              </span>
              {t("corner")}
            </button>
          ) : (
            <button
              ref={cornerRef}
              type="button"
              onClick={() => show()}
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

      {/* Open: a panel along the right edge (the whole screen on a phone) */}
      <aside
        ref={panelRef}
        role="dialog"
        aria-label={available ? t("corner") : t("cornerHelp")}
        aria-hidden={!open}
        inert={!open}
        className={`fixed inset-0 z-[58] flex flex-col overflow-hidden bg-white text-dark-slate transition duration-200 ease-out sm:left-auto sm:w-[400px] sm:border-l sm:border-[#E4E4DF] sm:shadow-[-16px_0_40px_-24px_rgba(37,51,49,.25)] lg:shadow-none ${open ? "coach-panel-open translate-x-0 opacity-100" : "pointer-events-none translate-x-6 opacity-0"}`}
        style={{ paddingTop: "env(safe-area-inset-top, 0px)", paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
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
                  className={`gt-control flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm ${tab === k ? "bg-[#F3F1EC] font-semibold" : "text-dark-slate/70 hover:bg-[#F6F6F3] hover:text-dark-slate"}`}
                >
                  {k === "coach" && <CoachMark size={24} />}
                  {k === "coach" ? t("tabCoach") : t("tabHelp")}
                </button>
              ))}
              <button type="button" onClick={close} aria-label={t("close")} className="gt-control ml-auto flex items-center justify-center rounded-full text-lg leading-none text-secondary-ink hover:bg-black/5 hover:text-dark-slate">
                ×
              </button>
            </div>
            {/* On a phone the sentence stands here. That the coach waits for an answer shows in the conversation itself. */}
            {tab === "coach" && nudge && !nudge.replies && (
              <div className="border-b border-[#E4E4DF] bg-[#F4FAFF] px-4 py-3 text-sm leading-snug md:hidden">
                {nudge.doItHref || nudge.href ? (
                  <Link href={(nudge.doItHref ?? nudge.href)!} onClick={close} className="flex min-h-11 items-center font-semibold underline underline-offset-2">
                    {nudge.text}
                  </Link>
                ) : (
                  nudge.text
                )}
              </div>
            )}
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
