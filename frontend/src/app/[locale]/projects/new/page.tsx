import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma"
import { htmlToPreviewText } from "@/lib/renderBody";
import { getTranslations } from "next-intl/server";
import { buildMetadata } from "@/lib/metadata";
import NewProjectGuide from "./NewProjectGuide";
import DreamGuide from "./DreamGuide";
import { isStashId, readStashedGuideInput } from "@/lib/dreamGuideStash";
import { Link } from "@/i18n/navigation";
import { isAiProjectStartAvailable } from "@/lib/aiProjectStart";
import { listOwnDrafts } from "@/lib/projectVisibility";
import { openChallengeBySlug } from "@/lib/challenges";
import { openCallBySlug } from "@/lib/fundingCalls/public";
import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { listProjectModels, usableModelBySlug } from "@/lib/projectModels";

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
  const { from: ideaId, fromThread, title: titleParam, manual, ai, guide, challenge: challengeParam, utlysning: callParam, forebild: modelParam } = await searchParams;
  const userId = session?.user?.id;

  // Din dröm (#214, #234): a plain "Nytt projekt", the start page's dream
  // box and "Jag vill driva den här" on an idea (?from=, #233) start here.
  // No login until "Skapa mitt projekt". Promoting a thread, and
  // Snabbstart (?manual=1), still use the form below.
  if (!fromThread && !manual) {
    const [aiAvailable, inProgress, tg, stashed, idea, ownDrafts, me] = await Promise.all([
      userId ? isAiProjectStartAvailable(userId) : Promise.resolve(false),
      userId
        ? resumableDream(userId)
        : Promise.resolve(null),
      getTranslations({ locale, namespace: "DreamGuide" }),
      // Back from logging in (?guide=<id>): the answers kept on the server.
      isStashId(guide) ? readStashedGuideInput(guide) : Promise.resolve(null),
      // The open idea being driven: its texts fill the answers.
      ideaId
        ? prisma.idea.findFirst({
            where: { id: ideaId, status: "open", hiddenAt: null },
            select: {
              id: true, title: true, description: true, problem: true, solution: true, author: { select: { name: true } },
              fundingCall: { select: { title: true, status: true, fundingSource: { select: { name: true } } } },
            },
          })
        : Promise.resolve(null),
      // The draft limit (#226) shown on the summary.
      userId ? listOwnDrafts(userId) : Promise.resolve(null),
      // #269: an account without a name is asked for one on the summary.
      userId ? prisma.user.findUnique({ where: { id: userId }, select: { name: true } }) : Promise.resolve(null),
    ]);
    // "Dela en idé till utmaningen" (#228), also after the login round trip.
    const challenge = await openChallengeBySlug(challengeParam ?? stashed?.challengeSlug);
    // "Dela en idé till utlysningen" (#344), the same way.
    const forCall = await openCallBySlug(callParam ?? stashed?.callSlug);
    // Förebild (#481): "Starta ett eget med det här som förebild", and the
    // list to pick from on the summary. Not for an idea, challenge or call.
    const [model, models] = idea || challenge || forCall
      ? [null, []]
      : await Promise.all([usableModelBySlug(modelParam ?? stashed?.modelSlug), listProjectModels()]);
    return (
      <div>
        {inProgress && (
          <p className="mx-auto mt-4 max-w-2xl rounded-xl bg-seagrass/5 px-4 py-2 text-sm text-dark-slate/75">
            {tg.rich("resume", {
              link: (chunks) => (
                <Link href={`/projects/new/samtal/${inProgress.roomId}`} className="font-medium text-seagrass hover:underline">
                  {chunks}
                </Link>
              ),
            })}
          </p>
        )}
        <DreamGuide
          isLoggedIn={!!userId}
          askName={!!userId && !me?.name?.trim()}
          aiAvailable={aiAvailable}
          withoutAi={ai === "off"}
          stashed={stashed}
          stashId={stashed ? guide : undefined}
          fromIdea={
            idea
              ? {
                  id: idea.id,
                  title: idea.title,
                  author: idea.author.name ?? "",
                  dream: idea.description || idea.title,
                  problem: idea.problem ?? "",
                  idea: idea.solution ?? "",
                  // An idea for a funding call (#345): the project becomes its private application project.
                  call: idea.fundingCall?.status === "PUBLISHED" ? { title: idea.fundingCall.title, funder: idea.fundingCall.fundingSource.name } : null,
                }
              : null
          }
          ownDrafts={ownDrafts}
          challenge={challenge ? { slug: challenge.slug, title: challenge.title, organisation: challenge.organisation.name } : null}
          forCall={forCall ? { slug: forCall.slug!, title: forCall.title, funder: forCall.fundingSource.name } : null}
          model={model ? { slug: model.slug, title: model.title } : null}
          models={models.map((m) => ({ slug: m.slug, title: m.title }))}
        />
      </div>
    );
  }

  if (!userId) {
    const back = `/${locale}/projects/new?${new URLSearchParams(
      Object.entries({ from: ideaId, fromThread, title: titleParam, manual }).filter((e): e is [string, string] => !!e[1]),
    )}`;
    redirect(`/${locale}/login?callbackUrl=${encodeURIComponent(back)}`);
  }

  // Snabbstart via "utan AI" (?ai=off): the project starts with AI off.
  const withoutAi = ai === "off";

  let initial: { title?: string; description?: string; sdgGoals?: number[]; category?: string; tags?: string[]; imageUrl?: string } = {};

  if (ideaId) {
    const idea = await prisma.idea.findUnique({
      where: { id: ideaId },
      select: { title: true, description: true, problem: true, solution: true, sdgGoals: true, category: true, tags: true, imageUrl: true },
    });
    if (idea) {
      const descParts = [idea.description, idea.problem, idea.solution].filter(Boolean);
      initial = {
        title: titleParam ?? idea.title,
        description: descParts.join("\n\n") || undefined,
        sdgGoals: idea.sdgGoals,
        category: idea.category ?? undefined,
        tags: idea.tags,
        imageUrl: idea.imageUrl ?? undefined,
      };
    }
  } else if (fromThread) {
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

  const fromIdea = !!ideaId;
  const fromThreadValid = !ideaId && !!fromThread;

  return (
    <div>
      <NewProjectGuide
        initial={initial}
        ideaId={ideaId}
        fromThread={fromThreadValid ? fromThread : undefined}
        withoutAi={withoutAi}
        contextNote={
          fromIdea
            ? t("fromIdeaNote")
            : fromThreadValid
              ? t("fromThreadNote")
              : undefined
        }
      />
    </div>
  );
}

// "Du har ett påbörjat Drömsamtal" (#268): only a conversation that is still
// open, has no project, and that the person hasn't moved on from by making a
// project some other way since.
async function resumableDream(userId: string) {
  const dream = await prisma.dreamConversation.findFirst({
    where: { userId, status: "in_progress", projectId: null },
    orderBy: { updatedAt: "desc" },
    select: { roomId: true, updatedAt: true },
  });
  if (!dream) return null;
  const madeSince = await prisma.project.count({ where: { ownerId: userId, createdAt: { gt: dream.updatedAt } } });
  return madeSince ? null : dream;
}
