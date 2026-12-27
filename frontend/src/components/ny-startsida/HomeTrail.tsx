"use client";

import { useEffect, useRef, useState } from "react";
import { showsAt, stepsAlong, type Curve } from "./trailSteps";

// The last bit of the journey on wide windows (#1020): all four go from the
// impact panel past the questions, and in between the footer's columns to where
// each of them sits in the grass. Measured, since a question can be opened and
// the footer is its own component. Decoration: without it nothing is missing.
const WIDE = 1024;
const [GREEN, BLUE, RED, ORANGE] = ["#0A7A0A", "#12486C", "#D30505", "#FF6500"];
// From left to right, as they sit in FooterScene; the first walker keeps to the
// right on the way down.
const SEATS = [[GREEN, "gron"], [BLUE, "bla"], [RED, "rod"], [ORANGE, "orange"]] as const;
const WALKERS = [ORANGE, RED, BLUE, GREEN];

function Prints({ steps, color, height, screen }: { steps: string[]; color: string; height: number; screen: number }) {
  return <g fill={color}>{steps.map((s, i) => <use key={i} href="#gt-fotspar" transform={s} style={{ animationRange: showsAt(s, height, screen) }} />)}</g>;
}

/** Past the questions. Fills its nearest positioned parent. */
export function QuestionsTrail() {
  const ref = useRef<HTMLDivElement>(null);
  const [m, setM] = useState<{ w: number; h: number; ask: number; screen: number } | null>(null);
  useEffect(() => {
    const el = ref.current?.parentElement;
    if (!el) return;
    const measure = () => {
      const questions = el.querySelector("[data-questions]");
      if (innerWidth < WIDE || !questions) return setM(null);
      const r = el.getBoundingClientRect();
      const zoom = r.width / el.offsetWidth;
      setM({ w: el.offsetWidth, h: el.offsetHeight, ask: (questions.getBoundingClientRect().bottom - r.top) / zoom, screen: innerHeight / zoom });
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  let legs: Curve[] = [];
  if (m) {
    const from = Math.min(240, m.w * 0.18), lane = 444, side = Math.max(90, m.w / 2 - 520), mid = m.w / 2 + 5;
    legs = [
      [[from, 6], [from, 110], [lane, 70], [lane, 200]],
      [[lane, 206], [lane + 26, m.ask * 0.45], [lane - 60, m.ask * 0.62], [lane - 40, m.ask - 60]],
      [[lane - 41, m.ask - 54], [lane - 30, m.ask + 70], [side, m.ask + 20], [side, m.ask + 170]],
      [[side, m.ask + 176], [side, m.h - 20], [mid, m.h - 110], [mid, m.h - 2]],
    ];
  }
  return (
    <div ref={ref} aria-hidden className="pointer-events-none absolute inset-0 hidden lg:block">
      {m && (
        <svg data-trail width={m.w} height={m.h} className="absolute left-0 top-0 overflow-visible">
          {WALKERS.map((color, walker) => <Prints key={color} color={color} height={m.h} screen={m.screen} steps={legs.flatMap((leg) => stepsAlong(leg, { walker, walkers: 4, scale: 0.86 }))} />)}
        </svg>
      )}
    </div>
  );
}

/** Down through the footer, each to their own place in the grass. */
export function HomewardTrail() {
  const ref = useRef<HTMLDivElement>(null);
  const [m, setM] = useState<{ w: number; h: number; grass: number; screen: number; seats: { x: number; y: number }[] } | null>(null);
  useEffect(() => {
    const el = ref.current;
    const sky = document.querySelector("[data-footer-sky]");
    if (!el || !sky) return;
    const people = SEATS.map(([, name]) => sky.querySelector(`img[src*="vandrare-${name}"]`));
    const measure = () => {
      if (innerWidth < WIDE || !el.offsetWidth || people.some((p) => !p)) return setM(null);
      const r = el.getBoundingClientRect(), s = sky.getBoundingClientRect();
      const zoom = r.width / el.offsetWidth;
      setM({
        w: el.offsetWidth, h: (s.bottom - r.top) / zoom, grass: (s.top - r.top) / zoom, screen: innerHeight / zoom,
        seats: people.map((p) => { const b = p!.getBoundingClientRect(); return { x: (b.left + b.width / 2 - r.left) / zoom, y: (b.top - r.top) / zoom - 12 }; }),
      });
    };
    measure();
    // The people too: their pictures load late and change where the hats are.
    const watch = new ResizeObserver(measure);
    watch.observe(document.body);
    people.forEach((p) => p && watch.observe(p));
    return () => watch.disconnect();
  }, []);
  return (
    <div ref={ref} aria-hidden className="pointer-events-none relative z-10 lg:h-14">
      {m && (
        <svg data-trail width={m.w} height={m.h} className="absolute left-0 top-0 overflow-visible">
          {SEATS.map(([color], i) => {
            const x = m.w / 2 + 5 + (i - 1.5) * 19;
            const seat = m.seats[i];
            const down: Curve = [[x, 0], [x, m.grass * 0.3], [x, m.grass * 0.7], [x, m.grass - 34]];
            const home: Curve = [[x, m.grass - 26], [x + (seat.x - x) * 0.04, m.grass + 34], [seat.x, m.grass - 40], [seat.x, seat.y]];
            return <Prints key={color} color={color} height={m.h} screen={m.screen} steps={[...stepsAlong(down, { walker: 0, walkers: 1, scale: 0.68 }), ...stepsAlong(home, { walker: 0, walkers: 1, scale: 0.62 })]} />;
          })}
        </svg>
      )}
    </div>
  );
}
