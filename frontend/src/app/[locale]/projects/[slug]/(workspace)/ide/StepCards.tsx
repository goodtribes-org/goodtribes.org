"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowUpRight, ClipboardCheck, Plus } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { createStepCard, startStepCard } from "./actions";
import { useThreeColumns } from "@/components/workspace/WorkspaceMode";

export type StepCard = { id: string; title: string; column: string; assigneeId: string | null; assignee: { name: string | null; image: string | null } | null };

// The step's kanban cards, behind one small marker in the step's title row
// — "☐ 2 uppgifter", "✓ Alla klara" or "+ Uppgift" —
// so the work behind the document is a click away without taking the
// canvas's room. The list links each card to the board, and "+ Ny uppgift
// för steget" makes a card already tied to the phase and step. "Jag börjar"
// lets a real member take an open card and start it from here, so a founder
// working alone goes from the plan to the work in one click (2026-12-11).
// inline: the list in the three-column workspace's right column (#840),
// folded open under the canvas, instead of the marker by the step's title.
export default function StepCards({ slug, stepKey, cards, canEdit, me, inline = false }: { slug: string; stepKey: string; cards: StepCard[]; canEdit: boolean; me: string | null; inline?: boolean }) {
  const threeColumns = useThreeColumns();
  const t = useTranslations("StepCards");
  const router = useRouter();
  const [open, setOpen] = useState(inline);
  // A task written but not yet added stays when the support panel closes
  // (Codex, 16.08): kept for this person, project and step in this tab,
  // until it's added or cleared. Closing never adds it. Another person in
  // the same tab never gets it (Codex, 59c8c7ed): the key has the person,
  // and a switch empties the field unless they have their own draft.
  // Nobody signed in: nothing is kept.
  const draftKey = me ? `gt:step-card-draft:${me}:${slug}:${stepKey}` : null;
  // The text is kept with the key it belongs to, so after a switch the old
  // person's text isn't shown even for one render.
  const [draft, setDraft] = useState<{ key: string | null; value: string }>({ key: null, value: "" });
  const title = draft.key === draftKey ? draft.value : "";
  useEffect(() => {
    let saved = "";
    try {
      if (draftKey) saved = sessionStorage.getItem(draftKey) ?? "";
    } catch {}
    setDraft({ key: draftKey, value: saved });
  }, [draftKey]);
  const setTitle = (v: string) => {
    setDraft({ key: draftKey, value: v });
    if (!draftKey) return;
    try {
      if (v) sessionStorage.setItem(draftKey, v);
      else sessionStorage.removeItem(draftKey);
    } catch {}
  };
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || inline) return;
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, inline]);

  const done = cards.filter((c) => c.column === "DONE").length;
  const openCount = cards.length - done;
  const label = cards.length === 0 ? t("none") : openCount === 0 ? t("allDone") : t("open", { count: openCount });

  function add() {
    setError(null);
    start(async () => {
      const res = await createStepCard(slug, stepKey, title);
      if (res && "error" in res && res.error) {
        setError(res.error);
        return;
      }
      setTitle("");
      router.refresh();
    });
  }

  function startCard(cardId: string) {
    setError(null);
    start(async () => {
      const res = await startStepCard(slug, cardId);
      if ("error" in res) {
        setError(res.error);
        return;
      }
      router.refresh();
    });
  }
  const canStart = (c: StepCard) => !!me && (c.column === "TODO" || c.column === "BACKLOG") && (!c.assigneeId || c.assigneeId === me);

  if (cards.length === 0 && !canEdit) return null;
  // In the three-column workspace the list is in the right column instead.
  if (threeColumns && !inline) return null;

  return (
    <div ref={ref} className={inline ? "" : "relative"}>
      {inline ? (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="flex min-h-9 w-full items-center gap-3 text-left text-lg font-bold text-dark-slate"
        >
          <ClipboardCheck aria-hidden className="h-6 w-6 shrink-0 text-action" />
          <span className="min-w-0 flex-1 leading-tight">
            {t("heading")}
            <span className="text-[15px] font-normal text-dark-slate/70"> · {cards.length === 0 ? t("noneShort") : openCount === 0 ? t("allDone") : t("left", { count: openCount })}</span>
          </span>
          <span aria-hidden className={`text-dark-slate/50 transition-transform ${open ? "rotate-180" : ""}`}>▾</span>
        </button>
      ) : (
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={`flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium ${
          cards.length > 0 && openCount === 0 ? "border-seagrass/40 text-seagrass" : "border-dark-slate/20 text-dark-slate/70"
        } hover:border-dark-slate/40 hover:text-dark-slate`}
      >
        <span aria-hidden>{cards.length > 0 && openCount === 0 ? "✓" : cards.length === 0 ? "+" : "☐"}</span>
        {label}
      </button>
      )}
      {open && (
        <div className={inline ? "pt-1 text-left" : "absolute right-0 top-9 z-30 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-muted-teal/30 bg-white p-3 text-left shadow-lg"}>
          {!inline && (
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="m-0 text-[11px] font-semibold uppercase tracking-wide text-dark-slate/50">{t("heading")}</p>
            {/* L3a (#762): the same cards on the board, filtered on this step. */}
            <Link href={`/projects/${slug}/tasks?steg=${stepKey}&fran=steg`} className="text-xs font-semibold text-action underline underline-offset-2">
              {t("showInWork")}
            </Link>
          </div>
          )}
          {cards.length === 0 ? (
            <p className="text-sm text-dark-slate/60">{t("empty")}</p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-1 p-0">
              {cards.map((c) => (
                <li key={c.id} className="flex items-center gap-1">
                  <Link href={`/projects/${slug}/tasks?steg=${stepKey}&card=${c.id}&fran=steg`} className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-dry-sage/20">
                    <span className={`min-w-0 flex-1 truncate ${c.column === "DONE" ? "text-dark-slate/50 line-through" : "text-dark-slate"}`}>{c.title}</span>
                    {/* A pause between the title and its status when read aloud (Codex, 16.08). */}
                    <span className="sr-only">, </span>
                    {c.assignee &&
                      (c.assignee.image ? (
                        <img src={c.assignee.image} alt={c.assignee.name ?? ""} className="h-5 w-5 shrink-0 rounded-full object-cover" />
                      ) : (
                        <span title={c.assignee.name ?? ""} className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-dry-sage text-[10px] font-semibold text-dark-slate">
                          {(c.assignee.name ?? "?").slice(0, 1)}
                        </span>
                      ))}
                    <span className="shrink-0 text-[11px] text-dark-slate/50">{t(`columns.${c.column}` as never)}</span>
                  </Link>
                  {canStart(c) && (
                    <button
                      type="button"
                      onClick={() => startCard(c.id)}
                      disabled={pending}
                      aria-label={t("startCard", { title: c.title })}
                      className="shrink-0 rounded-full border border-seagrass/50 px-2 py-0.5 text-[11px] font-semibold text-seagrass hover:bg-seagrass/10 disabled:opacity-40"
                    >
                      {t("start")}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {canEdit && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                add();
              }}
              className={`mt-2 flex flex-wrap gap-2 ${inline ? "" : "border-t border-muted-teal/20 pt-2"}`}
            >
              {/* A label that stays when the placeholder goes (Codex, 1e30ee99). */}
              <label htmlFor={`new-step-card-${stepKey}`} className="w-full text-xs font-semibold text-dark-slate/70">{t("newLabel")}</label>
              <input
                id={`new-step-card-${stepKey}`}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t("newPlaceholder")}
                className={inline ? "h-11 min-w-0 flex-1 rounded-xl border border-[#B9C6CF] bg-white px-4 text-base focus:border-action focus:outline-none focus:ring-2 focus:ring-action/25" : "min-w-0 flex-1 rounded-lg border border-muted-teal/40 px-2 py-1 text-sm focus:border-seagrass focus:outline-none"}
              />
              <button type="submit" disabled={pending || !title.trim()} aria-label={inline ? t("add") : undefined} className={inline ? "grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-action text-white hover:bg-action-hover disabled:opacity-40" : "rounded-lg bg-dark-slate px-2.5 py-1 text-sm font-medium text-white disabled:opacity-40"}>
                {inline ? <Plus aria-hidden className="h-6 w-6" /> : pending ? "…" : t("add")}
              </button>
            </form>
          )}
          {inline && (
            <Link href={`/projects/${slug}/tasks?steg=${stepKey}&fran=steg`} className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold text-action underline underline-offset-4">
              {t("showInWork")}
              <ArrowUpRight aria-hidden className="h-[18px] w-[18px]" />
            </Link>
          )}
          {error && <p className="mt-1 text-xs text-watermelon">{error}</p>}
        </div>
      )}
    </div>
  );
}
