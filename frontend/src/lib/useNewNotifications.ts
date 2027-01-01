"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "@/i18n/navigation";
import { useUserEvents } from "@/components/UserEventsProvider";
import { REMINDED_EVENT } from "@/components/RemindLaterButton";

export const NOTIFICATIONS_SEEN_EVENT = "gt:notifications:seen";

/** How many notifications the signed-in person hasn't seen: the number on
    their picture and beside Notiser. Nothing is asked for without an account. */
export function useNewNotifications(signedIn: boolean): number {
  const pathname = usePathname();
  const eventSource = useUserEvents();
  const [count, setCount] = useState(0);

  const refresh = useCallback(() => {
    if (!signedIn) return;
    fetch("/api/notifications")
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => Array.isArray(d) && setCount(d.filter((n: { read: boolean }) => !n.read).length))
      .catch(() => {});
  }, [signedIn]);

  useEffect(() => {
    refresh();
  }, [pathname, refresh]);
  useEffect(() => {
    window.addEventListener(NOTIFICATIONS_SEEN_EVENT, refresh);
    window.addEventListener(REMINDED_EVENT, refresh);
    return () => {
      window.removeEventListener(NOTIFICATIONS_SEEN_EVENT, refresh);
      window.removeEventListener(REMINDED_EVENT, refresh);
    };
  }, [refresh]);
  useEffect(() => {
    if (!eventSource) return;
    const on = () => setCount((n) => n + 1);
    eventSource.addEventListener("notification", on);
    return () => eventSource.removeEventListener("notification", on);
  }, [eventSource]);

  return count;
}
