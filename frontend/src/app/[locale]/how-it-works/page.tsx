import DiscoverTabs from "@/components/DiscoverTabs";
import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { ArrowRight, HandHeart, MessageCircleHeart, Star, Vote } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { buildMetadata } from "@/lib/metadata";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import Trail, { TogetherTrail, TrailDefs, type TrailPhase } from "@/components/ny-startsida/Trail";

// "Så fungerar det" (#1046): the journey from dream to impact, with the start
// page's footprints leading from one phase to the next. The texts are in
// messages (HowItWorks), so both languages always say the same thing. The start
// page's phases, the menu and the help panel link here; the anchors are fixed.

const display = newHomeDisplayFont.className;
const H2 = `${display} text-balance text-[34px] font-extrabold leading-[1.05] tracking-tight sm:text-[46px]`;
const RING = "focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-[#1B1F1D]";

const PHASES = [
  { key: "dream", id: "idea", phase: "IDEA", photo: "gnista", color: "#FF6500", tint: "#FFE5CC" },
  { key: "startup", id: "startup", phase: "PILOT", photo: "fika", color: "#12486C", tint: "#D3E6F5" },
  { key: "launch", id: "launch", phase: "PRODUCTION", photo: "kangor", color: "#0A7A0A", tint: "#DDF0CF" },
  { key: "establish", id: "establish", phase: "ESTABLISH", photo: "skott", color: "#D30505", tint: "#E1F0E4" },
  { key: "scale", id: "scale", phase: "SCALE", photo: "utsikt", color: "#12486C", tint: "#D9E8EE" },
  { key: "impact", id: "impact", phase: "IMPACT", photo: "alla", color: "#FF6500", tint: "#FFDFD8" },
] as const satisfies readonly { key: TrailPhase; id: string; phase: string; photo: string; color: string; tint: string }[];

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "HowItWorks" });
  return buildMetadata({ locale, path: "/how-it-works", title: t("pageTitle"), description: t("description") });
}

export default async function HowItWorksPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  const [t, tPhase, tJourney] = await Promise.all([
    getTranslations({ locale, namespace: "HowItWorks" }),
    getTranslations({ locale, namespace: "ProjectPhase" }),
    getTranslations({ locale, namespace: "NewHomePage.journey" }),
  ]);
  return (
    <div data-day className="overflow-x-clip text-[#1B1F1D]">
      <style>{`main:has([data-day]){max-width:none;padding:0}[data-day]{background:linear-gradient(#FCFCFB calc(100% - 900px),#EDF6FE calc(100% - 450px),#E3F1FD)}[data-site-footer]{background:#E3F1FD}[data-site-footer] :is(p,a,li){color:#3D4540}@media(min-width:2200px){[data-under]{zoom:1.3}}`}</style>
      <TrailDefs />
      <div className="relative">
        <div aria-hidden className="pointer-events-none absolute inset-0 opacity-60 [mask-image:linear-gradient(black_calc(100%-260px),transparent)]" style={{ background: "url(/img/home/kartlinjer.webp) 50% 0 / 1000px" }} />
        <div data-under className="relative mx-auto max-w-7xl px-5 pb-20 sm:px-6">
          <div className="pt-6"><DiscoverTabs large /></div>
          <header className="grid items-center gap-8 pt-10 lg:grid-cols-[1.05fr_1fr] lg:gap-14 lg:pt-16">
            <div>
              <h1 className={`${display} text-balance text-[42px] font-extrabold leading-[1.02] tracking-tight sm:text-[64px]`}>{t("title")}</h1>
              <p className="mt-5 max-w-[46ch] text-xl leading-relaxed">{t("intro")}</p>
              <div className="mt-8 grid gap-3 sm:grid-cols-2">
                <Link href="/projects/new" className={`rounded-[20px] bg-[#E25600] p-5 text-white hover:brightness-105 ${RING}`}>
                  <MessageCircleHeart className="h-7 w-7" aria-hidden />
                  <span className={`${display} mt-3 block text-2xl font-extrabold leading-tight`}>{t("dream")}</span>
                  <span className="mt-1 flex items-center gap-2 text-base font-semibold">{t("dreamGo")} <ArrowRight className="h-5 w-5" aria-hidden /></span>
                </Link>
                <Link href="/micro-tasks" className={`rounded-[20px] bg-seagrass p-5 text-white hover:brightness-110 ${RING}`}>
                  <HandHeart className="h-7 w-7" aria-hidden />
                  <span className={`${display} mt-3 block text-2xl font-extrabold leading-tight`}>{t("help")}</span>
                  <span className="mt-1 flex items-center gap-2 text-base font-semibold">{t("helpGo")} <ArrowRight className="h-5 w-5" aria-hidden /></span>
                </Link>
              </div>
            </div>
            <img src={`/img/home/kullen-gras-${locale}-mobil.webp`} alt={t("hillAlt")} className="mx-auto h-[300px] w-full rounded-[24px] object-cover object-[50%_62%] sm:h-[440px] lg:h-[540px]" />
          </header>

          <div className="mb-3 mt-14 text-center lg:mb-12 lg:mt-20">
            <h2 className={H2}>{t("journey")}</h2>
            <p className="mt-3 text-lg">{t("journeyIntro")}</p>
          </div>

          {PHASES.map((p, i) => {
            const right = i % 2 === 0;
            return (
              <div key={p.key} id={p.id} className="scroll-mt-20">
                <Trail phase={p.key} title={tPhase(p.phase)} body={tJourney(p.key)} to={right ? "right" : "left"} />
                <section className={`grid items-center gap-7 rounded-[24px] p-6 sm:p-9 lg:gap-12 ${right ? "lg:grid-cols-[minmax(0,1fr)_400px]" : "lg:grid-cols-[400px_minmax(0,1fr)]"}`} style={{ background: p.tint }}>
                  <div className={right ? "" : "lg:order-2"}>
                    <p className={`${display} text-balance text-[27px] font-extrabold leading-[1.12] sm:text-[36px]`}>{t(`phases.${p.key}.lead`)}</p>
                    <ul className="mt-5 space-y-3 text-lg leading-snug">
                      {(["s1", "s2", "s3"] as const).map((s) => <li key={s} className="flex gap-3"><span aria-hidden className="mt-[9px] h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: p.color }} />{t(`phases.${p.key}.${s}`)}</li>)}
                    </ul>
                    <p className="mt-6 inline-block rounded-2xl bg-white px-5 py-3 text-lg"><strong>{t("endWhen")}</strong> {t(`phases.${p.key}.end`)}</p>
                  </div>
                  <figure aria-hidden className={`relative mx-auto w-full max-w-[380px] bg-white p-3 pb-9 shadow-[0_16px_34px_-16px_rgba(27,31,29,.45)] ${right ? "rotate-2 lg:order-2" : "-rotate-2 lg:order-1"}`}>
                    <span className="absolute -top-3 left-1/2 h-7 w-28 -translate-x-1/2 -rotate-3 opacity-80" style={{ background: p.color }} />
                    <img src={`/img/home/resa-${p.photo}.webp`} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
                  </figure>
                </section>
              </div>
            );
          })}

          <TogetherTrail straight />
          <section className="mt-10 lg:mt-24">
            <h2 className={`${H2} lg:text-center`}>{t("along")}</h2>
            <div className="mt-8 grid gap-8 md:grid-cols-3 lg:gap-12">
              {([
                { key: "decide", icon: <Vote className="h-7 w-7" aria-hidden />, color: "bg-navy text-white" },
                { key: "seen", icon: <Star className="h-7 w-7" aria-hidden />, color: "bg-watermelon text-white" },
                { key: "coach", icon: <img src="/agents/coachen-figur.webp" alt="" className="h-9 w-auto" />, color: "bg-[#D3E6F5]" },
              ] as const).map((x) => (
                <div key={x.key}>
                  <span className={`grid h-16 w-16 place-items-center rounded-full ${x.color}`}>{x.icon}</span>
                  <h3 className={`${display} mt-4 text-[26px] font-extrabold leading-tight`}>{t(`${x.key}.title`)}</h3>
                  <p className="mt-2 max-w-[40ch] text-lg leading-relaxed">{t(`${x.key}.body`)}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="pt-20 text-center">
            <h2 className={H2}>{t("where")}</h2>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Link href="/projects/new" className={`rounded-full bg-action px-7 py-3.5 text-lg font-bold text-white hover:bg-action-hover ${RING}`}>{t("tellDream")}</Link>
              <Link href="/micro-tasks" className={`rounded-full border-2 border-[#1B1F1D] bg-white px-7 py-3 text-lg font-bold hover:bg-[#1B1F1D] hover:text-white ${RING}`}>{t("findTask")}</Link>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
