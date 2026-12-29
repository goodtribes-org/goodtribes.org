// "Be om AI-hjälp" (#1071), the whole way against a real database.
import { prisma } from "@/lib/prisma";

let flag = true;
jest.mock("../../lib/featureFlags", () => ({ isFeatureEnabled: async () => flag }));
jest.mock("../../lib/redis", () => ({ publishToKanban: jest.fn(), publishToUser: jest.fn(), publishToRoom: jest.fn() }));
jest.mock("next-intl/server", () => ({ getTranslations: async () => (k: string) => k }));
jest.mock("../../auth", () => ({ auth: async () => null }));

import { acceptAiHelp, answerAiHelp, askForAiHelp, closeFinishedAiHelp, listAiHelp, loadCardAiHelp, nextWork, releaseWork, sendAiHelp, submitCheck, submitDraft, takeOverAiHelp, tellLateAiHelp } from "@/lib/aiHelp";
import { runAssistantTool } from "@/lib/assistantTools";

const s = `${process.pid}-aihelp`;
const u: Record<string, string> = {};
let projectId = "", slug = "", n = 0;
const ok = { ok: true };
const ASK = { need: "Skriv en inbjudan", material: "Lördag 10–14, Torget 3", links: "https://example.org/lordag", days: 1 };
const DAY = 86_400_000;

async function card() {
  return (await prisma.kanbanCard.create({ data: { projectSlug: slug, title: `Inbjudan ${n++}`, description: "HEMLIGT PÅ KORTET", column: "TODO", createdById: u.leila } })).id;
}
async function asked() {
  const cardId = await card();
  expect(await askForAiHelp(cardId, u.leila, ASK)).toEqual(ok);
  return { cardId, id: (await prisma.cardAiHelp.findFirstOrThrow({ where: { cardId } })).id };
}
const row = (id: string) => prisma.cardAiHelp.findUniqueOrThrow({ where: { id } });

beforeAll(async () => {
  // CI builds its schema with db push, which leaves out the migration's partial indexes.
  for (const [name, col] of [["one_per_card", "cardId"], ["one_per_reader", "askedById"]]) {
    await prisma.$executeRawUnsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "CardAiHelp_${name}" ON "CardAiHelp"("${col}") WHERE "status" IN ('OPEN', 'DRAFTING', 'CHECKING', 'SENT')`);
  }
  for (const k of ["leila", "niklas", "omar", "ali", "gast"]) u[k] = (await prisma.user.create({ data: { email: `${k}-${s}@test.goodtribes.org`, name: k } })).id;
  slug = `p-${s}`;
  projectId = (await prisma.project.create({ data: { slug, title: "Cykelköket", summary: "Vi lagar cyklar", ownerId: u.leila, tags: [], sdgGoals: [], publishedAt: new Date() } })).id;
  await prisma.projectMember.createMany({ data: [{ projectId, userId: u.leila, role: "FOUNDER" }, ...["niklas", "omar", "ali"].map((k) => ({ projectId, userId: u[k], role: "MEMBER" as const })), { projectId, userId: u.gast, role: "FOLLOWER" }] });
});
beforeEach(async () => {
  flag = true;
  await prisma.project.update({ where: { id: projectId }, data: { publishedAt: new Date(), removedAt: null } });
  await prisma.cardAiHelp.deleteMany({ where: { projectId } });
  await prisma.notification.deleteMany({ where: { userId: { in: Object.values(u) } } });
});
afterAll(async () => {
  await prisma.notification.deleteMany({ where: { userId: { in: Object.values(u) } } });
  await prisma.project.delete({ where: { id: projectId } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(u) } } });
});

it("ask, draft, check, send, correct once, save", async () => {
  const { cardId, id } = await asked();
  expect(await acceptAiHelp(id, u.niklas, "draft")).toEqual(ok);
  const work = await nextWork(u.niklas);
  expect(work).toMatchObject({ task: id, version: 1, kind: "draft", project: "Cykelköket", need: ASK.need });
  expect(JSON.stringify(work)).not.toContain("HEMLIGT");
  expect(await submitDraft(id, u.niklas, 1, { text: "Välkomna!", uncertain: "priset" })).toEqual(ok);

  // Until it is sent the one who asked sees that there is a draft, not the text.
  expect((await loadCardAiHelp(cardId, u.leila))!.help).toMatchObject({ status: "CHECKING", text: null, uncertain: null });
  expect(await acceptAiHelp(id, u.niklas, "check")).toEqual({ error: "taken" });
  expect(await acceptAiHelp(id, u.omar, "check")).toEqual(ok);
  expect(await nextWork(u.omar)).toMatchObject({ kind: "check", text: "Välkomna!", uncertain: "priset" });
  expect(await submitCheck(id, u.omar, 1, { checked: "Tiden", text: "Välkomna 10–14!" })).toEqual({ error: "invalid" });
  expect(await submitCheck(id, u.omar, 1, { checked: "Tiden", text: "Välkomna 10–14!", changes: "La till tiden", disagreement: "Om priset" })).toEqual(ok);

  // The page was opened before the check came: read it first.
  expect(await sendAiHelp(id, u.niklas, 1, "Välkomna!", false)).toEqual({ error: "changed" });
  expect(await sendAiHelp(id, u.niklas, 1, "Välkomna 10–14!", true)).toEqual(ok);
  expect((await loadCardAiHelp(cardId, u.leila))!.help).toMatchObject({ status: "SENT", text: "Välkomna 10–14!", disagreement: "Om priset", isChecked: true, edited: false, helper: "niklas", checker: "omar" });
  expect((await loadCardAiHelp(cardId, u.ali))!.help).toMatchObject({ text: null, disagreement: null });

  expect(await answerAiHelp(id, u.niklas, 1, "save")).toEqual({ error: "not_allowed" });
  expect(await answerAiHelp(id, u.leila, 1, "missing", " ")).toEqual({ error: "invalid" });
  expect(await answerAiHelp(id, u.leila, 1, "missing", "Platsen")).toEqual(ok);
  // Once per version: the answer to version 1 can't be given again.
  expect(await answerAiHelp(id, u.leila, 1, "save")).toEqual({ error: "changed" });
  expect(await nextWork(u.niklas)).toMatchObject({ version: 2, changeNote: "Platsen", previous: "Välkomna 10–14!" });
  expect(await submitDraft(id, u.niklas, 1, { text: "sent svar" })).toEqual({ error: "changed" });
  expect(await submitDraft(id, u.niklas, 2, { text: "Välkomna till Torget 3!" })).toEqual(ok);
  // The old check says nothing about the new text.
  expect(await row(id)).toMatchObject({ checkedAt: null, checkerId: null, checkText: null, disagreement: null });
  expect(await sendAiHelp(id, u.niklas, 2, "Välkomna till Torget 3!", false)).toEqual(ok);
  expect((await loadCardAiHelp(cardId, u.leila))!.help).toMatchObject({ isChecked: false, mayAskAgain: false });
  expect(await answerAiHelp(id, u.leila, 2, "missing", "Mer")).toEqual({ error: "invalid" });
  expect(await answerAiHelp(id, u.leila, 2, "save")).toEqual(ok);
  expect((await loadCardAiHelp(cardId, u.ali))!.help).toMatchObject({ status: "SAVED", text: "Välkomna till Torget 3!" });

  // The card stays where it was, and nobody was paid.
  expect(await prisma.kanbanCard.findUnique({ where: { id: cardId } })).toMatchObject({ column: "TODO", assigneeId: null, description: "HEMLIGT PÅ KORTET" });
  expect(await prisma.tokenLedger.count({ where: { projectSlug: slug } })).toBe(0);
});

it("two people never get the same task, and nobody has two", async () => {
  const { id } = await asked();
  const both = await Promise.all([acceptAiHelp(id, u.niklas, "draft"), acceptAiHelp(id, u.omar, "draft")]);
  expect(both.filter((r) => "ok" in r)).toHaveLength(1);
  const winner = (await row(id)).helperId!;
  const other = (await prisma.cardAiHelp.create({ data: { cardId: await card(), projectId, askedById: u.ali, need: "x", links: [], answerBy: new Date(Date.now() + DAY) } })).id;
  expect(await acceptAiHelp(other, winner, "draft")).toEqual({ error: "busy" });
});

it("one question at a time per reader and card, also when pressed twice", async () => {
  const cardId = await card();
  const twice = await Promise.all([askForAiHelp(cardId, u.leila, ASK), askForAiHelp(cardId, u.leila, ASK)]);
  expect(twice.filter((r) => "ok" in r)).toHaveLength(1);
  expect(await askForAiHelp(await card(), u.leila, ASK)).toEqual({ error: "waiting" });
  expect(await askForAiHelp(cardId, u.ali, ASK)).toEqual({ error: "waiting" });
});

it("time runs out: someone else takes it and the late answer changes nothing", async () => {
  const { id } = await asked();
  await acceptAiHelp(id, u.niklas, "draft");
  const tomorrow = new Date(Date.now() + 1.1 * DAY);
  expect(await nextWork(u.niklas, tomorrow)).toBeNull();
  expect(await acceptAiHelp(id, u.omar, "draft", tomorrow)).toEqual(ok);
  expect(await submitDraft(id, u.niklas, 1, { text: "för sent" })).toEqual({ error: "changed" });
  expect((await row(id)).draft).toBeNull();
});

it("tells the one who asked once when nothing came, and they can take over", async () => {
  const { cardId, id } = await asked();
  await acceptAiHelp(id, u.niklas, "draft");
  const late = new Date(Date.now() + 3 * DAY);
  // Switched off meanwhile: no word about something they can't open, and the
  // reminder is still there for when it is on again.
  flag = false;
  expect(await tellLateAiHelp(late)).toBe(0);
  expect((await row(id)).lateToldAt).toBeNull();
  expect(await prisma.notification.count({ where: { userId: u.leila } })).toBe(0);
  flag = true;
  await tellLateAiHelp(late);
  await tellLateAiHelp(late);
  expect(await prisma.notification.count({ where: { userId: u.leila, type: "card_ai_help" } })).toBe(1);
  expect((await loadCardAiHelp(cardId, u.leila, late))!.help).toMatchObject({ late: true, mayTakeOver: true });
  expect(await takeOverAiHelp(id, u.ali)).toEqual({ error: "not_allowed" });
  expect(await takeOverAiHelp(id, u.leila)).toEqual(ok);
  expect(await submitDraft(id, u.niklas, 1, { text: "för sent" })).toEqual({ error: "changed" });
  expect(await nextWork(u.niklas)).toBeNull();
});

it("given back, it is free without a trace of the draft", async () => {
  const { id } = await asked();
  await acceptAiHelp(id, u.niklas, "draft");
  await submitDraft(id, u.niklas, 1, { text: "halvfärdigt" });
  await acceptAiHelp(id, u.omar, "check");
  expect(await releaseWork(id, u.omar, 1, { step: "check" })).toEqual(ok);
  expect(await row(id)).toMatchObject({ status: "CHECKING", checkerId: null, draft: "halvfärdigt" });
  expect(await releaseWork(id, u.ali, 1, { step: "check" })).toEqual({ error: "changed" });
  expect(await releaseWork(id, u.niklas, 1, { step: "ready", seenCheck: false })).toEqual(ok);
  expect(await row(id)).toMatchObject({ status: "OPEN", helperId: null, draft: null });
});

it("an old Give back never empties a newer draft or a finished check", async () => {
  const { id } = await asked();
  await acceptAiHelp(id, u.niklas, "draft");
  expect(await releaseWork(id, u.niklas, 2, { step: "draft" })).toEqual({ error: "changed" });
  await submitDraft(id, u.niklas, 1, { text: "utkast" });
  // Pressed, or called by a slow AI, before the draft came in.
  expect(await releaseWork(id, u.niklas, 1, { step: "draft" })).toEqual({ error: "changed" });
  await acceptAiHelp(id, u.omar, "check");
  await submitCheck(id, u.omar, 1, { checked: "Allt" });
  expect(await releaseWork(id, u.niklas, 1, { step: "ready", seenCheck: false })).toEqual({ error: "changed" });
  expect(await releaseWork(id, u.omar, 1, { step: "check" })).toEqual({ error: "changed" });
  expect(await row(id)).toMatchObject({ draft: "utkast", checked: "Allt" });
  flag = false;
  expect(await releaseWork(id, u.niklas, 1, { step: "ready", seenCheck: true })).toEqual({ error: "off" });
  expect(await takeOverAiHelp(id, u.leila)).toEqual({ error: "off" });
});

it("the one who asked can't check: they would read it before it is sent", async () => {
  await prisma.oAuthClient.create({ data: { id: `gtc_l_${s}`, name: "Claude", redirectUris: [], connections: { create: { userId: u.leila, scope: "HELP" } } } });
  try {
    const { cardId, id } = await asked();
    await acceptAiHelp(id, u.niklas, "draft");
    await submitDraft(id, u.niklas, 1, { text: "inte skickat" });
    expect(await acceptAiHelp(id, u.leila, "check")).toEqual({ error: "taken" });
    expect((await loadCardAiHelp(cardId, u.leila))!.help).toMatchObject({ mayCheck: false, text: null });
    expect(await listAiHelp(u.leila)).toEqual([]);
    expect(await prisma.notification.count({ where: { userId: u.leila, type: "card_ai_help" } })).toBe(0);
  } finally {
    await prisma.oAuthClient.delete({ where: { id: `gtc_l_${s}` } });
  }
});

async function sent() {
  const a = await asked();
  await acceptAiHelp(a.id, u.niklas, "draft");
  await submitDraft(a.id, u.niklas, 1, { text: "första" });
  await sendAiHelp(a.id, u.niklas, 1, "första", false);
  await prisma.notification.deleteMany({ where: { userId: u.niklas } });
  return a;
}

it("a correction never gives the writer two tasks at once", async () => {
  const { id } = await sent();
  const other = await prisma.cardAiHelp.create({ data: { cardId: await card(), projectId, askedById: u.ali, need: "x", links: [], answerBy: new Date(Date.now() + DAY) } });
  expect(await acceptAiHelp(other.id, u.niklas, "draft")).toEqual(ok);
  expect(await answerAiHelp(id, u.leila, 1, "missing", "Platsen")).toEqual(ok);
  expect(await row(id)).toMatchObject({ status: "OPEN", version: 2, helperId: null, sentText: "första", changeNote: "Platsen" });
  expect(await nextWork(u.niklas)).toMatchObject({ task: other.id });
  await acceptAiHelp(id, u.omar, "draft");
  expect(await nextWork(u.omar)).toMatchObject({ version: 2, previous: "första", changeNote: "Platsen" });
});

it("a correction isn't sent to someone who has left", async () => {
  const { id } = await sent();
  await prisma.projectMember.updateMany({ where: { projectId, userId: u.niklas }, data: { role: "FOLLOWER" } });
  try {
    expect(await answerAiHelp(id, u.leila, 1, "missing", "Hemligt")).toEqual(ok);
    expect(await row(id)).toMatchObject({ status: "OPEN", helperId: null });
    expect(await prisma.notification.count({ where: { userId: u.niklas } })).toBe(0);
  } finally {
    await prisma.projectMember.updateMany({ where: { projectId, userId: u.niklas }, data: { role: "MEMBER" } });
  }
});

it("a finished card ends its request, and an earlier draft stays in sight", async () => {
  const a = await sent();
  expect(await answerAiHelp(a.id, u.leila, 1, "save")).toEqual(ok);
  expect(await askForAiHelp(a.cardId, u.leila, ASK)).toEqual(ok);
  expect(await loadCardAiHelp(a.cardId, u.leila)).toMatchObject({ help: { status: "OPEN" }, saved: "första" });
  await prisma.kanbanCard.update({ where: { id: a.cardId }, data: { column: "DONE" } });
  // Done: the saved draft, not the open question. And the next card is free to ask.
  expect(await loadCardAiHelp(a.cardId, u.leila)).toMatchObject({ help: { status: "SAVED", text: "första" }, saved: null });
  const next = await card();
  expect(await askForAiHelp(next, u.leila, ASK)).toEqual(ok);
  expect(await prisma.cardAiHelp.count({ where: { cardId: a.cardId, status: "CLOSED" } })).toBe(1);
  expect(await closeFinishedAiHelp()).toBe(0);
  await prisma.kanbanCard.update({ where: { id: next }, data: { column: "DONE" } });
  expect(await closeFinishedAiHelp({ cardId: next })).toBe(1);
});

it("a follower, a stranger's draft project and a switched-off flag get nothing", async () => {
  const { cardId, id } = await asked();
  expect(await acceptAiHelp(id, u.gast, "draft")).toEqual({ error: "not_allowed" });
  expect(await loadCardAiHelp(cardId, u.gast)).toBeNull();
  expect(await listAiHelp(u.gast)).toEqual([]);
  expect(await listAiHelp(u.niklas)).toEqual([expect.objectContaining({ id, what: "draft" })]);
  await acceptAiHelp(id, u.niklas, "draft");
  await prisma.project.update({ where: { id: projectId }, data: { publishedAt: null } });
  expect(await nextWork(u.niklas)).toBeNull();
  expect(await submitDraft(id, u.niklas, 1, { text: "x" })).toEqual({ error: "gone" });
  await prisma.project.update({ where: { id: projectId }, data: { publishedAt: new Date() } });
  // Out of the team while helping: the task is out of reach at once.
  await prisma.projectMember.updateMany({ where: { projectId, userId: u.niklas }, data: { role: "FOLLOWER" } });
  expect(await nextWork(u.niklas)).toBeNull();
  expect(await submitDraft(id, u.niklas, 1, { text: "x" })).toEqual({ error: "not_allowed" });
  await prisma.projectMember.updateMany({ where: { projectId, userId: u.niklas }, data: { role: "MEMBER" } });
  flag = false;
  expect(await nextWork(u.niklas)).toBeNull();
  expect(await loadCardAiHelp(cardId, u.leila)).toBeNull();
});

it("a HELP connection does its task and reaches nothing else, not even its member's project", async () => {
  const client = await prisma.oAuthClient.create({ data: { id: `gtc_${s}`, name: "Claude", redirectUris: [] } });
  const conn = await prisma.assistantConnection.create({ data: { userId: u.niklas, clientId: client.id, scope: "HELP" } });
  const ctx = (scope: "HELP" | "SUGGEST") => ({ actor: { kind: "member" as const, connectionId: conn.id, userId: u.niklas, scope, clientName: "Claude" }, origin: "https://x" });
  try {
    const { id } = await asked();
    expect(await prisma.notification.count({ where: { userId: u.niklas, type: "card_ai_help" } })).toBe(1);
    expect(JSON.parse((await runAssistantTool(ctx("HELP"), "next_work", {})).text)).toMatchObject({ task: null });
    await acceptAiHelp(id, u.niklas, "draft");
    for (const [tool, args] of [["read_project", { project: slug }], ["my_projects", {}], ["my_todo", {}], ["create_card", { project: slug, title: "x" }]] as const) {
      expect(await runAssistantTool(ctx("HELP"), tool, args)).toMatchObject({ isError: true });
    }
    for (const tool of ["next_work", "submit_work", "release_work"]) expect(await runAssistantTool(ctx("SUGGEST"), tool, {})).toMatchObject({ isError: true });
    expect(JSON.parse((await runAssistantTool(ctx("HELP"), "next_work", {})).text)).toMatchObject({ task: id, kind: "draft" });
    expect(await runAssistantTool(ctx("HELP"), "submit_work", { task: id, version: 1, kind: "draft" })).toMatchObject({ isError: true });
    expect(await runAssistantTool(ctx("HELP"), "release_work", { task: id })).toMatchObject({ isError: true });
    expect((await runAssistantTool(ctx("HELP"), "submit_work", { task: id, version: 1, kind: "draft", text: "Hej" })).isError).toBeFalsy();
    expect(await runAssistantTool(ctx("HELP"), "release_work", { task: id, version: 1, kind: "draft" })).toMatchObject({ isError: true });
    expect(await row(id)).toMatchObject({ status: "CHECKING", draft: "Hej" });
    expect(await prisma.assistantAction.count({ where: { connectionId: conn.id, tool: "submit_work", targetId: id } })).toBe(1);
  } finally {
    await prisma.oAuthClient.delete({ where: { id: client.id } });
  }
});
