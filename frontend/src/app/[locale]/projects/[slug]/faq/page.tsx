export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { getProjectRole, isLeadRole, isSiteAdmin } from "@/lib/authz";
import { isCommercialLegalType } from "@/lib/legalType";
import { timeAgo } from "@/lib/timeAgo";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import ProjectTopNav from "../ProjectTopNav";
import ProjectMenuRow from "../ProjectMenuRow";
import FaqView from "./FaqView";

// FAQ (#386): the team's answers to common questions (ProjectFaq).

export async function generateMetadata({ params }: { params: Promise<{ slug: string; locale: string }> }): Promise<Metadata> {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const [project, t] = await Promise.all([
    prisma.project.findUnique({ where: { slug }, select: { title: true } }),
    getTranslations({ locale, namespace: "ProjectConversation" }),
  ]);
  if (!project) return {};
  return { title: t("faqTitle", { projectTitle: project.title }) };
}

export default async function FaqPage({ params }: { params: Promise<{ slug: string; locale: string }> }) {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const [session, t] = await Promise.all([auth(), getTranslations({ locale, namespace: "ProjectConversation" })]);
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true, title: true, phase: true, legalType: true } });
  if (!project) notFound();
  const userId = session?.user?.id ?? null;
  const [role, admin, ticked] = await Promise.all([
    userId ? getProjectRole(project.id, userId) : null,
    userId ? isSiteAdmin(userId) : false,
    prisma.initiativeChecklistItem.findMany({ where: { projectId: project.id, completedAt: { not: null } }, select: { itemKey: true } }),
  ]);
  const canEdit = isLeadRole(role) || admin;
  const [answered, waiting] = await Promise.all([
    prisma.projectFaq.findMany({ where: { projectId: project.id, answer: { not: null } }, orderBy: [{ order: "asc" }, { createdAt: "asc" }], select: { id: true, question: true, answer: true } }),
    canEdit
      ? prisma.projectFaq.findMany({ where: { projectId: project.id, answer: null }, orderBy: { createdAt: "asc" }, select: { id: true, question: true, createdAt: true, askedBy: { select: { name: true } } } })
      : Promise.resolve([]),
  ]);

  return (
    <>
      <ProjectTopNav
        slug={slug}
        title={project.title}
        isOwner={canEdit}
        isCommercial={isCommercialLegalType(project.legalType)}
        phase={project.phase}
        completedChecklistKeys={ticked.map((c) => c.itemKey)}
        centerTitle
      />
      <div className="-mt-8" style={{ marginLeft: "calc(50% - 50vw)", width: "100vw" }}>
        <ProjectMenuRow slug={slug} projectId={project.id} active="faq" />
        <div className="mx-auto w-full max-w-[720px] px-4 pb-16 pt-6 sm:px-8">
          <h1 className={`${newHomeDisplayFont.className} m-0 mb-5 text-3xl font-bold text-dark-slate`}>{t("faqHeading")}</h1>
          <FaqView
            slug={slug}
            items={answered.map((f) => ({ id: f.id, question: f.question, answer: f.answer ?? "" }))}
            waiting={waiting.map((w) => ({ id: w.id, question: w.question, askedBy: w.askedBy?.name ?? null, when: timeAgo(w.createdAt) }))}
            canEdit={canEdit}
            loggedIn={!!userId}
            loginHref={`/login?callbackUrl=${encodeURIComponent(`/projects/${slug}/faq`)}`}
          />
        </div>
      </div>
    </>
  );
}
