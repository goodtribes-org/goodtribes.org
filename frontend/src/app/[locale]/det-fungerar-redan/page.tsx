export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { ArrowRight, MapPin } from "lucide-react";
import { auth } from "@/auth";
import { Link } from "@/i18n/navigation";
import ListPage, { ShareDream } from "@/components/listsida/ListPage";
import { CARD, tone } from "@/components/listsida/styles";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { buildMetadata } from "@/lib/metadata";
import { PROVEN_EXAMPLES, lang } from "@/lib/provenExamples";
import { isCleared, provenPageOpen } from "@/lib/provenOpen";
import { provenAccess } from "@/lib/provenStart";

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "ProvenExamples" });
  return { ...buildMetadata({ locale, path: "/det-fungerar-redan", title: t("title"), description: t("intro") }), ...(provenPageOpen() ? {} : { robots: { index: false } }) };
}

const display = newHomeDisplayFont.className;
const PROMISES = ["real", "credit", "yours"] as const;

// Det fungerar redan (#1028): things that work in other countries, to start
// where you live. Leva gott's green.
export default async function ProvenPage() {
  const session = await auth();
  const { open, sees } = await provenAccess(session?.user?.id);
  if (!open) notFound();
  const t = await getTranslations("ProvenExamples");
  const l = lang(await getLocale());
  return (
    <ListPage value="live" base="/det-fungerar-redan" params={{}} heading={t("heading")} body={t("intro")}>
      <ul className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {PROVEN_EXAMPLES.filter((x) => sees(x.id)).map((x) => (
          <li key={x.id}>
            <Link href={`/det-fungerar-redan/${x.id}`} className={`${CARD} ${tone("live").ring}`}>
              <span className="block aspect-[16/10] overflow-hidden"><img src={x.image} alt="" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none" /></span>
              <span className="flex flex-1 flex-col p-5 pb-6">
                {!isCleared(x.id) && <span className="mb-2 self-start rounded-full bg-[#FFE5CC] px-3 py-1 text-[15px] font-semibold">{t("notAsked")}</span>}
                <span className="flex items-center gap-1.5 text-base font-semibold text-seagrass"><MapPin className="h-5 w-5" aria-hidden />{x.place[l]}</span>
                <span className={`${display} mt-1 text-[30px] font-extrabold leading-tight`}>{x.title[l]}</span>
                <span className="mt-2 text-lg leading-snug text-[#4A514D]">{x.what[l]}</span>
                <span className="mt-auto flex items-end gap-3 pt-6"><span className={`${display} shrink-0 text-[40px] font-extrabold leading-none text-seagrass`}>{x.figure[l]}</span><span className="text-base font-semibold leading-tight">{x.figureText[l]}</span></span>
                <span className={`mt-5 flex items-center justify-between text-base font-bold ${tone("live").link}`}>{t("how")}<ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden /></span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <section className="mt-16">
        <h2 className={`${display} text-[32px] font-extrabold leading-tight sm:text-[40px]`}>{t("promises.heading")}</h2>
        <ul className="mt-5 grid gap-5 md:grid-cols-3">
          {PROMISES.map((k) => <li key={k} className="rounded-[20px] bg-[#EDF0EC] p-6"><h3 className="text-xl font-extrabold">{t(`promises.${k}`)}</h3><p className="mt-2 text-lg leading-relaxed">{t(`promises.${k}Body`)}</p></li>)}
        </ul>
      </section>
      <ShareDream value="dream" heading={t("tipHeading")} body={t("tipBody")} cta={t("tipCta")} href="/suggestions" />
    </ListPage>
  );
}
