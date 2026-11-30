"use client";

import { useEffect, useRef } from "react";

// On a phone the project's menu row scrolls sideways; this brings the
// chosen entry (Arbetsyta, FAQ, …) into view instead of leaving it off-screen.
export default function MenuRowScroll({ className, children }: { className: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = ref.current;
    const on = row?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!row || !on || row.scrollWidth <= row.clientWidth) return;
    row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
  }, []);
  return (
    <div ref={ref} className={className} style={{ scrollbarWidth: "none" }}>
      {children}
    </div>
  );
}
