export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { getProjectRole, isSiteAdmin } from "@/lib/authz";
import { canWriteUpdateRole } from "@/lib/projectUpdates";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import PagePanel from "../PagePanel";
import ProjectUpdateStatusBadge from "@/components/ProjectUpdateStatusBadge";
import LinkedText from "@/components/LinkedText";
import ThankButton from "@/components/ThankButton";

// Uppdateringar: the project's own news (BlogPost), newest first, under the
// card. Leads write them on /updates/new. A post with a status is a project
// update (#469): the status shows as a badge, the title may be empty, and
// anyone can say ♥ Tacka to whoever wrote it.

export async function generateMetadata({ params }: { params: Promise<{ slug: string; locale: string }> }): Promise<Metadata> {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const [project, t] = await Promise.all([prisma.project.findUnique({ where: { slug }, select: { title: true } }), getTranslations({ locale, namespace: "ProjectPublic" })]);
  if (!project) return {};
  return { title: t("updatesTitle", { projectTitle: project.title }) };
}

export default async function UpdatesPage({ params }: { params: Promise<{ slug: string; locale: string }> }) {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const [session, t, tU] = await Promise.all([auth(), getTranslations({ locale, namespace: "ProjectPublic" }), getTranslations({ locale, namespace: "ProjectUpdates" })]);
  const project = await prisma.project.findUnique({
    where: { slug },
    select: {
      id: true,
      blogPosts: { orderBy: { createdAt: "desc" }, select: { id: true, title: true, body: true, status: true, createdAt: true, authorId: true, author: { select: { name: true, image: true } } } },
    },
  });
  if (!project) notFound();
  const userId = session?.user?.id ?? null;
  const [role, admin] = await Promise.all([userId ? getProjectRole(project.id, userId) : null, userId ? isSiteAdmin(userId) : false]);
  const canPost = canWriteUpdateRole(role) || admin;
  const postIds = project.blogPosts.map((p) => p.id);
  const [thanks, mine] = await Promise.all([
    postIds.length ? prisma.kudos.groupBy({ by: ["targetId"], where: { targetType: "blogPost", targetId: { in: postIds } }, _count: { _all: true } }) : [],
    userId && postIds.length ? prisma.kudos.findMany({ where: { targetType: "blogPost", targetId: { in: postIds }, fromUserId: userId }, select: { targetId: true } }) : [],
  ]);
  const thankCount = new Map(thanks.map((k) => [k.targetId, k._count._all]));
  const thankedByMe = new Set(mine.map((k) => k.targetId));
  const date = (d: Date) => d.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "long", year: "numeric" });

  return (
    <PagePanel narrow>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className={`${newHomeDisplayFont.className} text-3xl font-bold text-dark-slate`}>{t("updatesHeading")}</h1>
        {canPost && (
          <Link href={`/projects/${slug}/updates/new`} className="rounded-xl bg-coral px-4 py-2 text-sm font-bold text-white hover:bg-coral/90">{t("writeUpdate")}</Link>
        )}
      </div>

      {project.blogPosts.length === 0 ? (
        <p className="mt-6 text-sm text-dark-slate/55">{t("updatesEmpty")}</p>
      ) : (
        <ol className="mt-6 list-none space-y-6 p-0">
          {project.blogPosts.map((post) => (
            <li key={post.id} id={`post-${post.id}`} className="scroll-mt-28 rounded-2xl border border-[#E4E4DF] bg-white p-6">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs font-semibold uppercase tracking-[0.06em] text-coral">{date(post.createdAt)}</p>
                {post.status && <ProjectUpdateStatusBadge status={post.status} label={tU(`status_${post.status}`)} />}
              </div>
              {post.title && <h2 className="mt-1 text-xl font-bold leading-snug text-dark-slate">{post.title}</h2>}
              <p className="mt-3 whitespace-pre-wrap text-[15px] leading-relaxed text-dark-slate/80"><LinkedText text={post.body} /></p>
              <div className="mt-4 flex items-center gap-2 text-sm text-dark-slate/55">
                <span className="relative flex h-6 w-6 items-center justify-center overflow-hidden rounded-full bg-dry-sage text-[10px] font-bold text-dark-slate">
                  {post.author.image ? <Image src={post.author.image} alt="" fill className="object-cover" unoptimized /> : (post.author.name ?? "?").charAt(0)}
                </span>
                {post.author.name ?? t("someone")}
                <span className="ml-auto">
                  <ThankButton
                    targetType="blogPost"
                    targetId={post.id}
                    initialCount={thankCount.get(post.id) ?? 0}
                    initialThanked={thankedByMe.has(post.id)}
                    isLoggedIn={!!userId}
                    isOwn={post.authorId === userId}
                  />
                </span>
              </div>
            </li>
          ))}
        </ol>
      )}
    </PagePanel>
  );
}
