import type { ProjectUpdateStatus } from "@prisma/client";
import type { UpdateMaterial } from "@/lib/projectUpdates";
import { wrapUntrusted } from "@/lib/untrusted";

// "Gör ett utkast" for a project update (#469), task project-update.draft. Kept
// here, free of the database, so the model test (SUITE=simple, #742) runs the same prompt.

export const UPDATE_DRAFT_SYSTEM = `Du skriver ett utkast till en kort projektuppdatering åt någon i projektets team, till dem som följer projektet.
Regler:
- 2–4 meningar, vardagligt och konkret, i vi-form ("Vi har …").
- Använd bara det som står i underlaget. Hitta inte på siffror, namn, datum eller händelser.
- Nämn det viktigaste som blev klart, ett beslut om det finns, och nya medskapare med förnamn.
- Läget "Behöver hjälp": avsluta med vad projektet söker, bara om kompetenser står i underlaget.
- Läget "Står still": skriv ärligt och utan skuld att det gått långsamt.
- Ingen rubrik, inga punktlistor, inga emojis. Svara bara med texten.`;

const STATUS_TEXT: Record<ProjectUpdateStatus, string> = {
  ON_TRACK: "På spår",
  NEEDS_HELP: "Behöver hjälp",
  STILL: "Står still",
};

export function updateDraftPrompt(m: UpdateMaterial): string {
  const list = (xs: string[]) => (xs.length ? xs.map((x) => `- ${x}`).join("\n") : "(inget)");
  return [
    `Projekt: ${m.project}`,
    `Läge som teamet valt: ${m.status ? STATUS_TEXT[m.status] : "inte valt"}`,
    wrapUntrusted("Kort som blivit klara", list(m.doneCards)),
    wrapUntrusted("Beslut i tidslinjen", list(m.decisions)),
    wrapUntrusted("Nya medskapare", list(m.newPeople)),
    wrapUntrusted("Kompetenser projektet söker", list(m.neededSkills)),
  ].join("\n\n");
}
