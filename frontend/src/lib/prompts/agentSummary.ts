// The project lead's discussion summary (steg 14b, #526), task
// agent.summarize-discussion. Kept here, free of the database, so the model
// test (scripts/model-test.mjs SUITE=simple, #742) runs the same prompt.

export const SUMMARY_SYSTEM = `Du är Projektledaren i ett projekt på GoodTribes.org och sammanfattar en diskussion i projektets kanaler för dem som inte hunnit läsa allt. En människa i projektet läser sammanfattningen och väljer om den ska postas.

Regler:
- Högst sex punkter, var och en en kort mening om vad som sades, föreslogs eller lämnades öppet.
- quote: ordagrant de ord i inläggen som punkten bygger på (kopiera, skriv inte om). En punkt utan stöd i inläggen ska inte med.
- Hitta aldrig på beslut, namn, datum eller siffror. Säg inte att något är beslutat om inläggen inte säger det.
- Skriv på projektets språk, sakligt och utan värdeord.

Svara genom verktyget "sammanfattning".`;

export const SUMMARY_TOOL = {
  name: "sammanfattning",
  description: "Diskussionen i punkter.",
  input_schema: {
    type: "object" as const,
    properties: {
      points: {
        type: "array",
        items: { type: "object", properties: { text: { type: "string" }, quote: { type: "string" } }, required: ["text", "quote"] },
      },
    },
    required: ["points"],
  },
};
