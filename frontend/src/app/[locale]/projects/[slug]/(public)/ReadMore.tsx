"use client";

import { useEffect, useRef, useState } from "react";
import { QUIET } from "../pageStyle";

const SHORT = 560;

// The start of the story, and the rest when you ask for it. The whole text is
// on the page from the beginning, so it can be found and read out.
export default function ReadMore({ label, children }: { label: string; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      // A few lines more is no reason for a button.
      const tall = (el.firstElementChild?.scrollHeight ?? 0) > SHORT + 160;
      setLong(tall);
      if (!tall) setOpen(true);
    };
    measure();
    const seen = new ResizeObserver(measure);
    if (el.firstElementChild) seen.observe(el.firstElementChild);
    return () => seen.disconnect();
  }, []);
  const cut = !open;
  return (
    <div>
      <div
        ref={box}
        onFocusCapture={() => setOpen(true)}
        className={cut ? "overflow-hidden" : undefined}
        style={cut ? { maxHeight: SHORT, ...(long ? { maskImage: "linear-gradient(black 72%, transparent)" } : {}) } : undefined}
      >
        <div className="grid gap-9 [&>*]:min-w-0">{children}</div>
      </div>
      {long && !open && <button type="button" onClick={() => setOpen(true)} className={`${QUIET} mt-4`}>{label}</button>}
    </div>
  );
}
