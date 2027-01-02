export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { ArrowRight, MapPin } from "lucide-react";
import { auth } from "@/auth";
import { Link } from "@/i18n/navigation";
import ListPage, { ShareDream } from "@/components/listsida/ListPage";
import { CARD, CHIP_ROW, PILL, PILL_DARK, chip, tone } from "@/components/listsida/styles";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { BORROW_IDEAS, FRONT, TOPICS, WAYS, type BorrowIdea, lang } from "@/lib/borrowIdeas";
import { borrowPageOpen, isCleared } from "@/lib/borrowOpen";
import { borrowAccess } from "@/lib/borrowStart";
import { listUrl } from "@/lib/listUrl";
import { buildMetadata } from "@/lib/metadata";
import LevelBadge from "./LevelBadge";

type Search = { topic?: string | string[]; way?: string | string[]; all?: string | string[] };
type Props = { params: Promise<{ locale: Locale }>; searchParams: Promise<Search> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "BorrowIdeas" });
  return { ...buildMetadata({ locale, path: "/lana-en-ide", title: t("title"), description: t("intro") }), ...(borrowPageOpen() ? {} : { robots: { index: false } }) };
}

const BASE = "/lana-en-ide";
const display = newHomeDisplayFont.className;
const PROMISES = ["know", "credit", "yours"] as const;
const rank = (x: BorrowIdea) => FRONT.indexOf(x.id) + 1 || FRONT.length + 1;

// Låna en bra idé: good ideas from the whole world, to start where you live,
// join, or learn from. Leva gott's green.
export default async function BorrowPage({ searchParams }: Props) {
  const session = await auth();
  const { open, sees } = await borrowAccess(session?.user?.id);
  if (!open) notFound();
  const search = await searchParams;
  const topic = TOPICS.find((k) => k === search.topic);
  const way = WAYS.find((k) => k === search.way);
  const t = await getTranslations("BorrowIdeas");
  const l = lang(await getLocale());
  const url = (topicKey?: string, wayKey?: string) => listUrl(BASE, {}, { topic: topicKey, way: wayKey });
  const visible = BORROW_IDEAS.filter((x) => sees(x.id));
  // Only choices that lead somewhere: few ideas are open to begin with.
  const topics = TOPICS.filter((k) => k === topic || visible.some((x) => x.topic === k));
  const ways = WAYS.filter((k) => k === way || visible.some((x) => x.way === k));
  const found = visible.filter((x) => (!topic || x.topic === topic) && (!way || x.way === way)).sort((a, b) => rank(a) - rank(b));
  const shown = topic || way || search.all ? found : found.slice(0, FRONT.length);
  return (
    <ListPage tabs={false} value="live" base={BASE} params={{}} heading={t("title")} body={t("intro")}>
      <nav aria-label={t("topicLabel")} className={CHIP_ROW}>
        <Link href={url(undefined, way)} scroll={false} aria-current={topic ? undefined : "page"} className={chip("live", !topic)}>{t("topic.all")}</Link>
        {topics.map((k) => <Link key={k} href={url(k, way)} scroll={false} aria-current={topic === k ? "page" : undefined} className={chip("live", topic === k)}>{t(`topic.${k}`)}</Link>)}
      </nav>
      <nav aria-label={t("wayLabel")} className="mb-7 mt-4 flex flex-wrap items-center gap-x-6 gap-y-1 text-lg">
        <span className="font-extrabold">{t("iWant")}</span>
        {([undefined, ...ways]).map((k) => <Link key={k ?? "all"} href={url(topic, k)} scroll={false} aria-current={way === k ? "page" : undefined} className={`inline-flex min-h-11 items-center underline-offset-[6px] hover:underline focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-seagrass ${way === k ? "font-bold text-seagrass underline decoration-[3px]" : ""}`}>{t(`want.${k ?? "all"}`)}</Link>)}
      </nav>
      <p role="status" className="sr-only">{t("count", { count: found.length })}</p>
      {found.length === 0 && <p className="rounded-[20px] bg-[#DDF0CF] p-8 text-xl">{t("empty")}</p>}
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((x) => (
          <li key={x.id}>
            <Link href={`${BASE}/${x.id}`} className={`${CARD} ${tone("live").ring}`}>
              <span className="relative block aspect-[16/10] overflow-hidden">
                <img src={x.image} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none" />
                <span className="absolute left-4 top-4 flex flex-wrap gap-2"><LevelBadge level={x.level} label={t(`level.${x.level}`)} />{!isCleared(x.id) && <span className="rounded-full bg-[#FFE5CC] px-3.5 py-1.5 text-base font-semibold text-[#1B1F1D]">{t("notOpen")}</span>}</span>
              </span>
              <span className="flex flex-1 flex-col p-5 pb-6">
                <span className="flex items-start gap-1.5 text-base font-semibold text-seagrass"><MapPin className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />{x.org ? `${x.org}, ${x.place[l]}` : x.place[l]}</span>
                <span className={`${display} mt-1 text-[28px] font-extrabold leading-tight`}>{x.title[l]}</span>
                <span className="mt-2 text-lg leading-snug text-[#4A514D]">{x.what[l]}</span>
                <span className={`mt-auto flex items-center justify-between pt-6 text-base font-bold ${tone("live").link}`}>{t(`way.${x.way}`)}<ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden /></span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {shown.length < found.length && <p className="mt-8 text-center"><Link href={`${BASE}?all=1`} scroll={false} className={`${PILL} ${PILL_DARK}`}>{t("showAll", { count: found.length })}</Link></p>}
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
