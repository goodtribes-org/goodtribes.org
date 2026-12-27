export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { ArrowLeft, MapPin } from "lucide-react";
import { auth } from "@/auth";
import { Link } from "@/i18n/navigation";
import { PILL } from "@/components/listsida/styles";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { buildMetadata } from "@/lib/metadata";
import { lang, provenExample } from "@/lib/provenExamples";
import { isCleared } from "@/lib/provenOpen";
import { provenAccess } from "@/lib/provenStart";
import { sdgIconPath, sdgLabelsFor } from "@/lib/sdg";
import StartHere from "../StartHere";

type Params = { params: Promise<{ locale: Locale; example: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale, example } = await params;
  const x = provenExample(example);
  // Metadata renders beside the page: say nothing about one that isn't open.
  if (!x || !isCleared(x.id)) return { robots: { index: false } };
  return buildMetadata({ locale, path: `/det-fungerar-redan/${x.id}`, title: x.title[lang(locale)], description: x.what[lang(locale)], imageUrl: x.image });
}

const display = newHomeDisplayFont.className;

export default async function ProvenExamplePage({ params }: Params) {
  const { example } = await params;
  const session = await auth();
  const x = provenExample(example);
  if (!x || !(await provenAccess(session?.user?.id)).sees(x.id)) notFound();
  const t = await getTranslations("ProvenExamples");
  const locale = await getLocale();
  const l = lang(locale);
  const labels = sdgLabelsFor(locale);
  const h2 = `${display} text-[28px] font-extrabold leading-tight sm:text-[34px]`;
  return (
    <>
      <style>{`main:has([data-list-page]){max-width:none;padding:0}@media(min-width:2200px){[data-list-page]{zoom:1.3}}`}</style>
      <div data-list-page className="mx-auto w-full max-w-6xl px-5 pb-6 pt-6 text-[#1B1F1D] sm:px-6">
        <Link href="/det-fungerar-redan" className="inline-flex min-h-11 items-center gap-2 text-base font-semibold text-seagrass underline-offset-4 hover:underline"><ArrowLeft className="h-5 w-5" aria-hidden />{t("back")}</Link>
        {!isCleared(x.id) && <p className="mt-2 rounded-2xl bg-[#FFE5CC] p-4 text-base">{t("notAskedBody")}</p>}
        <header className="mt-3 grid overflow-hidden rounded-[24px] bg-seagrass text-white lg:grid-cols-2">
          <div className="flex flex-col items-start justify-center p-7 sm:p-10">
            <p className="flex items-start gap-1.5 text-lg font-semibold"><MapPin className="mt-1 h-5 w-5 shrink-0" aria-hidden />{t("placeSince", { place: x.place[l], year: x.since })}</p>
            <h1 className={`${display} mt-1 text-[40px] font-extrabold leading-[1.03] tracking-tight sm:text-[56px]`}>{x.title[l]}</h1>
            <p className="mt-3 text-xl leading-relaxed">{x.what[l]}</p>
            <a href="#starta" className={`${PILL} mt-7 bg-white text-[#1B1F1D] hover:bg-[#1B1F1D] hover:text-white focus-visible:outline-current`}>{t("doItHere")}</a>
          </div>
          <img src={x.image} alt="" className="h-full min-h-[240px] w-full object-cover" />
        </header>

        <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_300px]">
          <section><h2 className={h2}>{t("how")}</h2>{x.how[l].map((p) => <p key={p} className="mt-3 max-w-[60ch] text-lg leading-relaxed">{p}</p>)}</section>
          <p className="self-start rounded-[20px] bg-[#DDF0CF] p-6"><span className={`${display} block text-[60px] font-extrabold leading-none text-seagrass`}>{x.figure[l]}</span> <span className="mt-2 block text-lg font-semibold">{x.figureText[l]}</span></p>
        </div>

        <div className="mt-10 grid gap-5 md:grid-cols-3">
          <section className="rounded-[20px] bg-[#D3E6F5] p-6"><h2 className="text-xl font-extrabold">{t("keep")}</h2><p className="mt-2 text-lg leading-relaxed">{x.keep[l]}</p></section>
          <section className="rounded-[20px] bg-[#FFE5CC] p-6"><h2 className="text-xl font-extrabold">{t("change")}</h2><p className="mt-2 text-lg leading-relaxed">{x.change[l]}</p></section>
          <section className="rounded-[20px] bg-[#FFDFD8] p-6"><h2 className="text-xl font-extrabold">{t("hard")}</h2><ul className="mt-2 list-disc space-y-1.5 pl-5 text-lg leading-snug">{x.hard[l].map((s) => <li key={s}>{s}</li>)}</ul></section>
        </div>
        <section className="mt-5 rounded-[20px] border-2 border-[#1B1F1D] p-6"><h2 className="text-xl font-extrabold">{t("ask")}</h2><p className="mt-2 max-w-[75ch] text-lg leading-relaxed">{x.ask[l]}</p></section>

        <StartHere key={x.id} id={x.id} title={x.title[l]} stop={x.stop[l]} loggedIn={!!session?.user?.id} display={display} tasks={x.tasks.map((k) => ({ title: k.title[l], time: t(`time.${k.time}`) }))} />

        <div className="mt-12 grid gap-10 md:grid-cols-2">
          <section><h2 className={h2}>{t("first")}</h2><p className="mt-3 text-lg leading-relaxed">{x.first[l]}</p></section>
          <section><h2 className={h2}>{t("sources")}</h2><ul className="mt-3 space-y-2 text-lg">{x.sources.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-seagrass underline underline-offset-4">{s.label[l]}</a></li>)}</ul></section>
        </div>
        <div className="mt-8 flex gap-2">{x.goals.map((g) => <img key={g} src={sdgIconPath(g)} alt={labels[g] ?? ""} className="h-14 w-14 rounded-lg" />)}</div>
      </div>
    </>
  );
}
