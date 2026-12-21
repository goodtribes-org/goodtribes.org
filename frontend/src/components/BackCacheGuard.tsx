"use client";

import { useEffect } from "react";

// Private text must not come back with the browser's Back button after
// someone else has signed in (Codex, #753, #884). Our pages are sent with
// no-store, which keeps them out of most browsers' back/forward cache, but
// not all. When a page is shown from that cache it is hidden and made inert
// at once, before anyone can see, focus or hear it (Codex, d986c8a3); then
// we ask who is signed in now. The same person gets the page back as it
// was; anyone else, or no answer, gets it loaded again from the server.
export function hidePage() {
  document.documentElement.style.visibility = "hidden";
  document.body.inert = true;
}

export function showPage() {
  document.documentElement.style.visibility = "";
  document.body.inert = false;
}

export async function checkRestoredPage(userId: string | null, fetchSession: () => Promise<Response>, reload: () => void) {
  hidePage();
  try {
    const res = await fetchSession();
    const now = ((await res.json()) as { user?: { id?: string } } | null)?.user?.id ?? null;
    if (now === userId) return showPage();
  } catch {
    // Can't tell: stay hidden and reload rather than risk someone else's page.
  }
  reload();
}

export default function BackCacheGuard({ userId }: { userId: string | null }) {
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      void checkRestoredPage(
        userId,
        () => fetch("/api/auth/session", { cache: "no-store", credentials: "same-origin" }),
        () => window.location.reload(),
      );
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, [userId]);
  return null;
}
