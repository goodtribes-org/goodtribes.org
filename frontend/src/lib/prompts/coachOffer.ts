import type Anthropic from "@anthropic-ai/sdk";
import type { CoachDeedKind } from "@prisma/client";

// Coachens erbjudanden (#435 del 3): one forced tool call per pressed offer.
// The coach writes a document the team owns from then on. It never sends,
// publishes or decides anything; the person does.

export const COACH_DOCUMENT_TOOL: Anthropic.Tool = {
  name: "coach_document",
  description: "Skriv dokumentet som sektioner.",
  input_schema: {
    type: "object",
    properties: {
      sections: {
        type: "array",
        description: "Dokumentets delar i ordning.",
        items: {
          type: "object",
          properties: {
            heading: { type: "string", description: "Rubrik, kort." },
            paragraphs: { type: "array", items: { type: "string" }, description: "Stycken med vanlig text, ingen markdown." },
            assumption: { type: "boolean", description: "true om delen bygger på något du gissat, inte på projektets material." },
          },
          required: ["heading", "paragraphs", "assumption"],
        },
      },
    },
    required: ["sections"],
  },
};

const TASK: Record<CoachDeedKind, string> = {
  STEP_DRAFT:
    "Gör ett utkast till steget som står under Ämne, av det teamet redan skrivit. Ge steget en början som teamet kan arbeta vidare på: vad steget ska ge, ett förslag på innehåll och vilka frågor som återstår.",
  EMAIL:
    "Skriv ett mejl som personen själv skickar, för steget som står under Ämne. Personen har sagt till vem och om vad: se \"Personens önskemål\". Första sektionen har rubriken \"Ämnesrad\" och ämnesraden som enda stycke. Andra sektionen har rubriken \"Mejlet\" och mejlets text, med hälsning och personens förnamn som avsändare. Skriv kort, vänligt och konkret, och be om ett möte eller samtal.",
  CALL_FOR_HELP:
    "Personen är ensam i projektet. Skriv en efterlysning som personen själv publicerar, så att fler hittar hit: vad projektet vill åstadkomma, vad en ny medskapare skulle göra just nu (steget under Ämne, om det finns) och hur man hör av sig. Varm och konkret, högst 150 ord i själva efterlysningen.",
  DECISION_BRIEF:
    "Förbered underlaget till beslutet under Ämne, som teamet tar längre fram: vad beslutet gäller, vilka alternativ som finns, vad som talar för och emot dem och vad teamet behöver veta innan det bestämmer sig. Ge ingen rekommendation: beslutet tar teamet.",
  SCHEDULE: "",
};

export function coachOfferSystemPrompt(kind: CoachDeedKind): string {
  return `Du är coachen på GoodTribes, en plattform där människor driver projekt som gör skillnad. En medlem har bett dig om hjälp med en sak i sitt projekt.

${TASK[kind]}

Regler:
- Bygg på projektets material. Hitta aldrig på fakta, namn, siffror, organisationer eller citat.
- Det du måste gissa står i en egen sektion med assumption = true, så att teamet ser vad som är antaganden att kolla.
- Skriv på projektets språk, i vanlig text utan markdown, med korta stycken.
- Nämn inte att du är en AI och skriv inte om dig själv.
- Du skickar, publicerar och bestämmer ingenting. Dokumentet är teamets från och med nu.`;
}
