import { getAiClientFor } from "@/lib/aiMode";
import { wrapUntrusted } from "@/lib/untrusted";
import { AI_MODEL_FAST, responseText } from "@/lib/aiModels";

// userId rate-limits like every other AI call site (inside getAiClientFor) —
// this runs on every kanban card creation, not behind a dedicated "ask AI"
// button, so a very active team could otherwise rack up one Anthropic call
// per task with no cap at all. Rate-limited out means "no estimate this
// time", same graceful degradation as AI being unconfigured — never blocks
// the card from being created. Same for a project whose AI mode is MANUAL.
// An estimate is a suggestion next to the human's own hours, so it counts
// as "assist" (allowed in AGENT and ASSIST).
export async function estimateTask(
  title: string,
  description: string | null,
  userId: string,
  projectId: string | null,
): Promise<{ hours: number; confidence: "low" | "medium" | "high"; reasoning: string } | null> {
  const gate = await getAiClientFor({ task: "kanban.task-estimate", initiator: "USER", kind: "assist", userId, projectId });
  if (!gate.ok) return null;
  const { client } = gate;
  try {
    const response = await client.messages.create({
      // Downgraded from claude-sonnet-4-6 2026-09-29: short structured
      // estimate (hours/confidence/reasoning), runs on every card creation
      // with no dedicated button — Haiku is sufficient and much cheaper
      // for this volume.
      model: AI_MODEL_FAST,
      max_tokens: 200,
      system:
        'Du är en erfaren projektledare. Analysera följande arbetsuppgift och uppskatta hur många timmar den tar att slutföra för en kompetent person. Returnera ENBART giltig JSON utan markdown-formatering: { "hours": number, "confidence": "low|medium|high", "reasoning": string }',
      messages: [
        {
          role: "user",
          content: wrapUntrusted("uppgiften", "Uppgift: " + title + (description ? "\n\nBeskrivning: " + description : "")),
        },
      ],
    });
    const text =
      responseText(response) || null;
    if (!text) return null;
    const parsed = JSON.parse(text.trim());
    if (
      typeof parsed.hours !== "number" ||
      !["low", "medium", "high"].includes(parsed.confidence) ||
      typeof parsed.reasoning !== "string"
    ) {
      return null;
    }
    return {
      hours: parsed.hours,
      confidence: parsed.confidence as "low" | "medium" | "high",
      reasoning: parsed.reasoning,
    };
  } catch {
    return null;
  }
}
