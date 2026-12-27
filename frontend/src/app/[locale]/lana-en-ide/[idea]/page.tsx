export const dynamic = "force-dynamic";

import type { ReactNode } from "react";
import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, MapPin } from "lucide-react";
import { auth } from "@/auth";
import { Link } from "@/i18n/navigation";
import { PILL } from "@/components/listsida/styles";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { borrowIdea, canCopy, lang } from "@/lib/borrowIdeas";
import { isCleared } from "@/lib/borrowOpen";
import { borrowAccess, originOf } from "@/lib/borrowStart";
import { buildMetadata } from "@/lib/metadata";
import { prisma } from "@/lib/prisma";
import { PUBLIC_PROJECT_WHERE } from "@/lib/projectVisibility";
import { sdgIconPath, sdgLabelsFor } from "@/lib/sdg";
import LevelBadge from "../LevelBadge";
import WhatNow from "../WhatNow";

type Params = { params: Promise<{ locale: Locale; idea: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale, idea } = await params;
  const x = borrowIdea(idea);
  // Metadata renders beside the page: say nothing about one that isn't open.
  if (!x || !isCleared(x.id)) return { robots: { index: false } };
  return buildMetadata({ locale, path: `/lana-en-ide/${x.id}`, title: x.title[lang(locale)], description: x.what[lang(locale)], imageUrl: x.image });
}

const display = newHomeDisplayFont.className;
const H2 = `${display} text-[28px] font-extrabold leading-tight sm:text-[34px]`;
const Box = ({ heading, tint = "bg-[#EDF0EC]", children }: { heading: string; tint?: string; children: ReactNode }) => <section className={`rounded-[20px] p-6 ${tint}`}><h2 className="text-xl font-extrabold">{heading}</h2>{children}</section>;

export default async function BorrowIdeaPage({ params }: Params) {
  const { idea } = await params;
  const session = await auth();
  const x = borrowIdea(idea);
  if (!x || !(await borrowAccess(session?.user?.id)).sees(x.id)) notFound();
  const t = await getTranslations("BorrowIdeas");
  const locale = await getLocale();
  const l = lang(locale);
  const labels = sdgLabelsFor(locale);
  const here = x.here ? await prisma.project.findMany({ where: { ...PUBLIC_PROJECT_WHERE, slug: { in: x.here } }, select: { slug: true, title: true }, orderBy: { title: "asc" } }) : [];
  return (
    <>
      <style>{`main:has([data-list-page]){max-width:none;padding:0}@media(min-width:2200px){[data-list-page]{zoom:1.3}}`}</style>
      <div data-list-page className="mx-auto w-full max-w-7xl px-5 pb-6 pt-6 text-[#1B1F1D] sm:px-6">
        <Link href="/lana-en-ide" className="inline-flex min-h-11 items-center gap-2 text-base font-semibold text-seagrass underline-offset-4 hover:underline"><ArrowLeft className="h-5 w-5" aria-hidden />{t("back")}</Link>
        {!isCleared(x.id) && <p className="mt-2 rounded-2xl bg-[#FFE5CC] p-4 text-base">{t("notOpenBody")}</p>}
        <header className="mt-3 grid overflow-hidden rounded-[24px] bg-seagrass text-white lg:grid-cols-2">
          <div className="flex flex-col items-start justify-center p-7 sm:p-10">
            <LevelBadge level={x.level} label={t(`level.${x.level}`)} />
            <p className="mt-3 text-base">{t(`levelText.${x.level}`)}</p>
            <h1 className={`${display} mt-3 text-balance text-[36px] font-extrabold leading-[1.03] tracking-tight sm:text-[54px]`}>{x.title[l]}</h1>
            <p className="mt-3 text-xl leading-relaxed">{x.what[l]}</p>
            <p className="mt-3 flex items-start gap-1.5 text-lg font-semibold"><MapPin className="mt-1 h-5 w-5 shrink-0" aria-hidden />{[x.org, x.place[l], x.when?.[l]].filter(Boolean).join(", ")}</p>
            <a href="#vidare" className={`${PILL} mt-6 bg-white text-[#1B1F1D] hover:bg-[#1B1F1D] hover:text-white focus-visible:outline-current`}>{t("whatNow")}</a>
          </div>
          <img src={x.image} alt="" className="order-first h-full min-h-[220px] w-full object-cover lg:order-none" />
        </header>

        {x.thought && <section className="mt-10"><h2 className="text-xl font-extrabold text-seagrass">{t("thought")}</h2><p className={`${display} mt-2 max-w-[28ch] text-balance text-[30px] font-extrabold leading-tight sm:text-[42px]`}>{x.thought[l]}</p></section>}
        {x.how && <section className="mt-10"><h2 className={H2}>{t("how")}</h2>{x.how[l].map((p) => <p key={p} className="mt-3 max-w-[65ch] text-lg leading-relaxed">{p}</p>)}</section>}

        <div className="mt-10 grid gap-5 md:grid-cols-3">
          <Box heading={t("progress")}>
            {x.figure && <p className={`${display} mt-3 text-[46px] font-extrabold leading-none text-seagrass`}>{x.figure[l]}</p>}
            <p className="mt-2 text-lg font-semibold leading-snug">{x.figureText[l]}</p>
          </Box>
          <Box heading={t("good")}><ul className="mt-3 list-disc space-y-2 pl-5 text-lg leading-snug">{x.good[l].map((s) => <li key={s}>{s}</li>)}</ul></Box>
          <Box heading={t("from")}>
            <p className="mt-3 text-lg leading-snug">{x.from[l]}</p>
            {x.company && <p className="mt-3 text-lg leading-snug"><strong>{t("company")}</strong> {t("companyBody")}</p>}
            {x.sources.length > 0 && <ul className="mt-3 space-y-2 text-lg leading-snug">{x.sources.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-seagrass underline underline-offset-4">{s.label[l]}</a></li>)}</ul>}
          </Box>
          {x.keep && <Box heading={t("keep")} tint="bg-[#D3E6F5]"><p className="mt-2 text-lg leading-relaxed">{x.keep[l]}</p></Box>}
          {x.change && <Box heading={t("change")} tint="bg-[#FFE5CC]"><p className="mt-2 text-lg leading-relaxed">{x.change[l]}</p></Box>}
          {x.stop && <Box heading={t("stop")} tint="bg-[#FFDFD8]"><p className="mt-2 text-lg leading-relaxed">{x.stop[l]}</p></Box>}
        </div>
        {x.careful && <section className="mt-5 rounded-[20px] border-2 border-[#1B1F1D] p-6"><h2 className="text-xl font-extrabold">{t("ask")}</h2><p className="mt-2 max-w-[75ch] text-lg leading-relaxed">{x.careful[l]}</p></section>}

        {x.travelled && (
          <section className="mt-12">
            <h2 className={H2}>{t("travelled")}</h2>
            <ul className="mt-4 flex flex-wrap items-center gap-2 text-lg font-semibold">
              <li className="rounded-full bg-seagrass px-5 py-2.5 text-white">{x.place[l]}</li>
              <li aria-hidden><ArrowRight className="h-5 w-5 text-seagrass" /></li>
              {x.travelled[l].map((p) => <li key={p} className="rounded-full bg-[#DDF0CF] px-5 py-2.5">{p}</li>)}
              <li><a href="#vidare" className="block rounded-full border-2 border-dashed border-seagrass px-5 py-2 text-seagrass hover:bg-[#DDF0CF]">{t("yourPlace")}</a></li>
            </ul>
          </section>
        )}
        {here.length > 0 && (
          <section className="mt-12">
            <h2 className={H2}>{t("here")}</h2>
            <p className="mt-1 text-lg">{t("hereBody")}</p>
            <ul className="mt-4 flex flex-wrap gap-3">{here.map((p) => <li key={p.slug}><Link href={`/projects/${p.slug}`} className={`${PILL} gap-2 bg-[#D3E6F5] text-navy hover:bg-[#BFD9EE] focus-visible:outline-navy`}>{p.title}<ArrowRight className="h-5 w-5 shrink-0" aria-hidden /></Link></li>)}</ul>
          </section>
        )}

        <WhatNow
          key={x.id} id={x.id} title={x.title[l]} origin={originOf(x, l)} level={x.level} copy={canCopy(x)} loggedIn={!!session?.user?.id} display={display}
          good={x.good[l]} join={(x.join ?? []).map((j) => ({ label: j.label[l], url: j.url }))} tasks={x.tasks.map((k) => ({ title: k.title[l], time: t(`time.${k.time}`) }))}
        />
        <div className="mt-8 flex gap-2">{x.goals.map((g) => <img key={g} src={sdgIconPath(g)} alt={labels[g] ?? ""} className="h-14 w-14 rounded-lg" />)}</div>
      </div>
    </>
  );
}
