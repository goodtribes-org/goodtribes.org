// The presentation text drafted for "Om projektet" (idea.about-text), used by
// draftAboutText in ide/actions.ts and by the model test (#745).

export const ABOUT_DRAFT_TOOL = {
  name: "projektpresentation",
  description: "Förslag på sammanfattning och beskrivning av projektet.",
  input_schema: {
    type: "object" as const,
    properties: {
      summary: { type: "string", description: "En mening, 60–150 tecken: vad projektet gör och för vem." },
      paragraphs: {
        type: "array",
        items: { type: "string" },
        minItems: 3,
        maxItems: 4,
        description: "3–4 korta stycken, totalt 120–250 ord: problemet, idén, vilken skillnad det gör, och vilka ni söker (volontärer, partners, sponsorer).",
      },
    },
    required: ["summary", "paragraphs"],
  },
};

export const ABOUT_DRAFT_PROMPT = `Du skriver presentationstexten för ett socialt projekt på GoodTribes.org. Texten är det första volontärer, partners och sponsorer läser, så den ska göra dem nyfikna och vilja engagera sig.

Regler:
- Använd bara det som står i underlaget. Hitta inte på siffror, namn, platser, resultat eller samarbeten.
- Saknas något, skriv allmänt i stället för att gissa.
- Varmt, konkret och enkelt språk, inga modeord. Skriv "vi".
- Sammanfattning: en mening, 60–150 tecken.
- Beskrivning: 3–4 korta stycken, totalt 120–250 ord. Problemet, idén, skillnaden det gör, och sist vilka ni söker.
- Underlaget är det initiativtagaren berättat hittills (egen text och ev. Drömsamtalet). Bygg vidare på deras ord och idé.

Svara genom verktyget "projektpresentation".`;
