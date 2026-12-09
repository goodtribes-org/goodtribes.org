import { DISPLAY_PHASES } from "@/lib/projectPhase";
import { PROPOSABLE_DOCUMENTS, PROPOSABLE_ENTITIES, parseProposableField, type ProposableEntity } from "@/lib/proposableFields";

// Det som väntar per fas (#597, epic #599), the pure part: proposed changes
// and open comment threads counted per field, per document and per phase.
// Fields map to documents and documents to phases through the one registry
// (lib/proposableFields.ts), so a new document joins by being listed there.

export type PendingCount = { proposals: number; comments: number; firstProposalId: string | null; firstThreadId: string | null };
export type DocumentPending = PendingCount & { entity: ProposableEntity };
// phase null = the project's own texts (summary, description), outside any phase.
export type PhasePending = { phase: string | null; documents: DocumentPending[]; proposals: number; comments: number };

const empty = (): PendingCount => ({ proposals: 0, comments: 0, firstProposalId: null, firstThreadId: null });

function add(into: PendingCount, from: PendingCount) {
  into.proposals += from.proposals;
  into.comments += from.comments;
  into.firstProposalId ??= from.firstProposalId;
  into.firstThreadId ??= from.firstThreadId;
}

// Rows come oldest first, so "first" is the one that has waited longest.
// Fields the registry doesn't know are left out.
export function countByField(proposals: { id: string; field: string }[], openThreads: { id: string; field: string }[]): Map<string, PendingCount> {
  const out = new Map<string, PendingCount>();
  const at = (field: string) => {
    if (!parseProposableField(field)) return null;
    if (!out.has(field)) out.set(field, empty());
    return out.get(field)!;
  };
  for (const r of proposals) {
    const c = at(r.field);
    if (c) add(c, { ...empty(), proposals: 1, firstProposalId: r.id });
  }
  for (const r of openThreads) {
    const c = at(r.field);
    if (c) add(c, { ...empty(), comments: 1, firstThreadId: r.id });
  }
  return out;
}

export function phaseOfEntity(entity: ProposableEntity): string | null {
  return PROPOSABLE_DOCUMENTS[entity].phase;
}

const PHASE_ORDER: (string | null)[] = [null, ...DISPLAY_PHASES.map((p) => p.value)];

// The project's own texts first, then the phases in the journey's order;
// within a phase, documents in the registry's order. Only what has something.
export function groupByPhase(byField: Map<string, PendingCount>): PhasePending[] {
  const docs = new Map<ProposableEntity, DocumentPending>();
  for (const [field, c] of byField) {
    const target = parseProposableField(field);
    if (!target) continue;
    if (!docs.has(target.entity)) docs.set(target.entity, { entity: target.entity, ...empty() });
    add(docs.get(target.entity)!, c);
  }
  return PHASE_ORDER.flatMap((phase) => {
    const documents = PROPOSABLE_ENTITIES.filter((e) => phaseOfEntity(e) === phase && docs.has(e)).map((e) => docs.get(e)!);
    if (!documents.length) return [];
    return [{ phase, documents, proposals: documents.reduce((n, d) => n + d.proposals, 0), comments: documents.reduce((n, d) => n + d.comments, 0) }];
  });
}

// A field's own count, for the marker next to it: "1 förslag · 2 kommentarer".
export function forEntity(byField: Map<string, PendingCount>, entity: ProposableEntity): Map<string, PendingCount> {
  return new Map([...byField].filter(([field]) => field.startsWith(`${entity}.`)));
}
