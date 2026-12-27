import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import type { Locale } from "next-intl";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { routing } from "@/i18n/routing";
import { canEditProjectContent, isRealMember } from "@/lib/authz";
import { notFoundUnlessVisible } from "@/lib/projectDraftGate";
import { resolveProjectContent } from "@/lib/contentTranslation";
import { getFounderWords } from "@/lib/founderWords";
import { loadStoryParts, storyQuestionFor } from "@/lib/projectStory";
import { projectColor } from "@/lib/projectColor";
import { isStoryColor, isStoryKind } from "@/lib/storyRules";
import { storyParts, storySays, withoutOpening } from "@/lib/storyParts";
import { toProxyUrl } from "@/lib/storageUrl";
import ProjectSky from "../ProjectSky";
import ProjectVoice, { FounderQuote } from "../ProjectVoice";
import StoryText from "../StoryText";
import Tell from "./Tell";

// Where the team tells the project's story (#968): one question at a time on
// the left, the project's own page growing on the right. Members only.

export async function generateMetadata({ params }: { params: Promise<{ slug: string; locale: string }> }): Promise<Metadata> {
  const { slug, locale } = await params;
  await notFoundUnlessVisible(slug);
  const [project, t] = await Promise.all([
    prisma.project.findUnique({ where: { slug }, select: { title: true } }),
    getTranslations({ locale, namespace: "ProjectStory" }),
  ]);
  return project ? { title: t("pageTitle", { project: project.title }), robots: { index: false } } : {};
}

export default async function TellPage({ params, searchParams }: { params: Promise<{ slug: string; locale: string }>; searchParams: Promise<{ fraga?: string }> }) {
  const [{ slug, locale }, { fraga }] = await Promise.all([params, searchParams]);
  await notFoundUnlessVisible(slug);
  const user = (await auth())?.user;
  const userId = user?.id;
  const project = await prisma.project.findUnique({
    where: { slug },
    select: {
      id: true, title: true, summary: true, description: true, imageUrl: true, coverImageUrl: true, sdgGoals: true, storyColor: true, removedAt: true,
      owner: { select: { name: true } },
      translations: locale !== routing.defaultLocale ? { where: { locale } } : false,
    },
  });
  if (!project) notFound();
  const [member, lead] = userId ? await Promise.all([isRealMember(project.id, userId), canEditProjectContent(project.id, userId)]) : [false, false];
  if (!userId || project.removedAt || (!member && !lead)) redirect(`/${locale}/projects/${slug}`);

  const [t, words, parts, asked] = await Promise.all([
    getTranslations("ProjectDetailPage"),
    getFounderWords(project.id, project.description),
    loadStoryParts(project.id, { pending: true }),
    storyQuestionFor(project.id, userId, lead),
  ]);
  const content = resolveProjectContent(project, project.translations, locale as Locale);
  // A dream told here is shown (and changed) as a part; one from Drömguiden or
  // the text is already in the story.
  const dream = parts.some((p) => p.kind === "DREAM" && p.approved && p.text === words.dream) ? null : words.dream;
  const why = words.why;
  const quote = project.imageUrl ? dream : null;
  // Without a picture the dream (or the summary) stands on the card, so the story doesn't open with it again.
  const onCover = project.imageUrl ? null : words.dream ?? content.summary;
  const story = storyParts(withoutOpening(content.description ?? "", onCover), quote);

  return (
    <div className="relative -mt-8 flex flex-1 flex-col">
      <ProjectSky picture={project.coverImageUrl ? toProxyUrl(project.coverImageUrl) : null} />
      <Tell
        slug={slug}
        userId={userId}
        name={user?.name?.trim() || null}
        lead={lead}
        first={isStoryKind(fraga) ? fraga : asked}
        asked={asked}
        title={content.title}
        summary={content.summary}
        dream={words.dream}
        image={project.imageUrl}
        color={isStoryColor(project.storyColor) ? project.storyColor : null}
        goalColor={projectColor(project.sdgGoals)}
        has={{ DREAM: !!dream, WHY: !!why }}
        parts={parts.map(({ createdAt, ...p }) => ({ ...p, date: createdAt.toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { month: "long", year: "numeric" }) }))}
        today={new Date().toLocaleDateString(locale === "sv" ? "sv-SE" : "en-GB", { month: "long", year: "numeric" })}
      >
        {story.before && <StoryText text={story.before} lang={content.lang} />}
        {quote && <FounderQuote quote={quote} by={null} />}
        {story.after && <StoryText text={story.after} lang={content.lang} />}
        {why && !storySays(content.description, why) && (
          <ProjectVoice why={why} founderName={project.owner.name} learnings={[]} labels={{ why: t("whyHeading"), whyBy: t("whyBy", { name: project.owner.name?.split(" ")[0] ?? "" }), learned: "", learnedSource: "" }} />
        )}
      </Tell>
    </div>
  );
}
