"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import type { VisitEvent } from "@/lib/pageVisitRules";

// Besök per sida och dag (målbilden, beslut 5, #683): tells /api/visit which
// page is shown, once per page change. Only the path is sent; no cookie, no
// id. Prefetching doesn't run this, so only pages people see are counted.
// The same page within a couple of seconds is one visit: React may run the
// effect twice (strict mode), and a quick re-render isn't a new visit.
let last: { path: string; at: number } | null = null;

function send(payload: { path: string } | { event: VisitEvent }) {
  const body = JSON.stringify(payload);
  try {
    if (navigator.sendBeacon) navigator.sendBeacon("/api/visit", new Blob([body], { type: "application/json" }));
    else void fetch("/api/visit", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true });
  } catch {
    // Counting never breaks a page.
  }
}

/** Counts a door into the site that isn't a page change (#707), like the start page's dream box. */
export function countVisitEvent(event: VisitEvent) {
  send({ event });
}

export default function PageVisitBeacon() {
  const pathname = usePathname();
  useEffect(() => {
    if (!pathname) return;
    const now = Date.now();
    if (last && last.path === pathname && now - last.at < 3000) return;
    last = { path: pathname, at: now };
    send({ path: pathname });
  }, [pathname]);
  return null;
}
