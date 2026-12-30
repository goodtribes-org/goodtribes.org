"use client";

import OpenNote from "@/components/OpenNote";
import { useState, type ReactNode, type RefObject } from "react";
import { useTranslations } from "next-intl";
import { Heart } from "lucide-react";
import { addComment, deleteComment, toggleCardLike } from "@/app/[locale]/projects/[slug]/(workspace)/kanban/actions";
import { htmlToPreviewText } from "@/lib/renderBody";
import { toProxyUrl } from "@/lib/storageUrl";
import FlagContentButton from "@/components/FlagContentButton";
import { timeAgo, type Card, type Comment } from "./kanbanShared";

// The talk about a task on its card (#990): the card's own comments as
// bubbles. The board's front has its own small version (KanbanCardComments).

export function Bubble({ name, image, meta, children }: { name: string; image?: string | null; meta?: ReactNode; children: ReactNode }) {
  const src = image ? toProxyUrl(image) : null;
  return (
    <div className="flex items-end gap-2.5">
      <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-[#3D4A44] text-[15px] font-bold text-white">
        {src ? <img src={src} alt="" className="h-full w-full object-cover" /> : name.charAt(0).toUpperCase()}
      </span>
      <div className="min-w-0 rounded-2xl rounded-bl-md bg-[#EEF2EF] px-4 py-2.5 text-[16px] leading-snug text-[#1D2B26]">
        <p className="m-0 text-[14px]"><b>{name}</b>{meta}</p>
        <div className="whitespace-pre-line break-words">{children}</div>
      </div>
    </div>
  );
}

export default function TaskTalk({ card, hideId, faces, currentUserId, canTalk, inputRef, onChange }: {
  card: Card;
  /** Already shown above, as what the doer wrote. */
  hideId?: string;
  faces: Map<string, string | null | undefined>;
  currentUserId: string | null;
  canTalk: boolean;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  onChange: (patch: Partial<Card>) => void;
}) {
  const t = useTranslations("TaskCard");
  const tShared = useTranslations("KanbanShared");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const comments = card.comments ?? [];
  const likes = card.likeCount ?? 0;

  async function send() {
    if (!text.trim() || busy) return;
    setBusy(true);
    setError(false);
    const res = await addComment(card.id, text.trim()).catch(() => null);
    setBusy(false);
    if (!res || !("comment" in res) || !res.comment) return setError(true);
    onChange({ comments: [...comments, res.comment as Comment] });
    setText("");
  }
  async function remove(id: string) {
    onChange({ comments: comments.filter((c) => c.id !== id) });
    await deleteComment(id).catch(() => null);
  }
  function like() {
    onChange({ likedByMe: !card.likedByMe, likeCount: likes + (card.likedByMe ? -1 : 1) });
    void toggleCardLike(card.id).catch(() => null);
  }

  const shown = comments.filter((c) => c.id !== hideId);
  if (!canTalk && shown.length === 0 && likes === 0) return null;
  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="m-0 text-[19px] font-bold text-[#1D2B26]">{t("talk")}</h3>
        {(canTalk || likes > 0) && (
          <button type="button" onClick={like} disabled={!canTalk} aria-pressed={!!card.likedByMe} aria-label={t("like", { count: likes })} className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full px-3 text-[15px] font-bold text-[#1D2B26] enabled:hover:bg-[#EEF2EF]">
            <Heart aria-hidden className={`h-5 w-5 ${card.likedByMe ? "text-[#C23B22]" : ""}`} fill={card.likedByMe ? "currentColor" : "none"} />{likes > 0 && likes}
          </button>
        )}
      </div>
      {shown.length > 0 && (
        <ul className="m-0 grid list-none gap-3 p-0">
          {shown.map((c) => (
            <li key={c.id}>
              <Bubble name={c.author.name ?? t("someone")} image={faces.get(c.authorId)} meta={<span className="text-[#56605B]"> · {timeAgo(c.createdAt, tShared)}{c.viaAssistant && <span title={tShared("viaAssistantHelp")}> · {tShared("viaAssistant")}</span>}</span>}>
                {htmlToPreviewText(c.body)}
              </Bubble>
              {currentUserId && (
                <div className="ml-[46px] flex items-center gap-3 text-[14px]">
                  {c.authorId === currentUserId ? <button type="button" onClick={() => remove(c.id)} className="min-h-8 text-[#56605B] hover:underline">{t("remove")}</button> : <FlagContentButton targetType="KanbanCardComment" targetId={c.id} />}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {canTalk && (
        <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <textarea ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} rows={1} aria-label={t("talkLabel")} placeholder={t("talkPlaceholder")} className="min-h-12 min-w-0 flex-1 resize-none rounded-[24px] border border-[#8B9891] bg-white px-4 py-3 text-[16px] leading-snug text-[#1D2B26] [field-sizing:content]" />
          {text.trim() && <button disabled={busy} className="min-h-12 rounded-full bg-[var(--c)] px-5 text-[16px] font-bold text-white hover:opacity-90 disabled:opacity-50">{t("send")}</button>}
          <OpenNote always className="w-full" />
          {error && <p role="alert" className="m-0 w-full text-[15px] text-[#A12B1B]">{t("failed")}</p>}
        </form>
      )}
    </section>
  );
}
