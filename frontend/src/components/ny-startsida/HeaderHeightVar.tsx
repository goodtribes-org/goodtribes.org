"use client";

import { useEffect } from "react";

// Sets --home-header-h on <html> to the site header's real height, so the
// start page's picture can go up behind it on every screen size.
export default function HeaderHeightVar() {
  useEffect(() => {
    const header = document.querySelector<HTMLElement>("header[data-site-header]");
    if (!header) return;
    const set = () => document.documentElement.style.setProperty("--home-header-h", `${header.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(header);
    return () => {
      ro.disconnect();
      document.documentElement.style.removeProperty("--home-header-h");
    };
  }, []);
  return null;
}
