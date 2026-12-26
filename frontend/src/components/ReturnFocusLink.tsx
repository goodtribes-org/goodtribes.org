"use client";

import { useEffect, type ReactNode } from "react";
import { Link } from "@/i18n/navigation";

// A link that gets focus back when the person returns with Back (Codex,
// a2c0dabb8: Hem → "Visa uppgifter i Arbetet" → Back left focus on the page).
// The browser restores the scroll; this puts focus on the same link without
// moving the page. Remembered for this tab only, and only for this page.
const KEY = "gt:return-focus";

/** The link on this page the person is coming back to: named in the address (#id), or the one they left by. */
export function returningTo(): string | null {
  if (window.location.hash.length > 1) return decodeURIComponent(window.location.hash.slice(1));
  try {
    const marker = sessionStorage.getItem(KEY);
    return marker?.startsWith(`${window.location.pathname}#`) ? marker.slice(marker.indexOf("#") + 1) : null;
  } catch {
    return null;
  }
}

export default function ReturnFocusLink({ id, href, className, children }: { id: string; href: string; className?: string; children: ReactNode }) {
  useEffect(() => {
    // The page may come back from Next's own cache still hidden for a few
    // frames, when focus can't land yet: try for a while, and forget the
    // click only once the link really has focus.
    let frame = 0;
    let tries = 0;
    const restore = () => {
      let marker: string | null = null;
      try {
        marker = sessionStorage.getItem(KEY);
      } catch {}
      if (marker !== `${window.location.pathname}#${id}`) return;
      const link = document.getElementById(id);
      link?.focus({ preventScroll: true });
      if (link && document.activeElement === link) {
        try {
          sessionStorage.removeItem(KEY);
        } catch {}
        return;
      }
      if (tries++ < 60) frame = requestAnimationFrame(restore);
    };
    restore();
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        tries = 0;
        restore();
      }
    };
    window.addEventListener("pageshow", onShow);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pageshow", onShow);
    };
  }, [id]);

  return (
    <Link
      id={id}
      href={href}
      className={className}
      onClick={() => {
        try {
          sessionStorage.setItem(KEY, `${window.location.pathname}#${id}`);
        } catch {}
      }}
    >
      {children}
    </Link>
  );
}
