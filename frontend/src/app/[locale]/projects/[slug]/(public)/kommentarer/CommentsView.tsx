"use client";

import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toggleFeedLike } from "@/app/actions";
import FlagContentButton from "@/components/FlagContentButton";
import { addProjectComment } from "./actions";
import { ORANGE, QUIET } from "../../pageStyle";

// The public conversation about a project (#386). Newest
// comment first, its replies under it in order; the team's answers are
// marked "Teamet" and drawn in.

export type CommentPerson = { name: string | null; image: string | null; team: boolean };
export type CommentEntry = { id: string; body: string; when: string; author: CommentPerson; likes: number; liked: boolean; mine: boolean };
export type CommentThread = CommentEntry & { replies: CommentEntry[] };

const SUBTLE = "#4A514D";
const LINE = "#E4E4DF";
// The newest ones; the rest when asked for.
const SHOWN = 3;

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
  const tPage = useTranslations("ProjectPage");
  const router = useRouter();
  const id = `skriv-${parentId ?? "ny"}`;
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
    <div>
      <label htmlFor={id} className={parentId ? "sr-only" : "mb-1.5 mt-4 block text-[16px] font-semibold text-dark-slate"}>{parentId ? placeholder : tPage("askLabel")}</label>
      <textarea
        id={id}
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={2}
        maxLength={2000}
        autoFocus={autoFocus}
        placeholder={placeholder}
        className="w-full rounded-2xl border-2 border-[#8A9791] bg-white p-3.5 text-[17px] text-dark-slate focus:border-[#12486C] focus:outline-none"
      />
      {error && <p role="alert" className="m-0 mt-1 text-[16px] font-semibold text-[#A32A14]">{error}</p>}
      <button type="button" disabled={pending || !text.trim()} onClick={send} className={`${parentId ? QUIET : ORANGE} mt-2`}>{pending ? t("sending") : t("send")}</button>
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
        <p className="m-0 text-[16px]">
          <strong className="text-dark-slate">{c.author.name ?? t("someone")}</strong>
          {c.author.team && <span className="ml-1.5 rounded-full bg-[#FDF3EE] px-2 py-0.5 text-[14px] font-bold text-[#8A2E00]">{t("team")}</span>}
          <span className="text-[15px]" style={{ color: SUBTLE }}> · {c.when}</span>
        </p>
        <p className="m-0 mt-1 whitespace-pre-line text-[17px] leading-relaxed text-dark-slate [overflow-wrap:anywhere]">{c.body}</p>
        <div className="flex items-center gap-4 text-[15px] [&>button]:min-h-11" style={{ color: SUBTLE }}>
          <button type="button" onClick={like} disabled={!loggedIn} className={`font-semibold ${liked ? "text-[#B23A10]" : ""}`} aria-pressed={liked}>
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

export default function CommentsView({ slug, threads, loggedIn, loginHref }: { slug: string; threads: CommentThread[]; loggedIn: boolean; loginHref: string }) {
  const t = useTranslations("ProjectConversation");
  const tPage = useTranslations("ProjectPage");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [all, setAll] = useState(false);

  // A notification leads to one comment (#c-<id>), which may be among the older ones.
  useEffect(() => {
    const open = () => {
      const id = window.location.hash.slice(3);
      if (!window.location.hash.startsWith("#c-") || !threads.some((c) => c.id === id)) return;
      setAll(true);
      requestAnimationFrame(() => document.getElementById(`c-${id}`)?.scrollIntoView());
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
    // Where the link led, not every time a comment is added.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shown = all ? threads : threads.slice(0, SHOWN);
  return (
    <div>
      {loggedIn ? (
        <Composer slug={slug} parentId={null} placeholder={tPage("askPlaceholder")} />
      ) : (
        <Link href={loginHref} className={`${ORANGE} mt-4`}>{tPage("askLogin")}</Link>
      )}

      {threads.length > 0 && (
        <ul className="m-0 mt-8 list-none space-y-6 p-0">
          {shown.map((c) => (
            <li key={c.id} id={`c-${c.id}`} className="scroll-mt-24">
              <Entry c={c} loggedIn={loggedIn} onReply={() => setReplyTo(replyTo === c.id ? null : c.id)} />
              {(c.replies.length > 0 || replyTo === c.id) && (
                <div className="ml-4 mt-2 space-y-3 border-l-2 pl-4 sm:ml-12" style={{ borderColor: c.replies.some((r) => r.author.team) ? "var(--c)" : LINE }}>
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
      {threads.length > shown.length && <button type="button" onClick={() => setAll(true)} className={`${QUIET} mt-6`}>{tPage("showMoreTalk", { count: threads.length - shown.length })}</button>}
    </div>
  );
}
