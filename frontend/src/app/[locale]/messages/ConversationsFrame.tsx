"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Globe, Lock } from "lucide-react";
import { Link, usePathname } from "@/i18n/navigation";
import { setCoachNudgeOnPage } from "@/components/CoachDock";
import { CONVERSATIONS_CHANGED_EVENT } from "@/components/ConversationsPanel";
import PresenceDot from "@/components/PresenceDot";
import { useUserEvents } from "@/components/UserEventsProvider";
import { usePresence } from "@/components/usePresence";
import type { ForumListItem } from "@/lib/forum";
import { htmlToPreviewText } from "@/lib/renderBody";
import { BOX, DISPLAY } from "../projects/[slug]/pageStyle";
import LoginLink from "./LoginLink";
import { MessageSearchBox } from "./MessageSearchBox";
import { NewPrivateChat } from "./NewPrivateChat";
import { Face, Faces, Mark, muted, Unread } from "./style";

type PrivateRoom = {
  id: string;
  type: "DM" | "GROUP";
  name: string | null;
  otherUsers: { id: string; name: string | null; image: string | null }[];
  lastMessage: { body: string; authorId: string } | null;
  lastMessageAt: string;
  unread: boolean;
};

export const forumHref = (f: { kind: "project" | "org"; slug: string }) => `/messages?${f.kind}=${f.slug}`;

// What the pages inside need from the frame. The frame stays mounted while
// you move between topics, so it remembers what was new when you came.
const FrameContext = createContext<{
  forums: ForumListItem[];
  readAt: Record<string, string | null>;
  opened: Record<string, string>;
  markOpened: (topicId: string) => void;
  setGuest: (f: ForumListItem | null) => void;
  /** Inside a project (#1073): the forum's addresses stay in it. */
  project?: string;
}>({ forums: [], readAt: {}, opened: {}, markOpened: () => {}, setGuest: () => {} });
export const useFrame = () => useContext(FrameContext);

/** Where a forum's topics are: under /messages, or in the project the visitor is in. */
export function useForumLinks(place: { kind: "project" | "org"; slug: string }) {
  const { project } = useFrame();
  // Inside a project the topics keep the choice of room while one of them is open.
  const chosen = useSearchParams().get("rum");
  const inside = project === place.slug && place.kind === "project" ? `/projects/${project}/samtal` : null;
  return {
    inside: !!inside,
    all: inside ? (chosen ? `${inside}?rum=${chosen}` : inside) : forumHref(place),
    everything: inside ?? forumHref(place),
    room: (id: string) => (inside ? `${inside}?rum=${id}` : `/messages/${id}`),
    topic: (id: string, messageId: string) => (inside ? `${inside}?${chosen ? `rum=${chosen}&` : ""}m=${messageId}` : `/messages/${id}?m=${messageId}`),
  };
}

const nobody = () => {};
/** The forum in the project's own frame (/projects/[slug]/samtal). */
export function ProjectForumFrame({ slug, readAt: before, children }: { slug: string; /** When you last read each room, before this visit. */ readAt: Record<string, string | null>; children: React.ReactNode }) {
  const [readAt] = useState(before);
  const [opened, setOpened] = useState<Record<string, string>>({});
  const markOpened = useCallback((id: string) => setOpened((o) => ({ ...o, [id]: new Date().toISOString() })), []);
  // As under /messages: the coach's sentence would cover the send button.
  useEffect(() => { setCoachNudgeOnPage(true); return () => setCoachNudgeOnPage(false); }, []);
  const context = useMemo(() => ({ forums: [], readAt, opened, markOpened, setGuest: nobody, project: slug }), [readAt, opened, markOpened, slug]);
  return <FrameContext.Provider value={context}><div data-forum>{children}</div></FrameContext.Provider>;
}

const row = (on: boolean) => `flex w-full items-center gap-3 rounded-2xl p-2.5 text-left hover:bg-[#EEF4F0] ${on ? "md:bg-[#E3F1E6]" : ""}`;

export default function ConversationsFrame({ loggedIn, forums, rooms, children }: { loggedIn: boolean; forums: ForumListItem[]; rooms: PrivateRoom[]; children: React.ReactNode }) {
  const t = useTranslations("Forum");
  const locale = useLocale();
  const roomId = /^\/messages\/([^/]+)/.exec(usePathname())?.[1] ?? null;
  const params = useSearchParams();
  const [guest, setGuest] = useState<ForumListItem | null>(null);
  const [readAt] = useState(() => Object.fromEntries(forums.flatMap((f) => f.rooms.map((r) => [r.id, r.readAt]))));
  const [opened, setOpened] = useState<Record<string, string>>({});
  const markOpened = useCallback((id: string) => setOpened((o) => ({ ...o, [id]: new Date().toISOString() })), []);

  // The coach keeps quiet here: its bubble would cover the send button.
  useEffect(() => { setCoachNudgeOnPage(true); return () => setCoachNudgeOnPage(false); }, []);

  // Unread numbers: from the server at first, then live on every new message
  // and every time something here has been read.
  const [live, setLive] = useState<Record<string, number> | null>(null);
  const events = useUserEvents();
  useEffect(() => {
    if (!loggedIn) return;
    const load = () => void fetch("/api/rooms/unread").then((r) => (r.ok ? r.json() : null)).then((d) => d?.counts && setLive(d.counts)).catch(() => {});
    load();
    window.addEventListener(CONVERSATIONS_CHANGED_EVENT, load);
    events?.addEventListener("room-message", load);
    return () => { window.removeEventListener(CONVERSATIONS_CHANGED_EVENT, load); events?.removeEventListener("room-message", load); };
  }, [loggedIn, events]);
  const unreadForum = (f: ForumListItem) => f.rooms.reduce((n, r) => n + (live ? (live[r.id] ?? 0) : r.unread), 0);
  const unreadRoom = (r: PrivateRoom) => (live ? (live[r.id] ?? 0) : r.unread ? 1 : 0);

  const shown = guest && !forums.some((f) => f.kind === guest.kind && f.slug === guest.slug) ? [guest, ...forums] : forums;
  const wanted = params.get("project") ?? params.get("org");
  const active = shown.find((f) => (roomId ? f.rooms.some((r) => r.id === roomId) : wanted ? f.slug === wanted : false)) ?? (roomId || wanted ? null : shown[0]);
  // A room that is in no forum is a private one, also the one just started.
  const isPrivate = roomId ? !active && !guest : params.get("section") === "chat";
  // On a phone the list and what you opened take turns.
  const inside = !!roomId || !!wanted || params.has("nytt");
  const presence = usePresence(rooms.flatMap((r) => (r.type === "DM" && r.otherUsers[0] ? [r.otherUsers[0].id] : [])));
  const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);
  const tabs = [
    { key: "forum", href: "/messages", on: !isPrivate, Icon: Globe, label: t("tabForum"), n: sum(forums.map(unreadForum)) },
    { key: "private", href: "/messages?section=chat", on: isPrivate, Icon: Lock, label: t("tabPrivate"), n: sum(rooms.map(unreadRoom)) },
  ];
  const when = (iso: string) => {
    const d = new Date(iso);
    const today = d.toDateString() === new Date().toDateString();
    return d.toLocaleString(locale === "en" ? "en-GB" : "sv-SE", today ? { timeZone: "Europe/Stockholm", hour: "2-digit", minute: "2-digit" } : { timeZone: "Europe/Stockholm", day: "numeric", month: "short" });
  };
  const context = useMemo(() => ({ forums, readAt, opened, markOpened, setGuest }), [forums, readAt, opened, markOpened]);

  return (
    <FrameContext.Provider value={context}>
      <div data-project-inner className="mx-auto -mt-4 w-full max-w-[1320px] px-3 pb-10 sm:px-8 sm:pb-14">
        {/* It all fits the window, so the writing field is always in view. */}
        <div data-conversations className="grid h-[calc(100dvh-var(--header-h)-105px)] min-h-[460px] grid-cols-[minmax(0,1fr)] gap-5 md:h-[calc(100dvh-var(--header-h)-97px)] md:grid-cols-[320px_minmax(0,1fr)] lg:grid-cols-[380px_minmax(0,1fr)] min-[137.5rem]:h-[calc((100dvh-var(--header-h))/1.3-37px)]">
          <section aria-label={t("title")} className={`${BOX} ${inside ? "hidden md:flex" : "flex"} min-h-0 flex-col p-4`}>
            <div className="flex items-center justify-between gap-2">
              <h1 className={`${DISPLAY} px-1 text-[28px] font-extrabold tracking-tight text-dark-slate`}>{t("title")}</h1>
              {loggedIn && <MessageSearchBox />}
            </div>
            <nav aria-label={t("tabsLabel")} className="mt-3 grid grid-cols-2 gap-1 rounded-full bg-[#EEF4F0] p-1">
              {tabs.map(({ key, href, on, Icon, label, n }) => (
                <Link key={key} href={href} aria-current={on ? "true" : undefined} className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full text-base font-semibold text-dark-slate ${on ? "bg-white shadow-[0_2px_8px_rgba(18,72,108,.18)]" : ""}`}>
                  <Icon className="h-4 w-4" aria-hidden /> {label} {!on && <Unread n={n} label={t("unread")} />}
                </Link>
              ))}
            </nav>
            <p className={`mt-3 flex items-start gap-2 px-1 text-[15px] ${muted}`}>
              {isPrivate ? <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> : <Globe className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />}
              {isPrivate ? t("privateIntro") : t("forumIntro")}
            </p>
            {isPrivate && loggedIn && <NewPrivateChat />}
            {!loggedIn && (
              <p className={`mt-4 px-1 text-base ${muted}`}>
                <LoginLink className="font-semibold text-seagrass underline" /> {isPrivate ? t("loginPrivate") : t("loginForum")}
              </p>
            )}
            <ul className="-mx-1 mt-3 min-h-0 flex-1 space-y-1 overflow-y-auto px-1">
              {isPrivate
                ? rooms.map((r) => {
                    const other = r.otherUsers[0];
                    const name = r.type === "GROUP" ? (r.name ?? r.otherUsers.map((u) => u.name?.split(" ")[0] ?? "?").join(", ")) : (other?.name ?? "?");
                    const n = unreadRoom(r);
                    return (
                      <li key={r.id}>
                        <Link href={`/messages/${r.id}`} aria-current={r.id === roomId ? "page" : undefined} className={row(r.id === roomId)}>
                          {r.type === "GROUP" ? <Faces people={r.otherUsers.slice(0, 2)} size={32} /> : (
                            <span className="relative shrink-0"><Face name={name} image={other?.image} size={44} />{other && presence[other.id] && <span className="absolute -bottom-0.5 right-0"><PresenceDot online /></span>}</span>
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="flex items-baseline justify-between gap-2">
                              <span className="truncate text-base font-semibold text-dark-slate">{name}</span>
                              <span className={`shrink-0 text-sm ${muted}`} suppressHydrationWarning>{r.lastMessage ? when(r.lastMessageAt) : ""}</span>
                            </span>
                            <span className="flex items-center gap-2">
                              <span className={`min-w-0 flex-1 truncate text-[15px] ${n > 0 ? "font-semibold text-dark-slate" : muted}`}>{r.lastMessage ? htmlToPreviewText(r.lastMessage.body) || t("aFile") : t("sayHi")}</span>
                              <Unread n={n} label={t("unread")} />
                            </span>
                          </span>
                        </Link>
                      </li>
                    );
                  })
                : shown.map((f) => (
                    <li key={`${f.kind}:${f.slug}`}>
                      <Link href={forumHref(f)} aria-current={f === active ? "true" : undefined} className={row(f === active)}>
                        <Mark name={f.name} image={f.image} color={f.color} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-base font-semibold text-dark-slate">{f.name}</span>
                          <span className={`block truncate text-[15px] ${muted}`}>{f.latest ?? t("startHere")}</span>
                        </span>
                        <Unread n={unreadForum(f)} label={t("unread")} />
                      </Link>
                    </li>
                  ))}
            </ul>
            {!isPrivate && shown.length === 0 && <p className={`px-1 pb-2 text-base ${muted}`}>{t("noForums")} <Link href="/projects" className="font-semibold text-seagrass underline">{t("findProject")}</Link></p>}
          </section>
          <div className={`${inside ? "flex" : "hidden md:flex"} min-h-0 min-w-0 flex-col`}>{children}</div>
        </div>
      </div>
    </FrameContext.Provider>
  );
}
