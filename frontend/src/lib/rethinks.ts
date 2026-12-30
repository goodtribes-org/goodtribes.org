import type { Prisma, ProjectPhase } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { agentUserIds } from "@/lib/aiAgents";
import { canEditProjectContent, isRealMember } from "@/lib/authz";
import { decisionHref } from "@/lib/decisions";
import { getFieldProvenance, isProvenanceField, recordHumanEdits, type ProvenanceEntity } from "@/lib/fieldProvenance";
import { snapshotImpactModel } from "@/lib/impactModelVersions";
import { logger } from "@/lib/logger";
import { createNotification } from "@/lib/notify";
import type { WorkReader } from "@/lib/openWork";
import { cardPhaseFor } from "@/lib/phaseWork";
import { maxLengthFor, parseProposableField } from "@/lib/proposableFields";
import { loadProposableValues } from "@/lib/proposableFieldStore";
import { bigChange, MAX_WORDS, mayRead, payKeyFor, RETHINK_HOW, RETHINK_TOKENS, rethinkShares, type RethinkChange, type RethinkHow } from "@/lib/rethinkRules";
import { awardTokens } from "@/lib/tokens";
import { LEAN_CANVAS_STORED_FIELDS } from "@/app/[locale]/projects/[slug]/(workspace)/lean-canvas/fields";
import { VALUE_PROPOSITION_FIELDS } from "@/app/[locale]/projects/[slug]/(workspace)/value-proposition/fields";

// "Vi har tänkt om" (#1100). The texts, the decision and the rethink are saved
// as one; the tokens are paid when someone else in the team has read it.

const ENTITIES = ["leanCanvas", "valueProposition", "impactModel"] as const;
type Entity = (typeof ENTITIES)[number];
const isEntity = (e: string): e is Entity => (ENTITIES as readonly string[]).includes(e);

/** seen: the text the person had in front of them. saved: it was already changed in the canvas. */
export type RethinkInput = {
  believed: string;
  learned: string;
  how: string;
  insightById: string;
  /** Whose page it was, and whether it said that everyone can read it. */
  me: string;
  open: boolean;
  changes: { field: string; seen: string; after: string; saved?: boolean }[];
};
export type RethinkResult = { ok: true; id: string } | { ok: false; error: "not_allowed" | "invalid" | "changed" | "account" | "opened" };

class Changed extends Error {}

/** The people in the team, without the agents. */
export async function teamOf(projectId: string): Promise<{ id: string; name: string | null }[]> {
  const [members, agents] = await Promise.all([
    prisma.projectMember.findMany({ where: { projectId, role: { not: "FOLLOWER" }, user: { deletedAt: null } }, orderBy: { joinedAt: "asc" }, select: { user: { select: { id: true, name: true } } } }),
    agentUserIds(),
  ]);
  return members.map((m) => m.user).filter((u) => !agents.has(u.id));
}

/** Writing changes the texts at once, so it takes the right to edit them; and a place in the team, since it pays. */
export async function mayRethink(projectId: string, userId: string | null | undefined): Promise<boolean> {
  return !!userId && (await isRealMember(projectId, userId)) && (await canEditProjectContent(projectId, userId));
}

/**
 * What a canvas box said before this person's latest change of it, if that is
 * under a week old and no rethink has been written since. Read from the
 * canvas's own history, never from the browser.
 */
export async function textBefore(project: { id: string; slug: string }, field: string, userId: string, db: Prisma.TransactionClient = prisma): Promise<string | null> {
  const target = parseProposableField(field);
  if (target?.entity !== "leanCanvas") return null;
  const key = target.key as (typeof LEAN_CANVAS_STORED_FIELDS)[number];
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const [canvas, versions, last] = await Promise.all([
    db.leanCanvas.findUnique({ where: { projectSlug: project.slug } }),
    db.leanCanvasVersion.findMany({ where: { projectSlug: project.slug }, orderBy: { createdAt: "desc" }, take: 60 }),
    db.rethink.findFirst({ where: { projectId: project.id }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
  ]);
  const at = versions.findIndex((v) => v[key] !== canvas?.[key]);
  const change = versions[at - 1];
  if (!change || change.savedById !== userId || change.createdAt < since || (last && change.createdAt <= last.createdAt)) return null;
  return versions[at][key]?.trim() ? versions[at][key] : null;
}

/** After a canvas box was saved: is it worth asking "Har ni tänkt om?" Never for a draft nobody had stood behind. */
export async function asksRethink(project: { id: string; slug: string }, field: string, before: { text: string | null; ownWords: boolean }, after: string | null, userId: string): Promise<boolean> {
  if (!before.ownWords || !bigChange(before.text, after)) return false;
  return (await mayRethink(project.id, userId)) && !!(await textBefore(project, `leanCanvas.${field}`, userId));
}

/** A box as it is before a save: its text, and whether a person has written or confirmed it. */
export async function boxBefore(project: { id: string; slug: string }, field: string): Promise<{ text: string | null; ownWords: boolean }> {
  const [read, provenance] = await Promise.all([loadProposableValues(project.id), getFieldProvenance(project.id, "leanCanvas")]);
  const p = provenance[field];
  return { text: read(`leanCanvas.${field}`), ownWords: p?.author !== "AI" || p.status === "VET" || !!p.confirmedByFounder || !!p.test };
}

export async function saveRethink(userId: string, slug: string, input: RethinkInput, texts: { title: (fields: string[]) => string }): Promise<RethinkResult> {
  const project = await prisma.project.findUnique({ where: { slug }, select: { id: true, slug: true, title: true, phase: true, removedAt: true, publishedAt: true } });
  if (input.me !== userId) return { ok: false, error: "account" };
  if (!project || project.removedAt || !(await mayRethink(project.id, userId))) return { ok: false, error: "not_allowed" };
  // Published since the page was opened: the person is told before it is read by everyone.
  if (project.publishedAt && input.open !== true) return { ok: false, error: "opened" };
  const believed = typeof input.believed === "string" ? input.believed.trim() : "";
  const learned = typeof input.learned === "string" ? input.learned.trim() : "";
  const how = RETHINK_HOW.find((h) => h === input.how) as RethinkHow | undefined;
  if (!believed || !learned || believed.length > MAX_WORDS || learned.length > MAX_WORDS || !how) return { ok: false, error: "invalid" };
  if (!Array.isArray(input.changes) || input.changes.length === 0 || input.changes.length > 20) return { ok: false, error: "invalid" };
  const team = await teamOf(project.id);
  if (!team.some((m) => m.id === userId) || !team.some((m) => m.id === input.insightById)) return { ok: false, error: "invalid" };

  const changes: (RethinkChange & { seen: string; saved: boolean; entity: Entity; key: string })[] = [];
  for (const c of input.changes) {
    const target = typeof c?.field === "string" ? parseProposableField(c.field) : null;
    if (!target || !isEntity(target.entity) || typeof c.seen !== "string" || typeof c.after !== "string") return { ok: false, error: "invalid" };
    const after = c.after.trim();
    if (!after || after.length > maxLengthFor(target) || !c.seen.trim() || changes.some((x) => x.field === c.field)) return { ok: false, error: "invalid" };
    const before = c.saved ? await textBefore(project, c.field, userId) : c.seen;
    if (before === null) return { ok: false, error: "changed" };
    if (before.trim() === after) return { ok: false, error: "invalid" };
    changes.push({ field: c.field, before, after, seen: c.seen, saved: !!c.saved, entity: target.entity, key: target.key });
  }

  const save = () => prisma.$transaction(async (tx) => {
    // One rethink at a time in a project, so that a change is told, and paid, once.
    const [{ phase: at }] = await tx.$queryRaw<{ phase: ProjectPhase }[]>`SELECT "phase" FROM "Project" WHERE "id" = ${project.id} FOR NO KEY UPDATE`;
    const now = new Date();
    const phase = cardPhaseFor(at) as ProjectPhase;
    const payKey = payKeyFor(phase, now);
    for (const c of changes) if (c.saved && (await textBefore(project, c.field, userId, tx)) !== c.before) throw new Changed();
    for (const entity of ENTITIES) {
      const mine = changes.filter((c) => c.entity === entity);
      if (!mine.length) continue;
      // Only over the texts the person saw: a colleague's newer words are never lost.
      const where = { projectSlug: slug, ...Object.fromEntries(mine.map((c) => [c.key, c.seen])) };
      const data = { ...Object.fromEntries(mine.map((c) => [c.key, c.after])), updatedById: userId };
      const { count } = entity === "leanCanvas" ? await tx.leanCanvas.updateMany({ where, data })
        : entity === "valueProposition" ? await tx.valueProposition.updateMany({ where, data })
        : await tx.impactModel.updateMany({ where, data });
      if (!count) throw new Changed();
      if (mine.every((c) => c.seen === c.after)) continue;
      if (entity === "leanCanvas") {
        const row = await tx.leanCanvas.findUniqueOrThrow({ where: { projectSlug: slug } });
        await tx.leanCanvasVersion.create({ data: { projectSlug: slug, savedById: userId, createdAt: now, ...Object.fromEntries(LEAN_CANVAS_STORED_FIELDS.map((f) => [f, row[f]])) } });
      } else if (entity === "valueProposition") {
        const row = await tx.valueProposition.findUniqueOrThrow({ where: { projectSlug: slug } });
        await tx.valuePropositionVersion.create({ data: { projectSlug: slug, savedById: userId, ...Object.fromEntries(VALUE_PROPOSITION_FIELDS.map((f) => [f, row[f]])) } });
      } else await snapshotImpactModel(tx, slug, userId);
    }
    const taken = await tx.rethink.findUnique({ where: { projectId_payKey: { projectId: project.id, payKey } }, select: { id: true } });
    const decision = await tx.projectDecision.create({ data: { projectId: project.id, phase, title: texts.title(changes.map((c) => c.field)).slice(0, 200), why: learned, decidedById: userId, createdAt: now } });
    return tx.rethink.create({
      data: {
        projectId: project.id, decisionId: decision.id, phase, believed, learned, how, createdAt: now,
        changes: changes.map(({ field, before, after }) => ({ field, before, after })),
        writtenById: userId, insightById: input.insightById,
        tokens: taken ? 0 : RETHINK_TOKENS, payKey: taken ? null : payKey,
      },
    });
  });

  let saved: Awaited<ReturnType<typeof save>>;
  try {
    saved = await save();
  } catch (e) {
    if (e instanceof Changed) return { ok: false, error: "changed" };
    throw e;
  }

  // The texts stand whether or not the rest could be told.
  try {
    for (const entity of ENTITIES) {
      const mine = changes.filter((c) => c.entity === entity && c.seen !== c.after);
      if (mine.length) await recordHumanEdits(project.id, entity, Object.fromEntries(mine.map((c) => [c.key, c.seen])), Object.fromEntries(mine.map((c) => [c.key, c.after])), userId);
    }
    const by = team.find((m) => m.id === userId)?.name ?? "Någon";
    for (const m of team.filter((m) => m.id !== userId)) {
      await createNotification({
        userId: m.id,
        type: "rethink_written",
        title: `${by} har tänkt om i ”${project.title}”`,
        body: m.id === input.insightById ? "Du står som den som kom med insikten." : "Läs och säg om du känner igen det.",
        url: rethinkHref(slug, saved.id),
      });
    }
  } catch (e) {
    logger.error("rethink: follow-up failed", { rethinkId: saved.id, error: String(e) });
  }
  return { ok: true, id: saved.id };
}

/** Has this phase already had the rethink that pays this month? */
export async function paidThisMonth(projectId: string, phase: ProjectPhase): Promise<boolean> {
  return (await prisma.rethink.count({ where: { projectId, payKey: payKeyFor(cardPhaseFor(phase) as ProjectPhase, new Date()) } })) > 0;
}

export const rethinkHref = (slug: string, id: string) => `/projects/${slug}/tankt-om/${id}`;

/** "Det stämmer": someone else in the team has read it, and the tokens are paid. Once. */
export async function readRethink(userId: string, id: string): Promise<{ ok: true; slug: string } | { ok: false; error: "not_allowed" | "gone" }> {
  const r = await prisma.rethink.findUnique({ where: { id }, include: { project: { select: { slug: true, title: true, removedAt: true } } } });
  if (!r || r.project.removedAt) return { ok: false, error: "not_allowed" };
  if (r.readAt) return { ok: false, error: "gone" };
  if (!mayRead(r, userId, (await teamOf(r.projectId)).some((m) => m.id === userId))) return { ok: false, error: "not_allowed" };
  const shares = rethinkShares(r);
  const paid = await prisma.$transaction(async (tx) => {
    const { count } = await tx.rethink.updateMany({ where: { id, readAt: null }, data: { readAt: new Date(), readById: userId } });
    if (!count) return false;
    for (const s of shares) {
      await awardTokens(tx, {
        userId: s.userId, projectSlug: r.project.slug, tokens: s.tokens,
        reason: { insight: "Vi tänkte om: kom med insikten", texts: "Vi tänkte om: skrev om texterna", both: "Vi tänkte om: insikten och texterna" }[s.part],
        idempotencyKey: `rethink:${id}:${s.userId}`,
      });
    }
    return true;
  });
  if (!paid) return { ok: false, error: "gone" };
  for (const s of shares) {
    await createNotification({ userId: s.userId, type: "rethink_read", title: `Du fick ${s.tokens} Tribe Tokens för att ni tänkte om i ”${r.project.title}”`, url: rethinkHref(r.project.slug, id) });
  }
  return { ok: true, slug: r.project.slug };
}

const person = { select: { id: true, name: true, image: true } } as const;
export type RethinkView = {
  id: string;
  phase: string;
  at: Date;
  believed: string;
  learned: string;
  how: RethinkHow;
  changes: RethinkChange[];
  writtenBy: { id: string; name: string | null; image: string | null };
  insightBy: { id: string; name: string | null; image: string | null };
  tokens: number;
  read: boolean;
  /** This person can read it now, so that the tokens are paid. */
  mine: boolean;
  /** Someone in the team other than those it pays. */
  readers: string[];
  decisionHref: string;
  openQuestions: number;
};

/** A project's rethinks this person may read, latest first: the same rule as for a decision's reasons. */
export async function loadRethinks(project: { id: string; slug: string }, userId: string | null, reader: WorkReader, id?: string): Promise<RethinkView[]> {
  const rows = await prisma.rethink.findMany({
    where: { projectId: project.id, ...(id ? { id } : {}) },
    orderBy: { createdAt: "desc" },
    include: { writtenBy: person, insightBy: person, decision: { select: { reactions: { where: { kind: { in: ["QUESTION", "OBJECTION"] }, answeredAt: null }, select: { id: true } } } } },
  });
  const seen = rows.filter((r) => reader.reads(r.createdAt));
  if (!seen.length) return [];
  const team = reader.inside ? await teamOf(project.id) : [];
  const inTeam = team.some((m) => m.id === userId);
  return seen.map((r) => ({
    id: r.id, phase: r.phase, at: r.createdAt, believed: r.believed, learned: r.learned, how: r.how,
    changes: r.changes as RethinkChange[],
    writtenBy: r.writtenBy, insightBy: r.insightBy, tokens: r.tokens, read: !!r.readAt,
    mine: !!userId && mayRead(r, userId, inTeam),
    readers: team.filter((m) => m.id !== r.writtenById && m.id !== r.insightById).map((m) => m.name ?? "?"),
    decisionHref: decisionHref(project.slug, { decisionId: r.decisionId }),
    openQuestions: r.decision.reactions.length,
  }));
}

/** Everything the form can change: the texts that say something, and the ones that build on them. */
export async function rethinkTexts(projectId: string, keys: string[]): Promise<Record<string, string>> {
  const read = await loadProposableValues(projectId);
  return Object.fromEntries(keys.flatMap((k) => {
    const [entity, field] = k.split(".");
    const v = isEntity(entity) && isProvenanceField(entity as ProvenanceEntity, field) ? read(k) : null;
    return v?.trim() ? [[k, v]] : [];
  }));
}
