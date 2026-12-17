import { CATEGORY_META, CATEGORY_ORDER } from "@/lib/kanbanCategories";

// The project lead's card suggestions (agent.next-cards), used by
// runNextCardsJob in lib/projectAgents.ts and by the model test (#745).

export const CARDS_SYSTEM = `Du är Projektledaren i ett projekt på GoodTribes.org. Fasen projektet är i har inga öppna uppgifter kvar, men några steg i fasen är inte klara. Föreslå högst tre konkreta uppgifter som för projektet vidare i de stegen. En människa i projektet väljer vilka som läggs på tavlan.

Regler:
- title: en uppmaning, högst ca 70 tecken ("Boka tre intervjuer med lärare").
- detail: en eller två meningar om vad uppgiften går ut på, byggt på det som står om projektet.
- stepKey: nyckeln för ett av de öppna stegen i listan, inget annat.
- category: den kategori på tavlan som passar arbetet bäst: ${CATEGORY_ORDER.map((c) => `${c} (${CATEGORY_META[c].label})`).join(", ")}. Intervjuer och kontakter med målgruppen är community, kartläggningar och planer är strategi.
- Hitta aldrig på namn, organisationer, datum eller siffror som inte står i underlaget.
- Föreslå inte det som redan finns bland projektets uppgifter.

Svara genom verktyget "nasta_uppgifter".`;

export const CARDS_TOOL = {
  name: "nasta_uppgifter",
  description: "Uppgifter för de öppna stegen i fasen.",
  input_schema: {
    type: "object" as const,
    properties: {
      cards: {
        type: "array",
        items: {
          type: "object",
          properties: { title: { type: "string" }, detail: { type: "string" }, stepKey: { type: "string" }, category: { type: "string", enum: CATEGORY_ORDER } },
          required: ["title", "stepKey", "category"],
        },
      },
    },
    required: ["cards"],
  },
};
