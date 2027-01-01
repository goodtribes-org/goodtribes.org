"use client";

// The two personal things in the header (#366, #1115): 💬 opens the
// conversation panel (badge: unread conversations, someone is waiting for your
// reply) and Min dag goes to your own page (badge: what waits for your answer,
// the same number as Att göra on a phone). On a phone Min dag is the bar along
// the bottom (PersonalBar). What's new is the number on your picture (AuthNav).

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { ListChecks } from "lucide-react";
import { Link, usePathname } from "@/i18n/navigation";
import { useUserEvents } from "@/components/UserEventsProvider";
import { openConversations, CONVERSATIONS_CHANGED_EVENT } from "@/components/ConversationsPanel";
import { ME_COUNTS_EVENT } from "@/components/PersonalBar";

const POLL_MS = 30_000;

function Badge({ n, label }: { n: number; label: string }) {
  if (n <= 0) return null;
  return (
    <span className="absolute -right-1.5 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-coral px-1 text-[10px] font-bold leading-none text-white" aria-label={label}>
      {n > 9 ? "9+" : n}
    </span>
  );
}

// Same size and stroke as SearchButton's magnifier, so the three read as one row.
const iconClass = "h-5 w-5";

export default function HeaderMine() {
  const t = useTranslations("Conversations");
  const tNav = useTranslations("Nav");
  const pathname = usePathname();
  const eventSource = useUserEvents();
  const [unreadRooms, setUnreadRooms] = useState(0);
  const [todo, setTodo] = useState(0);

  const refreshRooms = useCallback(() => {
    fetch("/api/rooms/unread")
      .then((r) => (r.ok ? r.json() : { unreadRoomIds: [] }))
      .then((d) => setUnreadRooms((d.unreadRoomIds ?? []).length))
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshRooms();
  }, [pathname, refreshRooms]);

  // Unread conversations: re-checked now and then, and when the panel opens one.
  useEffect(() => {
    const id = setInterval(refreshRooms, POLL_MS);
    window.addEventListener(CONVERSATIONS_CHANGED_EVENT, refreshRooms);
    return () => {
      clearInterval(id);
      window.removeEventListener(CONVERSATIONS_CHANGED_EVENT, refreshRooms);
    };
  }, [refreshRooms]);

  // PersonalBar already asks for this number on every page, so it is only passed on.
  useEffect(() => {
    const on = (e: Event) => setTodo((e as CustomEvent<{ todo: number }>).detail?.todo ?? 0);
    window.addEventListener(ME_COUNTS_EVENT, on);
    return () => window.removeEventListener(ME_COUNTS_EVENT, on);
  }, []);

  // A message arriving live bumps 💬 straight away.
  useEffect(() => {
    if (!eventSource) return;
    function onNotification(e: MessageEvent) {
      try {
        const { notification } = JSON.parse(e.data) as { notification: { type: string } };
        if (notification.type.startsWith("room_")) refreshRooms();
      } catch {}
    }
    eventSource.addEventListener("notification", onNotification);
    return () => eventSource.removeEventListener("notification", onNotification);
  }, [eventSource, refreshRooms]);

  return (
    <>
      <button
        type="button"
        onClick={() => openConversations()}
        data-tour="nav-messages"
        className="relative shrink-0 p-1 text-dark-slate/60 transition-colors hover:text-dark-slate"
        aria-label={t("title")}
        title={t("title")}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className={iconClass} aria-hidden="true">
          <path d="M21 11.5a8.5 8.5 0 01-12.6 7.4L3 20l1.2-4.6A8.5 8.5 0 1121 11.5z" />
        </svg>
        <Badge n={unreadRooms} label={t("unreadCount", { count: unreadRooms })} />
      </button>
      <Link
        href="/my-goodtribes"
        aria-current={pathname === "/my-goodtribes" ? "page" : undefined}
        aria-label={todo > 0 ? `${tNav("myDay")}: ${tNav("waiting", { count: todo })}` : tNav("myDay")}
        title={tNav("myDay")}
        className="hidden min-h-9 shrink-0 items-center gap-1.5 text-[15px] font-semibold text-dark-slate hover:underline hover:underline-offset-4 md:flex"
      >
        <ListChecks className="h-5 w-5" strokeWidth={1.8} aria-hidden />
        <span className="hidden min-[900px]:inline">{tNav("myDay")}</span>
        {todo > 0 && <span aria-hidden className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#C94C00] px-1.5 text-xs font-bold leading-none text-white">{todo > 99 ? "99+" : todo}</span>}
      </Link>
    </>
  );
}
