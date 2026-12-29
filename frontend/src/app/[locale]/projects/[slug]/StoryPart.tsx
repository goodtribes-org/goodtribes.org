import type { StoryPartKind } from "@prisma/client";
import { handwritingFontThin } from "@/lib/fonts";
import { DISPLAY } from "./pageStyle";
import { FounderQuote } from "./ProjectVoice";

// One part of the project's story as the team told it (#968): what someone
// said stands out like the dream does, a setback in a light tone, the rest
// plainly. Used on the project page and in the preview beside the question,
// so both always look the same. Plain text, never HTML.
export const STORY_HEADING = `${DISPLAY} text-balance text-[26px] font-extrabold leading-[1.1] tracking-tight text-dark-slate sm:text-[30px]`;

export default function StoryPart({ kind, heading, text, by, plain = false }: { kind: StoryPartKind; heading: string; text: string; by: string | null; plain?: boolean }) {
  const body = "whitespace-pre-line break-words";
  // The dream has no heading of its own: it stands alone, like on the page.
  if (kind === "DREAM") return <FounderQuote quote={text} by={by} plain={plain} />;
  // On the page's one surface (#1073) what someone said is in their hand, and nothing has a box.
  if (plain && kind === "MEETING" && text.length <= 260) return <><h2 className={STORY_HEADING}>{heading}</h2><div className="mt-3"><FounderQuote quote={text} by={by} plain /></div></>;
  if (kind === "MEETING" && !plain) {
    return (
      <>
        <h2 className={STORY_HEADING}>{heading}</h2>
        <blockquote className="mt-4 rounded-[20px] bg-[color:var(--c)] px-6 py-7 text-white sm:px-9">
          {/* The handwriting is for a few lines; a longer answer is easier to read as ordinary text. */}
          <p className={text.length > 260 ? `${body} text-[18px] leading-[1.65]` : `${body} ${handwritingFontThin.className} text-[26px] leading-tight sm:text-[34px]`}>{text}</p>
          {by && <footer className="mt-3 text-base font-semibold">{by}</footer>}
        </blockquote>
      </>
    );
  }
  if (kind === "SETBACK" && !plain) {
    return (
      <div className="rounded-[20px] bg-[color:var(--t)] p-6 sm:p-7">
        <h2 className={STORY_HEADING}>{heading}</h2>
        <p className={`${body} mt-3 text-[18px] leading-[1.65] text-dark-slate`}>{text}</p>
        {by && <p className="mt-2 text-base text-dark-slate/80">{by}</p>}
      </div>
    );
  }
  return (
    <>
      <h2 className={STORY_HEADING}>{heading}</h2>
      <div className="mt-3 border-l-4 border-[color:var(--c)] pl-4">
        <p className={`${body} text-[18px] leading-[1.65] text-dark-slate`}>{text}</p>
        {by && <p className="mt-1.5 text-base text-dark-slate/80">{by}</p>}
      </div>
    </>
  );
}
