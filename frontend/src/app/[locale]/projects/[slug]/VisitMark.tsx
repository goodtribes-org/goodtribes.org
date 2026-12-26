"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { markVisit } from "./visit-actions";

const EVERY = 5 * 60_000;
const marked = new Map<string, number>();

/**
 * Remembers that the member is here, so the timeline can say what is new since
 * last time (#996). `read`: what is new is on the screen.
 */
export default function VisitMark({ slug, read = false }: { slug: string; read?: boolean }) {
  const pathname = usePathname();
  useEffect(() => {
    if (read) {
      markVisit(slug, true).catch(() => {});
      return;
    }
    if (Date.now() - (marked.get(slug) ?? 0) < EVERY) return;
    marked.set(slug, Date.now());
    markVisit(slug).catch(() => {});
  }, [slug, pathname, read]);
  return null;
}
