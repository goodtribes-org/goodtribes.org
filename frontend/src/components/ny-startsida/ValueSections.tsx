import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import type { Locale } from "next-intl";
import { ArrowRight, Lightbulb } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { toProxyUrl } from "@/lib/storageUrl";
import { sponsorLogosFor } from "@/components/showroom/FoundingStory";
import { newHomeDisplayFont } from "./fonts";
import { foundingFacts } from "./foundingFacts";
import type { StartPageData } from "./startPageData";
import Trail, { TogetherTrail, TrailDefs, type TrailPhase } from "./Trail";
import Roads from "./Roads";
import World from "./World";
import { HomewardTrail, QuestionsTrail } from "./HomeTrail";
import Tiles from "./Tiles";
import Photos from "./Photos";
import Deck from "./Deck";
import { albumWith } from "./album";
import { VALUES, type ValueKey } from "./values";

// The start page under the picture (#939, #1018): the journey from dream to
// impact, one phase after the other, with a panel in a value's colour and real
// things from the platform beside it where there is something to show. A
// section with nothing to show keeps its panel, across the whole width.

const display = newHomeDisplayFont.className;
const H2 = `${display} text-[36px] font-extrabold leading-[1.05] tracking-tight sm:text-[46px]`;
const LINES = "flex flex-col divide-y divide-[#DADDD8] border-y border-[#DADDD8]";
const MUTED = "text-[#4A514D]";
const RING = "focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4";

type Copy = { title: string; heading: string; body: string; cta: string };

function Panel({ value, copy, href, wide, right }: { value: ValueKey; copy: Copy; href: string; wide: boolean; right: boolean }) {
  const v = VALUES[value];
  return (
    <div className={`flex flex-col overflow-hidden rounded-[24px] ${v.bg} ${v.ink} ${wide ? "lg:flex-row" : right ? "lg:order-2" : ""}`}>
      <div className={`flex flex-col p-7 sm:p-9 ${wide ? "flex-1" : ""}`}>
        <p className="flex items-center gap-2.5 text-lg font-semibold"><v.icon className="h-6 w-6" aria-hidden /> {copy.title}</p>
        <h2 className={`${H2} mt-5`}>{copy.heading}</h2>
        <p className="mt-4 max-w-[60ch] text-lg leading-relaxed">{copy.body}</p>
      </div>
      {/* The eye goes to the person, so the way on is right under their feet. */}
      <div className={`relative flex min-h-[330px] flex-1 flex-col items-center justify-end px-6 pb-7 sm:min-h-[480px] ${wide ? "overflow-hidden lg:w-[420px] xl:w-[480px]" : ""}`}>
        <span aria-hidden className="absolute -inset-x-[18%] -bottom-0.5 top-[34%] rounded-t-[50%]" style={{ background: v.tint }} />
        <span aria-hidden className="absolute inset-x-0 -bottom-0.5 h-[34%]" style={{ background: v.tint }} />
        <img src={v.person} alt="" loading="lazy" className="absolute inset-x-5 bottom-[100px] h-[calc(100%-100px)] max-h-[520px] w-[calc(100%-40px)] select-none object-contain object-bottom" />
        <Link href={href} className={`group relative inline-flex min-h-[60px] w-full max-w-[340px] items-center justify-center gap-2.5 rounded-full px-6 py-3 text-center text-xl font-bold leading-tight text-white shadow-[0_8px_22px_rgba(27,31,29,.3)] transition-[transform,background-color] hover:-translate-y-0.5 hover:bg-[#1B1F1D] focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-[#1B1F1D] motion-reduce:transition-none ${v.bg}`}>{copy.cta} <ArrowRight className="h-6 w-6 shrink-0 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden /></Link>
      </div>
    </div>
  );
}

function ValueSection({ value, copy, href, right = false, children }: { value: ValueKey; copy: Copy; href: string; right?: boolean; children: ReactNode }) {
  const wide = !children;
  return (
    <section id={VALUES[value].id} className="scroll-mt-20">
      <div className={`grid grid-cols-1 gap-8 lg:gap-10 ${wide ? "" : right ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,34%)]" : "lg:grid-cols-[minmax(0,34%)_minmax(0,1fr)]"}`}>
        <Panel value={value} copy={copy} href={href} wide={wide} right={right} />
        {children}
      </div>
    </section>
  );
}

export default async function ValueSections({ locale, data }: { locale: Locale; data: StartPageData }) {
  const t = await getTranslations({ locale, namespace: "NewHomePage" });
  const tPhase = await getTranslations({ locale, namespace: "ProjectPhase" });
  const { tasks, projects, dreams, founding, places, hasCalls, hasChallenges } = data;
  const album = albumWith(founding?.image ? { image: toProxyUrl(founding.image), href: `/projects/${founding.project.slug}` } : null);
  const copy = (key: ValueKey): Copy => ({
    title: t(`scene.values.${key}.title`),
    heading: t(`valueSections.${key}.heading`),
    body: t(`valueSections.${key}.body`),
    cta: t(`valueSections.${key}.cta`),
  });

  const phase = (key: TrailPhase, value: Parameters<typeof tPhase>[0]) => ({ phase: key, title: tPhase(value), body: t(`journey.${key}`) });

  const facts = await foundingFacts(founding, locale);
  const [headline, ...otherFacts] = facts;
  const logos = (founding?.supportReceived ?? [])
    .flatMap((r) => sponsorLogosFor(r.sourceName ?? ""))
    .filter((logo, i, all) => all.findIndex((l) => l.src === logo.src) === i);

  return (
    <div data-day className="relative z-[1]">
      {/* The faint contour lines of a map, fading out before the footer. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-60 [mask-image:linear-gradient(to_bottom,black_calc(100%-260px),transparent)]" style={{ background: "url(/img/home/kartlinjer.webp) 50% 0 / 1000px" }} />
      {/* A very wide window gets the same page, larger. The page is
          near white, and the sky starts at the questions (Niklas: no yellow or brown,
          and no blue higher up than that). */}
      <style>{`@media(min-width:1600px){[data-under]{max-width:1480px}}@media(min-width:2200px){[data-under]{zoom:1.3;max-width:1769px}}[data-day]{background:linear-gradient(#E3F1FD,#E3F1FD) bottom/100% 60px no-repeat #FCFCFB}[data-site-footer]{background:#E3F1FD}[data-site-footer] :is(p,a,li){color:#3D4540}@media(min-width:1024px){[data-footer-sky]{margin-top:34px}}`}</style>
      <TrailDefs />
      <div data-under className="relative mx-auto w-full max-w-7xl px-5 sm:px-6">
        <Trail {...phase("dream", "IDEA")} to="right" />
        <ValueSection
          value="dream"
          href="/projects?behov=open"
          copy={copy("dream")}
          right
        >
          <div className="flex flex-col">
            {dreams.length > 0 && (
              <>
                <h3 className={`${display} text-[26px] font-extrabold leading-tight sm:text-[32px]`}>{t("valueSections.dream.seeking")}</h3>
                <ul className="mb-6 mt-4 grid flex-1 gap-4 sm:grid-cols-2 sm:gap-5">
                  {dreams.map((d, i) => (
                    <li key={d.slug} className={i > 2 ? "hidden sm:flex" : "flex"}>
                      <Link href={`/projects/${d.slug}`} className="group flex w-full flex-col overflow-hidden rounded-[20px] bg-white shadow-[0_2px_14px_rgba(27,31,29,.12)] transition-[transform,box-shadow] hover:-translate-y-1 hover:shadow-[0_12px_30px_rgba(27,31,29,.2)] focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-[#1B1F1D] motion-reduce:transition-none">
                        {d.image
                          ? <img src={d.image} alt="" loading="lazy" className="h-36 w-full bg-[#FFE5CC] object-cover sm:h-44" />
                          : <span className="flex h-20 w-full items-center justify-center bg-[#FFE5CC] text-[#B84600] sm:h-44"><Lightbulb className="h-10 w-10 sm:h-14 sm:w-14" aria-hidden /></span>}
                        <span className="flex flex-1 flex-col p-5">
                          <span lang={d.lang} className={`${display} line-clamp-3 hyphens-auto break-words text-xl font-bold leading-tight`}>{d.title}</span>
                          {d.summary && <span lang={d.lang} className={`mt-2 line-clamp-2 text-base leading-snug ${MUTED}`}>{d.summary}</span>}
                          <span className="mt-auto inline-flex items-center gap-2 pt-4 text-base font-bold text-[#B84600]">{t("valueSections.dream.open")} <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden /></span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <Photos album={album} row={dreams.length > 0} />
          </div>
        </ValueSection>

        <Trail {...phase("startup", "PILOT")} to="left" />
        <ValueSection value="feel" href="/projects" copy={copy("feel")}>
          {projects.length > 0 && <Tiles projects={projects} />}
        </ValueSection>

        <Trail {...phase("launch", "PRODUCTION")} to="right" />
        <ValueSection value="live" href="/forverkliga" right copy={{ ...copy("live"), ...(tasks[0]?.time === "MIN15" ? {} : { heading: t("valueSections.live.headingAny") }) }}>
          {tasks.length > 0 && <Deck tasks={tasks} album={album} />}
        </ValueSection>

        <Trail {...phase("establish", "ESTABLISH")} to="left" down />
        <section className="relative overflow-hidden rounded-[24px] bg-[#E6F2E4] px-4 py-7 sm:p-9 lg:px-14 lg:py-12">
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-[260px] bg-repeat-x opacity-45 [background-position:center_bottom] [background-size:auto_100%] [mask-image:linear-gradient(to_bottom,transparent,black_60%)]" style={{ backgroundImage: "url(/img/arbetsyta/kullar.webp)" }} />
          <div className="relative mb-4 text-balance text-center">
            <h2 className={H2}>{t("establish.heading")}</h2>
            <p className="mt-3 text-lg leading-relaxed">{t("establish.body")}</p>
          </div>
          <Roads locale={locale} />
          {hasCalls && <p className="relative mt-6 text-center"><Link href="/utlysningar" className={`inline-flex items-center gap-2 text-lg font-semibold underline decoration-[2px] underline-offset-[6px] outline-[#1B1F1D] ${RING}`}>{t("establish.calls")} <ArrowRight className="h-5 w-5" aria-hidden /></Link></p>}
        </section>
        <Trail {...phase("scale", "SCALE")} to="right" />
        <section id="organisationer" className="scroll-mt-20 rounded-[24px] bg-[#12384A] p-7 text-white sm:p-9">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,30%)_minmax(0,1fr)] lg:items-center lg:gap-10">
            <div>
              <h2 className={H2}>{t("forOrgs.heading")}</h2>
              <p className="mt-4 text-lg leading-relaxed">{t("forOrgs.body")}</p>
              <Link href="/org" className="mt-6 inline-flex items-center justify-center rounded-full bg-white px-6 py-3 text-base font-bold text-[#1B1F1D] transition-colors hover:bg-[#1B1F1D] hover:text-white focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-white">{t("forOrgs.cta")}</Link>
              {hasChallenges && <p className="mt-5"><Link href="/challenges" className="text-lg font-semibold underline underline-offset-4 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2">{t("forOrgs.asks")}</Link></p>}
            </div>
            <World places={places} />
          </div>
          <h3 className={`${display} mt-8 border-t border-white/25 pt-7 text-[26px] font-extrabold`}>{t("forOrgs.how")}</h3>
          <ul className="mt-5 grid grid-cols-2 gap-x-5 gap-y-5 sm:gap-x-8 lg:grid-cols-4">
            {(["challenge", "equipment", "time", "funding"] as const).map((key) => (
              <li key={key}>
                <h4 className={`${display} text-xl font-bold leading-tight sm:text-2xl`}>{t(`forOrgs.${key}.title`)}</h4>
                <p className="mt-1 text-base leading-snug text-white/85 sm:text-[17px]">{t(`forOrgs.${key}.body`)}</p>
              </li>
            ))}
          </ul>
        </section>
        <Trail {...phase("impact", "IMPACT")} to="left" />
        <ValueSection value="do" href="/about" copy={copy("do")}>
          {founding && headline && (
            <div className="flex flex-col">
              {founding.image && (
                <img src={toProxyUrl(founding.image)} alt={t("valueSections.do.photoAlt", { project: founding.project.title })} loading="lazy" className="min-h-[260px] w-full flex-1 rounded-[20px] object-cover object-[50%_60%] lg:h-0" />
              )}
              <div className="mt-7 flex flex-wrap items-end gap-x-6 gap-y-1">
                <p className={`${display} text-[76px] font-extrabold leading-[0.85] tracking-tight text-watermelon sm:text-[124px]`}>{headline.number}</p>
                <p className="max-w-[9em] text-xl font-semibold leading-tight">{headline.label}</p>
              </div>
              {otherFacts.length > 0 && (
                <dl className="mt-7 grid grid-cols-3 gap-3 border-t border-[#DADDD8] pt-6 sm:gap-6">
                  {otherFacts.map((f) => (
                    <div key={f.id} className="flex flex-col-reverse justify-end">
                      <dt className={`mt-1 text-[14px] leading-snug sm:text-base ${MUTED}`}>{f.label}</dt>
                      <dd className={`${display} text-2xl font-bold leading-none sm:text-[30px]`}>{f.number}</dd>
                    </div>
                  ))}
                </dl>
              )}
            {logos.length > 0 && (
              <div className="mt-7 flex flex-wrap items-center gap-x-10 gap-y-4 border-t border-[#DADDD8] pt-6">
                <p className="text-base font-semibold">{t("founding.supportLabel")}</p>
                {logos.map((l) => <img key={l.src} src={l.src} alt={l.alt} loading="lazy" className="h-8 w-auto" />)}
              </div>
            )}
            </div>
          )}
        </ValueSection>

        <div className="relative">
        {/* The sky, from the questions down into the footer, behind the contour lines. */}
        <div data-sky aria-hidden className="pointer-events-none absolute bottom-0 left-1/2 top-32 -z-10 w-screen -translate-x-1/2 bg-[linear-gradient(#FCFCFB,#EDF6FE_45%,#E3F1FD)] lg:top-[170px]" />
        <TogetherTrail />
        <QuestionsTrail />
      <section data-questions className="relative grid gap-6 pt-6 lg:grid-cols-[480px_1fr] lg:gap-14 lg:pt-[170px]">
          <div>
            <h2 className={H2}>{t("questions.heading")}</h2>
            <Link href="/participant-agreement" className={`mt-4 inline-block text-lg underline underline-offset-4 outline-[#1B1F1D] hover:text-action ${RING}`}>{t("questions.terms")}</Link>
          </div>
          <div className={LINES}>
            {(["tell", "noDream", "cost", "cocreator", "tokens", "decisions", "leave", "behind"] as const).map((key) => (
              <details key={key} className="group py-4 sm:py-5">
                <summary className={`${display} flex cursor-pointer list-none items-center justify-between gap-4 text-xl font-bold outline-action sm:text-2xl [&::-webkit-details-marker]:hidden ${RING}`}>{t(`questions.${key}.q`)}<span aria-hidden className="text-3xl leading-none text-action group-open:rotate-45">+</span></summary>
                <p className={`mt-2 max-w-[60ch] text-lg leading-relaxed ${MUTED}`}>{t(`questions.${key}.a`)}</p>
              </details>
            ))}
          </div>
        </section>
        <TogetherTrail straight />
        <section className="relative pb-6 pt-8 text-center lg:pb-28 lg:pt-28">
          <h2 className={H2}>{t("ending.heading")}</h2>
          <p className="mt-4 text-xl">{t("ending.body")}</p>
          <a href="#home-dream" className="mt-7 inline-flex rounded-full bg-action px-7 py-3.5 text-lg font-bold text-white transition-colors hover:bg-action-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B1F1D]">{t("ending.cta")}</a>
          <p className="mt-5"><Link href="/forverkliga" className={`text-lg font-semibold underline underline-offset-4 outline-[#1B1F1D] hover:text-action ${RING}`}>{t("ending.help")}</Link></p>
        </section>
        </div>
        <HomewardTrail />
      </div>
    </div>
  );
}
