import Image from "next/image";
import { getTranslations } from "next-intl/server";
import ProjectUpdateStatusBadge from "@/components/ProjectUpdateStatusBadge";
import ThankButton from "@/components/ThankButton";
import { Link } from "@/i18n/navigation";
import { prisma } from "@/lib/prisma";
import { DISPLAY, TEXT } from "../pageStyle";

// The project's news in full: all of it, or one (`postId`), whose title is
// then the page's own heading. Anyone can say ♥ Tacka to whoever wrote it.
export default async function NewsPosts({ slug, locale, userId, postId }: { slug: string; locale: string; userId: string | null; postId?: string }) {
  const [t, tUpdates, posts] = await Promise.all([
    getTranslations("ProjectPublic"),
    getTranslations("ProjectUpdates"),
    prisma.blogPost.findMany({ where: { projectSlug: slug, id: postId }, orderBy: { createdAt: "desc" }, select: { id: true, title: true, body: true, status: true, createdAt: true, authorId: true, author: { select: { name: true, image: true } } } }),
  ]);
  const ids = posts.map((p) => p.id);
  const [thanks, mine] = await Promise.all([
    ids.length ? prisma.kudos.groupBy({ by: ["targetId"], where: { targetType: "blogPost", targetId: { in: ids } }, _count: { _all: true } }) : [],
    userId && ids.length ? prisma.kudos.findMany({ where: { targetType: "blogPost", targetId: { in: ids }, fromUserId: userId }, select: { targetId: true } }) : [],
  ]);
  return (
    <div className={postId ? "" : "mt-2 divide-y divide-dark-slate/15"}>
      {posts.map((post) => (
        <article key={post.id} id={`post-${post.id}`} className={postId ? "" : "scroll-mt-24 py-8"}>
          <p className="m-0 flex flex-wrap items-center gap-2 text-[15px] text-dark-slate/80">
            {post.createdAt.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "long", year: "numeric" })}
            {post.status && <ProjectUpdateStatusBadge status={post.status} label={tUpdates(`status_${post.status}`)} />}
          </p>
          {postId ? (
            <h1 className={`${DISPLAY} m-0 mt-1 text-[34px] font-extrabold leading-tight text-dark-slate [overflow-wrap:anywhere]`}>{post.title || tUpdates("latestHeading")}</h1>
          ) : post.title && (
            <h2 className={`${DISPLAY} m-0 mt-1 text-[24px] font-bold leading-tight text-dark-slate [overflow-wrap:anywhere]`}><Link href={`/projects/${slug}/uppdateringar/${post.id}`} className="hover:underline">{post.title}</Link></h2>
          )}
          <p className={`${TEXT} mt-3 whitespace-pre-wrap [overflow-wrap:anywhere]`}>{post.body}</p>
          <div className="mt-5 flex items-center gap-2.5 text-[16px] text-dark-slate">
            <span aria-hidden className="relative flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-dry-sage text-[15px] font-bold">
              {post.author.image ? <Image src={post.author.image} alt="" fill className="object-cover" unoptimized /> : (post.author.name ?? "?").charAt(0)}
            </span>
            {post.author.name ?? t("someone")}
            <span className="ml-auto">
              <ThankButton targetType="blogPost" targetId={post.id} initialCount={thanks.find((k) => k.targetId === post.id)?._count._all ?? 0} initialThanked={mine.some((k) => k.targetId === post.id)} isLoggedIn={!!userId} isOwn={post.authorId === userId} />
            </span>
          </div>
        </article>
      ))}
    </div>
  );
}
