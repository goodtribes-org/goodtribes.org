"use client";

import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toggleFeedLike } from "@/app/actions";
import FlagContentButton from "@/components/FlagContentButton";
import { addProjectComment } from "./actions";

// Kommentarer (#386): the public conversation about a project. Newest
// comment first, its replies under it in order; the team's answers are
// marked "Teamet" and drawn in.

export type CommentPerson = { name: string | null; image: string | null; team: boolean };
export type CommentEntry = { id: string; body: string; when: string; author: CommentPerson; likes: number; liked: boolean; mine: boolean };
export type CommentThread = CommentEntry & { replies: CommentEntry[] };

// In one place (#1073) the project's own colour (onePlaceCss).
const ACCENT = "var(--tl-now,#E8531F)";
const SUBTLE = "#6B726E";
const LINE = "#E4E4DF";

function Face({ p, size }: { p: CommentPerson; size: number }) {
  return (
    <span
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-full font-bold ${p.team ? "bg-seagrass text-white" : "bg-[#EEEBE4] text-[#4A514D]"}`}
      style={{ width: size, height: size, fontSize: size * 0.4 }}
    >
      {p.image ? <Image src={p.image} alt={p.name ?? ""} fill className="object-cover" unoptimized /> : (p.name ?? "?").charAt(0).toUpperCase()}
    </span>
  );
}

function Composer({ slug, parentId, placeholder, onDone, autoFocus }: { slug: string; parentId: string | null; placeholder: string; onDone?: () => void; autoFocus?: boolean }) {
  const t = useTranslations("ProjectConversation");
  const router = useRouter();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const send = () =>
    start(async () => {
      setError(null);
      const r = await addProjectComment(slug, text, parentId);
      if ("error" in r) {
        setError(["empty", "tooLong", "login", "notFound"].includes(r.error) ? t(`error.${r.error}` as "error.empty") : r.error);
        return;
      }
      setText("");
      onDone?.();
      router.refresh();
    });
  return (
    <div className="rounded-2xl border bg-white p-3" style={{ borderColor: LINE }}>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={parentId ? 2 : 3}
        maxLength={2000}
        autoFocus={autoFocus}
        placeholder={placeholder}
        aria-label={placeholder}
        className="w-full resize-none border-0 p-1 text-[15px] text-dark-slate outline-none"
      />
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs" style={{ color: error ? "#C8553D" : SUBTLE }}>{error ?? (parentId ? "" : t("composerHint"))}</span>
        <button type="button" data-main-action disabled={pending || !text.trim()} onClick={send} className="rounded-xl px-4 py-1.5 text-sm font-bold text-white disabled:opacity-50" style={{ background: "var(--main-action,#E8531F)" }}>
          {pending ? t("sending") : t("send")}
        </button>
      </div>
    </div>
  );
}

function Entry({ c, small, loggedIn, onReply }: { c: CommentEntry; small?: boolean; loggedIn: boolean; onReply?: () => void }) {
  const t = useTranslations("ProjectConversation");
  const router = useRouter();
  const [liked, setLiked] = useState(c.liked);
  const [likes, setLikes] = useState(c.likes);
  const like = async () => {
    if (!loggedIn) return;
    setLiked(!liked);
    setLikes((n) => n + (liked ? -1 : 1));
    await toggleFeedLike("feedComment", c.id);
    router.refresh();
  };
  return (
    <div className="flex gap-3">
      <Face p={c.author} size={small ? 28 : 36} />
      <div className="min-w-0 flex-1">
        <p className="m-0 text-sm">
          <strong className="text-dark-slate">{c.author.name ?? t("someone")}</strong>
          {c.author.team && <span className="ml-1.5 rounded-full bg-[var(--tl-soft,#FDF3EE)] px-1.5 py-0.5 text-[10px] font-bold uppercase" style={{ color: ACCENT }}>{t("team")}</span>}
          <span style={{ color: SUBTLE }}> · {c.when}</span>
        </p>
        <p className="m-0 mt-1 whitespace-pre-line leading-relaxed text-dark-slate">{c.body}</p>
        <div className="mt-1.5 flex items-center gap-3 text-xs" style={{ color: SUBTLE }}>
          <button type="button" onClick={like} disabled={!loggedIn} className={`font-semibold ${liked ? "text-coral" : ""}`} aria-pressed={liked}>
            {liked ? "♥" : "♡"} {likes > 0 ? likes : t("like")}
          </button>
          {onReply && loggedIn && (
            <button type="button" onClick={onReply} className="font-semibold">{t("reply")}</button>
          )}
          {loggedIn && !c.mine && <FlagContentButton targetType="FeedComment" targetId={c.id} />}
        </div>
      </div>
    </div>
  );
}

export default function CommentsView({ slug, threads, loggedIn, loginHref, closed = false }: { slug: string; threads: CommentThread[]; loggedIn: boolean; loginHref: string; /** To be read only: what is new is a topic in the forum (#1073). */ closed?: boolean }) {
  const t = useTranslations("ProjectConversation");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  return (
    <div>
      {closed ? null : loggedIn ? (
        <Composer slug={slug} parentId={null} placeholder={t("placeholder")} />
      ) : (
        <div className="rounded-2xl border bg-white p-4 text-sm" style={{ borderColor: LINE }}>
          <Link href={loginHref} className="font-semibold text-seagrass hover:underline">{t("loginToComment")}</Link>
          <span style={{ color: SUBTLE }}> {t("loginNote")}</span>
        </div>
      )}

      {threads.length === 0 ? (
        <p className="mt-8 text-sm" style={{ color: SUBTLE }}>{t("empty")}</p>
      ) : (
        <ul className="m-0 mt-8 list-none space-y-7 p-0">
          {threads.map((c) => (
            <li key={c.id} id={`c-${c.id}`} className="scroll-mt-28">
              <Entry c={c} loggedIn={loggedIn} onReply={closed ? undefined : () => setReplyTo(replyTo === c.id ? null : c.id)} />
              {(c.replies.length > 0 || replyTo === c.id) && (
                <div className="ml-12 mt-3 space-y-3 border-l-2 pl-4" style={{ borderColor: c.replies.some((r) => r.author.team) ? ACCENT : LINE }}>
                  {c.replies.map((r) => <Entry key={r.id} c={r} small loggedIn={loggedIn} />)}
                  {replyTo === c.id && (
                    <Composer slug={slug} parentId={c.id} placeholder={t("replyPlaceholder")} onDone={() => setReplyTo(null)} autoFocus />
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
