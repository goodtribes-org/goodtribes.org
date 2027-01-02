export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { Locale } from "next-intl";
import { prisma } from "@/lib/prisma";
import { buildMetadata } from "@/lib/metadata";
import { CHALLENGE_CARD_SELECT, PUBLIC_CHALLENGE_WHERE } from "@/lib/challenges";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { ChallengeListCard, FeaturedChallenge } from "@/components/listsida/ChallengeCards";
import DiscoverPage from "@/components/listsida/DiscoverPage";
import { EmptyList, ShareDream } from "@/components/listsida/ListPage";
import { GRID } from "@/components/listsida/styles";

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Challenges" });
  return buildMetadata({ locale, path: "/challenges", title: t("listTitle"), description: t("listIntro") });
}

const display = newHomeDisplayFont.className;

// Utmaningar (#228): open ones first (closing soonest first), then the
// most recently closed.
export default async function ChallengesPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  const t = await getTranslations("Challenges");
  const now = new Date();
  const [[first, ...open], closed] = await Promise.all([
    prisma.challenge.findMany({ where: { ...PUBLIC_CHALLENGE_WHERE, closesAt: { gt: now } }, orderBy: { closesAt: "asc" }, select: { ...CHALLENGE_CARD_SELECT, description: true } }),
    prisma.challenge.findMany({ where: { ...PUBLIC_CHALLENGE_WHERE, closesAt: { lte: now } }, orderBy: { closesAt: "desc" }, take: 24, select: CHALLENGE_CARD_SELECT }),
  ]);

  return (
    <DiscoverPage here="challenges" locale={locale} person="do" base="/challenges" heading={t("hero")} intro={t("heroBody")}>
      <h2 className={`${display} mb-5 mt-10 text-[32px] font-extrabold`}>{t("openHeading")}</h2>
      {first ? <FeaturedChallenge challenge={first} /> : <EmptyList value="live" person="do" heading={t("emptyHeading")} body={t("emptyBody")} href="/projects/new" cta={t("emptyCta")} />}
      {open.length > 0 && <ul className={`${GRID} mt-5`}>{open.map((c) => <li key={c.slug}><ChallengeListCard challenge={c} /></li>)}</ul>}

      {closed.length > 0 && (
        <>
          <h2 className={`${display} mt-14 text-[32px] font-extrabold`}>{t("closedHeading")}</h2>
          <p className="mb-5 mt-1 text-lg text-[#4A514D]">{t("closedIntro")}</p>
          <ul className={GRID}>{closed.map((c) => <li key={c.slug}><ChallengeListCard challenge={c} closed /></li>)}</ul>
        </>
      )}
      <ShareDream value="live" heading={t("askHeading")} body={t("askBody")} cta={t("askCta")} href="/org" />
    </DiscoverPage>
  );
}
