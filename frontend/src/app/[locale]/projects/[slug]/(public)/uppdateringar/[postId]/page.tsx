export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { Link } from "@/i18n/navigation";
import { buildMetadata } from "@/lib/metadata";
import { prisma } from "@/lib/prisma";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { LINK } from "../../../pageStyle";
import NewsPosts from "../../NewsPosts";
import PagePanel from "../../PagePanel";

// One piece of news with an address of its own, to send and to come back to.
type Props = { params: Promise<{ slug: string; locale: string; postId: string }> };

const find = (slug: string, id: string) => prisma.blogPost.findFirst({ where: { id, projectSlug: slug }, select: { title: true, body: true, project: { select: { title: true } } } });

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, locale, postId } = await params;
  await notFoundUnlessVisible(slug);
  const post = await find(slug, postId);
  if (!post) return {};
  return buildMetadata({ locale, path: `/projects/${slug}/uppdateringar/${postId}`, title: [post.title, post.project.title].filter(Boolean).join(" – "), description: post.body.replace(/\s+/g, " ").slice(0, 160) });
}

export default async function NewsPostPage({ params }: Props) {
  const { slug, locale, postId } = await params;
  await notFoundUnlessVisible(slug);
  const [post, session, t] = await Promise.all([find(slug, postId), auth(), getTranslations({ locale, namespace: "ProjectPage" })]);
  if (!post) notFound();
  return (
    <PagePanel narrow>
      <NewsPosts slug={slug} locale={locale} userId={session?.user?.id ?? null} postId={postId} />
      <p className="m-0 mt-6"><Link href={`/projects/${slug}/uppdateringar`} className={LINK}>{t("allNews")}</Link></p>
    </PagePanel>
  );
}
