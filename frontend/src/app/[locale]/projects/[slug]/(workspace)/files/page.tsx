export const dynamic = "force-dynamic";

import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma"
import { auth } from "@/auth";
import FileRoom from "@/components/dokument/FileRoom";
import { LEAD, TITLE } from "@/components/resan/styles";
import { isOnePlace } from "@/lib/featureFlags";
import ResourceLibrary from "@/components/ResourceLibrary";
import WorkspacePageHeader from "@/components/WorkspacePageHeader";
import { getTranslations } from "next-intl/server";


export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }): Promise<Metadata> {
  const { locale, slug } = await params;
  await notFoundUnlessVisible(slug);
  const project = await prisma.project.findUnique({ where: { slug }, select: { title: true } });
  if (!project) return {};
  const t = await getTranslations({ locale, namespace: "FilesPage" });
  return { title: t("pageTitle", { title: project.title }) };
}

export default async function ProjectFilesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await notFoundUnlessVisible(slug);
  const session = await auth();
  const t = await getTranslations("FilesPage");

  const project = await prisma.project.findUnique({
    where: { slug },
    select: {
      id: true,
      members: { where: { userId: session?.user?.id ?? "" } },
    },
  });
  if (!project) notFound();

  const isMember = !!session?.user?.id && project.members.some((m) => m.role !== "FOLLOWER");

  const files = isMember
    ? await prisma.file.findMany({
        where: { projectId: project.id },
        select: { id: true, key: true, name: true, size: true, mimeType: true, createdAt: true },
        orderBy: { createdAt: "desc" },
      })
    : [];

  if (await isOnePlace(session?.user?.id)) {
    if (isMember) return <FileRoom projectId={project.id} files={files.map((f) => ({ ...f, createdAt: f.createdAt.toISOString() }))} />;
    const tDocs = await getTranslations("OnePlace.docs");
    return <div className="pt-3 sm:px-2 sm:pt-5"><h1 className={TITLE}>{tDocs("files")}</h1><p className={LEAD}>{tDocs("filesTeam")}</p></div>;
  }

  return (
    <div className="max-w-2xl">
      <WorkspacePageHeader title={t("heading")} help={t("helpText")} />

      {isMember ? (
        <ResourceLibrary
          projectId={project.id}
          files={files.map((f) => ({ ...f, createdAt: f.createdAt.toISOString() }))}
          canUpload={isMember}
        />
      ) : (
        <p className="text-dark-slate/40 italic text-sm">{t("membersOnlyNotice")}</p>
      )}
    </div>
  );
}
