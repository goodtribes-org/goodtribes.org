export const dynamic = "force-dynamic";

import { skillName } from "@/lib/skillNames";
import type { Metadata } from "next";
import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { STEWARD } from "@/lib/aiAgents";
import { githubWorkCounts } from "@/lib/githubWork";
import { auth } from "@/auth";
import TeamRoom from "@/components/teamet/TeamRoom";
import { isOnePlace } from "@/lib/featureFlags";
import { prisma } from "@/lib/prisma";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { getProjectRole, isLeadRole, isSiteAdmin } from "@/lib/authz";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import PagePanel from "../PagePanel";

// Teamet: who is in the project, presented — not managed. Founders first,
// then the leads, then the co-creators in the order they joined, each with
// what they bring and what they've done here. Leads manage the team on
// /members (the workspace page this used to link to).

export async function generateMetadata({ params }: { params: Promise<{ slug: string; locale: string }> }): Promise<Metadata> {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const [project, t] = await Promise.all([prisma.project.findUnique({ where: { slug }, select: { title: true } }), getTranslations({ locale, namespace: "ProjectPublic" })]);
  if (!project) return {};
  return { title: t("teamTitle", { projectTitle: project.title }) };
}

const ORDER: Record<string, number> = { FOUNDER: 0, ADMIN: 1, MEMBER: 2 };

export default async function TeamPage({ params }: { params: Promise<{ slug: string; locale: string }> }) {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  if (await isOnePlace((await auth())?.user?.id)) return <TeamRoom slug={slug} />;
  const [session, t, tVeto] = await Promise.all([auth(), getTranslations({ locale, namespace: "ProjectPublic" }), getTranslations({ locale, namespace: "FounderVeto" })]);
  const project = await prisma.project.findUnique({
    where: { slug },
    select: {
      founderVeto: true,
      id: true,
      members: {
        orderBy: { joinedAt: "asc" },
        select: {
          role: true,
          joinedAt: true,
          user: { select: { id: true, name: true, image: true, bio: true, showProfile: true, skills: { select: { skill: { select: { name: true } } }, take: 4 } } },
        },
      },
    },
  });
  if (!project) notFound();
  const userId = session?.user?.id ?? null;
  const [role, admin, earned, doneCards] = await Promise.all([
    userId ? getProjectRole(project.id, userId) : null,
    userId ? isSiteAdmin(userId) : false,
    prisma.tokenLedger.groupBy({ by: ["userId"], where: { projectSlug: slug }, _sum: { tokens: true } }),
    prisma.kanbanCard.groupBy({ by: ["assigneeId"], where: { projectSlug: slug, column: "DONE", assigneeId: { not: null } }, _count: { _all: true } }),
  ]);
  const isLead = isLeadRole(role) || admin;
  const github = await githubWorkCounts({ id: project.id, slug });
  // What GoodTribes' own work earned sits with the stewardship account (steg 14).
  const steward = await prisma.user.findUnique({ where: { email: STEWARD.email }, select: { id: true } });
  const stewardTokens = steward ? Math.max(0, earned.find((e) => e.userId === steward.id)?._sum.tokens ?? 0) : 0;
  const team = project.members.filter((m) => m.role !== "FOLLOWER").sort((a, b) => (ORDER[a.role] ?? 3) - (ORDER[b.role] ?? 3));
  const followers = project.members.length - team.length;
  const roleLabel = (r: string) => (r === "FOUNDER" ? t("roleFounder") : r === "ADMIN" ? t("roleLead") : t("roleMember"));
  const since = (d: Date) => d.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { month: "long", year: "numeric" });

  return (
    <PagePanel>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className={`${newHomeDisplayFont.className} text-3xl font-bold text-dark-slate`}>{t("teamHeading")}</h1>
          <p className="mt-2 text-sm text-dark-slate/65">{t("teamIntro", { members: team.length, followers })}</p>
        </div>
        {isLead && (
          <Link href={`/projects/${slug}/members`} className="rounded-xl border border-[#E4E4DF] bg-white px-4 py-2 text-sm font-semibold text-dark-slate hover:bg-[#F6F6F3]">{t("manageTeam")} →</Link>
        )}
      </div>

      {stewardTokens > 0 && <p className="mt-3 text-xs text-dark-slate/55">{t("stewardTokens", { tokens: stewardTokens })}</p>}
      {/* Grundarens veto (#917): how decisions are taken here, for everyone. */}
      <p className="mt-3 text-xs text-dark-slate/55" data-founder-veto={project.founderVeto}>{tVeto(`badge.${project.founderVeto}`)}</p>

      <ul className="mt-6 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
        {team.map((m) => {
          const tokens = Math.max(0, earned.find((e) => e.userId === m.user.id)?._sum.tokens ?? 0);
          // Cards here, and finished work on GitHub (#927).
          const cards = (doneCards.find((c) => c.assigneeId === m.user.id)?._count._all ?? 0) + (github.byUser.get(m.user.id) ?? 0);
          const face = (
            <span className={`relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-dry-sage text-xl font-bold text-dark-slate ring-2 ${m.role === "FOUNDER" ? "ring-seagrass" : "ring-white"}`}>
              {m.user.image ? <Image src={m.user.image} alt={m.user.name ?? ""} fill className="object-cover" unoptimized /> : (m.user.name ?? "?").charAt(0).toUpperCase()}
            </span>
          );
          return (
            <li key={m.user.id} className="flex flex-col rounded-2xl border border-[#E4E4DF] bg-white p-5">
              <div className="flex items-center gap-4">
                {face}
                <div className="min-w-0">
                  <p className="truncate text-lg font-bold leading-tight text-dark-slate">
                    {m.user.showProfile ? <Link href={`/members/${m.user.id}`} className="hover:underline">{m.user.name ?? t("someone")}</Link> : (m.user.name ?? t("someone"))}
                  </p>
                  <p className={`mt-0.5 text-xs font-bold uppercase tracking-[0.06em] ${m.role === "FOUNDER" ? "text-seagrass" : "text-dark-slate/50"}`}>{roleLabel(m.role)}</p>
                </div>
              </div>
              {m.user.showProfile && m.user.bio && <p className="mt-3 line-clamp-3 text-sm leading-snug text-dark-slate/70">{m.user.bio}</p>}
              {m.user.showProfile && m.user.skills.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {m.user.skills.map((s) => <span key={s.skill.name} className="rounded-full bg-[#F3F1EC] px-2.5 py-0.5 text-xs text-dark-slate/70">{skillName(s.skill.name, locale)}</span>)}
                </div>
              )}
              <p className="mt-auto pt-4 text-xs text-dark-slate/50">
                {t("memberSince", { date: since(m.joinedAt) })}
                {cards > 0 && ` · ${t("cardsDone", { count: cards })}`}
                {tokens > 0 && ` · ${tokens} ✦`}
              </p>
            </li>
          );
        })}

        {/* The way in, as the last card */}
        {!role && (
          <li className="flex flex-col items-start justify-center rounded-2xl border-2 border-dashed border-[#DDD9D0] p-5">
            <p className="font-semibold text-dark-slate">{t("joinHeading")}</p>
            <p className="mt-1 text-sm text-dark-slate/60">{t("joinText")}</p>
            <Link href={`/projects/${slug}/stod`} className="mt-3 rounded-xl bg-coral px-4 py-2 text-sm font-bold text-white hover:bg-coral/90">{t("joinCta")}</Link>
          </li>
        )}
      </ul>
    </PagePanel>
  );
}
