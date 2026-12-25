// The questions after a project is made (#984): a person's words are never
// written over, and a draft is only replaced by someone who has seen it.
import { startQuestion } from "@/lib/startQuestionRules";

const canvas: Record<string, string | null> = {};
const lean = {
  findUnique: jest.fn(async () => ({ ...canvas })),
  findUniqueOrThrow: jest.fn(async () => ({ ...canvas })),
  upsert: jest.fn(),
  updateMany: jest.fn(async ({ where, data }: { where: Record<string, unknown>; data: Record<string, string> }) => {
    const [field] = Object.keys(where).filter((k) => k !== "projectSlug");
    if ((canvas[field] ?? null) !== where[field]) return { count: 0 };
    canvas[field] = data[field];
    return { count: 1 };
  }),
};
const db = { leanCanvas: lean, leanCanvasVersion: { create: jest.fn() }, fieldProvenance: { updateMany: jest.fn() } };
jest.mock("../lib/prisma", () => ({ prisma: { get leanCanvas() { return db.leanCanvas; }, get fieldProvenance() { return db.fieldProvenance; }, $transaction: (fn: (tx: unknown) => unknown) => fn(db) } }));
jest.mock("../lib/fieldProvenance", () => ({ GUIDE_SOURCES: [{ note: "guide" }], confirmFieldAsFounder: jest.fn(), getFieldProvenance: jest.fn(), recordHumanEdits: jest.fn() }));
jest.mock("../lib/founderWords", () => ({ getGuideAnswers: jest.fn() }));

import { confirmStartBox, saveStartBox } from "@/lib/startQuestions";
import { confirmFieldAsFounder } from "@/lib/fieldProvenance";

const project = { id: "p", slug: "s" };
beforeEach(() => { jest.clearAllMocks(); for (const k of Object.keys(canvas)) delete canvas[k]; });

test("Vad som är öppet, utkast och besvarat", () => {
  const ai = { author: "AI", status: "ANTAR" };
  expect(startQuestion("idea", null, null).state).toBe("open");
  expect(startQuestion("idea", null, " ").state).toBe("open");
  expect(startQuestion("idea", null, "x", ai).state).toBe("draft");
  // Told in the guide: not asked again, though the box holds a draft of it.
  expect(startQuestion("idea", "Mina ord", "x", ai)).toEqual({ area: "idea", state: "answered", text: "Mina ord" });
  expect(startQuestion("idea", null, "x", { ...ai, confirmedByFounder: true }).state).toBe("answered");
  expect(startQuestion("idea", null, "x", { author: "AI", status: "VET" }).state).toBe("answered");
  expect(startQuestion("idea", null, "x", { author: "AI_EDITED", status: "ANTAR" }).state).toBe("answered");
  // No provenance: written by a person before it was kept.
  expect(startQuestion("idea", null, "x").state).toBe("answered");
});

test("Ett svar hamnar i den tomma rutan, med en version i historiken", async () => {
  expect(await saveStartBox(project, "problem", "Ulla, 84", null, "u")).toBe(true);
  expect(canvas.jobsToBeDone).toBe("Ulla, 84");
  expect(db.leanCanvasVersion.create).toHaveBeenCalledTimes(1);
});
test("Ett utkast som kom medan man skrev ersätts inte osett", async () => {
  canvas.solution = "Ett utkast";
  expect(await saveStartBox(project, "idea", "Mitt", null, "u")).toBe(false);
  expect(canvas.solution).toBe("Ett utkast");
  expect(await saveStartBox(project, "idea", "Mitt", "Ett utkast", "u")).toBe(true);
  expect(canvas.solution).toBe("Mitt");
});
test("En text som ändras mellan läsning och skrivning står kvar", async () => {
  lean.updateMany.mockResolvedValueOnce({ count: 0 });
  expect(await saveStartBox(project, "people", "Mitt", null, "u")).toBe(false);
  expect(db.leanCanvasVersion.create).not.toHaveBeenCalled();
});
test("Det stämmer gäller bara den text man såg", async () => {
  canvas.solution = "Nytt utkast";
  expect(await confirmStartBox(project, "idea", "Gammalt utkast", "u")).toBe(false);
  expect(confirmFieldAsFounder).not.toHaveBeenCalled();
  expect(await confirmStartBox(project, "idea", "Nytt utkast", "u")).toBe(true);
});
