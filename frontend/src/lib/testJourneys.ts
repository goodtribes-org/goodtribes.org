import { randomBytes } from "crypto";
import { cleanText } from "@/lib/givenDreamRules";
import { routePattern } from "@/lib/pageVisitRules";
import { prisma } from "@/lib/prisma";
import { ROUTE_PATTERNS } from "@/lib/routePatterns.generated";
import { type JourneyState, LAST, MAX_NOTES, MAX_TEXT, dates, next } from "@/lib/testJourneyRules";

// Provresor (Niklas 2026-12-28): see prisma/schema/test-journeys.prisma.
// The link is the only key. Who the person is, is never read or stored.

const byToken = (token: unknown, now = new Date()) =>
  typeof token === "string" && /^[\w-]{16,64}$/.test(token) ? prisma.testJourney.findFirst({ where: { token, deleteAt: { gt: now } } }) : null;

type Row = NonNullable<Awaited<ReturnType<typeof byToken>>>;
const stateOf = (j: Row): JourneyState => ({ started: !!j.startedAt, done: !!j.finishedAt, stopped: !!j.stoppedAt, wiped: !!j.wipedAt, watch: j.watch, task: j.task, question: j.question });

export async function openJourney(token: string) {
  const j = await byToken(token);
  return j && { state: stateOf(j), hostName: j.hostName, openUntil: j.openUntil, deleteAt: j.deleteAt, late: !j.startedAt && j.openUntil < new Date() };
}

export type Say = { op?: unknown; watch?: unknown; path?: unknown; seconds?: unknown; task?: unknown; question?: unknown; text?: unknown };

/** One thing the person did. The place is the server's, so the link goes on where they left off, on any device. */
export async function tell(token: unknown, b: Say): Promise<JourneyState | null> {
  const j = await byToken(token);
  if (!j) return null;
  const now = new Date();
  const fresh = async () => { const x = await byToken(token); return x && stateOf(x); };
  if (b.op === "state") return stateOf(j);
  if (b.op === "wipe") {
    await prisma.$transaction([
      prisma.testJourney.update({ where: { id: j.id }, data: { wipedAt: now, finishedAt: j.finishedAt ?? now } }),
      prisma.testJourneyNote.deleteMany({ where: { journeyId: j.id } }),
    ]);
    return fresh();
  }
  if (j.wipedAt || j.finishedAt) return stateOf(j);
  if (b.op === "start") {
    if (!j.startedAt && j.openUntil < now) return null;
    await prisma.testJourney.updateMany({ where: { id: j.id, startedAt: null }, data: { startedAt: now, watch: b.watch === true } });
    return fresh();
  }
  if (!j.startedAt) return stateOf(j);
  if (b.op === "stop") {
    await prisma.testJourney.updateMany({ where: { id: j.id, task: { lt: LAST } }, data: { task: LAST, question: 0, stoppedAt: now } });
    return fresh();
  }
  const page = j.watch && typeof b.path === "string" && b.path.startsWith("/") ? routePattern(b.path, ROUTE_PATTERNS) : null;
  if (b.op === "page" || b.op === "stuck") {
    const seconds = Math.min(3600, Math.round(Number(b.seconds)));
    const text = b.op === "stuck" ? cleanText(b.text, MAX_TEXT) : null;
    if (b.op === "stuck" ? !text : !page || !(seconds > 0)) return stateOf(j);
    if ((await prisma.testJourneyNote.count({ where: { journeyId: j.id } })) >= MAX_NOTES) return stateOf(j);
    // A page may be told just after the task it belonged to was done.
    const at = Number(b.task);
    await prisma.testJourneyNote.create({ data: { journeyId: j.id, kind: b.op === "stuck" ? "STUCK" : "PAGE", task: Number.isInteger(at) && at >= 0 && at <= j.task ? at : j.task, page, seconds: b.op === "page" ? seconds : null, text } });
    return stateOf(j);
  }
  if (b.op === "answer" && b.task === j.task && b.question === j.question) {
    const text = cleanText(b.text, MAX_TEXT) || null;
    const to = next(j);
    // Two quick taps are one answer: only the one that still finds the place writes.
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.testJourney.updateMany({ where: { id: j.id, task: j.task, question: j.question, finishedAt: null }, data: to ?? { finishedAt: now } });
      if (count) await tx.testJourneyNote.create({ data: { journeyId: j.id, kind: text ? "ANSWER" : "SKIPPED", task: j.task, question: j.question, text } });
    });
  }
  return fresh();
}

export async function createJourney(hostName: string | null | undefined, until: string): Promise<boolean> {
  const d = dates(until, new Date());
  if (!d) return false;
  const last = await prisma.testJourney.aggregate({ _max: { number: true } });
  await prisma.testJourney.create({ data: { ...d, number: (last._max.number ?? 0) + 1, token: randomBytes(18).toString("base64url"), hostName: hostName?.trim().split(/\s+/)[0] || "GoodTribes" } });
  return true;
}

export const deleteJourney = (id: string) => prisma.testJourney.deleteMany({ where: { id } });

export const listJourneys = () =>
  prisma.testJourney.findMany({ where: { deleteAt: { gt: new Date() } }, orderBy: { number: "desc" }, include: { notes: { orderBy: { createdAt: "asc" }, select: { id: true, kind: true, task: true, question: true, page: true, seconds: true, text: true } } } });
export type Journey = Awaited<ReturnType<typeof listJourneys>>[number];

/** What the person was promised: gone on the day, not only out of sight. Run by the outbox sweep. */
export async function deleteOldJourneys(now = new Date()): Promise<number> {
  return (await prisma.testJourney.deleteMany({ where: { deleteAt: { lte: now } } })).count;
}
