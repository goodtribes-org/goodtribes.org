export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { Link } from "@/i18n/navigation";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { getProjectRole, isSiteAdmin } from "@/lib/authz";
import { canWriteUpdateRole } from "@/lib/projectUpdates";
import { DISPLAY, QUIET, TEXT } from "../../pageStyle";
import NewsPosts from "../NewsPosts";
import PagePanel from "../PagePanel";

// All the project's news (BlogPost), newest first. Leads write them on
// /updates/new, and each has its own page (./[postId]) to link to.

export async function generateMetadata({ params }: { params: Promise<{ slug: string; locale: string }> }): Promise<Metadata> {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const [project, t] = await Promise.all([prisma.project.findUnique({ where: { slug }, select: { title: true } }), getTranslations({ locale, namespace: "ProjectPage" })]);
  if (!project) return {};
  return { title: `${t("allNews")} – ${project.title}` };
}

export default async function NewsPage({ params }: { params: Promise<{ slug: string; locale: string }> }) {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const [session, t, tPublic, project] = await Promise.all([
    auth(),
    getTranslations({ locale, namespace: "ProjectPage" }),
    getTranslations({ locale, namespace: "ProjectPublic" }),
    prisma.project.findUnique({ where: { slug }, select: { id: true, _count: { select: { blogPosts: true } } } }),
  ]);
  if (!project) notFound();
  const userId = session?.user?.id ?? null;
  const [role, admin] = await Promise.all([userId ? getProjectRole(project.id, userId) : null, userId ? isSiteAdmin(userId) : false]);
  return (
    <PagePanel narrow>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className={`${DISPLAY} m-0 text-[34px] font-extrabold leading-tight text-dark-slate`}>{t("allNews")}</h1>
        {(canWriteUpdateRole(role) || admin) && <Link href={`/projects/${slug}/updates/new`} className={QUIET}>{t("writeNews")}</Link>}
      </div>
      {project._count.blogPosts === 0 ? <p className={`${TEXT} mt-5`}>{tPublic("updatesEmpty")}</p> : <NewsPosts slug={slug} locale={locale} userId={userId} />}
    </PagePanel>
  );
}
