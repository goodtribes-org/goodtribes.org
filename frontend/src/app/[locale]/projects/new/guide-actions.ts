"use server";

import { auth } from "@/auth";
import { wrapUntrusted } from "@/lib/untrusted";
import { prisma } from "@/lib/prisma";
import { emitOrgWebhookEvent } from "@/lib/orgWebhooks";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getLocale, getTranslations } from "next-intl/server";
import { getAgentUser } from "@/lib/aiAgents";
import { isAiProjectStartAvailable } from "@/lib/aiProjectStart";
import { getAiClientFor } from "@/lib/aiMode";
import { createProjectRecord } from "@/lib/createProject";
import { MAX_DRAFTS, listOwnDrafts, type OwnDraft } from "@/lib/projectVisibility";
import { openChallengeBySlug } from "@/lib/challenges";
import { openCallBySlug } from "@/lib/fundingCalls/public";
import { applyProjectModel } from "@/lib/projectModels";
import { revalidatePath } from "next/cache";
import { escapeHtml } from "@/lib/renderBody";
import { markChecklistDone } from "@/app/[locale]/projects/[slug]/guide/actions";
import { createProjectFromDream } from "./samtal/actions";
import { checkRateLimit } from "@/lib/rateLimit";
import { announceOpenDream } from "@/lib/openDreamAnnounce";
import { dropStashedGuideInput, stashGuideInput } from "@/lib/dreamGuideStash";
import { indexDocuments } from "@/lib/meili";
import { guardSocialAction } from "@/lib/socialActionGuard";
import { runProactiveModeration } from "@/lib/proactiveModeration";
import { IDEAS_LIST_TAG, invalidateListCache } from "@/lib/listCache";
import { ideaFundingCallId, linkProjectToIdea } from "@/lib/promoteIdea";
import { findSimilarIdeas, type SimilarIdea } from "@/lib/similarIdeas";
import { countLonelyOpenDreams } from "@/lib/openDreams";
import { MAX_OPEN_DREAMS } from "@/lib/openDreamRules";
import {
  GUIDE_AREAS,
  MAX_ANSWER_LENGTH,
  WEEKLY_HOURS,
  fallbackTitle,
  isVagueAnswer,
  parseGuideInput,
  type GuideArea,
  type GuideInput,
} from "@/lib/dreamGuide";
import { TASK_MODEL } from "@/lib/aiModels";

const FOLLOW_UP_MODEL = TASK_MODEL;

async function localized(path: string): Promise<string> {
  return `/${await getLocale()}${path}`;
}

function paragraphs(text: string): string {
  return text
    .trim()
    .split(/\n{2,}/)
    .map((p) => `<p>${escapeHtml(p.trim()).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

const NO_FOLLOW_UP = "INGEN";

// A follow-up on a vague answer. With AI, the model words it from the
// answer (one small call, only for answers isVagueAnswer flags) or says none
// is needed; without AI, or logged out, null — the guide then shows its fixed
// follow-up. Logged-out visitors never trigger an AI call: there is no user
// to rate-limit.
export async function suggestGuideFollowUp(
  area: string,
  answer: string,
  dream?: string,
): Promise<{ question: string } | { none: true } | null> {
  if (!(GUIDE_AREAS as readonly string[]).includes(area)) return null;
  const text = answer.trim().slice(0, MAX_ANSWER_LENGTH);
  if (!isVagueAnswer(text)) return null;
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId || !(await isAiProjectStartAvailable(userId))) return null;

  const gate = await getAiClientFor({ task: "dream.guide-follow-up", initiator: "USER", kind: "assist", userId, projectId: null });
  if (!gate.ok) return null;
  const t = await getTranslations("DreamGuide");
  // The dream itself, so the follow-up can be about it (place, who) and not generic.
  const dreamText = area !== "dream" ? dream?.trim().slice(0, MAX_ANSWER_LENGTH) : "";
  const dreamContext = dreamText ? `Drömmen: ${dreamText}\n` : "";
  try {
    const response = await gate.client.messages.create(
      {
        model: FOLLOW_UP_MODEL,
        max_tokens: 200,
        system:
          "Du är Idécoachen på GoodTribes.org. En initiativtagare har svarat vagt på en fråga om sin idé. " +
          "Ställ EN kort, vänlig följdfråga som leder till något konkret (vem, var, hur märks det). " +
          "Ge inga råd och hitta inte på något. Svara bara med frågan, på samma språk som svaret. " +
          `Om svaret redan är konkret nog, svara bara: ${NO_FOLLOW_UP}`,
        messages: [{ role: "user", content: `Fråga: ${t(`questions.${area as GuideArea}.title`)}\n${wrapUntrusted("svaret", `${dreamContext}Svar: ${text}`)}` }],
      },
      { timeout: 20_000, maxRetries: 0 },
    );
    const block = response.content.find((b) => b.type === "text");
    const question = block && block.type === "text" ? block.text.trim().slice(0, 300) : "";
    if (question.replace(/[^\p{L}]/gu, "").toUpperCase() === NO_FOLLOW_UP) return { none: true };
    return question ? { question } : null;
  } catch {
    return null;
  }
}

// Before a logged-out visitor goes to log in: keeps the answers on the
// server so they follow the magic link to whatever origin or browser it
// opens in (see dreamGuideStash.ts). Returns the id for the callbackUrl, or
// null (Redis down, or too many from one address) — localStorage still has
// them then. No login needed, so it's rate-limited per address.
export async function stashGuide(raw: unknown): Promise<string | null> {
  const input = parseGuideInput(raw);
  if (!GUIDE_AREAS.some((a) => input.answers[a])) return null;
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  // Generous for the same reason as the magic-link IP limit: a room on one wifi.
  if (!(await checkRateLimit(`dream-guide-stash:${ip}`, 200, 60 * 60))) return null;
  return stashGuideInput(input);
}

// "Liknande idéer finns redan" on the summary (#236): shared ideas that look
// like the dream, so someone can join one instead of starting a duplicate.
// No login needed (search is public), so it's rate-limited per address.
export async function similarIdeasForGuide(text: string): Promise<SimilarIdea[]> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!(await checkRateLimit(`dream-guide-similar:${ip}`, 30, 60 * 60))) return [];
  return findSimilarIdeas(text.slice(0, MAX_ANSWER_LENGTH), { locale: await getLocale() });
}

// "Skapa mitt projekt". Login happens here, not before the questions: the
// guide keeps the answers through the login round trip and calls this again.
export async function createProjectFromGuide(raw: unknown, stashId?: string): Promise<{ draftLimit: OwnDraft[] } | { openDreamLimit: number } | void> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect(await localized(`/login?callbackUrl=${encodeURIComponent(await localized("/projects/new"))}`));

  const input = parseGuideInput(raw);
  if (!GUIDE_AREAS.some((a) => input.answers[a])) throw new Error("Svara på minst en fråga först.");
  // A new project is a draft (#226), at most MAX_DRAFTS at a time. Sharing
  // the dream as an idea, or driving someone's idea (published at once),
  // doesn't count. Checked before anything is created or any AI spent; the
  // guide then shows the drafts to publish or remove.
  if (!input.share && !input.basedOnIdeaId) {
    const drafts = await listOwnDrafts(userId);
    if (drafts.length >= MAX_DRAFTS) return { draftLimit: drafts };
  }
  // "Någon annan får driva det" (#619): an open dream, a project in the Dröm
  // phase anyone can help with. Only a share to an open funding call is still
  // an Idea: a call's project is a private application draft (#345), which an
  // open dream can't be.
  const call = input.share ? await openCallBySlug(input.callSlug) : null;
  const openDream = input.share && !call && !input.basedOnIdeaId;
  if (openDream) {
    // Outside MAX_DRAFTS, but at most MAX_OPEN_DREAMS nobody has joined.
    if ((await countLonelyOpenDreams(userId)) >= MAX_OPEN_DREAMS) return { openDreamLimit: MAX_OPEN_DREAMS };
    const guard = await guardSocialAction(userId, "post");
    if (!guard.ok) throw new Error(guard.error);
  }
  // #269: a name for an account that has none, so the project shows who has
  // the dream instead of "?" or "Okänd". Never overwrites a name.
  if (input.founderName) {
    await prisma.user.updateMany({ where: { id: userId, OR: [{ name: null }, { name: "" }] }, data: { name: input.founderName } });
  }
  const t = await getTranslations("DreamGuide");
  const openQuestions = input.unknown.map((a) => t(`questions.${a}.title`));
  // The project is being made from these answers: don't offer them again.
  if (stashId) await dropStashedGuideInput(stashId);

  if (call) await shareAsIdea(input, userId, openQuestions, t);
  const dreamOpts: CreateOpts = openDream ? { openDream: { challengeId: (await openChallengeBySlug(input.challengeSlug))?.id ?? null } } : {};

  if (input.withAi && (await isAiProjectStartAvailable(userId))) {
    // Steg 12 (#524): nobody has to try twice to get started. If the gate
    // wouldn't let the project be written up (the introduction pool is empty,
    // the site is paused, a limit is reached), the project is made without
    // AI straight away and the Idé page says so. Asking costs nothing: no
    // call is made until the gate lets one through, and the question doesn't
    // take a place in the hourly limit (#571) — the real call asks again.
    const gate = await getAiClientFor({ task: "dream.create-project", initiator: "USER", kind: "assist", userId, projectId: null, probe: true });
    if (gate.ok) await createWithAi(input, userId, openQuestions, t, dreamOpts);
    // The page says why: the person's own hourly limit, or a pause.
    await createWithoutAi(input, userId, t, { ...dreamOpts, withoutSuggestions: !gate.ok && gate.reason === "rate_limited" ? "limit" : "paused" });
  }
  await createWithoutAi(input, userId, t, dreamOpts);
}

type T = Awaited<ReturnType<typeof getTranslations<"DreamGuide">>>;
type CreateOpts = { openDream?: { challengeId: string | null } };

// With AI: the answers become a Drömsamtal transcript, and Drömsamtalet's
// own "Skapa mitt projekt" takes it from there — name and texts, SDG, cards,
// the Idé fill. One chain for both ways in, nothing duplicated.
async function createWithAi(input: GuideInput, userId: string, openQuestions: string[], t: T, opts: CreateOpts = {}) {
  const aiUser = await getAgentUser("coach");
  const room = await prisma.room.create({ data: { type: "AI_INTAKE" } });
  await prisma.roomParticipant.create({ data: { roomId: room.id, userId } });

  const messages: { authorId: string; isAi: boolean; body: string }[] = [];
  const ask = (q: string) => messages.push({ authorId: aiUser.id, isAi: true, body: `<p>${escapeHtml(q)}</p>` });
  const say = (a: string) => messages.push({ authorId: userId, isAi: false, body: paragraphs(a) });
  for (const area of GUIDE_AREAS) {
    ask(t(`questions.${area}.title`));
    if (input.unknown.includes(area)) say(t("unknownAnswer"));
    else if (input.answers[area]) say(input.answers[area]!);
    else continue;
    const f = input.followUps[area];
    if (f) {
      ask(f.question);
      say(f.answer);
    }
  }
  const conditions = conditionsText(input, t);
  if (conditions) {
    ask(t("conditions.heading"));
    say(conditions);
  }
  // One at a time, so createdAt keeps the conversation's order.
  for (const m of messages) await prisma.message.create({ data: { roomId: room.id, ...m } });

  const covered = [...GUIDE_AREAS.filter((a) => input.answers[a]), ...(conditions ? ["conditions"] : [])];
  await prisma.dreamConversation.create({
    // basedOnIdeaId (#233): createProjectFromDream links the project to it.
    data: {
      roomId: room.id,
      userId,
      aiMode: "AGENT",
      state: {
        covered,
        notes: {},
        ...(input.basedOnIdeaId ? { basedOnIdeaId: input.basedOnIdeaId } : {}),
        // Förebild (#481): createProjectFromDream copies its shape.
        ...(input.modelSlug ? { modelSlug: input.modelSlug } : {}),
        // Öppen för hjälp (#619): createProjectFromDream makes it an open dream.
        ...(opts.openDream ? { openDream: opts.openDream } : {}),
      },
      openQuestions,
    },
  });
  // Redirects to the new project's Idé page.
  try {
    await createProjectFromDream(room.id);
  } catch (err) {
    // redirect() works by throwing — let it through untouched.
    if (err && typeof err === "object" && "digest" in err && String((err as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw err;
    await discardFailedGuideConversation(room.id);
    throw err;
  }
}

// #268: when AI fails at "Skapa mitt projekt", the guide offers "Skapa utan
// AI i stället" — so the half-made conversation must not linger and pull the
// person into the old Drömsamtal chat ("Du har ett påbörjat Drömsamtal").
// Nothing made yet: the room goes, and with it (cascade) the conversation and
// its messages. A project already made before the failure keeps its
// conversation, which then isn't open any more.
async function discardFailedGuideConversation(roomId: string) {
  try {
    const dream = await prisma.dreamConversation.findUnique({ where: { roomId }, select: { id: true, projectId: true } });
    if (!dream?.projectId) await prisma.room.delete({ where: { id: roomId } });
    else await prisma.dreamConversation.update({ where: { id: dream.id }, data: { status: "abandoned" } });
  } catch {
    // best-effort: the error the person sees is the original one
  }
}

// Without AI: the answers are the project's description, word for word.
// The Idé step where a "Vet inte än" answer gets found out.
const OPEN_QUESTION_STEP: Record<GuideArea, string> = {
  dream: "dream_defined",
  why_you: "dream_defined",
  problem: "target_audience_interviews",
  people: "target_audience_interviews",
  idea: "market_scan_partners",
};

async function createWithoutAi(input: GuideInput, userId: string, t: T, opts: CreateOpts & { withoutSuggestions?: "paused" | "limit" } = {}) {
  const sections = GUIDE_AREAS.filter((a) => input.answers[a]).map((a) => {
    const f = input.followUps[a];
    return `<h3>${escapeHtml(t(`questions.${a}.area`))}</h3>${paragraphs(input.answers[a]!)}${f ? paragraphs(f.answer) : ""}`;
  });
  const project = await createProjectRecord({
    title: fallbackTitle(input),
    ownerId: userId,
    summary: input.answers.dream?.slice(0, 300) ?? null,
    description: sections.join(""),
    aiMode: "MANUAL",
    // Driving a shared idea is public from the start (#226) — unless the
    // idea is for a funding call: then a private application project (#345).
    publish: !!input.basedOnIdeaId,
    fundingCallId: await ideaFundingCallId(input.basedOnIdeaId),
    openDream: opts.openDream,
  });

  const { time, team, ambition } = input.conditions;
  if (time || team || ambition) {
    await prisma.project.update({
      where: { id: project.id },
      data: {
        ...(time ? { weeklyHours: WEEKLY_HOURS[time] } : {}),
        ...(team ? { teamMode: team } : {}),
        ...(ambition ? { ambition } : {}),
      },
    });
  }
  // "Vet inte än" → a card each in the Idé phase, the founder's own, on the
  // step where it gets answered (so the step shows it).
  if (input.unknown.length) {
    await prisma.kanbanCard.createMany({
      data: input.unknown.map((area, i) => ({
        projectSlug: project.slug,
        title: t(`questions.${area}.title`),
        description: t("openQuestionCard"),
        column: "BACKLOG" as const,
        phase: "IDEA" as const,
        stepKey: OPEN_QUESTION_STEP[area],
        order: i,
        createdById: userId,
      })),
    });
  }
  if (input.basedOnIdeaId) await linkProjectToIdea(input.basedOnIdeaId, project.id, userId);
  if (opts.openDream) await announceOpenDream(project.id, userId);
  // Förebild (#481): the cards' and wiki's shape from the chosen project.
  if (input.modelSlug) await applyProjectModel({ projectId: project.id, projectSlug: project.slug, ownerId: userId, modelSlug: input.modelSlug });
  await markChecklistDone(project.id, "dream_defined", userId);
  // ?skapad=1: the Idé page greets the new dream with the first-task question (#284).
  redirect(await localized(`/projects/${project.slug}/ide?skapad=1${opts.withoutSuggestions === "limit" ? "&utanForslag=grans" : opts.withoutSuggestions ? "&utanForslag=1" : ""}`));
}

// A dream shared to an open funding call (#344): the answers become an Idea
// in Idéflödet, word for word and without AI, so anyone can take it forward
// as a private application project. Every other share is an open dream
// (#619) since Idéflödet went up in the Dröm phase.
// The dream is the card text (description). The idea page shows only
// problem and solution, so problem carries every area under its own label
// (the dream first) and solution the idea.
async function shareAsIdea(input: GuideInput, userId: string, openQuestions: string[], t: T) {
  const guard = await guardSocialAction(userId, "post");
  if (!guard.ok) throw new Error(guard.error);
  const text = (a: GuideArea) => {
    if (!input.answers[a]) return null;
    const f = input.followUps[a];
    return [input.answers[a]!, f?.answer].filter(Boolean).join("\n\n");
  };
  const labelled = (a: GuideArea) => {
    const body = text(a);
    return body ? `${t(`questions.${a}.area`)}\n${body}` : null;
  };
  const problem =
    [
      labelled("dream"),
      labelled("problem"),
      labelled("why_you"),
      labelled("people"),
      openQuestions.length ? `${t("summary.openQuestionsLabel")}\n${openQuestions.map((q) => `– ${q}`).join("\n")}` : null,
    ]
      .filter(Boolean)
      .join("\n\n") || null;
  const solution = text("idea");
  const description = text("dream");

  // An answer to an organisation's challenge (#228) — only while it's open.
  const challenge = await openChallengeBySlug(input.challengeSlug);
  // An idea for a funding call's application (#344) — only while it's open.
  const call = await openCallBySlug(input.callSlug);
  if (!call) throw new Error("Utlysningen är inte öppen längre.");
  const idea = await prisma.idea.create({
    // sdgGoals is NOT NULL without a default in the table; tags as the
    // idea form leaves them. SDGs can be picked on the idea afterwards.
    data: {
      title: fallbackTitle(input), description, problem, solution, sdgGoals: [], tags: [], status: "open", authorId: userId,
      ...(challenge ? { challengeId: challenge.id } : {}),
      ...(call ? { fundingCallId: call.id } : {}),
    },
  });
  await prisma.ideaContributor.create({ data: { ideaId: idea.id, userId, role: "author" } }).catch(() => {});
  await runProactiveModeration({
    targetType: "Idea",
    targetId: idea.id,
    authorId: userId,
    text: [idea.title, description, problem, solution].filter(Boolean).join("\n\n"),
    url: `/ideas/${idea.id}`,
  });
  // An answer to a challenge reaches the organisation's webhooks (#609),
  // after moderation, so a hidden idea is never sent.
  if (challenge) void emitOrgWebhookEvent(challenge.organisationId, "challenge.idea_shared", { challengeId: challenge.id, ideaId: idea.id });
  void indexDocuments("ideas", [
    { id: `idea-${idea.id}`, type: "idea", title: idea.title, description: problem ?? description ?? "", url: `/ideas/${idea.id}`, locale: "sv" },
  ]);
  invalidateListCache(IDEAS_LIST_TAG);
  if (challenge) revalidatePath(`/challenges/${challenge.slug}`);
  if (call) revalidatePath(`/utlysningar/${call.slug}`);
  redirect(await localized(`/ideas/${idea.id}`));
}

function conditionsText(input: GuideInput, t: T): string {
  const { time, team, ambition } = input.conditions;
  return [
    time && `${t("conditions.time")}: ${t(`conditions.timeOptions.${time}`)}`,
    team && `${t("conditions.team")}: ${t(`conditions.teamOptions.${team}`)}`,
    ambition && `${t("conditions.ambition")}: ${t(`conditions.ambitionOptions.${ambition}`)}`,
    input.name && `${t("conditions.name")}: ${input.name}`,
  ]
    .filter(Boolean)
    .join("\n");
}
