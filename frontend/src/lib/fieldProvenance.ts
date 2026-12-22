import { Prisma, type FieldAuthor, type FieldKnowledgeStatus } from "@prisma/client";
import { logToolWork } from "@/lib/toolWork";
import { logger } from "@/lib/logger";
import { confirmationUndoneBy, readTests, sourcesAfterTextChange, sourcesWithTest, sourcesWithoutTest, textHash, normalizeText, METHOD_MAX, type FieldTest, type TestOutcome } from "@/lib/fieldTestRules";
import { prisma } from "@/lib/prisma";
import { LEAN_CANVAS_FIELDS } from "@/app/[locale]/projects/[slug]/(workspace)/lean-canvas/fields";
import { VALUE_PROPOSITION_FIELDS } from "@/app/[locale]/projects/[slug]/(workspace)/value-proposition/fields";
import { IMPACT_MODEL_FIELDS } from "@/app/[locale]/projects/[slug]/(workspace)/impact-model/fields";

// Every field whose provenance (vet/antar, who wrote it, sources) is
// tracked, keyed by entity. The entity key is what's stored in
// FieldProvenance.entity; the field names are the model's column names.
export const PROVENANCE_FIELDS = {
  project: ["title", "summary", "description", "category", "tags", "sdgGoals"],
  leanCanvas: LEAN_CANVAS_FIELDS,
  valueProposition: VALUE_PROPOSITION_FIELDS,
  impactModel: IMPACT_MODEL_FIELDS,
} as const satisfies Record<string, readonly string[]>;

export type ProvenanceEntity = keyof typeof PROVENANCE_FIELDS;

export function isProvenanceField(entity: string, field: string): entity is ProvenanceEntity {
  return (
    Object.prototype.hasOwnProperty.call(PROVENANCE_FIELDS, entity) &&
    (PROVENANCE_FIELDS[entity as ProvenanceEntity] as readonly string[]).includes(field)
  );
}

export type ProvenanceInfo = {
  status: FieldKnowledgeStatus;
  author: FieldAuthor;
  /** The person's own words carried over from Drömguiden, not yet changed or confirmed (#767, L2). */
  fromGuide?: boolean;
  /** The initiativtagare said the words are right ("Ja, det stämmer"). Still an
   * assumption until tested (Niklas, 19 Dec); goes when the text changes. */
  confirmedByFounder?: boolean;
  /** The test recorded for a version of the text (Testat only while the text is that version). */
  test?: FieldTest;
  /** The test of an earlier version, kept as a reference after the text changed. */
  earlierTest?: FieldTest;
};

// Drömguiden's answers carried into the canvas are marked in sources, so the
// box can say "Dina ord från Drömguiden" until the person changes or confirms them.
export const GUIDE_SOURCE_NOTE = "dreamGuide";
export const GUIDE_SOURCES = [{ note: GUIDE_SOURCE_NOTE }];
function hasNote(sources: unknown, note: string): boolean {
  return Array.isArray(sources) && sources.some((s) => !!s && typeof s === "object" && (s as { note?: unknown }).note === note);
}
export function isFromGuide(sources: unknown): boolean {
  return hasNote(sources, GUIDE_SOURCE_NOTE);
}
// "Ja, det stämmer" on Hem: the founder confirmed the wording, which keeps the
// field an assumption (Antagande, bekräftat) rather than making it known.
export const FOUNDER_CONFIRMED_NOTE = "founderConfirmed";
export function isFounderConfirmed(sources: unknown): boolean {
  return hasNote(sources, FOUNDER_CONFIRMED_NOTE);
}
/** Sources without the guide's and the confirmation's markers (real sources
 * stay); a current test becomes the earlier version's. For changed words. */
export function withoutMarkers(sources: unknown): Prisma.InputJsonValue | typeof Prisma.DbNull {
  const rest = sourcesAfterTextChange(sources, [GUIDE_SOURCE_NOTE, FOUNDER_CONFIRMED_NOTE]);
  return rest.length ? (rest as Prisma.InputJsonValue) : Prisma.DbNull;
}

// Documents whose content a confirmation is about (Blueprint: an approval
// never carries over to a changed version of the material).
const CONFIRMED_CONTENT: ReadonlySet<ProvenanceEntity> = new Set(["leanCanvas", "valueProposition", "impactModel"]);

type FieldValue = string | string[] | number[] | null | undefined;

function isEmpty(value: FieldValue): boolean {
  if (value == null) return true;
  if (Array.isArray(value)) return value.length === 0;
  return value.trim() === "";
}

function sameValue(a: FieldValue, b: FieldValue): boolean {
  if (isEmpty(a) && isEmpty(b)) return true;
  if (Array.isArray(a) || Array.isArray(b)) return JSON.stringify(a ?? []) === JSON.stringify(b ?? []);
  return (a ?? "").trim() === (b ?? "").trim();
}

// ─── The rule: AI never overwrites a human ──────────────────────────────────

// AI may write a field only if it's empty, or if its current content is an
// untouched AI draft. A field with content but no provenance row predates
// provenance tracking and counts as human-written. Anything else must be
// offered as a suggestion next to the field instead.
export function canAiWrite(currentValue: FieldValue, provenance: ProvenanceInfo | null | undefined): boolean {
  if (isEmpty(currentValue)) return true;
  return provenance?.author === "AI";
}

// What a human edit does to a field's provenance: editing an AI draft makes
// it AI_EDITED, anything else is USER. An edit never makes an assumption
// known; a new row starts ANTAR. In a document's content (canvas, value
// proposition, impact model) a confirmation holds for the version it was
// given, so an edit puts a known field back to ANTAR (#767, Blueprint
// "Förverkliga"). Project metadata (tags, SDGs, summary) keeps its status.
export function provenanceAfterHumanEdit(previous: ProvenanceInfo | null | undefined, entity?: ProvenanceEntity): ProvenanceInfo {
  const author: FieldAuthor = previous?.author === "AI" || previous?.author === "AI_EDITED" ? "AI_EDITED" : "USER";
  const resets = entity !== undefined && CONFIRMED_CONTENT.has(entity);
  return { author, status: resets ? "ANTAR" : (previous?.status ?? "ANTAR") };
}

// ─── Reading and writing ────────────────────────────────────────────────────

export async function getFieldProvenance(
  projectId: string,
  entity: ProvenanceEntity,
): Promise<Record<string, ProvenanceInfo>> {
  const rows = await prisma.fieldProvenance.findMany({
    where: { projectId, entity },
    select: { field: true, status: true, author: true, sources: true },
  });
  return Object.fromEntries(rows.map((r) => [r.field, { status: r.status, author: r.author, ...(isFromGuide(r.sources) ? { fromGuide: true } : {}), ...(isFounderConfirmed(r.sources) ? { confirmedByFounder: true } : {}), ...readTests(r.sources) }]));
}

// Call after a human saves one or more fields. Only fields whose value
// actually changed are recorded — saving a form that also re-submits
// untouched fields must not turn someone else's AI draft into "USER".
export async function recordHumanEdits(
  projectId: string,
  entity: ProvenanceEntity,
  // The row as it was before the save — may be the whole model row; only
  // the keys present in `after` are compared.
  before: Readonly<Record<string, unknown>> | null,
  after: Record<string, FieldValue>,
  userId: string,
): Promise<void> {
  const changed = Object.keys(after).filter(
    (field) => isProvenanceField(entity, field) && !sameValue(before?.[field] as FieldValue, after[field]),
  );
  if (changed.length === 0) return;
  const beforeValue = (field: string) => before?.[field] as FieldValue;

  const existing = await getFieldProvenance(projectId, entity);
  const rows = await prisma.fieldProvenance.findMany({ where: { projectId, entity, field: { in: changed } }, select: { field: true, sources: true, updatedById: true } });
  const rawSources = Object.fromEntries(rows.map((r) => [r.field, r.sources]));
  const confirmedBy = Object.fromEntries(rows.map((r) => [r.field, r.updatedById]));
  // Boxes that were Antagande or Testat and now become an Utkast (#913).
  const undone = CONFIRMED_CONTENT.has(entity)
    ? changed.flatMap((field) => {
        const previous = beforeValue(field);
        const was = confirmationUndoneBy(previous, after[field] as FieldValue, existing[field]);
        return was && typeof previous === "string" ? [{ field, was, before: previous, confirmedById: confirmedBy[field] ?? null }] : [];
      })
    : [];
  await prisma.$transaction(
    changed.map((field) => {
      const prev = existing[field];
      const next = provenanceAfterHumanEdit(prev, entity);
      return prisma.fieldProvenance.upsert({
        where: { projectId_entity_field: { projectId, entity, field } },
        create: { projectId, entity, field, author: next.author, status: next.status, updatedById: userId },
        // Changed words are no longer "from Drömguiden" or confirmed as they were.
        update: { author: next.author, status: next.status, updatedById: userId, ...(prev?.fromGuide || prev?.confirmedByFounder || prev?.test ? { sources: withoutMarkers(rawSources[field]) } : {}) },
      });
    }),
  );
  // A human edit is work in the tool — counts in the project's pulse.
  await logToolWork(projectId, userId, entity);
  if (undone.length) {
    try {
      const { notifyConfirmationsUndone } = await import("@/lib/confirmedFieldChange");
      await notifyConfirmationsUndone(projectId, entity as "leanCanvas" | "valueProposition" | "impactModel", userId, undone);
    } catch (err) {
      // The save stands whether or not the team could be told.
      logger.error("notifyConfirmationsUndone failed", { projectId, entity, error: String(err) });
    }
  }
}

// Call when AI writes a field (always after checking canAiWrite). status
// is VET only for what the user themselves said; anything AI inferred is
// ANTAR.
export async function recordAiWrite(
  db: Prisma.TransactionClient | typeof prisma,
  params: {
    projectId: string;
    entity: ProvenanceEntity;
    field: string;
    status: FieldKnowledgeStatus;
    sources?: Prisma.InputJsonValue;
  },
): Promise<void> {
  const { projectId, entity, field, status, sources } = params;
  if (!isProvenanceField(entity, field)) throw new Error(`Unknown provenance field ${entity}.${field}`);
  // A test of the words the AI replaces stays as the earlier version's.
  const prev = await db.fieldProvenance.findUnique({ where: { projectId_entity_field: { projectId, entity, field } }, select: { sources: true } });
  const earlier = sourcesAfterTextChange(prev?.sources).filter((s) => s && typeof s === "object" && (s as { note?: unknown }).note === "earlierTest");
  const merged = earlier.length ? ([...(Array.isArray(sources) ? sources : sources ? [sources] : []), ...earlier] as Prisma.InputJsonValue) : sources;
  await db.fieldProvenance.upsert({
    where: { projectId_entity_field: { projectId, entity, field } },
    create: { projectId, entity, field, status, author: "AI", sources: merged, updatedById: null },
    update: { status, author: "AI", sources: merged, updatedById: null },
  });
}

export async function setFieldKnowledgeStatus(
  projectId: string,
  entity: ProvenanceEntity,
  field: string,
  status: FieldKnowledgeStatus,
  userId: string,
): Promise<void> {
  if (!isProvenanceField(entity, field)) throw new Error(`Unknown provenance field ${entity}.${field}`);
  // A field with no row yet was written by a human before tracking began.
  await prisma.fieldProvenance.upsert({
    where: { projectId_entity_field: { projectId, entity, field } },
    create: { projectId, entity, field, status, author: "USER", updatedById: userId },
    update: { status, updatedById: userId },
  });
  // Confirmed: the words are now the person's stand, not only "from
  // Drömguiden". Only the guide's marker goes; real sources stay.
  if (status === "VET") {
    await prisma.fieldProvenance.updateMany({
      where: { projectId, entity, field, sources: { equals: GUIDE_SOURCES } },
      data: { sources: Prisma.DbNull },
    });
  }
}

// "Ja, det stämmer" (Hem): the founder stands behind the words, which stay an
// assumption until tested. The guide's marker goes; real sources stay.
export async function confirmFieldAsFounder(projectId: string, entity: ProvenanceEntity, field: string, userId: string): Promise<void> {
  if (!isProvenanceField(entity, field)) throw new Error(`Unknown provenance field ${entity}.${field}`);
  const row = await prisma.fieldProvenance.findUnique({ where: { projectId_entity_field: { projectId, entity, field } }, select: { sources: true } });
  const rest = withoutMarkers(row?.sources);
  const sources = [...(Array.isArray(rest) ? rest : []), { note: FOUNDER_CONFIRMED_NOTE }] as Prisma.InputJsonValue;
  await prisma.fieldProvenance.upsert({
    where: { projectId_entity_field: { projectId, entity, field } },
    create: { projectId, entity, field, status: "ANTAR", author: "USER", sources, updatedById: userId },
    update: { status: "ANTAR", sources, updatedById: userId },
  });
}

// ─── Tests (Testat) ─────────────────────────────────────────────────────────

const TESTABLE: ReadonlySet<ProvenanceEntity> = CONFIRMED_CONTENT;

/** The text of a document field as it is now, for hashing the tested version. */
async function currentFieldText(projectId: string, entity: ProvenanceEntity, field: string): Promise<string | null> {
  const project = await prisma.project.findUnique({ where: { id: projectId }, select: { slug: true } });
  if (!project) return null;
  const where = { projectSlug: project.slug };
  const row =
    entity === "leanCanvas"
      ? await prisma.leanCanvas.findUnique({ where })
      : entity === "valueProposition"
        ? await prisma.valueProposition.findUnique({ where })
        : entity === "impactModel"
          ? await prisma.impactModel.findUnique({ where })
          : null;
  const v = (row as Record<string, unknown> | null)?.[field];
  return typeof v === "string" ? v : null;
}

export class FieldTestError extends Error {}

/**
 * Records that the field's current text was tested (Testat). The result
 * holds for this version only. Testing a draft also confirms it: the team
 * tested it as its assumption.
 */
export async function recordFieldTest(
  projectId: string,
  entity: ProvenanceEntity,
  field: string,
  params: { outcome: TestOutcome; method: string },
  userId: string,
): Promise<FieldTest> {
  if (!isProvenanceField(entity, field) || !TESTABLE.has(entity)) throw new FieldTestError("not_testable");
  const method = normalizeText(params.method).slice(0, METHOD_MAX);
  if (!method) throw new FieldTestError("method_required");
  const text = await currentFieldText(projectId, entity, field);
  if (!normalizeText(text)) throw new FieldTestError("empty");
  const test: FieldTest = { outcome: params.outcome, method, at: new Date().toISOString(), hash: textHash(text) };
  const row = await prisma.fieldProvenance.findUnique({ where: { projectId_entity_field: { projectId, entity, field } }, select: { sources: true, author: true } });
  const sources = sourcesWithTest(row?.sources, test) as Prisma.InputJsonValue;
  await prisma.fieldProvenance.upsert({
    where: { projectId_entity_field: { projectId, entity, field } },
    create: { projectId, entity, field, status: "VET", author: "USER", sources, updatedById: userId },
    update: { status: "VET", sources, updatedById: userId, ...(row?.author === "AI" ? { author: "AI_EDITED" as const } : {}) },
  });
  await logToolWork(projectId, userId, entity);
  return test;
}

/** Undo a recorded test (it was recorded by mistake). Earlier tests stay. */
export async function removeFieldTest(projectId: string, entity: ProvenanceEntity, field: string, userId: string): Promise<void> {
  if (!isProvenanceField(entity, field)) throw new FieldTestError("not_testable");
  const row = await prisma.fieldProvenance.findUnique({ where: { projectId_entity_field: { projectId, entity, field } }, select: { sources: true } });
  if (!row) return;
  const rest = sourcesWithoutTest(row.sources);
  await prisma.fieldProvenance.update({
    where: { projectId_entity_field: { projectId, entity, field } },
    data: { sources: rest.length ? (rest as Prisma.InputJsonValue) : Prisma.DbNull, updatedById: userId },
  });
}
