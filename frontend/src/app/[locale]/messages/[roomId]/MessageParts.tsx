"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Heart, Paperclip } from "lucide-react";
import { FEED_LIKE_EMOJI } from "@/lib/feedLikeEmoji";
import { renderBody } from "@/lib/renderBody";
import { sanitizeMessage } from "@/lib/sanitizeHtml";
import { act, BODY, field, muted, primary, quiet } from "../style";
import type { MessageRow } from "./types";

const HEART = "❤️";
const isHeart = (emoji: string) => emoji === HEART || emoji === "❤" || emoji === FEED_LIKE_EMOJI;

/** Brings a message into view inside its own list; scrollIntoView would move the whole page too. */
export function reveal(id: string, where: "center" | "nearest"): boolean {
  const el = document.getElementById(`msg-${id}`);
  const list = el?.closest<HTMLElement>("[data-scroller]");
  if (!el || !list) return false;
  // Relative to the page's zoom on very wide screens.
  const zoom = list.getBoundingClientRect().height / list.offsetHeight || 1;
  const top = (el.getBoundingClientRect().top - list.getBoundingClientRect().top) / zoom;
  if (where === "center") list.scrollTop += top - Math.max(16, (list.clientHeight - el.offsetHeight) / 2);
  else if (top + el.offsetHeight > list.clientHeight - 12) list.scrollTop += top + el.offsetHeight - list.clientHeight + 12;
  return true;
}

// One way to like something: the heart, which also counts the likes given in
// the feed. Other reactions people have given are shown beside it.
export function Hearts({ message, me, onToggle, label }: { message: MessageRow; me: string | null; onToggle: (emoji: string) => void; label?: string }) {
  const t = useTranslations("Forum");
  const hearts = message.reactions.filter((r) => isHeart(r.emoji));
  const count = new Set(hearts.map((r) => r.userId)).size;
  const mine = hearts.find((r) => r.userId === me);
  const others = [...new Set(message.reactions.filter((r) => !isHeart(r.emoji)).map((r) => r.emoji))];
  if (!me && count === 0 && others.length === 0) return null;
  return (
    <>
      <button type="button" disabled={!me} aria-pressed={!!mine} aria-label={`${t("like")}${count > 0 ? `, ${count}` : ""}`} onClick={() => onToggle(mine?.emoji ?? HEART)} className={act}>
        <Heart className={`h-4 w-4 text-watermelon ${mine ? "fill-current" : ""}`} aria-hidden /> {count > 0 ? count : label}
      </button>
      {others.map((e) => {
        const users = message.reactions.filter((r) => r.emoji === e);
        return <button key={e} type="button" disabled={!me} aria-pressed={users.some((r) => r.userId === me)} onClick={() => onToggle(e)} className={act}><span className="emoji-char">{e}</span> {users.length}</button>;
      })}
    </>
  );
}

export function toggled(m: MessageRow, emoji: string, me: string): MessageRow {
  const had = m.reactions.some((r) => r.emoji === emoji && r.userId === me);
  return { ...m, reactions: had ? m.reactions.filter((r) => !(r.emoji === emoji && r.userId === me)) : [...m.reactions, { emoji, userId: me }] };
}

/** The text of a message with its files, or what's left of it. */
export function MessageBody({ message, className = "" }: { message: MessageRow; className?: string }) {
  const t = useTranslations("Forum");
  if (message.deletedAt) return <p className={`text-base italic ${muted}`}>{t("deleted")}</p>;
  const blank = !message.body.replace(/<[^>]*>/g, "").trim();
  return (
    <div className={className}>
      {!blank && <div className={BODY}>{renderBody(sanitizeMessage(message.body))}</div>}
      {!!message.attachments?.length && (
        <div className={`flex flex-wrap gap-2 ${blank ? "" : "mt-2"}`}>
          {message.attachments.map((a) => (
            <a key={a.id} href={`/api/files/${a.key}`} target="_blank" rel="noopener noreferrer" className={a.mimeType.startsWith("image/") ? "" : quiet}>
              {a.mimeType.startsWith("image/") ? <img src={`/api/files/${a.key}`} alt={a.name} className="max-h-[260px] max-w-full rounded-2xl object-cover" /> : <><Paperclip className="h-4 w-4 shrink-0" aria-hidden /> <span className="max-w-[200px] truncate">{a.name}</span></>}
            </a>
          ))}
        </div>
      )}
      {message.editedAt && <p className={`mt-1 text-sm ${muted}`}>{t("edited")}</p>}
    </div>
  );
}

/** Changing your own message. A topic's heading can be changed too. */
export function EditMessage({ message, onSave, onCancel }: { message: MessageRow; onSave: (body: string, title?: string) => void; onCancel: () => void }) {
  const t = useTranslations("Forum");
  const [title, setTitle] = useState(message.title ?? "");
  // As plain text, with the paragraphs kept; formatting goes when a text is changed.
  const [body, setBody] = useState(() => new DOMParser().parseFromString(message.body.trimStart().startsWith("<") ? message.body.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|li)>(?=\s*<)/gi, "\n$&") : "", "text/html").body.textContent?.trim() || message.body.replace(/<[^>]*>/g, ""));
  const ready = message.title ? title.trim() : body.trim();
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (ready) onSave(body.trim(), message.title ? title.trim() : undefined); }} onKeyDown={(e) => e.key === "Escape" && onCancel()} className="mt-1 w-full space-y-2">
      {message.title && <input aria-label={t("titleLabel")} value={title} maxLength={90} onChange={(e) => setTitle(e.target.value)} className={field} />}
      <textarea autoFocus aria-label={t("textLabel")} rows={3} value={body} onChange={(e) => setBody(e.target.value)} className={`${field} max-h-80 [field-sizing:content]`} />
      <span className="flex flex-wrap gap-2"><button type="submit" disabled={!ready} className={primary}>{t("save")}</button><button type="button" onClick={onCancel} className={quiet}>{t("cancel")}</button></span>
    </form>
  );
}
