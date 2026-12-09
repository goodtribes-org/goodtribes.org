import { LEAN_CANVAS_FIELDS } from "@/app/[locale]/projects/[slug]/(workspace)/lean-canvas/fields";
import { VALUE_PROPOSITION_FIELDS } from "@/app/[locale]/projects/[slug]/(workspace)/value-proposition/fields";
import { IMPACT_MODEL_FIELDS } from "@/app/[locale]/projects/[slug]/(workspace)/impact-model/fields";

// Kommentera och föreslå, steg 1 (#594, epic #599): every project text a
// proposed change (ProjectRevision, #290) can point at, as "<entity>.<field>".
// Pure — reading and writing the values lives in lib/proposableFieldStore.ts,
// which writes an accepted proposal exactly like the document's own save.

export const PROPOSABLE_DOCUMENTS = {
  project: { fields: ["summary", "description"], page: "", phase: null, maxLength: 20_000 },
  leanCanvas: { fields: LEAN_CANVAS_FIELDS, page: "/lean-canvas", phase: "IDEA", maxLength: 2_000 },
  valueProposition: { fields: VALUE_PROPOSITION_FIELDS, page: "/value-proposition", phase: "PILOT", maxLength: 2_000 },
  impactModel: { fields: IMPACT_MODEL_FIELDS, page: "/impact-model", phase: "PILOT", maxLength: 2_000 },
  launchPlan: { fields: ["targetAudience", "howToReach", "positioning", "budgetOverview", "whoPays", "successMetrics"], page: "/launch-plan", phase: "PRODUCTION", maxLength: 4_000 },
  pilotEvaluation: { fields: ["successCriteria", "executionNotes", "resultsSummary"], page: "/pilot-evaluation", phase: "PRODUCTION", maxLength: 4_000 },
  establishmentPlan: { fields: ["scaledProcessNotes", "supporterBaseNotes"], page: "/establishment-plan", phase: "ESTABLISH", maxLength: 4_000 },
  scalingPlan: { fields: ["goals", "geographies", "capitalPlan", "teamOrLicenseModel", "coreFixed", "coreAdaptable"], page: "/scaling-plan", phase: "SCALE", maxLength: 4_000 },
  impactFollowup: { fields: ["story", "voiceQuote", "voiceWho", "externalVerificationNotes", "celebrationNotes"], page: "/impact-followup", phase: "IMPACT", maxLength: 4_000 },
} as const satisfies Record<string, { fields: readonly string[]; page: string; phase: string | null; maxLength: number }>;

export type ProposableEntity = keyof typeof PROPOSABLE_DOCUMENTS;
export type DocumentEntity = Exclude<ProposableEntity, "project">;

export const PROPOSABLE_ENTITIES = Object.keys(PROPOSABLE_DOCUMENTS) as ProposableEntity[];
export const DOCUMENT_ENTITIES = PROPOSABLE_ENTITIES.filter((e): e is DocumentEntity => e !== "project");

// Where a draft from an assistant can be marked Antagande (FieldProvenance).
// The phase plans have no provenance yet, so an assistant only proposes there.
export const DRAFTABLE_ENTITIES = ["leanCanvas", "valueProposition", "impactModel"] as const satisfies readonly DocumentEntity[];

export type RevisionTarget =
  | { entity: "project"; key: "summary" | "description" }
  | { entity: DocumentEntity; key: string };

export function parseProposableField(field: string): RevisionTarget | null {
  const [entity, key, ...rest] = field.split(".");
  if (rest.length || !key || !Object.prototype.hasOwnProperty.call(PROPOSABLE_DOCUMENTS, entity)) return null;
  const doc = PROPOSABLE_DOCUMENTS[entity as ProposableEntity];
  if (!(doc.fields as readonly string[]).includes(key)) return null;
  return entity === "project" ? { entity, key: key as "summary" | "description" } : { entity: entity as DocumentEntity, key };
}

export const fieldKey = (t: RevisionTarget) => `${t.entity}.${t.key}`;

export function maxLengthFor(t: RevisionTarget): number {
  return t.entity === "project" ? (t.key === "summary" ? 500 : 20_000) : PROPOSABLE_DOCUMENTS[t.entity].maxLength;
}

export function documentPage(entity: ProposableEntity): string {
  return PROPOSABLE_DOCUMENTS[entity].page;
}
