import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import type { Locale } from "next-intl";
import { ArrowRight } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { toProxyUrl } from "@/lib/storageUrl";
import { SDG_COLORS, sdgIconPath } from "@/lib/sdg";
import { toDisplayPhase } from "@/lib/projectPhase";
import {
  STAT_CIRCLE_HIDE_APPROX_SYMBOL, STAT_CIRCLE_MERGE_INTO, STAT_CIRCLE_UNIT_OVERRIDES, formatStatNumber, sponsorLogosFor,
} from "@/components/showroom/FoundingStory";
import { newHomeDisplayFont } from "./fonts";
import type { StartPageData } from "./startPageData";
import Trail, { TogetherTrail, TrailDefs, type TrailPhase } from "./Trail";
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
      <div className="flex flex-1 flex-col p-7 sm:p-9">
        <p className="flex items-center gap-2.5 text-lg font-semibold"><v.icon className="h-6 w-6" aria-hidden /> {copy.title}</p>
        <h2 className={`${H2} mt-5`}>{copy.heading}</h2>
        <p className="mb-7 mt-4 max-w-[60ch] text-lg leading-relaxed">{copy.body}</p>
        <Link href={href} className="mt-auto inline-flex items-center gap-2 self-start rounded-full bg-white px-6 py-3 text-base font-bold text-[#1B1F1D] transition-colors hover:bg-[#1B1F1D] hover:text-white focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-current">{copy.cta}</Link>
      </div>
      <div className={`relative flex items-end justify-center px-6 pb-6 ${wide ? "overflow-hidden lg:w-[420px] xl:w-[480px]" : ""}`}>
        <span aria-hidden className="absolute -inset-x-[18%] -bottom-0.5 top-[34%] rounded-t-[50%]" style={{ background: v.tint }} />
        <span aria-hidden className="absolute inset-x-0 -bottom-0.5 h-[34%]" style={{ background: v.tint }} />
        <img src={v.person} alt="" loading="lazy" className="relative h-[240px] w-auto max-w-full select-none object-contain sm:h-[380px]" />
      </div>
    </div>
  );
}

function ValueSection({ value, copy, href, right = false, children }: { value: ValueKey; copy: Copy; href: string; right?: boolean; children: ReactNode }) {
  const wide = !children;
  return (
    <section id={VALUES[value].id} className="scroll-mt-20">
      <div className={`grid grid-cols-1 gap-8 lg:gap-14 ${wide ? "" : right ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,480px)]" : "lg:grid-cols-[minmax(0,480px)_minmax(0,1fr)]"}`}>
        <Panel value={value} copy={copy} href={href} wide={wide} right={right} />
        {children}
      </div>
    </section>
  );
}

// Report id → its words in the page's language; the figures themselves are
// always the project's verified reports, shown as reported and never summed.
const FACT_KEYS: Record<string, "units" | "purchaseValue" | "co2" | "volunteers"> = {
  "infos-units-total": "units",
  "infos-equipment-purchase-value": "purchaseValue",
  "infos-co2-total": "co2",
  "infos-volunteers": "volunteers",
};

export default async function ValueSections({ locale, data }: { locale: Locale; data: StartPageData }) {
  const t = await getTranslations({ locale, namespace: "NewHomePage" });
  const tPhase = await getTranslations({ locale, namespace: "ProjectPhase" });
  const { tasks, projects, dreams, founding, hasCalls, hasChallenges } = data;
  const copy = (key: ValueKey): Copy => ({
    title: t(`scene.values.${key}.title`),
    heading: t(`valueSections.${key}.heading`),
    body: t(`valueSections.${key}.body`),
    cta: t(`valueSections.${key}.cta`),
  });

  const phase = (key: TrailPhase, value: Parameters<typeof tPhase>[0]) => ({ phase: key, title: tPhase(value), body: t(`journey.${key}`) });

  const facts = (founding?.delivered ?? [])
    .filter((r) => !(r.id in STAT_CIRCLE_MERGE_INTO))
    .slice(0, 4)
    .map((r) => ({
      id: r.id,
      number: formatStatNumber(r.metricValue, r.valueQualifier, locale, {
        hideApprox: STAT_CIRCLE_HIDE_APPROX_SYMBOL.has(r.id),
        millionsInUnit: r.id in STAT_CIRCLE_UNIT_OVERRIDES && r.metricValue >= 1_000_000,
      }),
      label: FACT_KEYS[r.id] ? t(`valueSections.do.facts.${FACT_KEYS[r.id]}`) : r.metricUnit,
    }));
  const [headline, ...otherFacts] = facts;
  const logos = (founding?.supportReceived ?? [])
    .flatMap((r) => sponsorLogosFor(r.sourceName ?? ""))
    .filter((logo, i, all) => all.findIndex((l) => l.src === logo.src) === i);
  const more = [
    hasCalls && { href: "/utlysningar", label: t("valueSections.dream.calls") },
    hasChallenges && { href: "/challenges", label: t("valueSections.dream.challenges") },
  ].filter((l) => l !== false);
  const moreLinks = more.length > 0 && (
                <p className="mt-8 flex flex-wrap gap-x-8 gap-y-3 text-lg font-semibold">
                  {more.map((l) => (
                    <Link key={l.href} href={l.href} className={`inline-flex items-center gap-2 underline decoration-coral decoration-[3px] underline-offset-[6px] hover:decoration-[#1B1F1D] ${RING}`}>
                      {l.label} <ArrowRight className="h-5 w-5" aria-hidden />
                    </Link>
                  ))}
                </p>
              );

  return (
    <div className="relative">
      {/* The faint contour lines of a map, fading out before the footer. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-60 [mask-image:linear-gradient(to_bottom,black_calc(100%-260px),transparent)]" style={{ background: "url(/img/home/kartlinjer.webp) 50% 0 / 1000px" }} />
      {/* A very wide window gets the same page, larger. */}
      <style>{`@media(min-width:2200px){[data-under]{zoom:1.3}}`}</style>
      <TrailDefs />
      <div data-under className="relative mx-auto w-full max-w-7xl px-5 sm:px-6">
        <Trail {...phase("dream", "IDEA")} to="right" />
        <ValueSection
          value="dream"
          href="/ideas"
          copy={copy("dream")}
          right
        >
          {dreams.length > 0 && <div className="flex flex-col">
            <ul className={`${LINES} flex-1`}>
              {dreams.map((d, i) => (
                <li key={d.id} className={i > 1 ? "hidden flex-1 sm:flex" : "flex flex-1"}>
                  <Link href={`/projects/${d.slug}`} className={`group flex w-full items-center gap-6 py-5 outline-[#1B1F1D] ${RING}`}>
                    <span className="min-w-0 flex-1">
                      <span className={`${display} line-clamp-3 hyphens-auto break-words text-[28px] font-bold leading-tight ${d.title.length > 40 ? "sm:text-[30px]" : "sm:text-[40px] lg:text-[32px] xl:text-[40px]"}`}>{d.title}</span>
                      {d.summary && <span className={`mt-2 line-clamp-2 text-lg leading-snug ${MUTED}`}>{d.summary}</span>}
                    </span>
                    <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-coral text-[#1B1F1D] transition-transform group-hover:translate-x-1 motion-reduce:transition-none"><ArrowRight className="h-7 w-7" aria-hidden /></span>
                  </Link>
                </li>
              ))}
            </ul>
              {moreLinks}
            </div>}
        </ValueSection>
        {dreams.length === 0 && moreLinks}

        <Trail {...phase("startup", "PILOT")} to="left" />
        <ValueSection value="feel" href="/projects" copy={copy("feel")}>
          {projects.length > 0 && (
            <ul className="grid content-between gap-x-6 gap-y-8 sm:grid-cols-2">
              {projects.map((p, i) => {
                const phase = tPhase(toDisplayPhase(p.phase));
                return (
                  <li key={p.slug} className={i > 1 ? "hidden sm:block" : ""}>
                    <Link href={`/projects/${p.slug}`} className={`group flex flex-col rounded-[20px] outline-navy ${RING}`}>
                      <span className="relative block aspect-[3/2] w-full overflow-hidden rounded-[20px]" style={{ background: `color-mix(in oklab, ${(p.sdg && SDG_COLORS[p.sdg]) || "#12486c"} 16%, white)` }}>
                        {p.imageUrl ? (
                          <img src={toProxyUrl(p.imageUrl)} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none" />
                        ) : (
                          p.sdg && <img src={sdgIconPath(p.sdg)} alt="" loading="lazy" className="absolute left-1/2 top-1/2 w-16 -translate-x-1/2 -translate-y-1/2 rounded-lg" />
                        )}
                      </span>
                      <span lang={p.lang} className={`${display} mt-3 break-words text-[22px] font-bold leading-snug group-hover:text-navy`}>{p.title}</span>
                      {p.summary && <span lang={p.lang} className={`mt-0.5 line-clamp-2 text-base leading-snug ${MUTED}`}>{p.summary}</span>}
                      <span className="mt-1.5 text-[15px] font-semibold text-navy">{p.people > 1 ? t("valueSections.feel.cocreators", { phase, count: p.people }) : phase}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </ValueSection>

        <Trail {...phase("launch", "PRODUCTION")} to="right" />
        <ValueSection value="live" href="/micro-tasks" right copy={{ ...copy("live"), ...(tasks[0]?.time === "MIN15" ? {} : { heading: t("valueSections.live.headingAny") }) }}>
          {tasks.length > 0 && (
            <ul id="uppgifter" className={`${LINES} scroll-mt-20`}>
              {tasks.map((task, i) => (
                <li key={task.id} className={i > 1 ? "hidden flex-1 sm:flex" : "flex flex-1"}>
                  <Link href={`/projects/${task.project.slug}?take=${task.id}#forsta-uppgifter`} className={`group flex w-full items-center gap-5 py-7 outline-seagrass sm:gap-9 ${RING}`}>
                    {task.time && (
                      <span className={`${display} w-[84px] shrink-0 leading-none text-seagrass sm:w-[120px]`}>
                        <span className={`block font-extrabold tracking-tight ${task.time === "HOURS2_4" ? "text-[42px] sm:text-[60px]" : "text-[52px] sm:text-[84px]"}`}>{t(`valueSections.time.${task.time}.number`)}</span>
                        <span className="mt-1 block text-lg font-bold">{t(`valueSections.time.${task.time}.unit`)}</span>
                      </span>
                    )}
                    <span lang={task.project.lang} className="min-w-0 flex-1">
                      <span className="block break-words text-xl font-semibold leading-snug group-hover:text-seagrass sm:text-2xl">{task.title}</span>
                      <span className={`mt-2 block text-base ${MUTED}`}>{t("valueSections.taskMeta", { project: task.project.title, place: task.place ?? t("valueSections.remote") })}</span>
                    </span>
                    <ArrowRight className="hidden h-7 w-7 shrink-0 text-seagrass transition-transform group-hover:translate-x-1 motion-reduce:transition-none sm:block" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </ValueSection>

        <Trail {...phase("establish", "ESTABLISH")} to="left" />
        <section className="grid gap-8 rounded-[24px] bg-[#E6F2E4] p-7 sm:p-9 lg:grid-cols-[440px_1fr] lg:gap-14">
          <div>
            <h2 className={H2}>{t("establish.heading")}</h2>
            <p className="mt-4 text-lg leading-relaxed">{t("establish.body")}</p>
            <Link href="/how-it-works" className="mt-6 inline-flex rounded-full bg-action px-6 py-3 text-base font-bold text-white transition-colors hover:bg-action-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B1F1D]">{t("establish.cta")}</Link>
          </div>
          <ul className="grid gap-x-10 gap-y-7 sm:grid-cols-2">
            {(["company", "nonprofit"] as const).map((key) => (
              <li key={key}>
                <h3 className={`${display} text-2xl font-bold leading-tight`}>{t(`establish.${key}.title`)}</h3>
                <p className={`mt-1 text-[17px] leading-snug ${MUTED}`}>{t(`establish.${key}.body`)}</p>
              </li>
            ))}
            <li className="border-t border-[#BFD3BC] pt-6 text-lg font-semibold sm:col-span-2">{t("establish.both")}</li>
          </ul>
        </section>
        <Trail {...phase("scale", "SCALE")} to="right" />
        <section id="organisationer" className="grid scroll-mt-20 gap-8 rounded-[24px] bg-[#12384A] text-white p-7 sm:p-9 lg:grid-cols-[440px_1fr] lg:gap-14">
          <div>
            <h2 className={H2}>{t("forOrgs.heading")}</h2>
            <p className="mt-4 text-lg leading-relaxed">{t("forOrgs.body")}</p>
            <Link href="/org" className="mt-6 inline-flex items-center justify-center rounded-full bg-white px-6 py-3 text-base font-bold text-[#1B1F1D] transition-colors hover:bg-[#1B1F1D] hover:text-white focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-white">{t("forOrgs.cta")}</Link>
          </div>
          <div>
            <ul className="grid gap-x-10 gap-y-7 sm:grid-cols-2">
              {(["challenge", "equipment", "time", "funding"] as const).map((key) => (
                <li key={key}>
                  <h3 className={`${display} text-2xl font-bold leading-tight`}>{t(`forOrgs.${key}.title`)}</h3>
                  <p className="mt-1 text-[17px] leading-snug text-white/85">{t(`forOrgs.${key}.body`)}</p>
                </li>
              ))}
            </ul>
          </div>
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
                <dl className="mt-7 grid gap-6 border-t border-[#DADDD8] pt-6 sm:grid-cols-3">
                  {otherFacts.map((f) => (
                    <div key={f.id} className="flex flex-col-reverse justify-end">
                      <dt className={`mt-1 text-base leading-snug ${MUTED}`}>{f.label}</dt>
                      <dd className={`${display} text-[30px] font-bold leading-none`}>{f.number}</dd>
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

        <TogetherTrail />
        <section className="grid gap-6 pt-6 lg:grid-cols-[480px_1fr] lg:gap-14 lg:pt-8">
          <div>
            <h2 className={H2}>{t("questions.heading")}</h2>
            <Link href="/participant-agreement" className={`mt-4 inline-block text-lg underline underline-offset-4 outline-[#1B1F1D] hover:text-action ${RING}`}>{t("questions.terms")}</Link>
          </div>
          <div className={LINES}>
            {(["tell", "noDream", "cost", "cocreator", "tokens", "decisions", "leave", "behind"] as const).map((key) => (
              <details key={key} className="group py-5">
                <summary className={`${display} flex cursor-pointer list-none items-center justify-between gap-4 text-xl font-bold outline-action sm:text-2xl [&::-webkit-details-marker]:hidden ${RING}`}>{t(`questions.${key}.q`)}<span aria-hidden className="text-3xl leading-none text-action group-open:rotate-45">+</span></summary>
                <p className={`mt-2 max-w-[60ch] text-lg leading-relaxed ${MUTED}`}>{t(`questions.${key}.a`)}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="pb-6 pt-20 text-center lg:pt-28">
          <h2 className={H2}>{t("ending.heading")}</h2>
          <p className="mt-4 text-xl">{t("ending.body")}</p>
          <a href="#home-dream" className="mt-7 inline-flex rounded-full bg-action px-7 py-3.5 text-lg font-bold text-white transition-colors hover:bg-action-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B1F1D]">{t("ending.cta")}</a>
          <p className="mt-5"><Link href="/micro-tasks" className={`text-lg font-semibold underline underline-offset-4 outline-[#1B1F1D] hover:text-action ${RING}`}>{t("ending.help")}</Link></p>
        </section>
        <TogetherTrail straight />
      </div>
    </div>
  );
}
