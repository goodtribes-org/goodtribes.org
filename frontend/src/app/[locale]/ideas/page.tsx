export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { Link } from "@/i18n/navigation";
import { auth } from "@/auth";
import { getTranslations } from "next-intl/server";
import type { Locale } from "next-intl";
import Pagination from "@/components/Pagination";
import OpenDreamCard from "@/components/OpenDreamCard";
import { SdgIcon } from "@/components/SdgIcon";
import { buildMetadata } from "@/lib/metadata";
import { countOpenDreams, listOpenDreams } from "@/lib/openDreams";
import DiscoverTabs from "@/components/DiscoverTabs";

// Idéflödet went up in the Dröm phase (#619, #620): this page lists the open
// dreams — projects anyone may help with or take on. The old ideas are
// projects now (/ideas/<id> redirects to them).

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "OpenDream" });
  return buildMetadata({ locale, path: "/ideas", title: t("listHeading"), description: t("listIntro") });
}

const PAGE_SIZE = 20;

export default async function OpenDreamsPage({ searchParams }: { searchParams: Promise<{ page?: string; sdg?: string }> }) {
  const { page: pageStr, sdg } = await searchParams;
  const page = Math.max(1, parseInt(pageStr ?? "1") || 1);
  const sdgNum = sdg ? parseInt(sdg) : NaN;
  const sdgFilter = sdgNum >= 1 && sdgNum <= 17 ? sdgNum : undefined;

  const [session, t, tIdeas, total, dreams] = await Promise.all([
    auth(),
    getTranslations("OpenDream"),
    getTranslations("IdeasPage"),
    countOpenDreams({ sdg: sdgFilter }),
    listOpenDreams({ sdg: sdgFilter, take: PAGE_SIZE, skip: (page - 1) * PAGE_SIZE }),
  ]);
  const labels = {
    badge: t("badge"),
    byAuthor: (name: string) => t("byAuthor", { name }),
    unknownAuthor: tIdeas("unknownAuthor"),
    interested: (count: number) => t("interested", { count }),
    noDescription: tIdeas("noDescriptionYet"),
  };

  return (
    <div>
      <DiscoverTabs />
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-dark-slate">{t("listHeading")}</h1>
          <p className="mt-1 max-w-xl text-sm text-dark-slate/60">{t("listIntro")}</p>
        </div>
        <Link
          href={session?.user?.id ? "/projects/new" : "/login?callbackUrl=/projects/new"}
          className="flex-shrink-0 rounded-lg bg-coral px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-watermelon"
        >
          {t("shareCta")}
        </Link>
      </div>

      {/* Filter on one of the global goals: the only thing every dream has. */}
      <div className="mb-5 flex flex-wrap items-center gap-1.5">
        <Link
          href="/ideas"
          className={`rounded-full px-3 py-1 text-xs font-medium ${sdgFilter ? "border border-dark-slate/15 text-dark-slate/60" : "bg-dark-slate text-white"}`}
        >
          {t("allGoals")}
        </Link>
        {Array.from({ length: 17 }, (_, i) => i + 1).map((n) => (
          <Link key={n} href={`/ideas?sdg=${n}`} aria-label={t("goalFilter", { n })} className={`rounded ${sdgFilter === n ? "ring-2 ring-coral ring-offset-1" : "opacity-70 hover:opacity-100"}`}>
            <SdgIcon n={n} size={24} />
          </Link>
        ))}
        <span className="ml-auto text-xs text-dark-slate/50">{t("count", { count: total })}</span>
      </div>

      {dreams.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <p className="mb-4 text-dark-slate/50">{t("none")}</p>
          <Link href="/projects/new" className="rounded bg-coral px-5 py-2 text-sm font-medium text-white hover:bg-watermelon">
            {t("shareCta")}
          </Link>
        </div>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {dreams.map((d) => (
              <OpenDreamCard key={d.id} dream={d} labels={labels} />
            ))}
          </div>
          <div className="mt-6">
            <Pagination page={page} total={total} perPage={PAGE_SIZE} searchParams={{ page: pageStr, sdg }} basePath="/ideas" />
          </div>
        </>
      )}
    </div>
  );
}
