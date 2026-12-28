"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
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
import { saveGuideAnswersToCanvas } from "@/lib/guideCanvas";
import { escapeHtml } from "@/lib/renderBody";
import { markChecklistDone } from "@/app/[locale]/projects/[slug]/guide/actions";
import { createProjectFromDream } from "./samtal/actions";
import { talkAboutDream } from "./talk-actions";
import { type GiveResult, giveAwayDream } from "@/lib/givenDreams";
import { checkRateLimit } from "@/lib/rateLimit";
import { announceOpenDream } from "@/lib/openDreamAnnounce";
import { dropStashedGuideInput, stashGuideInput } from "@/lib/dreamGuideStash";
import { guardSocialAction } from "@/lib/socialActionGuard";
import { findSimilarDreams, type SimilarDream } from "@/lib/similarDreams";
import { countLonelyOpenDreams } from "@/lib/openDreams";
import { MAX_OPEN_DREAMS } from "@/lib/openDreamRules";
import {
  GUIDE_AREAS,
  MAX_ANSWER_LENGTH,
  WEEKLY_HOURS,
  fallbackTitle,
  parseGuideInput,
  type GuideArea,
  type GuideInput,
} from "@/lib/dreamGuide";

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

// "Liknande drömmar finns redan" on the summary (#236): open dreams that
// look like this one, so someone can join one instead of starting a
// duplicate. No login needed (search is public), so it's rate-limited per
// address.
export async function similarDreamsForGuide(text: string): Promise<SimilarDream[]> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!(await checkRateLimit(`dream-guide-similar:${ip}`, 30, 60 * 60))) return [];
  return findSimilarDreams(text.slice(0, MAX_ANSWER_LENGTH));
}

// "Ge bort drömmen utan namn" (Niklas 2026-12-25). No login, and nothing about
// who it was is kept, also when someone is logged in: the session is never
// read here. The address only counts for the limit, in Redis, for an hour.
export async function giveDreamAway(text: string): Promise<GiveResult | "wait"> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!(await checkRateLimit(`give-dream:${ip}`, 60, 60 * 60))) return "wait";
  return giveAwayDream(text, await getLocale());
}

// "Skapa mitt projekt". Login happens here, not before the questions: the
// guide keeps the answers through the login round trip and calls this again.
export async function createProjectFromGuide(raw: unknown, stashId?: string): Promise<{ draftLimit: OwnDraft[] } | { openDreamLimit: number } | { targetClosed: "challenge" | "call" } | { declined: string } | void> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect(await localized(`/login?callbackUrl=${encodeURIComponent(await localized("/projects/new"))}`));

  const input = parseGuideInput(raw);
  if (!GUIDE_AREAS.some((a) => input.answers[a])) throw new Error("Svara på minst en fråga först.");
  // A new project is a draft (#226), at most MAX_DRAFTS at a time. Sharing
  // the dream (an open dream, #619) doesn't count. Checked before anything
  // is created or any AI spent; the guide then shows the drafts to publish
  // or remove.
  if (!input.share) {
    const drafts = await listOwnDrafts(userId);
    if (drafts.length >= MAX_DRAFTS) return { draftLimit: drafts };
  }
  // "Någon annan får driva det" (#619): an open dream, a project in the Dröm
  // phase anyone can help with — also when it's shared to a challenge or a
  // funding call (#620). Whoever applies to the call starts their own
  // private application from the dream (lib/dreamApplication.ts).
  const openDream = input.share;
  if (openDream) {
    // Outside MAX_DRAFTS, but at most MAX_OPEN_DREAMS nobody has joined.
    if ((await countLonelyOpenDreams(userId)) >= MAX_OPEN_DREAMS) return { openDreamLimit: MAX_OPEN_DREAMS };
    const guard = await guardSocialAction(userId, "post");
    if (!guard.ok) throw new Error(guard.error);
  }
  // Shared to a challenge or a call that closed while the person was writing
  // (Codex review 2026-12-19): stop before anything is created or the saved
  // answers are dropped. Before, the dream went public without the link.
  // Read once and use the same answer for the link below (Codex 2026-12-20):
  // a second read could find it closed and publish the dream unlinked.
  const challenge = openDream && input.challengeSlug ? await openChallengeBySlug(input.challengeSlug) : null;
  if (openDream && input.challengeSlug && !challenge) return { targetClosed: "challenge" };
  const call = openDream && input.callSlug ? await openCallBySlug(input.callSlug) : null;
  if (openDream && input.callSlug && !call) return { targetClosed: "call" };
  // The dream may have been rewritten after the Coach read it, or never read
  // at all (#984). What it says no to isn't made; when it can't answer,
  // nothing is stopped here.
  if (input.withAi) {
    const heard = await talkAboutDream([{ from: "you", text: GUIDE_AREAS.map((a) => input.answers[a]).filter(Boolean).join("\n\n") }]);
    if (heard?.kind === "decline") return { declined: heard.reply };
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

  const dreamOpts: CreateOpts = openDream
    ? {
        openDream: {
          challengeId: challenge?.id ?? null,
          fundingCallId: call?.id ?? null,
        },
      }
    : {};

  // A shared dream shows exactly what the person saw before sharing, and one
  // kept for later is only kept (#984): neither is written up by AI.
  if (openDream || input.later) return createWithoutAi(input, userId, t, dreamOpts);
  if (input.withAi && input.draft && (await isAiProjectStartAvailable(userId))) {
    // Steg 12 (#524): nobody has to try twice to get started. If the gate
    // wouldn't let the project be written up (the introduction pool is empty,
    // the site is paused, a limit is reached), the project is made without
    // AI straight away and the first-questions page says so. Asking costs nothing: no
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
type CreateOpts = { openDream?: { challengeId: string | null; fundingCallId: string | null } };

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
    data: {
      roomId: room.id,
      userId,
      aiMode: "AGENT",
      state: {
        covered,
        notes: {},
        // Förebild (#481): createProjectFromDream copies its shape.
        ...(input.modelSlug ? { modelSlug: input.modelSlug } : {}),
        // Öppen för hjälp (#619): createProjectFromDream makes it an open dream.
        ...(opts.openDream ? { openDream: opts.openDream } : {}),
        // Beslut 8: createProjectFromDream opens the micro task.
        ...(input.microTask ? { microTask: true } : {}),
        // Grundarens veto (#917): createProjectFromDream passes it on.
        ...(input.founderVeto ? { founderVeto: input.founderVeto } : {}),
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
    // Off only for someone who chose their own words; not decided otherwise.
    aiMode: input.withAi ? null : "MANUAL",
    openDream: opts.openDream,
    microTask: input.microTask && !input.later,
    founderVeto: input.founderVeto,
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
  // L2 (#760): the same answers in the canvas boxes, as the founder's own words.
  await saveGuideAnswersToCanvas(project, input, userId);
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
  if (opts.openDream) await announceOpenDream(project.id, userId);
  // Förebild (#481): the cards' and wiki's shape from the chosen project.
  if (input.modelSlug) await applyProjectModel({ projectId: project.id, projectSlug: project.slug, ownerId: userId, modelSlug: input.modelSlug });
  await markChecklistDone(project.id, "dream_defined", userId);
  // ?skapad=1: the page with one open question at a time (#984).
  redirect(await localized(`/projects/${project.slug}/borja?${input.later ? "sparad" : "skapad"}=1${opts.withoutSuggestions === "limit" ? "&utanForslag=grans" : opts.withoutSuggestions ? "&utanForslag=1" : ""}`));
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
