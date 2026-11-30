export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { getProjectRole, isLeadRole, isSiteAdmin } from "@/lib/authz";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";

// Uppdateringar: the project's own news (BlogPost), newest first, under the
// card. Leads write them on /updates/new, as before.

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
  const [session, t] = await Promise.all([auth(), getTranslations({ locale, namespace: "ProjectPublic" })]);
  const project = await prisma.project.findUnique({
    where: { slug },
    select: {
      id: true,
      blogPosts: { orderBy: { createdAt: "desc" }, select: { id: true, title: true, body: true, createdAt: true, author: { select: { name: true, image: true } } } },
    },
  });
  if (!project) notFound();
  const userId = session?.user?.id ?? null;
  const [role, admin] = await Promise.all([userId ? getProjectRole(project.id, userId) : null, userId ? isSiteAdmin(userId) : false]);
  const canPost = isLeadRole(role) || admin;
  const date = (d: Date) => d.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { day: "numeric", month: "long", year: "numeric" });

  return (
    <div className="mx-auto w-full max-w-[720px] px-4 pb-16 pt-6 sm:px-8">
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
              <p className="text-xs font-semibold uppercase tracking-[0.06em] text-coral">{date(post.createdAt)}</p>
              <h2 className="mt-1 text-xl font-bold leading-snug text-dark-slate">{post.title}</h2>
              <p className="mt-3 whitespace-pre-wrap text-[15px] leading-relaxed text-dark-slate/80">{post.body}</p>
              <div className="mt-4 flex items-center gap-2 text-sm text-dark-slate/55">
                <span className="relative flex h-6 w-6 items-center justify-center overflow-hidden rounded-full bg-dry-sage text-[10px] font-bold text-dark-slate">
                  {post.author.image ? <Image src={post.author.image} alt="" fill className="object-cover" unoptimized /> : (post.author.name ?? "?").charAt(0)}
                </span>
                {post.author.name ?? t("someone")}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
