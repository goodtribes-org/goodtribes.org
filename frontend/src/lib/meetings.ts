import { prisma } from "@/lib/prisma";
import { getProjectRole } from "@/lib/authz";
import { commonGateReason, getAiClientFor, type AiGateCommonReason } from "@/lib/aiMode";
import { AI_MODEL_FAST } from "@/lib/aiModels";
import { wrapUntrusted } from "@/lib/untrusted";
import { logger } from "@/lib/logger";
import { CATEGORY_ORDER } from "@/lib/kanbanCategories";
import { coerceMeetingSuggestions, MAX_CARD_SUGGESTIONS, MAX_DECISION_SUGGESTIONS } from "@/lib/meetingRules";

export * from "@/lib/meetingRules";

// Möten (#483, förslag 12). A meeting's notes → the coach suggests decisions
// for the timeline and cards for the board; a person approves each one.
// Charged to the project's AI credits like every other project AI call
// (Niklas, 2026-12-06). The coach only suggests (#291): nothing becomes a
// decision or a card until someone approves it, and every suggestion must
// quote the notes (checked in meetingRules.quoteIsInNotes).

// The meeting with its project, if the person is a real member (not a
// follower). Meetings and their notes are never shown to anyone else.
export async function meetingForMember(meetingId: string, userId: string) {
  if (typeof meetingId !== "string" || !meetingId) return null;
  const meeting = await prisma.projectMeeting.findUnique({
    where: { id: meetingId },
    select: { id: true, title: true, notes: true, createdById: true, project: { select: { id: true, slug: true, phase: true } } },
  });
  if (!meeting) return null;
  const role = await getProjectRole(meeting.project.id, userId);
  if (!role || role === "FOLLOWER") return null;
  return { ...meeting, role };
}

const SYSTEM = `Du läser anteckningar från ett möte i ett projekt på GoodTribes.org och föreslår vad som ska in i projektets tidslinje och på tavlan. En människa i projektet godkänner varje förslag för sig.

Regler:
- decisions: bara beslut som faktiskt togs på mötet enligt anteckningarna ("vi bestämde", "beslut:", "vi kör på …"). Inte idéer, förslag eller frågor som lämnades öppna. title: beslutet som en kort mening ("Piloten startar i Malmö i mars"). detail: varför, med anteckningarnas egna skäl, om de står där.
- cards: bara uppgifter som någon ska göra efter mötet. title: en uppmaning, högst ca 70 tecken ("Boka lokal för piloten"). detail: det som står om uppgiften, och vem som tog på sig den om det står. category: en av ${CATEGORY_ORDER.join(", ")}.
- quote: ordagrant de ord i anteckningarna som förslaget bygger på (kopiera, skriv inte om). Ett förslag utan stöd i texten ska inte med.
- Hitta aldrig på namn, datum, siffror eller platser som inte står i anteckningarna.
- Föreslå inte det som redan finns i listorna över projektets beslut och öppna uppgifter.
- Hellre färre och säkra förslag än många. Högst ${MAX_DECISION_SUGGESTIONS} beslut och ${MAX_CARD_SUGGESTIONS} uppgifter. Tomma listor är ett bra svar om mötet inte ledde till något.

Svara genom verktyget "fran_motet".`;

const TOOL = {
  name: "fran_motet",
  description: "Beslut och uppgifter som mötet ledde till.",
  input_schema: {
    type: "object" as const,
    properties: {
      decisions: {
        type: "array",
        items: {
          type: "object",
          properties: { title: { type: "string" }, detail: { type: "string" }, quote: { type: "string" } },
          required: ["title", "quote"],
        },
      },
      cards: {
        type: "array",
        items: {
          type: "object",
          properties: {
            title: { type: "string" },
            detail: { type: "string" },
            category: { type: "string", enum: CATEGORY_ORDER },
            quote: { type: "string" },
          },
          required: ["title", "category", "quote"],
        },
      },
    },
    required: ["decisions", "cards"],
  },
};

export type SuggestMeetingResult = { ok: true; count: number } | { ok: false; reason: AiGateCommonReason | "empty" | "failed" };

export async function suggestFromMeeting(meetingId: string, userId: string): Promise<SuggestMeetingResult> {
  const meeting = await meetingForMember(meetingId, userId);
  if (!meeting) return { ok: false, reason: "failed" };
  const notes = meeting.notes.trim();
  if (notes.length < 20) return { ok: false, reason: "empty" };

  const gate = await getAiClientFor({ task: "meeting.suggest", initiator: "USER", kind: "assist", userId, projectId: meeting.project.id, language: "project" });
  if (!gate.ok) return { ok: false, reason: commonGateReason(gate.reason) };

  const [project, decisions, cards, handled] = await Promise.all([
    prisma.project.findUnique({ where: { id: meeting.project.id }, select: { title: true } }),
    prisma.projectDecision.findMany({ where: { projectId: meeting.project.id }, orderBy: { createdAt: "desc" }, take: 40, select: { title: true } }),
    prisma.kanbanCard.findMany({ where: { projectSlug: meeting.project.slug, column: { not: "DONE" } }, orderBy: { updatedAt: "desc" }, take: 60, select: { title: true } }),
    // What this meeting already has, approved or turned down — never suggested again.
    prisma.meetingItem.findMany({ where: { meetingId, status: { not: "OPEN" } }, select: { kind: true, title: true } }),
  ]);
  const existing = {
    decisions: [...decisions.map((d) => d.title), ...handled.filter((h) => h.kind === "DECISION").map((h) => h.title)],
    cards: [...cards.map((c) => c.title), ...handled.filter((h) => h.kind === "CARD").map((h) => h.title)],
  };
  const list = (xs: string[]) => (xs.length ? xs.map((x) => `- ${x}`).join("\n") : "(inga)");
  const prompt = [
    `Projekt: ${project?.title ?? ""}`,
    `Möte: ${meeting.title}`,
    wrapUntrusted("Projektets beslut hittills", list(existing.decisions)),
    wrapUntrusted("Projektets öppna uppgifter", list(existing.cards)),
    wrapUntrusted("Anteckningar från mötet", notes),
  ].join("\n\n");

  let suggestions;
  try {
    const res = await gate.client.messages.create(
      { model: AI_MODEL_FAST, max_tokens: 2500, system: SYSTEM, tools: [TOOL], tool_choice: { type: "tool", name: TOOL.name }, messages: [{ role: "user", content: prompt }] },
      { timeout: 90_000, maxRetries: 1 },
    );
    const block = res.content.find((b) => b.type === "tool_use");
    suggestions = coerceMeetingSuggestions(block && block.type === "tool_use" ? block.input : null, notes, existing);
  } catch (err) {
    logger.error("meeting suggestions failed", { meetingId, error: err instanceof Error ? err.message : String(err) });
    return { ok: false, reason: "failed" };
  }

  // A new run replaces the coach's suggestions nobody has handled yet; what
  // people approved, turned down or added themselves stays.
  await prisma.$transaction([
    prisma.meetingItem.deleteMany({ where: { meetingId, status: "OPEN", fromCoach: true } }),
    prisma.meetingItem.createMany({
      data: suggestions.map((s) => ({ meetingId, kind: s.kind, title: s.title, detail: s.detail, category: s.category, quote: s.quote, fromCoach: true })),
    }),
    prisma.projectMeeting.update({ where: { id: meetingId }, data: { suggestedAt: new Date() } }),
  ]);
  return { ok: true, count: suggestions.length };
}
