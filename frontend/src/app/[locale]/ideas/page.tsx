export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import DreamCard from "@/components/listsida/DreamCard";
import GivenDreamCard from "@/components/listsida/GivenDreamCard";
import GoalSelect from "@/components/listsida/GoalSelect";
import ListPage, { EmptyList, ListBar, PageNumbers, ShareDream } from "@/components/listsida/ListPage";
import { CHIP_ROW, GRID, chip } from "@/components/listsida/styles";
import { listUrl, type ListParams } from "@/lib/listUrl";
import { buildMetadata } from "@/lib/metadata";
import { listAllDreams } from "@/lib/givenDreams";

// Idéflödet went up in the Dröm phase (#619, #620): this page lists the open
// dreams — projects anyone may help with or take on, and the dreams given away
// without a name (/ideas/given/<id>). The old ideas are
// projects now (/ideas/<id> redirects to them).

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "OpenDream" });
  return buildMetadata({ locale, path: "/ideas", title: t("listHeading"), description: t("listIntro") });
}

const BASE = "/ideas";
const PER_PAGE = 16;
const GOALS = Array.from({ length: 17 }, (_, i) => i + 1);

export default async function OpenDreamsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? sp[k] : undefined);
  const page = Math.max(1, parseInt(one("page") ?? "1") || 1);
  const goal = Number(one("sdg"));
  const sdg = GOALS.includes(goal) ? goal : undefined;
  const q = one("q")?.trim().slice(0, 100) || undefined;
  const seeksDriver = one("driver") === "1";
  const params: ListParams = { q, sdg: sdg ? String(sdg) : undefined, driver: seeksDriver ? "1" : undefined };

  const where = { sdg, q, seeksDriver };
  const [t, { total, dreams }] = await Promise.all([
    getTranslations("OpenDream"),
    listAllDreams({ ...where, take: PER_PAGE, skip: (page - 1) * PER_PAGE }),
  ]);
  const filtered = !!(q || sdg || seeksDriver);

  return (
    <ListPage value="dream" base={BASE} params={params} heading={t("hero")} body={t("heroBody")} searchLabel={t("searchLabel")}>
      <nav aria-label={t("choicesLabel")} className={CHIP_ROW}>
        <Link href={listUrl(BASE, params, { driver: undefined })} aria-current={seeksDriver ? undefined : "true"} className={chip("dream", !seeksDriver)}>{t("allDreams")}</Link>
        <Link href={listUrl(BASE, params, { driver: "1" })} aria-current={seeksDriver ? "true" : undefined} className={chip("dream", seeksDriver)}>{t("seeksDriver")}</Link>
      </nav>
      <ListBar value="dream" base={BASE} count={t("count", { count: total })} filtered={filtered}>
        <GoalSelect base={BASE} params={params} goals={GOALS} />
      </ListBar>
      {dreams.length === 0 ? (
        <EmptyList value="dream" person="dream" heading={filtered ? t("emptyHeading") : t("none")} body={filtered ? t("emptyBody") : t("noneBody")} />
      ) : (
        <ul className={GRID}>
          {dreams.map((d) => <li key={d.dream.id}>{d.kind === "given" ? <GivenDreamCard dream={d.dream} /> : <DreamCard dream={d.dream} />}</li>)}
        </ul>
      )}
      <PageNumbers value="dream" base={BASE} params={params} page={page} pages={Math.ceil(total / PER_PAGE)} />
      <ShareDream value="live" heading={t("shareHeading")} body={t("shareBody")} cta={t("shareCta")} />
    </ListPage>
  );
}
