export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { FundingApplicantType, Prisma } from "@prisma/client";
import type { Locale } from "next-intl";
import { Link } from "@/i18n/navigation";
import { prisma } from "@/lib/prisma";
import { buildMetadata } from "@/lib/metadata";
import { CALL_CARD_SELECT, CALL_ORDER, publicCallWhere } from "@/lib/fundingCalls/public";
import { APPLICANT_TYPES } from "@/lib/fundingCalls/analyze";
import CallCard from "@/components/listsida/CallCard";
import ListPage, { EmptyList, ListBar, PageNumbers, ShareDream } from "@/components/listsida/ListPage";
import { CHIP_ROW, GRID, chip } from "@/components/listsida/styles";
import { listUrl, type ListParams } from "@/lib/listUrl";

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "FundingCalls" });
  return buildMetadata({ locale, path: "/utlysningar", title: t("listTitle"), description: t("listIntro") });
}

const BASE = "/utlysningar";
const PER_PAGE = 16;
const WHO = ["COMPANY", "NONPROFIT", "UNIVERSITY", "MUNICIPALITY", "CONSORTIUM"] as const;

// Utlysningar (#344): every open call, closing soonest first, filterable on
// who may apply. Leva gott's green: something to read up on and learn from.
export default async function FundingCallsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? sp[k] : undefined);
  const page = Math.max(1, parseInt(one("page") ?? "1") || 1);
  const q = one("q")?.trim().slice(0, 100) || undefined;
  const who = APPLICANT_TYPES.find((a) => a === one("vem"));
  const params: ListParams = { vem: who, q };
  const filtered = !!(who || q);
  // AND, because publicCallWhere already uses OR.
  const where: Prisma.FundingCallWhereInput = {
    ...publicCallWhere(),
    ...(who ? { applicantTypes: { has: who as FundingApplicantType } } : {}),
    ...(q ? { AND: [{ OR: [
      { title: { contains: q, mode: "insensitive" } },
      { summary: { contains: q, mode: "insensitive" } },
      { fundingSource: { name: { contains: q, mode: "insensitive" } } },
    ] }] } : {}),
  };
  const [t, total, calls] = await Promise.all([
    getTranslations("FundingCalls"),
    prisma.fundingCall.count({ where }),
    prisma.fundingCall.findMany({ where, orderBy: [...CALL_ORDER, { id: "asc" }], select: CALL_CARD_SELECT, take: PER_PAGE, skip: (page - 1) * PER_PAGE }),
  ]);

  return (
    <ListPage tabs={false} value="live" base={BASE} params={params} heading={t("hero")} body={t("listIntro")} searchLabel={t("searchLabel")}>
      {total === 0 && !filtered ? (
        <div className="mt-8"><EmptyList value="live" person="live" heading={t("noneOpen")} body={t("noneBody")} href="/projects?behov=open" cta={t("noneCta")} /></div>
      ) : (
        <>
          <nav aria-label={t("whoCanApply")} className={CHIP_ROW}>
            <Link href={listUrl(BASE, params, { vem: undefined })} aria-current={who ? undefined : "true"} className={chip("live", !who)}>{t("filterAll")}</Link>
            {WHO.map((w) => <Link key={w} href={listUrl(BASE, params, { vem: w })} aria-current={who === w ? "true" : undefined} className={chip("live", who === w)}>{t(`applicant.${w}`)}</Link>)}
          </nav>
          <ListBar value="live" base={BASE} count={t("count", { count: total })} filtered={filtered}>{null}</ListBar>
          {calls.length === 0 ? (
            <EmptyList value="live" person="live" heading={t("emptyHeading")} body={t("emptyBody")} />
          ) : (
            <ul className={GRID}>{calls.map((c) => <li key={c.slug}><CallCard call={c} /></li>)}</ul>
          )}
        </>
      )}
      <PageNumbers value="live" base={BASE} params={params} page={page} pages={Math.ceil(total / PER_PAGE)} />
      <p className="mt-8 text-base text-[#4A514D]">{t("sourceNote")}</p>
      <ShareDream value="dream" heading={t("shareHeading")} body={t("shareBody")} cta={t("shareCta")} />
    </ListPage>
  );
}
