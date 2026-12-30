"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { commentOnField, resolveFieldThread } from "@/app/[locale]/projects/[slug]/field-comment-actions";
import FlagContentButton from "@/components/FlagContentButton";
import OpenNote from "@/components/OpenNote";
import { timeAgo } from "@/components/kanbanShared";

type Item = { id: string; body: string; createdAt: string; viaAssistant: boolean; author: { id: string; name: string | null } };
export type PanelThread = { field: string; label: string; resolved: boolean; root: Item; replies: Item[] };

// Kommentarer på varje fält (#595): threads per field of a document, a reply
// in each, "Markera som löst" / "Öppna igen", and a new comment on a chosen
// field. Resolved threads fold away under their own heading.
// canResolve: guests (#617) comment and reply, but resolving is the team's.
export default function FieldCommentsPanel({ slug, fields, threads, currentUserId, canComment = true, canResolve = true }: { slug: string; fields: { field: string; label: string }[]; threads: PanelThread[]; currentUserId: string | null; canComment?: boolean; canResolve?: boolean }) {
  const t = useTranslations("FieldComments");
  const tShared = useTranslations("KanbanShared");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [field, setField] = useState(fields[0]?.field ?? "");
  const [body, setBody] = useState("");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [showResolved, setShowResolved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = threads.filter((th) => !th.resolved);
  const resolved = threads.filter((th) => th.resolved);

  function act(fn: () => Promise<{ ok: true } | { error: string }>, done?: () => void) {
    setError(null);
    start(async () => {
      const res = await fn();
      if ("error" in res) setError(t.has(`error.${res.error}`) ? t(`error.${res.error}` as Parameters<typeof t>[0]) : t("error.generic"));
      else {
        done?.();
        router.refresh();
      }
    });
  }

  const comment = (c: Item, isRoot: boolean) => (
    <div className={isRoot ? "" : "mt-2 border-l-2 border-muted-teal/30 pl-3"}>
      <p className="text-xs">
        <span className="font-semibold text-dark-slate">{c.author.name ?? t("someone")}</span>
        {c.author.id === currentUserId && <span className="text-dark-slate/40"> ({t("you")})</span>}
        {c.viaAssistant && <span className="ml-1 rounded-full bg-muted-teal/15 px-1.5 py-0.5 text-[10px] font-medium text-dark-slate/60">{t("viaAssistant")}</span>}
        {/* Relative time differs between the server's render and the browser's. */}
        <span className="text-dark-slate/40" suppressHydrationWarning> · {timeAgo(c.createdAt, tShared)}</span>
      </p>
      <p className="mt-0.5 whitespace-pre-wrap text-sm leading-relaxed text-dark-slate/85">{c.body}</p>
    </div>
  );

  const thread = (th: PanelThread) => (
    <li key={th.root.id} id={`c-${th.root.id}`} className={`scroll-mt-24 rounded-lg border bg-white p-3 ${th.resolved ? "border-muted-teal/20 opacity-75" : "border-muted-teal/40"}`}>
      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-coral">{th.label}</p>
      {comment(th.root, true)}
      {th.replies.map((r) => <div key={r.id}>{comment(r, false)}{currentUserId && r.author.id !== currentUserId && <div className="pl-3 text-xs"><FlagContentButton targetType="FieldComment" targetId={r.id} /></div>}</div>)}
      {replyTo === th.root.id ? (
        <div className="mt-2">
          <textarea value={reply} onChange={(e) => setReply(e.target.value)} rows={2} maxLength={4000} aria-label={t("replyLabel")} placeholder={t("replyPlaceholder")} className="w-full rounded-lg border border-muted-teal/50 px-3 py-2 text-sm" autoFocus />
          <OpenNote since={th.root.createdAt} />
          <div className="mt-1 flex justify-end gap-3">
            <button type="button" onClick={() => setReplyTo(null)} className="text-xs text-dark-slate/60 hover:text-dark-slate">{t("cancel")}</button>
            <button type="button" disabled={pending || !reply.trim()} onClick={() => act(() => commentOnField(slug, th.field, reply, th.root.id), () => { setReply(""); setReplyTo(null); })} className="rounded-full bg-coral px-3 py-1 text-xs font-semibold text-white hover:bg-watermelon disabled:opacity-50">
              {t("sendReply")}
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-2 flex gap-4 text-xs font-medium">
          {canComment && !th.resolved && <button type="button" onClick={() => { setReplyTo(th.root.id); setReply(""); }} className="text-coral hover:underline">{t("reply")}</button>}
          {canResolve && (
            <button type="button" disabled={pending} onClick={() => act(() => resolveFieldThread(slug, th.root.id, !th.resolved))} className="text-dark-slate/60 hover:text-dark-slate">
              {th.resolved ? t("reopen") : t("resolve")}
            </button>
          )}
          {currentUserId && th.root.author.id !== currentUserId && <FlagContentButton targetType="FieldComment" targetId={th.root.id} />}
        </div>
      )}
    </li>
  );

  return (
    <section className="mt-8" aria-labelledby="field-comments-heading" data-field-comments>
      <h2 id="field-comments-heading" className="mb-3 text-sm font-bold uppercase tracking-wide text-dark-slate">
        {open.length ? t("headingWithCount", { count: open.length }) : t("heading")}
      </h2>

      {open.length > 0 ? <ul className="mb-4 space-y-2">{open.map(thread)}</ul> : <p className="mb-4 text-sm text-dark-slate/50">{t("empty")}</p>}

      {canComment && <div className="rounded-lg border border-muted-teal/30 bg-white p-3">
        <label className="block text-xs font-medium text-dark-slate">
          {t("whichField")}
          <select value={field} onChange={(e) => setField(e.target.value)} className="mt-1 block w-full rounded-lg border border-muted-teal/50 px-3 py-1.5 text-sm">
            {fields.map((f) => <option key={f.field} value={f.field}>{f.label}</option>)}
          </select>
        </label>
        <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={3} maxLength={4000} aria-label={t("newLabel")} placeholder={t("newPlaceholder")} className="mt-2 w-full rounded-lg border border-muted-teal/50 px-3 py-2 text-sm" />
        <OpenNote className="mt-1" />
        {error && <p className="mt-1 text-sm text-watermelon">{error}</p>}
        <div className="mt-1 flex justify-end">
          <button type="button" disabled={pending || !body.trim() || !field} onClick={() => act(() => commentOnField(slug, field, body), () => setBody(""))} className="rounded-full bg-coral px-4 py-1.5 text-sm font-semibold text-white hover:bg-watermelon disabled:opacity-50">
            {pending ? t("sending") : t("send")}
          </button>
        </div>
      </div>}

      {resolved.length > 0 && (
        <div className="mt-4">
          <button type="button" onClick={() => setShowResolved((v) => !v)} className="text-xs font-medium text-dark-slate/60 hover:text-dark-slate">
            {showResolved ? t("hideResolved") : t("showResolved", { count: resolved.length })}
          </button>
          {showResolved && <ul className="mt-2 space-y-2">{resolved.map(thread)}</ul>}
        </div>
      )}
    </section>
  );
}
