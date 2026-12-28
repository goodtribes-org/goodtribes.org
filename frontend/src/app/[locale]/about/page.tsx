import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { Link } from "@/i18n/navigation";
import { isSiteAdmin } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { DEFAULT_SITE_PAGES } from "@/lib/defaultSitePages";
import { getFoundingStoryData } from "@/lib/impactReports";
import { buildMetadata } from "@/lib/metadata";
import { PUBLIC_PROJECT_WHERE } from "@/lib/projectVisibility";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import { getSitePage } from "@/lib/sitePages";
import { toProxyUrl } from "@/lib/storageUrl";
import EditableSitePage from "@/components/EditableSitePage";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { foundingFacts } from "@/components/ny-startsida/foundingFacts";
import { FOUNDING_PROJECT_SLUG } from "@/components/ny-startsida/startPageData";
import { VALUES, VALUE_KEYS } from "@/components/ny-startsida/values";

// "Om oss" (#1046): the short version in code, in both languages. The photo and
// the figures are the founding project's own, as on the start page. The whole
// story is the SitePage text, still edited in place with the site-admin pencil.

const display = newHomeDisplayFont.className;
const H2 = `${display} text-balance text-[34px] font-extrabold leading-[1.05] tracking-tight sm:text-[48px]`;
const RING = "focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-[#1B1F1D]";

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "AboutPage" });
  return buildMetadata({ locale, path: "/about", title: t("pageTitle"), description: t("description") });
}

export default async function AboutPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  const [session, t, tValues, saved, founding, project] = await Promise.all([
    auth(),
    getTranslations({ locale, namespace: "AboutPage" }),
    getTranslations({ locale, namespace: "NewHomePage.scene.values" }),
    getSitePage("about", locale),
    getFoundingStoryData(FOUNDING_PROJECT_SLUG),
    prisma.project.findFirst({ where: { ...PUBLIC_PROJECT_WHERE, slug: FOUNDING_PROJECT_SLUG }, select: { title: true, imageUrl: true } }),
  ]);
  const canEdit = session?.user?.id ? await isSiteAdmin(session.user.id) : false;
  const story = saved ?? DEFAULT_SITE_PAGES.about[locale];
  const [headline, ...facts] = await foundingFacts(founding, locale);

  return (
    <div data-om className="text-[#1B1F1D]">
      <style>{`main:has([data-om]){max-width:none;padding:0}@media(min-width:2200px){[data-om]{zoom:1.3}}`}</style>
      <div className="mx-auto max-w-7xl px-5 pb-20 pt-8 sm:px-6 lg:pt-14">
        <header className={`grid items-center gap-9 lg:gap-14 ${project?.imageUrl ? "lg:grid-cols-2" : ""}`}>
          <div>
            <h1 className={`${display} text-balance text-[44px] font-extrabold leading-[1.02] tracking-tight sm:text-[68px]`}>{t("title")}</h1>
            <p className="mt-5 max-w-[44ch] text-xl leading-relaxed">{t("intro")}</p>
          </div>
          {project?.imageUrl && (
            <figure className="relative mx-auto w-full max-w-[640px] -rotate-1 bg-white p-3 shadow-[0_20px_44px_-20px_rgba(27,31,29,.5)] sm:p-4">
              <span aria-hidden className="absolute -top-3 left-1/2 h-8 w-32 -translate-x-1/2 rotate-2 bg-watermelon/85" />
              <img src={toProxyUrl(project.imageUrl)} alt={t("photoAlt", { project: project.title })} className="max-h-[460px] w-full object-cover" />
              <figcaption className="px-1 pt-3 text-base text-[#4A514D]">{t("photoCaption")}</figcaption>
            </figure>
          )}
        </header>

        {headline && <section aria-label={t("figures")} className="mt-14 border-y border-[#DADDD8] py-9 lg:flex lg:items-end lg:justify-between lg:gap-14">
          <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
            <p className={`${display} text-[72px] font-extrabold leading-[.85] tracking-tight text-watermelon sm:text-[124px]`}>{headline.number}</p>
            <p className="max-w-[9em] text-xl font-semibold leading-tight">{headline.label}</p>
          </div>
          <dl className="mt-8 grid grid-cols-3 gap-4 sm:max-w-3xl lg:mt-0 lg:gap-9">
            {facts.map((f) => (
              <div key={f.id} className="flex flex-col-reverse justify-end"><dt className="mt-1 text-[15px] leading-snug text-[#4A514D] sm:text-lg">{f.label}</dt><dd className={`${display} text-[26px] font-bold leading-none sm:text-[38px]`}>{f.number}</dd></div>
            ))}
          </dl>
        </section>}

        <section className="mt-16 grid gap-8 lg:mt-24 lg:grid-cols-[1fr_1.15fr] lg:gap-16">
          <h2 className={H2}>{t("peopleHeading")}</h2>
          <div className="space-y-5 text-xl leading-relaxed">
            <p>{t("people1")}</p>
            <p>{t("people2")}</p>
            <p className={`${display} border-l-[6px] border-coral pl-5 text-[26px] font-bold leading-snug sm:text-[32px]`}>{t("whatIf")}</p>
            <p>{t("founded")}</p>
            <details>
              <summary className={`w-fit cursor-pointer list-none py-2 text-lg font-semibold underline decoration-coral decoration-[3px] underline-offset-[6px] [&::-webkit-details-marker]:hidden ${RING}`}>{t("wholeStory")}</summary>
              <div className="mt-5 text-base">
                <EditableSitePage slug="about" locale={locale} canEdit={canEdit} title={story.title} body={sanitizeHtml(story.body)} heading="h2" titleClassName="text-2xl" className="" />
              </div>
            </details>
          </div>
        </section>

        <section className="mt-20 lg:mt-28">
          <h2 className={H2}>{t("believe")}</h2>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {VALUE_KEYS.map((k) => {
              const v = VALUES[k];
              return (
                <div key={k} className={`flex flex-col overflow-hidden rounded-[24px] ${v.bg} ${v.ink}`}>
                  <div className="flex-1 p-6 pb-5">
                    <v.icon className="h-7 w-7" aria-hidden />
                    <h3 className={`${display} mt-3 text-[30px] font-extrabold leading-none`}>{tValues(`${k}.title`)}</h3>
                    <p className="mt-3 text-lg leading-relaxed">{t(`values.${k}`)}</p>
                  </div>
                  <div aria-hidden className="relative h-[230px]">
                    <span className="absolute -inset-x-[12%] bottom-0 top-[26%] rounded-t-[50%]" style={{ background: v.tint }} />
                    <img src={v.person} alt="" loading="lazy" className="absolute inset-x-0 bottom-3 mx-auto h-[212px] w-auto max-w-full object-contain" />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="mt-20 grid gap-10 lg:mt-28 lg:grid-cols-[1fr_1.15fr] lg:gap-16">
          <h2 className={H2}>{t("openHeading")}</h2>
          <div>
            <p className="text-xl leading-relaxed">{t("openBody")}</p>
            <address className="mt-7 rounded-[20px] bg-[#EDF0EC] p-6 text-lg not-italic leading-relaxed">
              <strong className={`${display} text-2xl`}>Stiftelsen GoodTribes</strong><br />
              {t("orgNumber", { number: "802481-8497" })}<br />Högbergsgatan 52, 118 26 Stockholm, {t("country")}<br />
              <a href="mailto:info@goodtribes.org" className="font-semibold underline underline-offset-4">info@goodtribes.org</a>
            </address>
          </div>
        </section>

        <section className="mt-20 overflow-hidden rounded-[24px] bg-[#D3E6F5] lg:mt-28 lg:grid lg:grid-cols-[1.1fr_1fr] lg:items-end">
          <div className="p-7 sm:p-10 lg:self-center">
            <h2 className={H2}>{t("joinHeading")}</h2>
            <p className="mt-3 max-w-[40ch] text-xl">{t("joinBody")}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/projects/new" className={`rounded-full bg-action px-6 py-3.5 text-lg font-bold text-white hover:bg-action-hover ${RING}`}>{t("tellDream")}</Link>
              <Link href="/how-it-works" className={`rounded-full bg-white px-6 py-3.5 text-lg font-bold hover:bg-[#1B1F1D] hover:text-white ${RING}`}>{t("howItWorks")}</Link>
            </div>
          </div>
          <img src="/img/home/resa-alla.webp" alt="" loading="lazy" className="h-[260px] w-full object-cover object-top lg:h-[420px]" />
        </section>
      </div>
    </div>
  );
}
