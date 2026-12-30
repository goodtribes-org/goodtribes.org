export const dynamic = "force-dynamic";

import { auth } from "@/auth";
import TokensRoom from "@/components/teamet/TokensRoom";
import { isOnePlace } from "@/lib/featureFlags";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma"
import { agentUserIds } from "@/lib/aiAgents";
import { getTranslations } from "next-intl/server";
import WorkspacePageHeader from "@/components/WorkspacePageHeader";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  await notFoundUnlessVisible(slug);
  const project = await prisma.project.findUnique({ where: { slug }, select: { title: true } });
  if (!project) return {};
  const t = await getTranslations({ locale, namespace: "TokensPage" });
  return { title: t("pageTitle", { title: project.title }) };
}

export default async function TokensPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  await notFoundUnlessVisible(slug);
  if (await isOnePlace((await auth())?.user?.id)) return <TokensRoom slug={slug} />;
  const t = await getTranslations("TokensPage");

  const project = await prisma.project.findUnique({
    where: { slug },
    select: { id: true, title: true },
  });
  if (!project) notFound();

  // Token leaderboard: group by userId for this project
  const ledgerEntries = await prisma.tokenLedger.findMany({
    where: { projectSlug: slug },
    include: { user: { select: { id: true, name: true, image: true } } },
  });

  const totalsMap = new Map<
    string,
    { userId: string; name: string | null; image: string | null; total: number }
  >();
  for (const entry of ledgerEntries) {
    const existing = totalsMap.get(entry.userId);
    if (existing) {
      existing.total += entry.tokens;
    } else {
      totalsMap.set(entry.userId, {
        userId: entry.userId,
        name: entry.user.name,
        image: entry.user.image,
        total: entry.tokens,
      });
    }
  }
  const leaderboard = Array.from(totalsMap.values()).sort((a, b) => b.total - a.total);
  // The agents and the stewardship account have no vote and no profit share (steg 14).
  const agents = await agentUserIds();

  return (
    <div className="max-w-3xl space-y-10">
      <WorkspacePageHeader
        title={t("heading")}
        description={t("subtitle", { title: project.title })}
        help={t("helpText")}
      />

      {/* Leaderboard */}
      <section>
        <h2 className="text-xl font-semibold mb-4">{t("sectionHeading")}</h2>
        {leaderboard.length === 0 ? (
          <div className="border border-dashed border-muted-teal rounded-lg p-10 text-center">
            <p className="text-dark-slate/50 text-sm">
              {t("emptyState")}
            </p>
          </div>
        ) : (
          <div className="border border-muted-teal rounded-lg overflow-hidden divide-y divide-muted-teal/50">
            {leaderboard.map((entry, index) => {
              const rank = index + 1;
              const initials = (entry.name ?? "?")
                .split(" ")
                .map((w) => w[0])
                .join("")
                .slice(0, 2)
                .toUpperCase();
              return (
                <div
                  key={entry.userId}
                  className="flex items-center gap-4 px-4 py-3"
                >
                  {/* Rank */}
                  <span className="w-7 text-center text-sm font-bold text-dark-slate/40 flex-shrink-0">
                    {rank === 1 ? (
                      <span title={t("firstPlaceTitle")}>🥇</span>
                    ) : (
                      rank
                    )}
                  </span>

                  {/* Avatar */}
                  <div className="w-9 h-9 rounded-full bg-dry-sage flex items-center justify-center text-xs font-semibold text-dark-slate flex-shrink-0 overflow-hidden">
                    {entry.image ? (
                      <img
                        src={entry.image}
                        alt={entry.name ?? ""}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      initials
                    )}
                  </div>

                  {/* Name */}
                  <span className="flex-1 text-sm font-medium text-dark-slate truncate">
                    {entry.name ?? t("unknownName")}
                    {agents.has(entry.userId) && <span className="ml-2 text-xs font-normal text-dark-slate/50">{t("noVoice")}</span>}
                  </span>

                  {/* Tokens */}
                  <span className="text-sm font-bold text-seagrass flex-shrink-0">
                    {entry.total % 1 === 0
                      ? entry.total.toFixed(0)
                      : entry.total.toFixed(1)}{" "}
                    <span className="font-normal text-dark-slate/50">{t("tokensSuffix")}</span>
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
