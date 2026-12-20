"use client";

import { railRowClass, type RailMode } from "@/components/workspace/rail";
import { useDialogFocus } from "@/lib/useDialogFocus";
import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useTranslations, useLocale } from "next-intl";
import { useSession } from "next-auth/react";
import { useRouter } from "@/i18n/navigation";
import { openCoachDock } from "@/components/CoachDock";

// Search, and since #467 the command menu (Linear's Ctrl/⌘+K): the magnifier
// in the header and Ctrl/⌘+K anywhere open the same dialog. It searches
// projects, ideas, organisations and people (/api/search, as before) and
// offers a few ways to go or do something. Keyboard only works too:
// arrows, Enter, Esc.

interface SearchResult {
  id: string;
  type: "project" | "idea" | "org" | "member";
  title: string;
  description?: string;
  url: string;
}

type Item =
  | { kind: "action"; id: string; label: string; hint?: string; run: () => void }
  | { kind: "result"; id: string; result: SearchResult };

const TYPE_COLOR: Record<SearchResult["type"], string> = {
  project: "text-coral",
  idea: "text-seagrass",
  org: "text-dark-slate/60",
  member: "text-dark-slate/40",
};

const OPEN_EVENT = "gt:command-menu:open";

/** Open the search/command menu from anywhere. */
export function openCommandMenu() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

// Descriptions can be stored HTML; the list shows one plain line.
function plain(text: string): string {
  return text.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
}

// Ctrl/⌘+K inside a rich-text editor is that editor's own shortcut (a link).
function inEditor(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || !!target.closest(".ProseMirror"));
}

export default function SearchButton({ rail }: { rail?: RailMode } = {}) {
  const t = useTranslations("Search");
  const typeLabel: Record<SearchResult["type"], string> = {
    project: t("typeProject"),
    idea: t("typeIdea"),
    org: t("typeOrg"),
    member: t("typeMember"),
  };
  const { data: session } = useSession();
  const loggedIn = !!session?.user;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  // Two search buttons can be on a page (the site header and the
  // three-column workspace's left column, #840); only the one on screen
  // answers Ctrl/⌘+K and openCommandMenu(), or the dialog would open inside
  // a hidden one.
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const visible = () => !!buttonRef.current && buttonRef.current.offsetParent !== null;
  const router = useRouter();
  const locale = useLocale();
  const [isMac, setIsMac] = useState(false);

  useEffect(() => {
    setIsMac(/Mac|iPhone|iPad/.test(navigator.platform));
  }, []);

  const close = useCallback(() => setOpen(false), []);

  // Ctrl/⌘+K anywhere, and openCommandMenu() from other components.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k" && !inEditor(e.target)) {
        if (!visible()) return;
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    const onOpen = () => visible() && setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_EVENT, onOpen);
    };
  }, []);

  // Focus input when the dialog opens; start empty every time.
  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 30);
    else { setQuery(""); setResults([]); setSel(0); }
  }, [open]);

  // Debounced search
  useEffect(() => {
    if (query.trim().length < 2) { setResults([]); return; }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query.trim())}&locale=${locale}`);
        const data: unknown = await res.json();
        setResults(Array.isArray(data) ? (data as SearchResult[]) : []);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [query, locale]);

  const go = useCallback((href: string) => { close(); router.push(href); }, [close, router]);

  const actions = useMemo(() => {
    const all: { id: string; label: string; run: () => void; member?: boolean }[] = [
      { id: "my", label: t("cmdMyGoodTribes"), run: () => go("/my-goodtribes"), member: true },
      { id: "new", label: t("cmdNewProject"), run: () => go("/projects/new") },
      { id: "first", label: t("cmdFirstTasks"), run: () => go("/micro-tasks") },
      { id: "ideas", label: t("cmdIdeas"), run: () => go("/ideas") },
      { id: "challenges", label: t("cmdChallenges"), run: () => go("/challenges") },
      { id: "calls", label: t("cmdFundingCalls"), run: () => go("/utlysningar") },
      { id: "coach", label: loggedIn ? t("cmdCoach") : t("cmdHelp"), run: () => { close(); openCoachDock(); } },
    ];
    const q = query.trim().toLowerCase();
    return all.filter((a) => (loggedIn || !a.member) && (!q || a.label.toLowerCase().includes(q)));
  }, [t, go, close, loggedIn, query]);

  const items: Item[] = useMemo(() => {
    const q = query.trim();
    const res: Item[] = results.map((r) => ({ kind: "result", id: `r-${r.type}-${r.id}`, result: r }));
    const act: Item[] = actions.map((a) => ({ kind: "action", id: `a-${a.id}`, label: a.label, run: a.run }));
    const all: Item[] = q.length >= 2
      ? [...res, ...act, { kind: "action", id: "a-all", label: t("cmdAllResults", { query: q }), run: () => go(`/search?q=${encodeURIComponent(q)}`) }]
      : act;
    return all;
  }, [results, actions, query, t, go]);

  useEffect(() => { setSel(0); }, [query, results.length]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${sel}"]`)?.scrollIntoView({ block: "nearest" });
  }, [sel]);

  function pick(item: Item | undefined) {
    if (!item) return;
    if (item.kind === "action") item.run();
    else go(item.result.url);
  }

  const showResults = query.trim().length >= 2;

  return (
    <>
      <button
        ref={buttonRef}
        onClick={() => setOpen(true)}
        className={
          rail === "full"
            ? "flex w-full items-center gap-2.5 rounded-full border border-dark-slate/15 bg-white px-3.5 py-2 text-left text-sm text-dark-slate/50 shadow-sm transition-colors hover:border-seagrass"
            : rail
              ? railRowClass(rail)
              : "relative p-1 text-dark-slate/60 hover:text-dark-slate transition-colors"
        }
        aria-label={rail === "full" ? t("railPlaceholder") : t("ariaLabel")}
        title={`${t("ariaLabel")} (${isMac ? "⌘" : "Ctrl"}+K)`}
      >
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className={rail ? "w-4 h-4 shrink-0" : "w-5 h-5"}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
        </svg>
        {rail === "full" && <span aria-hidden className="truncate">{t("railPlaceholder")}</span>}
      </button>

      {open && (
        <div className="fixed inset-0 z-[10000] flex items-start justify-center bg-dark-slate/30 px-4 pt-[10vh]" onMouseDown={close}>
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={t("ariaLabel")}
            tabIndex={-1}
            className="w-full max-w-[560px] overflow-hidden rounded-2xl bg-white shadow-2xl outline-none"
            onMouseDown={(e) => e.stopPropagation()}
          >
            {/* Tab stays in the dialog, Escape closes it from anywhere in it,
                and focus goes back to the search button (Codex, #840). */}
            <FocusKeeper target={dialogRef} onClose={close} fallback={() => buttonRef.current} />
            <div className="flex items-center gap-2 border-b border-muted-teal/20 px-4 py-3">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="h-4 w-4 shrink-0 text-dark-slate/40" aria-hidden>
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
              </svg>
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") { e.preventDefault(); close(); }
                  else if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(s + 1, items.length - 1)); }
                  else if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
                  else if (e.key === "Enter") { e.preventDefault(); pick(items[sel]); }
                }}
                placeholder={t("cmdPlaceholder")}
                aria-activedescendant={items[sel] ? `cmd-${items[sel].id}` : undefined}
                aria-controls="cmd-list"
                className="w-full bg-white text-[15px] text-dark-slate outline-none placeholder-dark-slate/35"
              />
              <kbd className="shrink-0 rounded border border-muted-teal/30 px-1 text-[11px] text-dark-slate/45">Esc</kbd>
            </div>

            <ul id="cmd-list" ref={listRef} role="listbox" className="max-h-[55vh] overflow-auto py-2">
              {showResults && loading && results.length === 0 && (
                <li className="px-4 py-2 text-sm text-dark-slate/50">{t("searching")}</li>
              )}
              {showResults && !loading && results.length === 0 && (
                <li className="px-4 py-2 text-sm text-dark-slate/50">{t("noResults", { query: query.trim() })}</li>
              )}
              {items.map((item, n) => {
                const firstAction = item.kind === "action" && (n === 0 || items[n - 1].kind !== "action");
                return (
                  <li key={item.id}>
                    {firstAction && (
                      <p className="m-0 px-4 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wider text-dark-slate/45">{t("cmdActionsHeading")}</p>
                    )}
                    <button
                      id={`cmd-${item.id}`}
                      data-index={n}
                      role="option"
                      aria-selected={sel === n}
                      onMouseMove={() => setSel(n)}
                      onClick={() => pick(item)}
                      className={`flex w-full items-start gap-3 px-4 py-2 text-left transition-colors ${sel === n ? "bg-dry-sage/40" : ""}`}
                    >
                      {item.kind === "result" ? (
                        <>
                          <span className={`mt-0.5 w-14 flex-shrink-0 text-[10px] font-semibold uppercase tracking-wider ${TYPE_COLOR[item.result.type]}`}>
                            {typeLabel[item.result.type]}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-medium text-dark-slate">{item.result.title}</span>
                            {item.result.description && <span className="block truncate text-xs text-dark-slate/50">{plain(item.result.description)}</span>}
                          </span>
                        </>
                      ) : (
                        <span className="text-sm text-dark-slate">{item.label}</span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>

            <div className="flex items-center gap-3 border-t border-muted-teal/20 px-4 py-2 text-[11px] text-dark-slate/45">
              <span>{t("cmdHintMove")}</span>
              <span>{t("cmdHintPick")}</span>
              <span className="ml-auto">{t("cmdHintOpen", { key: isMac ? "⌘K" : "Ctrl K" })}</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// Mounted with the open dialog, so the shared dialog focus rules start and
// end with it (lib/useDialogFocus.ts).
function FocusKeeper({ target, onClose, fallback }: { target: React.RefObject<HTMLDivElement | null>; onClose: () => void; fallback: () => HTMLElement | null }) {
  useDialogFocus(target, onClose, fallback);
  return null;
}
