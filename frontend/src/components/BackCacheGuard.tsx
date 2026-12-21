"use client";

import { useEffect } from "react";

// Private text must not come back with the browser's Back button after
// someone else has signed in (Codex, #753). Our pages are sent with
// no-store, which keeps them out of most browsers' back/forward cache, but
// not all. When a page is shown from that cache, ask who is signed in now;
// if it isn't who the page was made for, load it again from the server.
export default function BackCacheGuard({ userId }: { userId: string | null }) {
  useEffect(() => {
    const onShow = async (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      try {
        const res = await fetch("/api/auth/session", { cache: "no-store", credentials: "same-origin" });
        const now = ((await res.json()) as { user?: { id?: string } } | null)?.user?.id ?? null;
        if (now !== userId) window.location.reload();
      } catch {
        // Can't tell: reload rather than risk showing someone else's page.
        window.location.reload();
      }
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, [userId]);
  return null;
}
