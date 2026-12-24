"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { addComment } from "@/app/[locale]/projects/[slug]/(workspace)/kanban/actions";
import type { Card, Comment } from "./kanbanShared";

// For whoever has the card and isn't a lead: why the task matters, what
// happens next, and a way to hand it in from the card itself. Before this a
// new helper who had just taken a first task met only fields to edit, and the
// one way to hand it in was dragging the card on the board.
// The result is an ordinary comment, and the move goes through the board's
// own move, so the token and subtask rules stay there.
export default function KanbanCardHandIn({ card, openSubtasks, onSaved, onHandIn }: {
  card: Card;
  openSubtasks: number;
  onSaved: (patch: Partial<Card>) => void;
  onHandIn: () => void;
}) {
  const t = useTranslations("KanbanCardModal");
  const [result, setResult] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  async function handIn() {
    setPending(true);
    setError(false);
    if (result.trim()) {
      const res = await addComment(card.id, result.trim()).catch(() => null);
      if (!res || !("comment" in res) || !res.comment) {
        setError(true);
        setPending(false);
        return;
      }
      onSaved({ comments: [...(card.comments ?? []), res.comment as Comment] });
    }
    onHandIn();
  }

  const why = card.firstTaskWhy?.trim();
  if (card.column === "REVIEW") {
    return <p role="status" className="mb-3 rounded-xl bg-seagrass/10 p-4 text-sm text-dark-slate">{t("handInWaiting")}</p>;
  }
  return (
    <section aria-labelledby={`hand-in-${card.id}`} className="mb-3 flex flex-col gap-2.5 rounded-xl bg-seagrass/10 p-4 text-sm text-dark-slate">
      <h3 id={`hand-in-${card.id}`} className="m-0 text-base font-bold">{t("handInHeading")}</h3>
      {why && <p className="m-0">{why}</p>}
      <p className="m-0">{t("handInInfo")}</p>
      <label className="flex flex-col gap-1.5 font-semibold">
        {t("handInLabel")}
        <textarea
          value={result}
          onChange={(e) => setResult(e.target.value)}
          rows={3}
          className="rounded-lg border border-muted-teal/60 bg-white p-2.5 text-sm font-normal"
        />
      </label>
      {openSubtasks > 0 && <p className="m-0">{t("handInSubtasks", { count: openSubtasks })}</p>}
      {error && <p role="alert" className="m-0 text-[#B3261E]">{t("handInError")}</p>}
      <button
        type="button"
        onClick={handIn}
        disabled={pending || openSubtasks > 0}
        className="min-h-10 self-start rounded-full bg-action px-5 py-2 font-bold text-white hover:bg-action/90 disabled:opacity-60"
      >
        {pending ? t("handInPending") : t("handInButton")}
      </button>
    </section>
  );
}
