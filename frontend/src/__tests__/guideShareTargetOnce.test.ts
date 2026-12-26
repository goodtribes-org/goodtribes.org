// Codex review 2026-12-20: a challenge or call that closes between two reads
// used to drop the saved answers and publish the dream without its link.
// The target is now read once and that answer is used for the link too.

const STOP = new Error("stop before writing");

jest.mock("../auth", () => ({ auth: jest.fn(async () => ({ user: { id: "u1" } })) }));
jest.mock("../lib/prisma", () => ({ prisma: { user: { updateMany: jest.fn() } } }));
jest.mock("next/navigation", () => ({ redirect: jest.fn() }));
jest.mock("next/headers", () => ({ headers: jest.fn() }));
jest.mock("next-intl/server", () => ({ getLocale: jest.fn(async () => "sv"), getTranslations: jest.fn(async () => (k: string) => k) }));
jest.mock("../app/[locale]/projects/new/talk-actions", () => ({ talkAboutDream: jest.fn(async () => null) }));
jest.mock("../lib/aiAgents", () => ({ getAgentUser: jest.fn() }));
jest.mock("../lib/aiProjectStart", () => ({ isAiProjectStartAvailable: jest.fn(async () => false) }));
jest.mock("../lib/aiMode", () => ({ getAiClientFor: jest.fn() }));
jest.mock("../lib/createProject", () => ({ createProjectRecord: jest.fn(async () => { throw STOP; }) }));
jest.mock("../lib/projectVisibility", () => ({ MAX_DRAFTS: 3, listOwnDrafts: jest.fn(async () => []) }));
jest.mock("../lib/challenges", () => ({ openChallengeBySlug: jest.fn() }));
jest.mock("../lib/fundingCalls/public", () => ({ openCallBySlug: jest.fn() }));
jest.mock("../lib/projectModels", () => ({ applyProjectModel: jest.fn() }));
jest.mock("../lib/guideCanvas", () => ({ saveGuideAnswersToCanvas: jest.fn() }));
jest.mock("../lib/renderBody", () => ({ escapeHtml: (s: string) => s }));
jest.mock("../app/[locale]/projects/[slug]/guide/actions", () => ({ markChecklistDone: jest.fn() }));
jest.mock("../app/[locale]/projects/new/samtal/actions", () => ({ createProjectFromDream: jest.fn() }));
jest.mock("../lib/rateLimit", () => ({ checkRateLimit: jest.fn() }));
jest.mock("../lib/openDreamAnnounce", () => ({ announceOpenDream: jest.fn() }));
jest.mock("../lib/dreamGuideStash", () => ({ dropStashedGuideInput: jest.fn(), stashGuideInput: jest.fn() }));
jest.mock("../lib/socialActionGuard", () => ({ guardSocialAction: jest.fn(async () => ({ ok: true })) }));
jest.mock("../lib/similarDreams", () => ({ findSimilarDreams: jest.fn() }));
jest.mock("../lib/openDreams", () => ({ countLonelyOpenDreams: jest.fn(async () => 0) }));

import { createProjectFromGuide } from "../app/[locale]/projects/new/guide-actions";
import { talkAboutDream } from "../app/[locale]/projects/new/talk-actions";
import { openChallengeBySlug } from "../lib/challenges";
import { openCallBySlug } from "../lib/fundingCalls/public";
import { createProjectRecord } from "../lib/createProject";
import { dropStashedGuideInput } from "../lib/dreamGuideStash";

const openChallenge = openChallengeBySlug as jest.Mock;
const openCall = openCallBySlug as jest.Mock;
const create = createProjectRecord as jest.Mock;
const drop = dropStashedGuideInput as jest.Mock;

const input = (extra: Record<string, unknown>) => ({ answers: { dream: "En lugn läsplats efter skolan" }, withAi: false, share: true, ...extra });

beforeEach(() => jest.clearAllMocks());

test.each([
  ["challenge", { challengeSlug: "fiktiv" }, openChallenge, "challengeId", "c1"],
  ["call", { callSlug: "fiktiv" }, openCall, "fundingCallId", "f1"],
] as const)("%s: open at the first read, closed at a later one, still linked", async (_kind, extra, lookup, field, id) => {
  lookup.mockResolvedValueOnce({ id }).mockResolvedValue(null);
  await expect(createProjectFromGuide(input(extra), "stash1")).rejects.toBe(STOP);
  expect(lookup).toHaveBeenCalledTimes(1);
  expect(create).toHaveBeenCalledTimes(1);
  expect(create.mock.calls[0][0].openDream[field]).toBe(id);
});

test.each([
  ["challenge", { challengeSlug: "fiktiv" }, openChallenge],
  ["call", { callSlug: "fiktiv" }, openCall],
] as const)("%s closed from the start: nothing created, answers kept", async (kind, extra, lookup) => {
  lookup.mockResolvedValue(null);
  await expect(createProjectFromGuide(input(extra), "stash1")).resolves.toEqual({ targetClosed: kind });
  expect(create).not.toHaveBeenCalled();
  expect(drop).not.toHaveBeenCalled();
});

test("continuing as a private draft never looks up the target", async () => {
  await expect(createProjectFromGuide(input({ share: false, challengeSlug: "fiktiv" }), "stash1")).rejects.toBe(STOP);
  expect(openChallenge).not.toHaveBeenCalled();
  expect(create.mock.calls[0][0].openDream).toBeUndefined();
});

test("what the Coach says no to is never made, and the answers are kept", async () => {
  (talkAboutDream as jest.Mock).mockResolvedValueOnce({ kind: "decline", reply: "Det kan jag inte hjälpa till med.", known: {} });
  await expect(createProjectFromGuide(input({ share: false, withAi: true }), "stash1")).resolves.toEqual({ declined: "Det kan jag inte hjälpa till med." });
  expect(create).not.toHaveBeenCalled();
  expect(drop).not.toHaveBeenCalled();
});

test("kept for later: private, no micro task, and the project's AI mode isn't decided", async () => {
  await expect(createProjectFromGuide(input({ share: false, later: true, withAi: true }))).rejects.toBe(STOP);
  expect(create.mock.calls[0][0]).toMatchObject({ openDream: undefined, microTask: false, aiMode: null });
});
