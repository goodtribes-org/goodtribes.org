export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { getProjectRole, isLeadRole, isSiteAdmin } from "@/lib/authz";
import { timeAgo } from "@/lib/timeAgo";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import PagePanel from "../PagePanel";
import FaqView from "./FaqView";
import { isOnePlace } from "@/lib/featureFlags";
import FaqRoom from "@/components/samtal/FaqRoom";
import TalkAside from "@/components/samtal/TalkAside";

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
  const [role, admin] = await Promise.all([
    userId ? getProjectRole(project.id, userId) : null,
    userId ? isSiteAdmin(userId) : false,
  ]);
  const canEdit = isLeadRole(role) || admin;
  const [answered, waiting] = await Promise.all([
    prisma.projectFaq.findMany({ where: { projectId: project.id, answer: { not: null } }, orderBy: [{ order: "asc" }, { createdAt: "asc" }], select: { id: true, question: true, answer: true } }),
    canEdit
      ? prisma.projectFaq.findMany({ where: { projectId: project.id, answer: null }, orderBy: { createdAt: "asc" }, select: { id: true, question: true, createdAt: true, askedBy: { select: { name: true } } } })
      : Promise.resolve([]),
  ]);

  if (await isOnePlace(userId)) {
    const mine = userId && !canEdit ? await prisma.projectFaq.findMany({ where: { projectId: project.id, answer: null, askedById: userId }, orderBy: { createdAt: "asc" }, select: { id: true, question: true } }) : [];
    return (
      <>
        <FaqRoom
          slug={slug}
          items={answered.map((f) => ({ id: f.id, question: f.question, answer: f.answer ?? "" }))}
          waiting={waiting.map((w) => ({ id: w.id, question: w.question, askedBy: w.askedBy?.name ?? null, when: timeAgo(w.createdAt) }))}
          mine={mine}
          canEdit={canEdit}
          loggedIn={!!userId}
          loginHref={`/login?callbackUrl=${encodeURIComponent(`/projects/${slug}/faq`)}`}
        />
        <TalkAside slug={slug} userId={userId} />
      </>
    );
  }

  return (
    <>
        <PagePanel narrow>
          <h1 className={`${newHomeDisplayFont.className} m-0 mb-5 text-3xl font-bold text-dark-slate`}>{t("faqHeading")}</h1>
          <FaqView
            slug={slug}
            items={answered.map((f) => ({ id: f.id, question: f.question, answer: f.answer ?? "" }))}
            waiting={waiting.map((w) => ({ id: w.id, question: w.question, askedBy: w.askedBy?.name ?? null, when: timeAgo(w.createdAt) }))}
            canEdit={canEdit}
            loggedIn={!!userId}
            loginHref={`/login?callbackUrl=${encodeURIComponent(`/projects/${slug}/faq`)}`}
          />
        </PagePanel>
    </>
  );
}
