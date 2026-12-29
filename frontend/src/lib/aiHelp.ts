import type { CardAiHelp, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hasProjectRole, isRealMember, PROJECT_LEAD_ROLES } from "@/lib/authz";
import { isFeatureEnabled } from "@/lib/featureFlags";
import { createNotification } from "@/lib/notify";
import { logger } from "@/lib/logger";
import { PUBLIC_PROJECT_WHERE } from "@/lib/projectVisibility";
import {
  ACTIVE, ANSWER_DAYS, HOLD_HOURS, LAST_VERSION, MATERIAL_MAX, NEED_MAX, NOTE_MAX, TEXT_MAX,
  answerByFor, currentText, mayTakeCheck, mayTakeDraft, parseLinks,
  type AiHelpStatus, type AnswerDays, type HelpBrief,
} from "@/lib/aiHelpRules";

// "Be om AI-hjälp" on a card (#1071). A member's AI only ever sees what its
// member said yes to here, and only hands in a text: the member sends it, and
// whoever asked decides. Every step is one conditional update, so two people
// never get the same task and a late answer never replaces a newer one.
//
// Until Anthropic and OpenAI have answered about their terms, only the
// project's own members can help (mayHelp). Tokens are not part of this yet.

export type HelpError = "off" | "gone" | "not_allowed" | "invalid" | "links" | "busy" | "waiting" | "taken" | "changed";
export type HelpResult = { ok: true } | { error: HelpError };

const OK: HelpResult = { ok: true };
const HOUR = 3_600_000;
const until = (now: Date) => new Date(now.getTime() + HOLD_HOURS * HOUR);

const CARD = { id: true, title: true, column: true, source: true, projectSlug: true } as const;
const OPEN_PROJECT = { ...PUBLIC_PROJECT_WHERE, archivedAt: null } satisfies Prisma.ProjectWhereInput;
const ON_THE_BOARD = { project: OPEN_PROJECT, column: { not: "DONE" } } satisfies Prisma.KanbanCardWhereInput;

const isOn = (userId: string) => isFeatureEnabled("ai-hjalp", userId);
const mayHelp = (projectId: string, userId: string) => isRealMember(projectId, userId);
const cardUrl = (card: { projectSlug: string; id: string }) => `/projects/${card.projectSlug}/tasks?card=${card.id}`;

async function load(id: string) {
  return prisma.cardAiHelp.findFirst({ where: { id, card: ON_THE_BOARD }, include: { card: { select: CARD } } });
}
type Loaded = NonNullable<Awaited<ReturnType<typeof load>>>;

async function tell(userIds: (string | null)[], from: string, h: Loaded, title: string, body?: string) {
  for (const userId of new Set(userIds)) {
    // Nothing to someone who has left the project, or who can't open it.
    if (userId && userId !== from && (await isOn(userId)) && (await isRealMember(h.projectId, userId))) await createNotification({ userId, type: "card_ai_help", title, body, url: cardUrl(h.card) });
  }
}

// Told about work to do: those in the project whose AI is connected for it.
async function tellReady(h: Loaded, not: string[], title: string) {
  const rows = await prisma.assistantConnection.findMany({
    where: { scope: "HELP", revokedAt: null, userId: { notIn: not }, user: { deletedAt: null, projectMemberships: { some: { projectId: h.projectId, role: { not: "FOLLOWER" } } } } },
    select: { userId: true }, distinct: ["userId"],
  });
  await tell(rows.map((r) => r.userId), "", h, title);
}

/** The card is done or its project is no longer open: the request is over, and
 *  must not stand in the way of the next one. */
export async function closeFinishedAiHelp(where: Prisma.CardAiHelpWhereInput = {}): Promise<number> {
  const rows = await prisma.cardAiHelp.findMany({ where: { AND: [where, { status: { in: ACTIVE }, card: { NOT: ON_THE_BOARD } }] }, take: 100, include: { card: { select: CARD } } });
  let closed = 0;
  for (const h of rows) {
    const { count } = await prisma.cardAiHelp.updateMany({ where: { id: h.id, status: { in: ACTIVE } }, data: { status: "CLOSED", answeredAt: new Date() } });
    if (!count) continue;
    closed++;
    await tell([h.askedById, h.helperId, h.checkerId], "", h, `AI-hjälpen till "${h.card.title}" är avslutad`, "Du behöver inte göra något mer.");
  }
  return closed;
}

export async function askForAiHelp(cardId: string, userId: string, input: { need: string; material: string; links: string; days: number }, now = new Date()): Promise<HelpResult> {
  if (!(await isOn(userId))) return { error: "off" };
  const card = await prisma.kanbanCard.findFirst({ where: { id: cardId, ...ON_THE_BOARD, source: { not: "github" } }, select: { ...CARD, project: { select: { id: true } } } });
  if (!card) return { error: "gone" };
  if (!(await isRealMember(card.project.id, userId))) return { error: "not_allowed" };
  const need = input.need.trim();
  const material = input.material.trim();
  if (!need || need.length > NEED_MAX || material.length > MATERIAL_MAX || !(ANSWER_DAYS as readonly number[]).includes(input.days)) return { error: "invalid" };
  const links = parseLinks(input.links);
  if (!links) return { error: "links" };
  await closeFinishedAiHelp({ OR: [{ cardId }, { askedById: userId }] });
  // Nor does a request in a project one has left.
  await prisma.cardAiHelp.updateMany({ where: { askedById: userId, status: { in: ACTIVE }, card: { project: { members: { none: { userId, role: { not: "FOLLOWER" } } } } } }, data: { status: "CLOSED", answeredAt: now } });
  try {
    const row = await prisma.cardAiHelp.create({
      data: { cardId, projectId: card.project.id, askedById: userId, need, material, links, answerBy: answerByFor(input.days as AnswerDays, now) },
    });
    const h = await load(row.id);
    if (h) await tellReady(h, [userId], `Kan din AI hjälpa till med "${card.title}"?`);
    return OK;
  } catch (e) {
    // The partial unique indexes: one at a time per card and per reader.
    if ((e as { code?: string }).code === "P2002") return { error: "waiting" };
    throw e;
  }
}

/** "Jag hjälper till": to write it, or to check someone else's. */
export async function acceptAiHelp(id: string, userId: string, kind: "draft" | "check", now = new Date()): Promise<HelpResult> {
  if (!(await isOn(userId))) return { error: "off" };
  const h = await load(id);
  if (!h) return { error: "gone" };
  if (!(await mayHelp(h.projectId, userId))) return { error: "not_allowed" };
  if (!(kind === "draft" ? mayTakeDraft(h, userId, now) : mayTakeCheck(h, userId, now))) return { error: "taken" };
  return prisma.$transaction(async (tx): Promise<HelpResult> => {
    if (await hasWork(tx, userId, now)) return { error: "busy" };
    const { count } = kind === "draft"
      ? await tx.cardAiHelp.updateMany({
          where: { id, version: h.version, OR: [{ status: "OPEN" }, { status: "DRAFTING", helperUntil: { lte: now } }] },
          data: { status: "DRAFTING", helperId: userId, helperUntil: until(now) },
        })
      : await tx.cardAiHelp.updateMany({
          where: { id, version: h.version, status: "CHECKING", checkedAt: null, helperId: { not: userId }, askedById: { not: userId }, OR: [{ checkerId: null }, { checkerUntil: { lte: now } }] },
          data: { checkerId: userId, checkerUntil: until(now) },
        });
    return count ? OK : { error: "taken" };
  });
}

// One task at a time, also when two tabs say yes at once: holds the person's
// lock until the transaction ends.
async function hasWork(tx: Prisma.TransactionClient, userId: string, now: Date): Promise<boolean> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`ai-help:${userId}`}, 0))`;
  return (await tx.cardAiHelp.count({ where: { ...mine(userId, now), card: ON_THE_BOARD } })) > 0;
}

// What someone's AI has to do now.
const mine = (userId: string, now: Date) => ({
  OR: [
    { helperId: userId, status: "DRAFTING", helperUntil: { gt: now } },
    { checkerId: userId, status: "CHECKING", checkedAt: null, checkerUntil: { gt: now } },
  ],
}) satisfies Prisma.CardAiHelpWhereInput;

export type Work = HelpBrief & { task: string; version: number; kind: "draft" | "check"; text: string | null; uncertain: string | null };

/** The one task this member said yes to, or null. All an AI can read. */
export async function nextWork(userId: string, now = new Date()): Promise<Work | null> {
  if (!(await isOn(userId))) return null;
  const h = await prisma.cardAiHelp.findFirst({
    where: { ...mine(userId, now), card: ON_THE_BOARD },
    orderBy: { updatedAt: "asc" },
    include: { card: { select: { title: true, project: { select: { title: true, summary: true } } } } },
  });
  if (!h || !(await mayHelp(h.projectId, userId))) return null;
  const check = h.status === "CHECKING";
  return {
    task: h.id, version: h.version, kind: check ? "check" : "draft",
    project: h.card.project.title, about: h.card.project.summary, card: h.card.title,
    need: h.need, material: h.material, links: h.links, changeNote: h.changeNote,
    previous: check ? null : h.sentText,
    text: check ? h.draft : null, uncertain: check ? h.uncertain : null,
  };
}

const tooLong = (...texts: (string | null | undefined)[]) => texts.some((t) => (t?.length ?? 0) > NOTE_MAX);
const clean = (t: string | null | undefined) => t?.trim() || null;

export async function submitDraft(id: string, userId: string, version: number, input: { text: string; uncertain?: string | null }): Promise<HelpResult> {
  if (!(await isOn(userId))) return { error: "off" };
  const text = input.text.trim();
  if (!text || text.length > TEXT_MAX || tooLong(input.uncertain)) return { error: "invalid" };
  const h = await load(id);
  if (!h) return { error: "gone" };
  if (!(await mayHelp(h.projectId, userId))) return { error: "not_allowed" };
  const { count } = await prisma.cardAiHelp.updateMany({
    where: { id, version, status: "DRAFTING", helperId: userId },
    data: { status: "CHECKING", draft: text, uncertain: clean(input.uncertain) },
  });
  if (!count) return { error: "changed" };
  await tell([userId], "", h, `Ett utkast till "${h.card.title}" är klart att läsa`);
  await tellReady(h, [userId, h.askedById], `Kan din AI kontrollera ett utkast till "${h.card.title}"?`);
  return OK;
}

export async function submitCheck(id: string, userId: string, version: number, input: { checked: string; changes?: string | null; text?: string | null; disagreement?: string | null }): Promise<HelpResult> {
  if (!(await isOn(userId))) return { error: "off" };
  const text = clean(input.text);
  if (!input.checked.trim() || (text?.length ?? 0) > TEXT_MAX || tooLong(input.checked, input.changes, input.disagreement)) return { error: "invalid" };
  // A changed text always says what was changed.
  if (text && !clean(input.changes)) return { error: "invalid" };
  const h = await load(id);
  if (!h) return { error: "gone" };
  if (!(await mayHelp(h.projectId, userId))) return { error: "not_allowed" };
  const { count } = await prisma.cardAiHelp.updateMany({
    where: { id, version, status: "CHECKING", checkedAt: null, checkerId: userId },
    data: { checkedAt: new Date(), checked: input.checked.trim(), changes: clean(input.changes), checkText: text, disagreement: clean(input.disagreement) },
  });
  if (!count) return { error: "changed" };
  await tell([h.helperId], userId, h, `Utkastet till "${h.card.title}" är kontrollerat`);
  return OK;
}

/** What is given back, exactly as the person saw it: an old button or a slow AI
 *  must never empty a newer draft, or one that has been checked since. */
export type Held = { step: "draft" } | { step: "check" } | { step: "ready"; seenCheck: boolean };

/** Give back what one said yes to. The task is free again. */
export async function releaseWork(id: string, userId: string, version: number, held: Held): Promise<HelpResult> {
  if (!(await isOn(userId))) return { error: "off" };
  const h = await load(id);
  if (!h) return { error: "gone" };
  if (!(await mayHelp(h.projectId, userId))) return { error: "not_allowed" };
  const { count } = held.step === "check"
    ? await prisma.cardAiHelp.updateMany({ where: { id, version, checkerId: userId, status: "CHECKING", checkedAt: null }, data: { checkerId: null, checkerUntil: null } })
    : await prisma.cardAiHelp.updateMany({
        where: { id, version, helperId: userId, ...(held.step === "draft" ? { status: "DRAFTING" } : { status: "CHECKING", checkedAt: held.seenCheck ? { not: null } : null }) },
        data: { status: "OPEN", helperId: null, helperUntil: null, draft: null, uncertain: null, ...NO_CHECK },
      });
  return count ? OK : { error: "changed" };
}
const NO_CHECK = { checkerId: null, checkerUntil: null, checkedAt: null, checked: null, changes: null, checkText: null, disagreement: null };

/** The helper has read it and sends it, checked or not. */
export async function sendAiHelp(id: string, userId: string, version: number, raw: string, seenCheck: boolean): Promise<HelpResult> {
  if (!(await isOn(userId))) return { error: "off" };
  const text = raw.trim();
  if (!text || text.length > TEXT_MAX) return { error: "invalid" };
  const h = await load(id);
  if (!h) return { error: "gone" };
  if (!(await mayHelp(h.projectId, userId))) return { error: "not_allowed" };
  const { count } = await prisma.cardAiHelp.updateMany({
    // A check that came in after the page was opened has to be read first.
    where: { id, version, status: "CHECKING", helperId: userId, checkedAt: seenCheck ? { not: null } : null },
    data: { status: "SENT", sentText: text, sentAt: new Date(), editedAfterCheck: seenCheck && text !== (h.checkText ?? h.draft)?.trim() },
  });
  if (!count) return { error: "changed" };
  await tell([h.askedById], "", h, `Ett utkast till "${h.card.title}" väntar på ditt svar`);
  return OK;
}

/** Once per version, by the one who asked. */
export async function answerAiHelp(id: string, userId: string, version: number, answer: "save" | "missing" | "decline", note = "", now = new Date()): Promise<HelpResult> {
  if (!(await isOn(userId))) return { error: "off" };
  const h = await load(id);
  if (!h) return { error: "gone" };
  if (h.askedById !== userId || !(await isRealMember(h.projectId, userId))) return { error: "not_allowed" };
  const missing = note.trim();
  if (answer === "missing" && (!missing || missing.length > NOTE_MAX || version >= LAST_VERSION)) return { error: "invalid" };
  if (answer === "missing") {
    // Back to the one who wrote it, unless they have left or have taken
    // something else: then it is free, with the previous version to go on.
    const back = await prisma.$transaction(async (tx) => {
      const helper = h.helperId && (await mayHelp(h.projectId, h.helperId)) && !(await hasWork(tx, h.helperId, now)) ? h.helperId : null;
      const { count } = await tx.cardAiHelp.updateMany({
        where: { id, version, status: "SENT" },
        data: { status: helper ? "DRAFTING" : "OPEN", helperId: helper, helperUntil: helper ? until(now) : null, version: version + 1, changeNote: missing, draft: null, uncertain: null, editedAfterCheck: false, lateToldAt: null, answerBy: answerByFor(1, now), ...NO_CHECK },
      });
      return count ? { helper } : null;
    });
    if (!back) return { error: "changed" };
    if (back.helper) await tell([back.helper], userId, h, `Något saknas i "${h.card.title}"`, missing);
    else await tellReady(h, [userId], `Kan din AI rätta ett utkast till "${h.card.title}"?`);
    return OK;
  }
  const { count } = await prisma.cardAiHelp.updateMany({ where: { id, version, status: "SENT" }, data: { status: answer === "save" ? "SAVED" : "DECLINED", answeredAt: now } });
  if (!count) return { error: "changed" };
  await tell([h.helperId, h.checkerId], userId, h, answer === "save" ? `Tack! Texten till "${h.card.title}" sparades på kortet` : `"${h.card.title}" löser teamet på ett annat sätt`, answer === "save" ? undefined : "Tack för att du hjälpte till.");
  return OK;
}

/** The team does it itself: the one who asked, or a lead. */
export async function takeOverAiHelp(id: string, userId: string): Promise<HelpResult> {
  if (!(await isOn(userId))) return { error: "off" };
  const h = await load(id);
  if (!h) return { error: "gone" };
  if (!(await isRealMember(h.projectId, userId)) || (h.askedById !== userId && !(await hasProjectRole(h.projectId, userId, [...PROJECT_LEAD_ROLES])))) return { error: "not_allowed" };
  const { count } = await prisma.cardAiHelp.updateMany({ where: { id, status: { in: ACTIVE } }, data: { status: "CLOSED", answeredAt: new Date() } });
  if (!count) return { error: "changed" };
  await tell([h.helperId, h.checkerId], userId, h, `"${h.card.title}" gör teamet själva nu`, "Du behöver inte göra något mer.");
  return OK;
}

export type AiHelpView = {
  id: string; status: AiHelpStatus; version: number; need: string; material: string; links: string[]; changeNote: string | null;
  answerBy: string; late: boolean; asker: string | null; helper: string | null; checker: string | null;
  isAsker: boolean; isHelper: boolean; isChecker: boolean; mayTakeOver: boolean; mayDraft: boolean; mayCheck: boolean; mayAskAgain: boolean;
  brief: HelpBrief | null;
  // The text and what the AIs said: the helper from the draft on, the one who
  // asked from when it is sent, the team once it is saved.
  text: string | null; uncertain: string | null; isChecked: boolean; checked: string | null; changes: string | null; disagreement: string | null; edited: boolean;
};

function view(h: CardAiHelp & { card: { title: string; project: { title: string; summary: string | null } } }, userId: string, lead: boolean, names: Map<string, string | null>, now: Date): AiHelpView {
  const isAsker = h.askedById === userId, isHelper = h.helperId === userId, isChecker = h.checkerId === userId;
  const shown = h.status === "SAVED" || (isHelper && ["CHECKING", "SENT"].includes(h.status)) || (isAsker && h.status === "SENT");
  const active = (ACTIVE as string[]).includes(h.status);
  const writing = isHelper && h.status === "DRAFTING";
  return {
    id: h.id, status: h.status, version: h.version, need: h.need, material: h.material, links: h.links, changeNote: h.changeNote,
    answerBy: h.answerBy.toISOString(), late: active && h.status !== "SENT" && h.answerBy <= now,
    asker: names.get(h.askedById) ?? null, helper: h.helperId ? names.get(h.helperId) ?? null : null, checker: h.checkerId ? names.get(h.checkerId) ?? null : null,
    isAsker, isHelper, isChecker, mayTakeOver: active && (isAsker || lead),
    mayDraft: mayTakeDraft(h, userId, now), mayCheck: mayTakeCheck(h, userId, now), mayAskAgain: h.version < LAST_VERSION,
    brief: writing ? { project: h.card.project.title, about: h.card.project.summary, card: h.card.title, need: h.need, material: h.material, links: h.links, changeNote: h.changeNote, previous: h.sentText } : null,
    text: shown ? currentText(h) : null, uncertain: shown ? h.uncertain : null, isChecked: !!h.checkedAt,
    checked: shown ? h.checked : null, changes: shown ? h.changes : null, disagreement: shown ? h.disagreement : null, edited: shown && h.editedAfterCheck,
  };
}

const WITH_CARD = { card: { select: { ...CARD, project: { select: { title: true, summary: true } } } } } as const;

async function namesOf(rows: CardAiHelp[]): Promise<Map<string, string | null>> {
  const ids = [...new Set(rows.flatMap((h) => [h.askedById, h.helperId, h.checkerId]).filter((x): x is string => !!x))];
  return new Map((await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
}

/** The card's latest request, and the draft it already has when that is an
 *  earlier one. null = nothing to show this person here. */
export async function loadCardAiHelp(cardId: string, userId: string, now = new Date()): Promise<{ help: AiHelpView | null; saved: string | null } | null> {
  if (!(await isOn(userId))) return null;
  const card = await prisma.kanbanCard.findFirst({ where: { id: cardId, project: OPEN_PROJECT }, select: { source: true, column: true, project: { select: { id: true } } } });
  if (!card || card.source === "github" || !(await isRealMember(card.project.id, userId))) return null;
  const latest = (where: Prisma.CardAiHelpWhereInput) => prisma.cardAiHelp.findFirst({ where: { cardId, ...where }, orderBy: { createdAt: "desc" }, include: WITH_CARD });
  const kept = await latest({ status: "SAVED" });
  const h = card.column === "DONE" ? kept : await latest({});
  if (!h) return card.column === "DONE" ? null : { help: null, saved: null };
  const lead = await hasProjectRole(h.projectId, userId, [...PROJECT_LEAD_ROLES]);
  return { help: view(h, userId, lead, await namesOf([h]), now), saved: kept && kept.id !== h.id ? kept.sentText : null };
}

export type AiHelpRow = { id: string; card: string; project: string; url: string; what: "mine_draft" | "mine_check" | "mine_read" | "answer" | "draft" | "check" };

/** Kopplingar: what I have, what waits for my answer, and what I could help with. */
export async function listAiHelp(userId: string, now = new Date()): Promise<AiHelpRow[] | null> {
  if (!(await isOn(userId))) return null;
  const rows = await prisma.cardAiHelp.findMany({
    where: { status: { in: ACTIVE }, card: { column: { not: "DONE" }, project: { ...OPEN_PROJECT, members: { some: { userId, role: { not: "FOLLOWER" } } } } } },
    orderBy: { answerBy: "asc" }, take: 100, include: WITH_CARD,
  });
  const order: AiHelpRow["what"][] = ["answer", "mine_read", "mine_draft", "mine_check", "check", "draft"];
  return rows.flatMap((h): AiHelpRow[] => {
    const what: AiHelpRow["what"] | null =
      h.status === "SENT" ? (h.askedById === userId ? "answer" : null)
      : mayTakeDraft(h, userId, now) ? "draft"
      : h.status === "DRAFTING" ? (h.helperId === userId ? "mine_draft" : null)
      : h.helperId === userId ? "mine_read"
      : h.checkerId === userId && !h.checkedAt ? "mine_check"
      : mayTakeCheck(h, userId, now) ? "check" : null;
    return what ? [{ id: h.id, card: h.card.title, project: h.card.project.title, url: cardUrl(h.card), what }] : [];
  }).sort((a, b) => order.indexOf(a.what) - order.indexOf(b.what));
}

/** Nothing in time: the one who asked is told once, and can take it over. */
export async function tellLateAiHelp(now = new Date()): Promise<number> {
  await closeFinishedAiHelp();
  const rows = await prisma.cardAiHelp.findMany({
    where: { status: { in: ["OPEN", "DRAFTING", "CHECKING"] }, answerBy: { lte: now }, lateToldAt: null, card: ON_THE_BOARD },
    take: 50, include: { card: { select: CARD } },
  });
  let told = 0;
  for (const h of rows) {
    // Switched off for them: say it when they can do something about it again.
    if (!(await isOn(h.askedById))) continue;
    const { count } = await prisma.cardAiHelp.updateMany({ where: { id: h.id, lateToldAt: null }, data: { lateToldAt: now } });
    if (!count) continue;
    await tell([h.askedById], "", h, `Inget utkast till "${h.card.title}" än`, "Vänta lite till, eller ta över själv på kortet.");
    told++;
  }
  if (told) logger.info("ai help: told about late drafts", { told });
  return told;
}
