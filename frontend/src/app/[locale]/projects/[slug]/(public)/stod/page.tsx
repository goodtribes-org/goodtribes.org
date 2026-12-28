export const dynamic = "force-dynamic";

import { workSoFar } from "@/lib/workSoFar";
import { githubWorkCounts } from "@/lib/githubWork";
import type { Metadata } from "next";
import { Link } from "@/i18n/navigation";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import ProjectNeedList from "@/components/ProjectNeedList";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { hasMoney } from "@/lib/money";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { getProjectRole, isLeadRole, isSiteAdmin } from "@/lib/authz";
import { getOpenFirstTasks } from "@/lib/firstTasks";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import PagePanel from "../PagePanel";
import FirstTasksPanel from "../../FirstTasksPanel";
import ResourcesColumn, { type ResourceNeedView, type ResourceOfferView } from "./ResourcesColumn";
import { organisationsToOfferFor } from "@/lib/resourceOffers";
import { offerChain } from "@/lib/resourceOfferRules";

// Stöd (#398): the ways to help a project, side by side — time and know-how
// (the first tasks and the skills it asks for), money (its funding campaign)
// and things (resources, #400: the needs the leads write, "Jag kan bidra").

export async function generateMetadata({ params }: { params: Promise<{ slug: string; locale: string }> }): Promise<Metadata> {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const [project, t] = await Promise.all([prisma.project.findUnique({ where: { slug }, select: { title: true } }), getTranslations({ locale, namespace: "ProjectPublic" })]);
  if (!project) return {};
  return { title: t("supportTitle", { projectTitle: project.title }) };
}

const box = "rounded-2xl border border-[#E4E4DF] bg-white p-4";
const kr = (n: number, currency: string) => `${n.toLocaleString("sv-SE")} ${currency === "SEK" ? "kr" : currency}`;

export default async function SupportPage({ params }: { params: Promise<{ slug: string; locale: string }> }) {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const [session, t] = await Promise.all([auth(), getTranslations({ locale, namespace: "ProjectPublic" })]);
  const project = await prisma.project.findUnique({
    where: { slug },
    select: {
      id: true,
      title: true,
      contentLocale: true,
      neededSkills: { select: { form: true, duration: true, note: true, skill: { select: { id: true, name: true, slug: true } } }, orderBy: { addedAt: "asc" } },
      resourceNeeds: {
        orderBy: [{ order: "asc" }, { createdAt: "asc" }],
        select: {
          id: true,
          title: true,
          detail: true,
          when: true,
          fulfilledAt: true,
          offers: {
            orderBy: { createdAt: "desc" },
            select: {
              id: true,
              message: true,
              createdAt: true,
              userId: true,
              quantity: true,
              user: { select: { name: true, showProfile: true } },
              organisation: { select: { name: true, slug: true } },
              deliveries: { orderBy: { createdAt: "asc" }, select: { id: true, kind: true, quantity: true, note: true, createdAt: true, orgConfirmedAt: true } },
            },
          },
        },
      },
      fundingCampaign: { select: { title: true, description: true, goal: true, currency: true, deadline: true, status: true, pledges: { select: { amount: true, userId: true } } } },
    },
  });
  if (!project) notFound();
  const userId = session?.user?.id ?? null;
  const [role, admin, tasks, columns, myOrgs, money, tm] = await Promise.all([
    userId ? getProjectRole(project.id, userId) : null,
    userId ? isSiteAdmin(userId) : false,
    getOpenFirstTasks(slug, userId),
    prisma.kanbanCard.groupBy({ by: ["column", "assigneeId", "source"], where: { projectSlug: slug }, _count: { _all: true } }),
    userId ? organisationsToOfferFor(userId) : [],
    hasMoney(project.id),
    getTranslations("Money"),
  ]);
  const isLead = isLeadRole(role) || admin;
  const isMember = !!role && role !== "FOLLOWER";
  const work = workSoFar(columns.map((c) => ({ ...c, count: c._count._all })), (await githubWorkCounts({ id: project.id, slug })).extraDone);

  const campaign = project.fundingCampaign;
  const raised = campaign?.pledges.reduce((n, p) => n + p.amount, 0) ?? 0;
  const backers = new Set(campaign?.pledges.map((p) => p.userId)).size;
  const pct = campaign && campaign.goal > 0 ? Math.min(100, Math.round((raised / campaign.goal) * 100)) : 0;
  const daysLeft = campaign?.deadline ? Math.max(0, Math.ceil((campaign.deadline.getTime() - Date.now()) / 86400000)) : null;
  const base = `/projects/${slug}`;
  // Offers are the leads' to read; a visitor only learns they already offered.
  const offerDate = (d: Date) => d.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "short" });
  type OfferRow = (typeof project.resourceNeeds)[number]["offers"][number];
  const offerView = (o: OfferRow): ResourceOfferView => ({
    id: o.id,
    userId: o.userId,
    name: o.user.name ?? t("someone"),
    showProfile: o.user.showProfile,
    message: o.message,
    when: offerDate(o.createdAt),
    organisation: o.organisation,
    quantity: o.quantity,
    chain: offerChain(o.quantity, o.deliveries),
    steps: o.deliveries.map((d) => ({ id: d.id, kind: d.kind, quantity: d.quantity, note: d.note, when: offerDate(d.createdAt), confirmed: !!d.orgConfirmedAt })),
  });
  const needs: ResourceNeedView[] = project.resourceNeeds
    .filter((n) => !n.fulfilledAt)
    .map((n) => ({
      id: n.id,
      title: n.title,
      detail: n.detail,
      when: n.when,
      myOffer: !!userId && n.offers.some((o) => o.userId === userId),
      offers: isLead ? n.offers.map(offerView) : null,
    }));
  // A need is often closed before the things arrive, so the leads keep
  // recording what came in and went on under the closed ones too (L6, #882).
  const fulfilled = isLead ? project.resourceNeeds.filter((n) => n.fulfilledAt).map((n) => ({ id: n.id, title: n.title, offers: n.offers.map(offerView) })) : [];

  return (
    <PagePanel>
      <h1 className={`${newHomeDisplayFont.className} text-3xl font-bold text-dark-slate`}>{t("supportHeading")}</h1>
      <p className="mt-2 max-w-2xl text-sm text-dark-slate/65">{isMember ? t("supportIntroMember") : t("supportIntro")}</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        {/* Tid och kunskap */}
        <section className="min-w-0">
          <h2 className="text-lg font-bold text-dark-slate">⏱ {t("timeHeading")}</h2>
          <p className="mt-1 text-sm text-dark-slate/55">{t("timeIntro")}</p>
          <div className="mt-4 space-y-4">
            <div className={box}>
              <FirstTasksPanel tasks={tasks} slug={slug} projectTitle={project.title} userId={userId} textLang={project.contentLocale || "sv"} />
              <p className="mt-3 text-xs text-dark-slate/55">{t.rich("workSoFar", { ...work, strong: (c) => <strong className="text-dark-slate">{c}</strong> })}</p>
            </div>
            {project.neededSkills.length > 0 && (
              <div className={box}>
                <p className="text-xs font-bold uppercase tracking-[0.08em] text-dark-slate/55">{t("skillsHeading")}</p>
                <ProjectNeedList needs={project.neededSkills} />
              </div>
            )}
          </div>
        </section>

        {/* Pengar */}
        <section className="min-w-0">
          <h2 className="text-lg font-bold text-dark-slate">💰 {t("moneyHeading")}</h2>
          <p className="mt-1 text-sm text-dark-slate/55">{t("moneyIntro")}</p>
          <div className={`${box} mt-4`}>
            {campaign && campaign.status === "active" ? (
              <>
                <p className="font-semibold text-dark-slate">{campaign.title}</p>
                {campaign.description && <p className="mt-1 line-clamp-4 text-sm text-dark-slate/70">{campaign.description}</p>}
                <p className="mt-3 flex items-baseline gap-1.5">
                  <span className="text-xl font-bold text-dark-slate">{kr(raised, campaign.currency)}</span>
                  <span className="text-sm text-dark-slate/60">{t("ofGoal", { goal: kr(campaign.goal, campaign.currency) })}</span>
                </p>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#EEEBE4]">
                  <div className="h-full rounded-full bg-seagrass" style={{ width: `${pct}%` }} />
                </div>
                <p className="mt-1.5 text-xs text-dark-slate/55">
                  {t("backers", { count: backers })} · {pct} %{daysLeft !== null ? ` · ${t("daysLeft", { days: daysLeft })}` : ""}
                </p>
                <Link href={`${base}/funding`} className="mt-3 block w-full rounded-xl bg-seagrass px-4 py-2 text-center text-sm font-bold text-white hover:bg-seagrass/90">{t("giveMoney")}</Link>
              </>
            ) : (
              <>
                <p className="text-sm text-dark-slate/65">{t("noCampaign")}</p>
                {isLead && <Link href={`${base}/funding`} className="mt-3 inline-block text-sm font-semibold text-seagrass hover:underline">{t("startCampaign")} →</Link>}
              </>
            )}
            {(money || isMember) && <Link href={`${base}/ekonomi`} className="mt-2 flex min-h-11 items-center text-sm font-semibold text-seagrass underline underline-offset-4">{tm("seeProject")}</Link>}
          </div>
        </section>

        {/* Resurser (#400) */}
        <section className="min-w-0">
          <h2 className="text-lg font-bold text-dark-slate">📦 {t("resourcesHeading")}</h2>
          <p className="mt-1 text-sm text-dark-slate/55">{t("resourcesIntro")}</p>
          <ResourcesColumn
            slug={slug}
            needs={needs}
            fulfilled={fulfilled}
            isLead={isLead}
            myOrgs={myOrgs}
            loggedIn={!!userId}
            loginHref={`/login?callbackUrl=${encodeURIComponent(`${base}/stod`)}`}
          />
        </section>
      </div>
    </PagePanel>
  );
}
