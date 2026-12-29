"use client";

import { useEffect, useRef, useState } from "react";
import { DISPLAY } from "../pageStyle";

// Once the top is out of sight, the name and the way to help follow along.
export default function StickyBar({ title, lang, children }: { title: string; lang?: string; children: React.ReactNode }) {
  const mark = useRef<HTMLSpanElement>(null);
  const [past, setPast] = useState(false);
  useEffect(() => {
    const seen = new IntersectionObserver(([e]) => setPast(!e.isIntersecting && e.boundingClientRect.top < 0));
    if (mark.current) seen.observe(mark.current);
    return () => seen.disconnect();
  }, []);
  return (
    <>
      <span ref={mark} aria-hidden className="pointer-events-none block h-px" />
      {past && (
        <div className="fixed inset-x-0 top-0 z-[60] border-b border-dark-slate/10 bg-white">
          <div className="mx-auto flex max-w-[1100px] items-center justify-between gap-4 px-4 py-2.5 sm:px-8">
            <span lang={lang} className={`${DISPLAY} min-w-0 truncate text-[20px] font-bold text-dark-slate`}>{title}</span>
            {children}
          </div>
        </div>
      )}
    </>
  );
}

