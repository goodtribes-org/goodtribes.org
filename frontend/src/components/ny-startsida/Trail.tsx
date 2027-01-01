import { BarChart3, Flag, Layers, Lightbulb, Rocket, Users } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { newHomeDisplayFont } from "./fonts";
import { stepsAlong, type Curve } from "./trailSteps";

// The start page as a board game (#1018, Niklas 2026-12-27): each phase is a
// space between two panels, and footprints lead there and on. One person takes
// the first step; whoever sits in a panel gets up and comes along, until all
// four walk the last bit together to the footer, where they sit in the grass.
// Each space leads to the phase on "Så fungerar det", which has it as its
// anchor. The prints are decoration, so the page says the same thing without them.
const PHASES = {
  dream: { icon: Lightbulb, bg: "#E25600", ink: "#FFFFFF" },
  startup: { icon: Users, bg: "#12486C", ink: "#fff" },
  launch: { icon: Rocket, bg: "#0A7A0A", ink: "#fff" },
  establish: { icon: Layers, bg: "#0F6146", ink: "#fff" },
  scale: { icon: BarChart3, bg: "#12384A", ink: "#fff" },
  impact: { icon: Flag, bg: "#D30505", ink: "#fff" },
} as const;
export type TrailPhase = keyof typeof PHASES;
const ORDER = Object.keys(PHASES) as TrailPhase[];
const ANCHOR: Record<TrailPhase, string> = { dream: "idea", startup: "startup", launch: "launch", establish: "establish", scale: "scale", impact: "impact" };

// The hikers' own colours (values.ts), in the order they join.
const WALKERS = ["#FF6500", "#12486C", "#0A7A0A", "#D30505"];
// The order down to the two ways, where the blue one turns off to the left.
const PARTING = ["#FF6500", "#0A7A0A", "#12486C"];
const WALKING: Record<TrailPhase, number> = { dream: 1, startup: 1, launch: 2, establish: 3, scale: 3, impact: 3 };

const PRINT = "gt-fotspar";

/** The shape every print points to, and how they appear one by one as the page
 *  is scrolled. Without support for that, or with less motion asked for, they
 *  are simply there. Once per page. */
export function TrailDefs() {
  return (
    <>
      <style>{`@media (prefers-reduced-motion:no-preference){@supports (animation-timeline:view()){
[data-trail]{view-timeline:--trail block}
[data-trail] use{animation:gt-print linear both;animation-timeline:--trail}
@keyframes gt-print{from{opacity:0}to{opacity:1}}}}`}</style>
      <svg width="0" height="0" className="absolute" aria-hidden>
        <path id={PRINT} d="M0-15C5-15 7-10 6.4-5 5.9-1 4.4 2 4 4.5H-3C-4 1-6-4-5.6-9-5.3-13-3-15 0-15ZM-3 7.5H4C4.6 12 3.4 15 .6 15S-3.4 12-3 7.5Z" />
      </svg>
    </>
  );
}

/** `from`–`to`: when on its way through the window the leg appears, in percent. */
function Leg({ curve, walkers, scale, from, to, colors = WALKERS }: { curve: Curve; walkers: number; colors?: string[]; scale: number; from: number; to: number }) {
  return colors.slice(0, walkers).map((color, w) => {
    const steps = stepsAlong(curve, { walker: w, walkers, scale });
    return (
      <g key={color} fill={color}>
        {steps.map((s, i) => {
          const start = Math.round(from + ((to - from) * i) / steps.length);
          return <use key={i} href={`#${PRINT}`} transform={s} style={{ animationRange: `cover ${start}% cover ${start + 3}%` }} />;
        })}
      </g>
    );
  });
}

/** One phase, with the footprints to it and on to the panel below. `to` is the
 *  side that panel is on; on a phone the prints cross the other way each time.
 *  `down`: they go on straight down instead, to what stands in the middle. */
export default function Trail({ phase, title, body, to, down = false }: { phase: TrailPhase; title: string; body: string; to: "left" | "right"; down?: boolean }) {
  const p = PHASES[phase];
  const walkers = WALKING[phase];
  const first = phase === ORDER[0];
  const s = to === "left" ? -1 : 1;
  const [a, b] = to === "left" ? [992, 240] : [240, 992];
  // The first ones go on from the picture (FirstTrail).
  const arriving: Curve = first
    ? [[616, -4], [616, 14], [616, 32], [616, 52]]
    : [[a, 0], [a, 90], [a + s * 60, 100], [616 - s * 200, 100]];
  const leaving: Curve = down ? [[616, 158], [616, 190], [616, 230], [616, 268]] : [[616 + s * 200, 100], [b - s * 50, 100], [b, 110], [b, 200]];
  return (
    <div data-trail className={`relative lg:h-auto ${down ? "h-[180px] lg:aspect-[1232/270]" : "h-[150px] lg:aspect-[1232/200]"}`}>
      <svg viewBox="0 0 1232 200" className="absolute inset-x-0 top-0 hidden w-full overflow-visible lg:block" aria-hidden>
        <Leg curve={arriving} walkers={walkers} scale={1} from={10} to={22} />
        <Leg curve={leaving} walkers={walkers} scale={1} from={24} to={38} colors={down ? PARTING : WALKERS} />
      </svg>
      <svg viewBox="0 0 350 150" className="absolute left-1/2 top-0 h-[150px] w-[350px] -translate-x-1/2 overflow-visible lg:hidden" aria-hidden>
        <Leg curve={[[175 - 90 * s, 2], [175 - 90 * s, 22], [175 - 50 * s, 16], [175 - 44 * s, 42]]} walkers={walkers} scale={0.62} from={10} to={20} />
        <Leg curve={down ? [[175, 110], [175, 130], [175, 155], [175, 180]] : [[175 + 44 * s, 108], [175 + 50 * s, 134], [175 + 90 * s, 128], [175 + 90 * s, 149]]} walkers={walkers} scale={0.62} from={22} to={34} colors={down ? PARTING : WALKERS} />
      </svg>
      <Link href={`/how-it-works#${ANCHOR[phase]}`} className={`group absolute left-1/2 flex w-max max-w-[calc(100vw-24px)] -translate-x-1/2 -translate-y-1/2 items-center gap-3 rounded-full border-[3px] bg-white py-1.5 pl-1.5 pr-6 shadow-[0_6px_0_rgba(27,31,29,.10)] transition-transform hover:-translate-y-[calc(50%+3px)] focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-[#1B1F1D] motion-reduce:transition-none xl:gap-4 xl:border-4 xl:py-2 xl:pl-2 xl:pr-8 ${down ? "top-[75px] lg:top-[37%]" : "top-1/2"}`} style={{ borderColor: p.bg }}>
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full xl:h-16 xl:w-16" style={{ background: p.bg, color: p.ink }}>
          <p.icon className="h-7 w-7 xl:h-9 xl:w-9" strokeWidth={2.2} aria-hidden />
        </span>
        <span>
          <span className={`${newHomeDisplayFont.className} block text-[23px] font-extrabold leading-none xl:text-[32px]`}>
            <span className="font-bold text-[#6A716D]">{ORDER.indexOf(phase) + 1}</span> {title}
          </span>{" "}
          <span className="mt-1 block text-[15px] font-medium leading-tight text-[#3D4540] xl:text-[17px]">{body}</span>
        </span>
      </Link>
    </div>
  );
}

/** All four together, on a phone: from the last panel into the middle, or
 *  straight down. Wide windows have HomeTrail. */
export function TogetherTrail({ straight = false }: { straight?: boolean }) {
  const x = straight ? 175 : 110;
  return (
    <div data-trail className="relative h-[110px] lg:hidden" aria-hidden>
      <svg viewBox="0 0 350 110" className="absolute left-1/2 top-0 h-[110px] w-[350px] -translate-x-1/2">
        <Leg curve={[[x, 4], [x, 55], [175, 55], [175, 108]]} walkers={4} scale={0.62} from={10} to={32} />
      </svg>
    </div>
  );
}
