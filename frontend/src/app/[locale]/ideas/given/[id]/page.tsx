export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { ArrowLeft, Gift } from "lucide-react";
import { auth } from "@/auth";
import FlagContentButton from "@/components/FlagContentButton";
import { Link } from "@/i18n/navigation";
import ProjectSky from "@/app/[locale]/projects/[slug]/ProjectSky";
import { BOX, DISPLAY } from "@/app/[locale]/projects/[slug]/pageStyle";
import { dreamTitle, givenDreamHref } from "@/lib/givenDreamRules";
import { loadGivenDream } from "@/lib/givenDreams";
import { buildMetadata } from "@/lib/metadata";
import { RemoveThought, StartBox, ThoughtForm } from "./Parts";

// A dream someone gave away without a name (Niklas 2026-12-25). Everyone may
// read it, whoever is logged in may write a thought or start a project of it.
type Props = { params: Promise<{ locale: Locale; id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params;
  const [dream, t] = await Promise.all([loadGivenDream(id), getTranslations({ locale, namespace: "GivenDream" })]);
  return dream ? buildMetadata({ locale, path: givenDreamHref(id), title: dreamTitle(dream.text), description: t("about") }) : {};
}

const PANEL = `${BOX} p-6 sm:p-8`;

export default async function GivenDreamPage({ params }: Props) {
  const { locale, id } = await params;
  const [dream, session, t] = await Promise.all([loadGivenDream(id), auth(), getTranslations("GivenDream")]);
  if (!dream) notFound();
  const me = session?.user?.id;
  const { projects, thoughts } = dream;
  const long = dream.text.length > 140;
  return (
    <>
      <ProjectSky picture={null} />
      <div data-project-inner className="mx-auto w-full max-w-5xl px-4 pb-14 text-[#17302a]">
        <Link href="/projects?behov=open" className="inline-flex min-h-11 items-center gap-2 text-base font-semibold text-[#0c4733]"><ArrowLeft className="h-5 w-5" aria-hidden />{t("back")}</Link>

        <header className={`${PANEL} mt-2 sm:p-12`}>
          <p className="flex items-center gap-2 text-base font-semibold text-[#8A3300]"><Gift className="h-5 w-5" aria-hidden />{t("badge")}</p>
          <h1 lang={dream.locale} className={`${DISPLAY} mt-3 whitespace-pre-line text-balance hyphens-auto break-words font-extrabold leading-[1.12] tracking-tight ${long ? "text-[24px] sm:text-[32px]" : "max-w-[24ch] text-[34px] sm:text-[50px]"}`}>{dream.text}</h1>
          <p className="mt-5 max-w-[56ch] text-lg leading-8 text-[#33504a]">{t("about")}</p>
        </header>

        {projects.length > 0 && (
          <section className={`${PANEL} mt-5`} aria-labelledby="projekten">
            <h2 id="projekten" className={`${DISPLAY} text-2xl font-bold`}>{t("projectsHeading", { count: projects.length })}</h2>
            <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {projects.map((p) => (
                <li key={p.id}>
                  <Link href={`/projects/${p.slug}`} className="flex h-full flex-col rounded-2xl bg-[#E9F4EE] p-5 hover:bg-[#D5ECDD] focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#115C43]">
                    <span className={`${DISPLAY} text-xl font-bold leading-7`}>{p.title}</span>
                    {p.summary && p.summary !== dream.text && <span className="mt-2 line-clamp-3 text-base leading-7 text-[#33504a]">{p.summary}</span>}
                    <span className="mt-auto pt-3 text-base text-[#33504a]">{t("people", { count: p.people })}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="mt-5 grid items-start gap-5 lg:grid-cols-[1fr_360px]">
          <section className={`${PANEL} order-2 lg:order-1`} aria-labelledby="tankar">
            <h2 id="tankar" className={`${DISPLAY} scroll-mt-24 text-2xl font-bold`}>{t("thoughtsHeading")}</h2>
            {projects.length > 0 ? <p className="mt-2 text-lg leading-8 text-[#33504a]">{t("thoughtsShared")}</p> : thoughts.length === 0 && <p className="mt-2 text-lg leading-8 text-[#33504a]">{t("thoughtsNone")}</p>}
            {thoughts.length > 0 && (
              <ul className="mt-5 grid gap-6">
                {thoughts.map((x) => (
                  <li key={x.id}>
                    <p><span className="font-bold">{x.author.deletedAt ? t("someone") : x.author.name?.trim() || t("someone")}</span> <span className="text-[#4d635c]">{x.createdAt.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "long", timeZone: "Europe/Stockholm" })}</span></p>
                    <p className="mt-1 whitespace-pre-line text-lg leading-8 text-[#33504a] [overflow-wrap:anywhere]">{x.text}</p>
                    {me === x.author.id ? <RemoveThought id={x.id} /> : me && <FlagContentButton targetType="GivenDreamThought" targetId={x.id} />}
                  </li>
                ))}
              </ul>
            )}
            <ThoughtForm dreamId={dream.id} loggedIn={!!me} />
          </section>
          <div className={`${PANEL} order-1 lg:order-2`}>
            <StartBox dreamId={dream.id} loggedIn={!!me} started={projects.length > 0} />
          </div>
        </div>
      </div>
    </>
  );
}
