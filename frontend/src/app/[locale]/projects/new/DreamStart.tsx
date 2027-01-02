import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { auth } from "@/auth";
import { Link } from "@/i18n/navigation";
import { isAiProjectStartAvailable } from "@/lib/aiProjectStart";
import { openChallengeBySlug } from "@/lib/challenges";
import { isStashId, readStashedGuideInput } from "@/lib/dreamGuideStash";
import { openCallBySlug } from "@/lib/fundingCalls/public";
import { prisma } from "@/lib/prisma";
import { listProjectModels, usableModelBySlug } from "@/lib/projectModels";
import { listOwnDrafts } from "@/lib/projectVisibility";
import ProjectSky from "../[slug]/ProjectSky";
import DreamGuide from "./DreamGuide";

type Query = { ai?: string; guide?: string; challenge?: string; utlysning?: string; forebild?: string };

// The conversation about a dream, with what it needs from the server: on its
// own page (/projects/new, where the link from logging in also leads), and on
// Förverkliga (embedded, #1117).
export default async function DreamStart({ locale, query, embedded = false }: { locale: Locale; query: Query; embedded?: boolean }) {
  const session = await auth();
  const userId = session?.user?.id;
  const [aiAvailable, inProgress, tg, stashed, ownDrafts, me] = await Promise.all([
    userId ? isAiProjectStartAvailable(userId) : Promise.resolve(false),
    userId
      ? resumableDream(userId)
      : Promise.resolve(null),
    getTranslations({ locale, namespace: "DreamGuide" }),
    // Back from logging in (?guide=<id>): the answers kept on the server.
    isStashId(query.guide) ? readStashedGuideInput(query.guide) : Promise.resolve(null),
    // The draft limit (#226) shown on the summary.
    userId ? listOwnDrafts(userId) : Promise.resolve(null),
    // #269: an account without a name is asked for one on the summary.
    userId ? prisma.user.findUnique({ where: { id: userId }, select: { name: true } }) : Promise.resolve(null),
  ]);
  // "Dela en idé till utmaningen" (#228), also after the login round trip.
  const challenge = await openChallengeBySlug(query.challenge ?? stashed?.challengeSlug);
  // "Dela en idé till utlysningen" (#344), the same way.
  const forCall = await openCallBySlug(query.utlysning ?? stashed?.callSlug);
  // Förebild (#481): "Starta ett eget med det här som förebild", and the
  // list to pick from on the summary. Not for a challenge or call.
  const [model, models] = challenge || forCall
    ? [null, []]
    : await Promise.all([usableModelBySlug(query.forebild ?? stashed?.modelSlug), listProjectModels()]);
  return (
    <div>
      {!embedded && <ProjectSky picture={null} />}
      {inProgress && (
        <p className="mx-auto mt-4 max-w-2xl rounded-xl bg-white px-4 py-2 text-sm text-dark-slate/75">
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
        // A new person in the same tab gets a fresh guide (Codex, afc00e78).
        key={userId ?? "guest"}
        embedded={embedded}
        userId={userId ?? null}
        isLoggedIn={!!userId}
        askName={!!userId && !me?.name?.trim()}
        aiAvailable={aiAvailable}
        withoutAi={query.ai === "off"}
        stashed={stashed}
        stashId={stashed ? query.guide : undefined}
        lostId={!stashed && isStashId(query.guide) ? query.guide : undefined}
        ownDrafts={ownDrafts}
        challenge={challenge ? { slug: challenge.slug, title: challenge.translations.find((r) => r.locale === locale)?.title || challenge.title, organisation: challenge.organisation.name } : null}
        forCall={forCall ? { slug: forCall.slug!, title: forCall.title, funder: forCall.fundingSource.name } : null}
        model={model ? { slug: model.slug, title: model.title } : null}
        models={models.map((m) => ({ slug: m.slug, title: m.title }))}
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
