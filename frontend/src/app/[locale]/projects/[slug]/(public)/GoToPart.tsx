"use client";

import { useEffect } from "react";

// The old tabs (Stöd, Teamet, Kommentarer, FAQ) lead here with ?del=<part>.
// An old link may also point at one thing on such a tab (#c-…, #resurs-…),
// and the browser keeps that through the redirect: then that is where to go.
export default function GoToPart() {
  useEffect(() => {
    const url = new URL(window.location.href);
    const part = url.searchParams.get("del");
    if (!part) return;
    url.searchParams.delete("del");
    const target = document.getElementById(decodeURIComponent(url.hash.slice(1))) ?? document.getElementById(part);
    if (!url.hash) url.hash = part;
    window.history.replaceState(null, "", url);
    target?.scrollIntoView();
  }, []);
  return null;
}
