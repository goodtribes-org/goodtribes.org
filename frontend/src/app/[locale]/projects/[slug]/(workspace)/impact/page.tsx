export const dynamic = "force-dynamic";

import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import type { useTranslations } from "next-intl";
import { prisma } from "@/lib/prisma"
import { auth } from "@/auth";
import { AddMetricForm, UpdateMetricForm } from "./ImpactForms";
import { ImpactReportForm, WithdrawReportButton } from "./ImpactReportForm";
import { ImpactReportCard } from "@/components/ImpactReportCard";
import { impactReportStatus } from "@/lib/impactReports";
import { isLeadRole, isSiteAdmin } from "@/lib/authz";
import { sumByInterval } from "@/lib/recurringFunding";
import { formatCurrency } from "@/lib/currency";
import { isOnePlace } from "@/lib/featureFlags";
import OpenRows, { type OpenRow } from "@/components/resan/OpenRows";
import { DISPLAY, LEAD, TITLE } from "@/components/resan/styles";
import WorkspacePageHeader from "@/components/WorkspacePageHeader";
import { Link } from "@/i18n/navigation";


export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; locale: string }>;
}): Promise<Metadata> {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const project = await prisma.project.findUnique({
    where: { slug },
    select: { title: true },
  });
  if (!project) return {};
  const t = await getTranslations({ locale, namespace: "ImpactPage" });
  return { title: t("pageTitle", { title: project.title }) };
}

function formatRelative(date: Date, t: ReturnType<typeof useTranslations>) {
  const diff = Date.now() - date.getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return t("justNow");
  if (mins < 60) return t("minutesAgo", { minutes: mins });
  const hours = Math.floor(mins / 60);
  if (hours < 24) return t("hoursAgo", { hours });
  const days = Math.floor(hours / 24);
  if (days < 30) return t("daysAgo", { days });
  return date.toLocaleDateString("sv-SE", { day: "numeric", month: "short", year: "numeric" });
}

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const width = 80;
  const height = 28;
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * width;
    const y = height - ((v - min) / range) * height;
    return `${x},${y}`;
  });
  return (
    <svg width={width} height={height} className="overflow-visible">
      <polyline
        points={pts.join(" ")}
        fill="none"
        stroke="#3d8b7a"
        strokeWidth={1.5}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {values.map((v, i) => {
        const x = (i / (values.length - 1)) * width;
        const y = height - ((v - min) / range) * height;
        return (
          <circle key={i} cx={x} cy={y} r={2.5} fill="#3d8b7a" />
        );
      })}
    </svg>
  );
}

function ProgressBar({ current, target }: { current: number; target: number }) {
  const pct = Math.min(Math.round((current / target) * 100), 100);
  return (
    <div>
      <div className="flex justify-between text-xs text-dark-slate/50 mb-1">
        <span>{current.toLocaleString("sv-SE")} / {target.toLocaleString("sv-SE")}</span>
        <span>{pct}%</span>
      </div>
      <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
        <div
          className="h-full rounded-full bg-seagrass transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export default async function ImpactPage({
  params,
}: {
  params: Promise<{ slug: string; locale: string }>;
}) {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const t = await getTranslations({ locale, namespace: "ImpactPage" });
  const session = await auth();

  const project = await prisma.project.findUnique({
    where: { slug },
    select: {
      id: true,
      members: session?.user?.id
        ? { where: { userId: session.user.id }, select: { role: true } }
        : false,
      recurringFundingSources: { where: { endedAt: null }, orderBy: { createdAt: "asc" } },
      impactMetrics: {
        orderBy: { createdAt: "asc" },
        include: {
          updates: {
            orderBy: { createdAt: "desc" },
            take: 5,
            include: {
              updatedBy: { select: { name: true } },
            },
          },
        },
      },
      impactReports: {
        orderBy: { createdAt: "desc" },
        include: { verifiedBy: { select: { name: true } } },
      },
    },
  });
  if (!project) notFound();

  const role = ((project.members ?? []) as { role: string }[])[0]?.role;
  const isOwnerOrAdmin = isLeadRole(role);

  const metrics = project.impactMetrics;
  const totalMetrics = metrics.length;
  const reports = project.impactReports;
  const verifiedCount = reports.filter((r) => r.verifiedAt !== null).length;

  // One place (#1073): what we count ourselves and what has been reviewed, as rows.
  // Outside the team only reviewed results show, as on the project's first page.
  const userId = session?.user?.id ?? null;
  if (await isOnePlace(userId)) {
    const [r, tCard, admin] = await Promise.all([
      getTranslations({ locale, namespace: "OnePlace.journey" }),
      getTranslations({ locale, namespace: "ImpactReportCard" }),
      userId ? isSiteAdmin(userId) : false,
    ]);
    const inside = admin || (!!role && role !== "FOLLOWER");
    const n = (v: number) => v.toLocaleString(locale === "sv" ? "sv-SE" : "en-GB");
    const own: OpenRow[] = metrics.map((m) => ({
      id: m.id,
      figure: `${n(m.currentValue)} ${m.unit}`.trim(),
      text: m.label,
      meta: [m.targetValue ? r("goal", { target: n(m.targetValue) }) : null, m.updates[0] ? r("since", { time: formatRelative(m.updates[0].createdAt, t) }) : null].filter(Boolean).join(" · "),
      detail: (
        <div>
          <p className={`${DISPLAY} m-0 text-[26px] leading-tight`}>{`${n(m.currentValue)} ${m.unit}`.trim()}</p>
          <p className="m-0 mt-1 text-[16px] font-semibold text-dark-slate">{m.label}</p>
          {m.description && <p className="m-0 mt-1 text-[16px] leading-relaxed text-dark-slate/85">{m.description}</p>}
          {m.updates.length > 0 && (
            <>
              <h3 className="m-0 mt-5 text-[16px] font-bold text-dark-slate">{r("history")}</h3>
              <ul className="m-0 mt-1 list-none divide-y divide-dark-slate/15 p-0">
                {m.updates.map((u) => (
                  <li key={u.id} className="py-2.5 text-[16px] text-dark-slate">
                    <b>{n(u.value)} {m.unit}</b>{u.note && <span className="block">{u.note}</span>}
                    <span className="block text-[14.5px] text-dark-slate/80">{[u.updatedBy.name, formatRelative(u.createdAt, t)].filter(Boolean).join(" · ")}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {isOwnerOrAdmin && <div className="mt-4"><UpdateMetricForm metricId={m.id} projectSlug={slug} currentValue={m.currentValue} /></div>}
        </div>
      ),
    }));
    const reviewed: OpenRow[] = reports.filter((x) => inside || x.verifiedAt).map((x) => ({
      id: x.id,
      figure: `${x.valueQualifier === "EXACT" ? "" : `${tCard(`qualifier.${x.valueQualifier}`)} `}${n(x.metricValue)} ${x.metricUnit ?? ""}`.trim(),
      text: x.metricDescription,
      meta: [tCard(`status.${impactReportStatus(x)}`), x.kind === "SUPPORT_RECEIVED" ? r("received") : null, x.isCumulative ? tCard("cumulativeBadge") : null].filter(Boolean).join(" · "),
      detail: <ImpactReportCard report={x} locale={locale} actions={isOwnerOrAdmin && impactReportStatus(x) === "pending" ? <WithdrawReportButton projectSlug={slug} reportId={x.id} /> : undefined} />,
    }));
    const part = (title: string, text: string, rows: OpenRow[], add: React.ReactNode) => (rows.length > 0 || isOwnerOrAdmin) && (
      <section className="mt-9">
        <h2 className={`${DISPLAY} text-[26px] leading-tight`}>{title}</h2>
        <p className="m-0 mt-1 max-w-[62ch] text-[16px] leading-relaxed text-dark-slate/85">{text}</p>
        {rows.length > 0 && <OpenRows rows={rows} />}
        {isOwnerOrAdmin && <div data-result-add className="mt-3">{add}</div>}
      </section>
    );
    return (
      <div className="pt-3 sm:px-2 sm:pt-5">
        <h1 className={TITLE}>{r("results")}</h1>
        <p className={LEAD}>{own.length + reviewed.length > 0 || isOwnerOrAdmin ? r("resultsText") : r("none")}</p>
        {part(r("reviewed"), reviewed.length > 0 ? r("reviewedText") : r("reviewedEmpty"), reviewed, <ImpactReportForm projectSlug={slug} />)}
        {part(r("own"), own.length > 0 ? r("ownText") : r("ownEmpty"), own, <AddMetricForm projectSlug={slug} />)}
      </div>
    );
  }

  // Find most recent update across all metrics
  const allUpdates = metrics.flatMap((m) => m.updates);
  const lastUpdated =
    allUpdates.length > 0
      ? allUpdates.reduce((a, b) => (a.createdAt > b.createdAt ? a : b)).createdAt
      : null;

  return (
    <div>
      <WorkspacePageHeader
        title={t("heading")}
        help={t("helpText")}
        description={
          totalMetrics > 0
            ? `${t("metricsCount", { count: totalMetrics })}${lastUpdated ? ` · ${t("lastUpdatedAt", { time: formatRelative(lastUpdated, t) })}` : ""}`
            : undefined
        }
        action={isOwnerOrAdmin && <AddMetricForm projectSlug={slug} />}
      />

      {/* Summary stats */}
      {totalMetrics > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-8">
          <div className="border border-muted-teal/30 rounded-lg p-3 bg-white text-center">
            <p className="text-2xl font-bold text-dark-slate">{totalMetrics}</p>
            <p className="text-xs text-dark-slate/50 mt-0.5">{t("metricsLabel")}</p>
          </div>
          <div className="border border-muted-teal/30 rounded-lg p-3 bg-white text-center">
            <p className="text-2xl font-bold text-dark-slate">{allUpdates.length}</p>
            <p className="text-xs text-dark-slate/50 mt-0.5">{t("updatesTotalLabel")}</p>
          </div>
          <div className="border border-muted-teal/30 rounded-lg p-3 bg-white text-center col-span-2 sm:col-span-1">
            <p className="text-2xl font-bold text-dark-slate">
              {lastUpdated ? formatRelative(lastUpdated, t) : "—"}
            </p>
            <p className="text-xs text-dark-slate/50 mt-0.5">{t("lastUpdatedLabel")}</p>
          </div>
        </div>
      )}

      {/* Ekonomisk uthållighet -- deliberately its own, physically separate
          card, never mixed into the SDG figures above or below: same
          caution as impactReports.ts, summing across mismatched intervals
          (or against SDG counts) would misrepresent both. */}
      {(() => {
        const totals = sumByInterval(project.recurringFundingSources);
        if (Object.keys(totals).length === 0) return null;
        const INTERVAL_LABEL: Record<string, string> = {
          MONTHLY: t("recurringIntervalMonthly"),
          QUARTERLY: t("recurringIntervalQuarterly"),
          ANNUALLY: t("recurringIntervalAnnually"),
          OTHER: t("recurringIntervalOther"),
        };
        return (
          <div className="border border-muted-teal/30 rounded-lg p-4 bg-white mb-8">
            <div className="flex items-center justify-between gap-3 mb-2">
              <h2 className="text-xs font-semibold text-dark-slate/60 uppercase tracking-wide">
                {t("recurringFundingHeading")}
              </h2>
              <Link href={`/projects/${slug}/funding/recurring`} className="text-xs text-seagrass hover:underline font-medium">
                {t("recurringFundingManageLink")}
              </Link>
            </div>
            <div className="flex flex-wrap gap-4">
              {Object.entries(totals).map(([interval, amount]) => (
                <div key={interval}>
                  <p className="text-lg font-bold text-dark-slate">{formatCurrency(amount, "SEK", locale)}</p>
                  <p className="text-xs text-dark-slate/40">{INTERVAL_LABEL[interval] ?? interval}</p>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* Empty state */}
      {metrics.length === 0 && (
        <div className="text-center py-16 border border-dashed border-muted-teal/40 rounded-xl">
          <p className="text-4xl mb-3">📊</p>
          <p className="text-sm font-semibold text-dark-slate mb-1">{t("emptyStateTitle")}</p>
          <p className="text-xs text-dark-slate/50 max-w-sm mx-auto leading-relaxed">
            {t("emptyStateDescription")}
          </p>
          {isOwnerOrAdmin && (
            <div className="mt-4 flex justify-center">
              <AddMetricForm projectSlug={slug} />
            </div>
          )}
        </div>
      )}

      {/* Metrics list */}
      <div className="space-y-4">
        {metrics.map((metric) => {
          const sparkValues = [...metric.updates]
            .reverse()
            .map((u) => u.value);

          return (
            <div
              key={metric.id}
              className="border border-muted-teal/30 rounded-xl p-5 bg-white"
            >
              {/* Top row: label + unit + sparkline */}
              <div className="flex items-start justify-between gap-4 mb-3">
                <div>
                  <p className="text-sm font-semibold text-dark-slate">
                    {metric.label}
                    <span className="font-normal text-dark-slate/40 ml-1 text-xs">
                      &middot; {metric.unit}
                    </span>
                  </p>
                  {metric.description && (
                    <p className="text-xs text-dark-slate/50 mt-0.5">{metric.description}</p>
                  )}
                </div>
                <div className="shrink-0 pt-0.5">
                  <Sparkline values={sparkValues} />
                </div>
              </div>

              {/* Current value */}
              <p className="text-4xl font-bold text-dark-slate leading-none mb-3">
                {metric.currentValue.toLocaleString("sv-SE")}
                <span className="text-sm font-normal text-dark-slate/40 ml-1">{metric.unit}</span>
              </p>

              {/* Progress bar */}
              {metric.targetValue !== null && metric.targetValue > 0 && (
                <div className="mb-4">
                  <ProgressBar
                    current={metric.currentValue}
                    target={metric.targetValue}
                  />
                </div>
              )}

              {/* Recent updates */}
              {metric.updates.length > 0 && (
                <div className="border-t border-muted-teal/20 pt-3 space-y-1.5">
                  <p className="text-xs font-medium text-dark-slate/50 uppercase tracking-wide mb-2">
                    {t("recentUpdatesLabel")}
                  </p>
                  {metric.updates.map((upd) => (
                    <div key={upd.id} className="flex items-baseline gap-2 text-xs">
                      <span className="font-semibold text-dark-slate">
                        {upd.value.toLocaleString("sv-SE")} {metric.unit}
                      </span>
                      {upd.note && (
                        <span className="text-dark-slate/60 truncate">{upd.note}</span>
                      )}
                      <span className="text-dark-slate/30 shrink-0 ml-auto">
                        {upd.updatedBy.name ?? "—"} &middot; {formatRelative(upd.createdAt, t)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Update button */}
              {isOwnerOrAdmin && (
                <div className="mt-3">
                  <UpdateMetricForm
                    metricId={metric.id}
                    projectSlug={slug}
                    currentValue={metric.currentValue}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Verified impact reports (PRD 4d) — the reviewable counterpart to the
          self-reported metrics above. Kept in the same page because they're
          the same concept to a project lead, but visually separated because
          only these ever reach a funder or the public project page. */}
      <section className="mt-10 border-t border-muted-teal/30 pt-8">
        <div className="flex items-start justify-between gap-4 mb-2">
          <div>
            <h2 className="text-lg font-bold text-dark-slate">{t("reportsHeading")}</h2>
            <p className="text-xs text-dark-slate/50 mt-0.5 max-w-lg leading-relaxed">
              {t("reportsIntro")}
            </p>
          </div>
          {isOwnerOrAdmin && reports.length > 0 && <ImpactReportForm projectSlug={slug} />}
        </div>

        {verifiedCount > 0 && (
          <p className="text-xs text-seagrass font-medium mb-4">
            {t("verifiedCount", { count: verifiedCount })}
          </p>
        )}

        {reports.length === 0 ? (
          <div className="text-center py-12 border border-dashed border-muted-teal/40 rounded-xl mt-3">
            <p className="text-4xl mb-3">🎖️</p>
            <p className="text-sm font-semibold text-dark-slate mb-1">{t("reportsEmptyTitle")}</p>
            <p className="text-xs text-dark-slate/50 max-w-sm mx-auto leading-relaxed">
              {t("reportsEmptyDescription")}
            </p>
            {isOwnerOrAdmin && (
              <div className="mt-4 flex justify-center">
                <ImpactReportForm projectSlug={slug} />
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3 mt-4">
            {reports.map((report) => (
              <ImpactReportCard
                key={report.id}
                report={report}
                locale={locale}
                actions={
                  isOwnerOrAdmin && impactReportStatus(report) === "pending" ? (
                    <WithdrawReportButton projectSlug={slug} reportId={report.id} />
                  ) : undefined
                }
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
