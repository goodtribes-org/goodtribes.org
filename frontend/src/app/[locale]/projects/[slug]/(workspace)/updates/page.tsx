export const dynamic = "force-dynamic";

import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma"
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { getTranslations } from "next-intl/server";
import ScrollToHash from "@/components/ScrollToHash";
import { isSiteAdmin } from "@/lib/authz";
import { canWriteUpdateRole } from "@/lib/projectUpdates";
import WorkspacePageHeader from "@/components/WorkspacePageHeader";
import ProjectUpdateStatusBadge from "@/components/ProjectUpdateStatusBadge";
import LinkedText from "@/components/LinkedText";
import ThankButton from "@/components/ThankButton";


function timeAgo(date: Date, t: Awaited<ReturnType<typeof getTranslations>>): string {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return t("timeJustNow");
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return t("timeMinutesAgo", { minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t("timeHoursAgo", { hours });
  const days = Math.floor(hours / 24);
  if (days < 30) return t("timeDaysAgo", { days });
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export default async function UpdatesPage({
  params,
}: {
  params: Promise<{ slug: string; locale: string }>;
}) {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const [session, t, tU] = await Promise.all([auth(), getTranslations({ locale, namespace: "UpdatesPage" }), getTranslations({ locale, namespace: "ProjectUpdates" })]);

  const project = await prisma.project.findUnique({
    where: { slug },
    include: {
      members: true,
      blogPosts: {
        orderBy: { createdAt: "desc" },
        include: { author: { select: { name: true, image: true } } },
      },
    },
  });
  if (!project) notFound();

  const userRole = project.members.find((m) => m.userId === session?.user?.id)?.role;
  const userId = session?.user?.id ?? null;
  const canPost = canWriteUpdateRole(userRole) || (!!userId && (await isSiteAdmin(userId)));
  // ♥ Tacka on each post (#469), counted like every other kudos.
  const postIds = project.blogPosts.map((p) => p.id);
  const [thanks, mine] = await Promise.all([
    postIds.length ? prisma.kudos.groupBy({ by: ["targetId"], where: { targetType: "blogPost", targetId: { in: postIds } }, _count: { _all: true } }) : [],
    userId && postIds.length ? prisma.kudos.findMany({ where: { targetType: "blogPost", targetId: { in: postIds }, fromUserId: userId }, select: { targetId: true } }) : [],
  ]);
  const thankCount = new Map(thanks.map((k) => [k.targetId, k._count._all]));
  const thankedByMe = new Set(mine.map((k) => k.targetId));

  return (
    <div className="max-w-2xl mx-auto">
      <ScrollToHash />
      <WorkspacePageHeader
        title={t("heading")}
        help={t("helpText")}
        action={
          canPost && (
            <Link
              href={`/projects/${slug}/updates/new`}
              className="bg-coral text-white text-sm font-medium px-4 py-2 rounded-lg hover:bg-watermelon transition-colors"
            >
              {t("postUpdateButton")}
            </Link>
          )
        }
      />

      {project.blogPosts.length === 0 ? (
        <div className="border border-dashed border-muted-teal/40 rounded-lg p-10 text-center">
          <p className="text-dark-slate/50">{t("emptyState")}</p>
          {canPost && (
            <Link href={`/projects/${slug}/updates/new`} className="text-seagrass hover:underline text-sm mt-2 inline-block">
              {t("postFirstUpdate")}
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-8">
          {project.blogPosts.map((post) => (
            <article key={post.id} id={`post-${post.id}`} className="border border-muted-teal/30 rounded-lg p-6">
              <div className="flex items-center gap-2 mb-3 text-sm text-dark-slate/50">
                {post.author.image && (
                  <img src={post.author.image} alt="" className="w-6 h-6 rounded-full" />
                )}
                <span>{post.author.name ?? t("unknownAuthor")}</span>
                <span>·</span>
                <span>{timeAgo(post.createdAt, t)}</span>
                {post.status && <span className="ml-1"><ProjectUpdateStatusBadge status={post.status} label={tU(`status_${post.status}`)} /></span>}
              </div>
              {post.title && <h2 className="text-lg font-semibold mb-3">{post.title}</h2>}
              <p className="text-dark-slate/70 text-sm whitespace-pre-wrap leading-relaxed">
                <LinkedText text={post.body} />
              </p>
              <div className="mt-4 flex justify-end">
                <ThankButton
                  targetType="blogPost"
                  targetId={post.id}
                  initialCount={thankCount.get(post.id) ?? 0}
                  initialThanked={thankedByMe.has(post.id)}
                  isLoggedIn={!!userId}
                  isOwn={post.authorId === userId}
                />
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
