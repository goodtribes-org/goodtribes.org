"use client";

import { useEffect, type ReactNode } from "react";
import { Link } from "@/i18n/navigation";

// A link that gets focus back when the person returns with Back (Codex,
// a2c0dabb8: Hem → "Visa uppgifter i Arbetet" → Back left focus on the page).
// The browser restores the scroll; this puts focus on the same link without
// moving the page. Remembered for this tab only, and only for this page.
const KEY = "gt:return-focus";

export default function ReturnFocusLink({ id, href, className, children }: { id: string; href: string; className?: string; children: ReactNode }) {
  useEffect(() => {
    const restore = () => {
      let marker: string | null = null;
      try {
        marker = sessionStorage.getItem(KEY);
      } catch {}
      if (marker !== `${window.location.pathname}#${id}`) return;
      try {
        sessionStorage.removeItem(KEY);
      } catch {}
      document.getElementById(id)?.focus({ preventScroll: true });
    };
    restore();
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) restore();
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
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
