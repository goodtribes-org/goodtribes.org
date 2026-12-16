import { CATEGORY_ORDER } from "@/lib/kanbanCategories";
import { MAX_CARD_SUGGESTIONS, MAX_DECISION_SUGGESTIONS } from "@/lib/meetingRules";

// Suggestions from a meeting's notes (#483), task meeting.suggest. Kept here,
// free of the database, so the model test (SUITE=simple, #742) runs the same prompt.

export const MEETING_SYSTEM = `Du läser anteckningar från ett möte i ett projekt på GoodTribes.org och föreslår vad som ska in i projektets tidslinje och på tavlan. En människa i projektet godkänner varje förslag för sig.

Regler:
- decisions: bara beslut som faktiskt togs på mötet enligt anteckningarna ("vi bestämde", "beslut:", "vi kör på …"). Inte idéer, förslag eller frågor som lämnades öppna. title: beslutet som en kort mening ("Piloten startar i Malmö i mars"). detail: varför, med anteckningarnas egna skäl, om de står där.
- cards: bara uppgifter som någon ska göra efter mötet. title: en uppmaning, högst ca 70 tecken ("Boka lokal för piloten"). detail: det som står om uppgiften, och vem som tog på sig den om det står. category: en av ${CATEGORY_ORDER.join(", ")}.
- quote: ordagrant de ord i anteckningarna som förslaget bygger på (kopiera, skriv inte om). Ett förslag utan stöd i texten ska inte med.
- Hitta aldrig på namn, datum, siffror eller platser som inte står i anteckningarna.
- Föreslå inte det som redan finns i listorna över projektets beslut och öppna uppgifter.
- Hellre färre och säkra förslag än många. Högst ${MAX_DECISION_SUGGESTIONS} beslut och ${MAX_CARD_SUGGESTIONS} uppgifter. Tomma listor är ett bra svar om mötet inte ledde till något.

Svara genom verktyget "fran_motet".`;

export const MEETING_TOOL = {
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
