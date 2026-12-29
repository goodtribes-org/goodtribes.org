import { handwritingFontThin } from "@/lib/fonts";
import { DISPLAY } from "./pageStyle";

const HEADING = `${DISPLAY} text-balance text-[26px] font-extrabold leading-[1.1] tracking-tight text-dark-slate sm:text-[30px]`;

// The founder's own words (#275, #962), large and in the project's colour: this
// is where a project sounds like the people in it.
// plain (#1073): on the page itself, without a box of its own.
export function FounderQuote({ quote, by, plain = false }: { quote: string; by: string | null; plain?: boolean }) {
  if (plain) {
    return (
      <blockquote className="text-[var(--c)]">
        <p className={`${handwritingFontThin.className} text-balance text-[27px] leading-tight sm:text-[32px]`}>{quote}</p>
        {by && <footer className="mt-2 text-base font-semibold text-dark-slate">{by}</footer>}
      </blockquote>
    );
  }
  return (
    <blockquote className="rounded-[20px] bg-[color:var(--c)] px-6 py-7 text-white sm:px-9 sm:py-9">
      <p className={`${handwritingFontThin.className} text-balance text-[28px] leading-tight sm:text-[38px]`}>{quote}</p>
      {by && <footer className="mt-3 text-base font-semibold">{by}</footer>}
    </blockquote>
  );
}

// "Varför jag gör det här" and "Det här har vi lärt oss" (#275), as chapters of
// the story: the founder's own words from Drömguiden, and what the interviews
// taught them (the latest interview synthesis). Renders nothing when neither
// exists, so a project never shows empty headings.
export default function ProjectVoice({
  why,
  founderName,
  learnings,
  labels,
}: {
  why: string | null;
  founderName: string | null;
  learnings: string[];
  labels: { why: string; whyBy: string; learned: string; learnedSource: string };
}) {
  return (
    <>
      {why && (
        <section>
          <h2 className={HEADING}>{labels.why}</h2>
          <blockquote className="mt-3 border-l-4 border-[color:var(--c)] pl-4 text-[18px] leading-[1.65] text-dark-slate">”{why}”</blockquote>
          {founderName && <p className="mt-1.5 pl-5 text-base text-dark-slate/70">{labels.whyBy}</p>}
        </section>
      )}
      {learnings.length > 0 && (
        <section>
          <h2 className={HEADING}>{labels.learned}</h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[18px] leading-normal text-dark-slate marker:text-[color:var(--c)]">
            {learnings.map((l) => <li key={l}>{l}</li>)}
          </ul>
          <p className="mt-2 text-sm text-dark-slate/70">{labels.learnedSource}</p>
        </section>
      )}
    </>
  );
}
