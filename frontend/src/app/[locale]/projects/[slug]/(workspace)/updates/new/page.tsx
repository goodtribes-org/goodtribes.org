import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import NewBlogPostForm from "./NewBlogPostForm";
import { isSiteAdmin } from "@/lib/authz";
import { isAiEnabled, isAiTemporarilyUnavailable } from "@/lib/anthropic";
import { resolveAiMode } from "@/lib/aiMode";
import { canWriteUpdateRole, daysSince, updateDue } from "@/lib/projectUpdates";

// Write a project update (#469): a status, a few lines, optionally a draft
// from the coach. Leads and site admins only.
export default async function NewUpdatePage({
  params,
}: {
  params: Promise<{ slug: string; locale: string }>;
}) {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const project = await prisma.project.findUnique({
    where: { slug },
    select: {
      id: true, title: true, publishedAt: true, updateSnoozedUntil: true,
      members: { where: { userId: session.user.id }, select: { role: true } },
      neededSkills: { select: { skill: { select: { name: true } } }, orderBy: { addedAt: "asc" } },
      blogPosts: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } },
    },
  });
  if (!project) redirect("/projects");

  if (!canWriteUpdateRole(project.members[0]?.role) && !(await isSiteAdmin(session.user.id))) redirect(`/projects/${slug}/updates`);

  const now = Date.now();
  const lastPostAt = project.blogPosts[0]?.createdAt ?? null;
  const [t, aiAvailable] = await Promise.all([
    getTranslations({ locale, namespace: "UpdatesNewPage" }),
    (async () => isAiEnabled() && !(await isAiTemporarilyUnavailable())
      && (await resolveAiMode({ projectId: project.id, feature: "project-update" })).mode !== "MANUAL")(),
  ]);
  const due = updateDue({ publishedAt: project.publishedAt, updateSnoozedUntil: project.updateSnoozedUntil, lastPostAt }, now);

  return (
    <div className="max-w-2xl mx-auto">
      <h1 className="text-2xl font-bold">{t("heading")}</h1>
      <p className="mt-1 mb-6 text-sm text-dark-slate/60">
        {lastPostAt ? t("lastUpdate", { days: daysSince(lastPostAt, now) }) : t("noUpdateYet")}
      </p>
      <NewBlogPostForm
        slug={slug}
        projectTitle={project.title}
        aiAvailable={aiAvailable}
        skills={project.neededSkills.map((s) => s.skill.name)}
        canSnooze={due}
      />
    </div>
  );
}
