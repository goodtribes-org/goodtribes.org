import { getTranslations } from "next-intl/server";
import { InterestSection } from "@/components/InterestSection";
import { Link } from "@/i18n/navigation";
import { getOpenFirstTasks } from "@/lib/firstTasks";
import type { FounderVetoMode } from "@/lib/founderVetoRules";
import { prisma } from "@/lib/prisma";
import { organisationsToOfferFor } from "@/lib/resourceOffers";
import { offerChain } from "@/lib/resourceOfferRules";
import { skillName } from "@/lib/skillNames";
import FirstTasksPanel from "../FirstTasksPanel";
import { H2, H3, QUIET, TEXT } from "../pageStyle";
import JoinBox from "./JoinBox";
import ResourcesColumn, { type ResourceNeedView, type ResourceOfferView } from "./stod/ResourcesColumn";

// "Det här kan du göra": a task, something you can, a thing you don't need,
// or joining the team. `children`: a project that looks for someone to take
// it on, or a dream one can apply with.
export default async function HelpSection({ project, locale, userId, isLead, isRealMember, children }: {
  project: { id: string; slug: string; title: string; contentLocale: string | null; founderVeto: FounderVetoMode; publishedAt: Date | null; removedAt: Date | null };
  locale: string;
  userId: string | null;
  isLead: boolean;
  isRealMember: boolean;
  children?: React.ReactNode;
}) {
  const { id: projectId, slug } = project;
  const [t, tPublic, tNeeds, tasks, sought, resources, myOrgs, request] = await Promise.all([
    getTranslations("ProjectPage"),
    getTranslations("ProjectPublic"),
    getTranslations("ProjectNeeds"),
    getOpenFirstTasks(slug, userId),
    prisma.projectSkill.findMany({ where: { projectId }, orderBy: { addedAt: "asc" }, select: { form: true, duration: true, note: true, skill: { select: { id: true, name: true } } } }),
    prisma.projectResourceNeed.findMany({
      where: { projectId },
      orderBy: [{ order: "asc" }, { createdAt: "asc" }],
      select: {
        id: true, title: true, detail: true, when: true, fulfilledAt: true,
        offers: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true, message: true, createdAt: true, userId: true, quantity: true,
            user: { select: { name: true, showProfile: true } },
            organisation: { select: { name: true, slug: true } },
            deliveries: { orderBy: { createdAt: "asc" }, select: { id: true, kind: true, quantity: true, note: true, createdAt: true, orgConfirmedAt: true } },
          },
        },
      },
    }),
    userId ? organisationsToOfferFor(userId) : [],
    userId ? prisma.projectJoinRequest.findFirst({ where: { projectId, userId }, select: { status: true } }) : null,
  ]);
  const day = (d: Date) => d.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "short" });
  const offerView = (o: (typeof resources)[number]["offers"][number]): ResourceOfferView => ({
    id: o.id,
    userId: o.userId,
    name: o.user.name ?? tPublic("someone"),
    showProfile: o.user.showProfile,
    message: o.message,
    when: day(o.createdAt),
    organisation: o.organisation,
    quantity: o.quantity,
    chain: offerChain(o.quantity, o.deliveries),
    steps: o.deliveries.map((d) => ({ id: d.id, kind: d.kind, quantity: d.quantity, note: d.note, when: day(d.createdAt), confirmed: !!d.orgConfirmedAt })),
  });
  // Offers are the leads' to read; a visitor only learns they already offered.
  const needs: ResourceNeedView[] = resources.filter((n) => !n.fulfilledAt).map((n) => ({
    id: n.id, title: n.title, detail: n.detail, when: n.when,
    myOffer: !!userId && n.offers.some((o) => o.userId === userId),
    offers: isLead ? n.offers.map(offerView) : null,
  }));
  // A need is often closed before the things arrive, so the leads keep
  // recording what came in and went on under the closed ones too (L6, #882).
  const fulfilled = isLead ? resources.filter((n) => n.fulfilledAt).map((n) => ({ id: n.id, title: n.title, offers: n.offers.map(offerView) })) : [];
  const skills = sought.map((n) => ({
    id: n.skill.id,
    name: skillName(n.skill.name, locale),
    meta: [n.form && tNeeds(`form_${n.form}`), n.duration && tNeeds(`duration_${n.duration}`)].filter(Boolean).join(" · "),
    note: n.note,
  }));
  return (
    <section id="hjalp" className="scroll-mt-24 rounded-[24px] px-5 py-9 sm:px-10" style={{ background: "color-mix(in oklab, var(--c) 14%, white)" }}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className={H2}>{t("helpHeading")}</h2>
        {isLead && <Link href={`/projects/${slug}/members`} className={QUIET}>{t("changeHelp")}</Link>}
      </div>
      {tasks.length + skills.length + needs.length === 0 && !children && !isRealMember && <p className={`${TEXT} mt-2 max-w-[680px]`}>{t("nothingAsked")}</p>}
      <FirstTasksPanel tasks={tasks} slug={slug} projectTitle={project.title} userId={userId} isMember={isRealMember} textLang={project.contentLocale || "sv"} />
      {children}
      <JoinBox projectId={projectId} slug={slug} loggedIn={!!userId} canJoin={!isRealMember && !!project.publishedAt && !project.removedAt} pending={request?.status === "pending"} founderVeto={project.founderVeto} skills={skills} />
      {(needs.length > 0 || isLead) && (
        <div className="mt-8">
          <h3 className={H3}>{t("thingsHeading")}</h3>
          <ResourcesColumn slug={slug} needs={needs} fulfilled={fulfilled} isLead={isLead} myOrgs={myOrgs} loggedIn={!!userId} loginHref={`/login?callbackUrl=${encodeURIComponent(`/projects/${slug}#hjalp`)}`} />
        </div>
      )}
      <div className="mt-6 empty:hidden"><InterestSection projectId={projectId} slug={slug} locale={locale} /></div>
    </section>
  );
}
