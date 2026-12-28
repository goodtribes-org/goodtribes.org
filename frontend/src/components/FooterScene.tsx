"use client";

import { usePathname } from "@/i18n/navigation";
import { isGivenDreamPage, isMoneyPage, isProjectPage, isTestJourneyPage } from "@/lib/projectPagePath";

// The four people at the very bottom of every page, in the light of the part
// of the site you're in (Niklas, 2026-12-23), with the leaf figures small and
// playful in the grass between them. They stand still (Niklas): the play is in
// how they lean. This is the one place a leaf figure is there for joy alone;
// everywhere else it means an agent did something or offers help.
const PEOPLE = ["gron", "bla", "rod", "orange"] as const;

// Sunset: the start page and "Så fungerar det", whose light follows the day (#1020). Day: about and the rest. Morning: dreams, projects and your
// own work. Evening: organisations, challenges and funding calls. Open: a
// project's own pages, where the page's sky runs on behind the hills (ProjectSky,
// which also makes it see-through in the project's work rooms).
const LIGHT = {
  sunset: { sky: "linear-gradient(#FFE3C4, #FFD3A8 26%, #FFB98A 55%, #F2A0A0)", land: "none", veil: "linear-gradient(rgba(255,170,100,0), rgba(255,150,80,.46) 40%, rgba(255,190,110,.10) 85%)" },
  open: { sky: "transparent", land: "none", veil: "transparent" },
  day: { sky: "linear-gradient(#FCFCFB, #CFE5FB 45%, #A9D5FB)", land: "none", veil: "transparent" },
  morning: { sky: "linear-gradient(#FCFCFB, #FFEBD6 45%, #FFD3AE)", land: "saturate(1.1)", veil: "linear-gradient(rgba(255,196,130,0), rgba(255,190,120,.42) 45%, rgba(255,200,120,.1) 85%)" },
  evening: { sky: "linear-gradient(#FCFCFB, #EADFF3 40%, #C3B8E8)", land: "saturate(.95) brightness(.95)", veil: "linear-gradient(rgba(150,120,210,0), rgba(150,110,200,.36) 45%, rgba(110,90,180,.16) 85%)" },
} as const;

function lightFor(path: string): keyof typeof LIGHT {
  if (path === "/" || path === "/how-it-works") return "sunset";
  if (isProjectPage(path) || isGivenDreamPage(path) || isMoneyPage(path) || isTestJourneyPage(path)) return "open";
  if (/^\/(projects|ideas|ideaverkstad|micro-tasks|dashboard|my-goodtribes)(\/|$)/.test(path)) return "morning";
  if (/^\/(org|challenges|utlysningar)(\/|$)/.test(path)) return "evening";
  return "day";
}

// Each one keeps to the person in its own colour (Niklas): green on the
// outside to the left, blue and red beside theirs, and orange, the one who
// shows the way, has wandered off to see the world, further the wider the
// window is. `left` is % of the people's row, by the figure's middle. Red is
// drawn apart: it waters the same plant as the woman in red (HELPER).
const FIGURES: { image: string; left: string; className: string; pose: string }[] = [
  { image: "analytikern", left: "clamp(-46px, -3.8%, -12px)", className: "bottom-4 h-[38px] sm:bottom-6 sm:h-[62px] lg:h-[84px]", pose: "rotate(-7deg)" },
  { image: "coachen", left: "49.6%", className: "bottom-4 h-[28px] sm:bottom-6 sm:h-[44px] lg:h-[58px]", pose: "rotate(-5deg)" },
  { image: "ideutvecklaren", left: "calc(100% + clamp(14px, (100vw - 1100px) * 0.27, 440px))", className: "bottom-6 h-[36px] sm:bottom-7 sm:h-[56px] lg:bottom-9 lg:h-[70px]", pose: "rotate(10deg)" },
];

// The red one stands on the other side of the plant the woman in red waters,
// with its drops on the same leaves, so it is measured in % of the row and
// scales with her. In front of the people: on a phone the man's hand would
// otherwise cover its can. Its face and body are the size of the other leaves
// (Niklas), never more: the picture has air around it, so compare what you
// see, not the box.
const HELPER = "absolute bottom-0 left-[66%] z-[1] h-auto w-[9.8%] max-w-[84px] translate-y-[6%] sm:left-[66.5%] sm:w-[8.2%]";

export default function FooterScene() {
  const light = LIGHT[lightFor(usePathname())];
  const land = { backgroundImage: "url(/img/arbetsyta/kullar.webp)", filter: light.land };
  const landClass = "absolute inset-x-0 bottom-0 h-[200px] bg-repeat-x [background-position:center_bottom] [background-size:auto_100%] sm:h-[270px] lg:h-[300px]";
  return (
    <div aria-hidden data-footer-sky className="relative h-[210px] overflow-hidden sm:h-[300px] lg:h-[310px]" style={{ background: light.sky }}>
      <div className={`${landClass} ${light === LIGHT.open ? "[mask-image:linear-gradient(to_bottom,transparent,black_9%)]" : "[mask-image:linear-gradient(to_bottom,transparent,black_40%)]"}`} style={land} />
      <div data-footer-veil className="absolute inset-0" style={{ background: light.veil }} />

      {/* The margin is on an inner box: in % on the outer one it would follow the
          window, and past 1300px everyone would slide out of place. */}
      <div className="absolute inset-x-0 bottom-0 mx-auto h-full max-w-[1300px]">
        <div className="h-full px-[8%] sm:px-[7%]"><div className="relative h-full">
          {FIGURES.map((f) => (
            <img key={f.image} src={`/img/sidfot/${f.image}.webp`} alt="" loading="lazy" className={`absolute w-auto max-w-none origin-bottom ${f.className}`} style={{ left: f.left, transform: `translateX(-50%) ${f.pose}` }} />
          ))}
        </div></div>
      </div>
      {/* The nearest grass again, in front of the figures' feet. */}
      <div className="absolute inset-0 [mask-image:linear-gradient(to_top,black_7%,transparent_17%)]">
        <div className={landClass} style={land} />
        <div data-footer-veil className="absolute inset-0" style={{ background: light.veil }} />
      </div>

      <div className="absolute inset-x-0 bottom-1.5 mx-auto max-w-[1300px] sm:bottom-3">
        <div className="relative flex items-end justify-between px-[8%] sm:px-[7%]">
        {PEOPLE.map((p) => (
          <img key={p} src={`/img/sidfot/vandrare-${p}.webp`} alt="" loading="lazy" className="h-auto w-[22%] max-w-[215px] sm:w-[19%]" />
        ))}
        <img src="/img/sidfot/vattna-rod.webp" alt="" loading="lazy" className={HELPER} />
        </div>
      </div>
    </div>
  );
}
