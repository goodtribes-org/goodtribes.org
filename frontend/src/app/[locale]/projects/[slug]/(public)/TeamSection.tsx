import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { STEWARD } from "@/lib/aiAgents";
import { githubWorkCounts } from "@/lib/githubWork";
import { prisma } from "@/lib/prisma";
import { skillName } from "@/lib/skillNames";
import type { FounderVetoMode } from "@/lib/founderVetoRules";
import { CARD, H2, H3, LINK, QUIET } from "../pageStyle";

const SHOWN = 5;
const ORDER: Record<string, number> = { FOUNDER: 0, ADMIN: 1, MEMBER: 2 };

// Who we are and how we decide: founders first, then the leads, then the
// co-creators in the order they joined, each with what they bring and what
// they have done here. The team is managed on /members.
export default async function TeamSection({ projectId, slug, locale, founderVeto, isLead }: { projectId: string; slug: string; locale: string; founderVeto: FounderVetoMode; isLead: boolean }) {
  const [t, tPublic, tVeto, members, doneCards, github, steward] = await Promise.all([
    getTranslations("ProjectPage"),
    getTranslations("ProjectPublic"),
    getTranslations("FounderVeto"),
    prisma.projectMember.findMany({
      where: { projectId },
      orderBy: { joinedAt: "asc" },
      select: { role: true, user: { select: { id: true, name: true, image: true, showProfile: true, skills: { select: { skill: { select: { name: true } } }, take: 3 } } } },
    }),
    prisma.kanbanCard.groupBy({ by: ["assigneeId"], where: { projectSlug: slug, column: "DONE", assigneeId: { not: null } }, _count: { _all: true } }),
    githubWorkCounts({ id: projectId, slug }),
    // What GoodTribes' own work earned sits with the stewardship account (steg 14).
    prisma.tokenLedger.aggregate({ where: { projectSlug: slug, user: { email: STEWARD.email } }, _sum: { tokens: true } }),
  ]);
  const team = members.filter((m) => m.role !== "FOLLOWER").sort((a, b) => (ORDER[a.role] ?? 3) - (ORDER[b.role] ?? 3));
  const followers = members.length - team.length;
  const person = (m: (typeof team)[number]) => {
    const done = (doneCards.find((c) => c.assigneeId === m.user.id)?._count._all ?? 0) + (github.byUser.get(m.user.id) ?? 0);
    const name = m.user.name ?? tPublic("someone");
    return (
      <li key={m.user.id} className="flex items-center gap-4">
        <span aria-hidden className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-dry-sage text-xl font-bold text-dark-slate">
          {m.user.image ? <Image src={m.user.image} alt="" fill className="object-cover" unoptimized /> : name.charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0 text-[16px] leading-snug text-dark-slate">
          <strong className="block text-[17px] [overflow-wrap:anywhere]">{m.user.showProfile ? <Link href={`/members/${m.user.id}`} className="hover:underline">{name}</Link> : name}</strong>
          {[tPublic(m.role === "FOUNDER" ? "roleFounder" : m.role === "ADMIN" ? "roleLead" : "roleMember"), done > 0 && tPublic("cardsDone", { count: done })].filter(Boolean).join(", ")}
          {m.user.showProfile && m.user.skills.length > 0 && <span className="block text-[15px] text-dark-slate/80">{m.user.skills.map((s) => skillName(s.skill.name, locale)).join(", ")}</span>}
        </span>
      </li>
    );
  };
  const list = "m-0 mt-5 list-none space-y-4 p-0";
  const stewardTokens = Math.max(0, steward._sum.tokens ?? 0);
  return (
    <section id="vi" className={CARD}>
      <h2 className={H2}>{t("teamHeading")}</h2>
      <ul className={list}>{team.slice(0, SHOWN).map(person)}</ul>
      {team.length > SHOWN && (
        <details className="mt-2">
          <summary className={`${LINK} cursor-pointer`}>{t("showEveryone", { count: team.length })}</summary>
          <ul className={list}>{team.slice(SHOWN).map(person)}</ul>
        </details>
      )}
      {followers > 0 && <p className="m-0 mt-4 text-[15px] text-dark-slate/80">{t("followers", { count: followers })}</p>}
      {isLead && <Link href={`/projects/${slug}/members`} className={`${QUIET} mt-5 w-full`}>{t("invite")}</Link>}
      <h3 className={`${H3} mt-8`}>{(await getTranslations("ProjectDetailPage"))("decideHeading")}</h3>
      {/* Grundarens veto (#917): what holds, before anyone joins. */}
      <p className="m-0 mt-1.5 text-[16px] leading-snug text-dark-slate" data-founder-veto={founderVeto}>{tVeto(`decide.${founderVeto}`)}</p>
      {stewardTokens > 0 && <p className="m-0 mt-2 text-[15px] leading-snug text-dark-slate/80">{tPublic("stewardTokens", { tokens: stewardTokens })}</p>}
    </section>
  );
}
