import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma"
import { htmlToPreviewText } from "@/lib/renderBody";
import { getTranslations } from "next-intl/server";
import { buildMetadata } from "@/lib/metadata";
import DreamStart from "./DreamStart";
import NewProjectGuide from "./NewProjectGuide";
import { listOwnDrafts } from "@/lib/projectVisibility";
import type { Metadata } from "next";
import type { Locale } from "next-intl";

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "NewProjectPage" });
  return buildMetadata({ locale, path: "/projects/new", title: t("pageTitle") });
}

export default async function NewProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: Locale }>;
  searchParams: Promise<{ from?: string; fromThread?: string; title?: string; manual?: string; ai?: string; guide?: string; challenge?: string; utlysning?: string; forebild?: string }>;
}) {
  const { locale } = await params;
  const [session, t] = await Promise.all([
    auth(),
    getTranslations({ locale, namespace: "NewProjectPage" }),
  ]);
  const { from: oldIdeaId, fromThread, title: titleParam, manual, ai, guide, challenge: challengeParam, utlysning: callParam, forebild: modelParam } = await searchParams;
  const userId = session?.user?.id;

  // "Jag vill driva den här" on an old idea (?from=, #233): the idea is a
  // project since #620, so the link goes to it.
  if (oldIdeaId) {
    const moved = await prisma.legacyIdeaRedirect.findUnique({ where: { ideaId: oldIdeaId }, select: { project: { select: { slug: true } } } });
    if (moved) redirect(`/${locale}/projects/${moved.project.slug}`);
  }

  // Din dröm (#214, #234): a plain "Nytt projekt" and the start page's dream
  // box start here. No login until "Skapa mitt projekt". Promoting a thread,
  // and Snabbstart (?manual=1), still use the form below.
  if (!fromThread && !manual) {
    return <DreamStart locale={locale} query={{ guide, challenge: challengeParam, utlysning: callParam, forebild: modelParam, ai }} />;
  }

  if (!userId) {
    const back = `/${locale}/projects/new?${new URLSearchParams(
      Object.entries({ fromThread, title: titleParam, manual }).filter((e): e is [string, string] => !!e[1]),
    )}`;
    redirect(`/${locale}/login?callbackUrl=${encodeURIComponent(back)}`);
  }

  // Snabbstart via "utan AI" (?ai=off): the project starts with AI off.
  const withoutAi = ai === "off";

  let initial: { title?: string; description?: string; sdgGoals?: number[]; category?: string; tags?: string[]; imageUrl?: string } = {};

  if (fromThread) {
    const [room, firstMessage] = await Promise.all([
      prisma.room.findFirst({ where: { id: fromThread, type: "IDEA_THREAD" }, select: { name: true } }),
      prisma.message.findFirst({ where: { roomId: fromThread }, orderBy: { createdAt: "asc" }, select: { body: true } }),
    ]);
    if (room) {
      initial = {
        title: titleParam ?? room.name ?? undefined,
        description: firstMessage
          ? `${htmlToPreviewText(firstMessage.body)}\n\n${t("fromThreadDescriptionSuffix")}`
          : undefined,
      };
    }
  } else if (titleParam) {
    initial = { title: titleParam };
  }

  const fromThreadValid = !!fromThread;
  const ownDrafts = await listOwnDrafts(userId);

  return (
    <div>
      <NewProjectGuide
        initial={initial}
        fromThread={fromThreadValid ? fromThread : undefined}
        withoutAi={withoutAi}
        ownDrafts={ownDrafts}
        contextNote={fromThreadValid ? t("fromThreadNote") : undefined}
      />
    </div>
  );
}
