"use client";

import { useEffect, useRef, useState } from "react";
import { stepsAlong, type Curve } from "./trailSteps";

// The first footprints on wide windows (Niklas, 2026-12-31): from orange's boots on
// the mountain, down through the grass and between the values, to the first phase.
// Trail takes over at the picture's edge. Measured, since where orange stands
// depends on the window. Fills the picture's section, behind everything but the
// landscape. Decoration: without it nothing is missing.
const WIDE = 1280;
// Between the boots, in parts of the hikers' picture.
const BOOTS = { x: 0.1, y: 0.585 };

export default function FirstTrail() {
  const ref = useRef<HTMLDivElement>(null);
  const [m, setM] = useState<{ w: number; h: number; curves: Curve[]; scale: number } | null>(null);
  useEffect(() => {
    const el = ref.current?.parentElement;
    const hikers = el?.querySelector("[data-hikers]");
    const words = el?.querySelector("[data-words]");
    const values = el?.querySelector("[data-values]");
    if (!el || !hikers || !words || !values) return;
    const measure = () => {
      if (innerWidth < WIDE) return setM(null);
      const r = el.getBoundingClientRect(), p = hikers.getBoundingClientRect(), t = words.getBoundingClientRect(), v = values.getBoundingClientRect();
      if (!p.width) return setM(null);
      const x = p.left - r.left + p.width * BOOTS.x, y = p.top - r.top + p.height * BOOTS.y;
      const mid = r.width / 2, band = v.top - r.top, clear = Math.max(x, t.right - r.left + 34);
      const turn = Math.max(y + 40, band - 70);
      setM({ w: r.width, h: r.height, scale: innerWidth >= 2200 ? 1.3 : 0.9, curves: [[[x, y], [clear, y + 30], [clear, turn - 60], [clear, turn]], [[clear, turn], [clear, band + 10], [mid, band - 20], [mid, band + 40]], [[mid, band + 40], [mid, band + 60], [mid, r.height - 20], [mid, r.height]]] });
    };
    measure();
    const watch = new ResizeObserver(measure);
    [el, hikers, words].forEach((x) => watch.observe(x));
    return () => watch.disconnect();
  }, []);
  const steps = m ? m.curves.flatMap((c) => stepsAlong(c, { walker: 0, walkers: 1, scale: m.scale })) : [];
  return (
    <div ref={ref} aria-hidden className="pointer-events-none absolute inset-0 hidden lg:block">
      {m && (
        <svg width={m.w} height={m.h} className="absolute left-0 top-0" fill="#FF6500">
          {steps.map((s, i) => <use key={i} href="#gt-fotspar" transform={s} style={{ animation: `gt-print .4s ${600 + i * 130}ms both` }} />)}
        </svg>
      )}
    </div>
  );
}
