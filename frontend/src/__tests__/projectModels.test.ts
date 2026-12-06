jest.mock("../lib/prisma", () => ({ prisma: {} }));

import { isUsableModel, MAX_MODEL_CARDS, planModelCards, planModelWiki, type ModelCard } from "../lib/projectModels";

const card = (title: string, phase: string | null, order: number, stepKey: string | null = null, subtasks: string[] = []): ModelCard => ({
  title, phase, stepKey, category: null, order, subtasks: subtasks.map((t) => ({ title: t })),
});

describe("isUsableModel (#481)", () => {
  const d = new Date();
  it("needs published, not hidden and allowed", () => {
    expect(isUsableModel({ publishedAt: d, hiddenAt: null, modelAllowedAt: d })).toBe(true);
    expect(isUsableModel({ publishedAt: null, hiddenAt: null, modelAllowedAt: d })).toBe(false);
    expect(isUsableModel({ publishedAt: d, hiddenAt: d, modelAllowedAt: d })).toBe(false);
    expect(isUsableModel({ publishedAt: d, hiddenAt: null, modelAllowedAt: null })).toBe(false);
    expect(isUsableModel(null)).toBe(false);
  });
});

describe("planModelCards", () => {
  it("orders by journey phase, then the board's order, untagged last", () => {
    const out = planModelCards([card("Skala", "SCALE", 0), card("Utan fas", null, 0), card("Idé 2", "IDEA", 5), card("Idé 1", "IDEA", 1), card("Pilot", "PILOT", 0)], []);
    expect(out.map((c) => c.title)).toEqual(["Idé 1", "Idé 2", "Pilot", "Skala", "Utan fas"]);
  });

  it("skips cards the new project already has and duplicates in the model", () => {
    const out = planModelCards(
      [card("Boka 3–5 målgruppsintervjuer", "IDEA", 0, "target_audience_interviews"), card("Ring kommunen", "IDEA", 1), card("ring kommunen ", "IDEA", 2)],
      [{ title: "Boka 3–5 målgruppsintervjuer", phase: "IDEA", stepKey: "target_audience_interviews" }],
    );
    expect(out.map((c) => c.title)).toEqual(["Ring kommunen"]);
  });

  it("keeps titles and subtasks only, trimmed, and caps the number", () => {
    const [c] = planModelCards([card(" Fota ", "IDEA", 0, null, [" Låna kamera ", "  "])], []);
    expect(c).toEqual({ title: "Fota", phase: "IDEA", stepKey: null, category: null, order: 0, subtasks: [{ title: "Låna kamera" }] });
    const many = Array.from({ length: MAX_MODEL_CARDS + 10 }, (_, i) => card(`Kort ${i}`, "IDEA", i));
    expect(planModelCards(many, [])).toHaveLength(MAX_MODEL_CARDS);
  });
});

describe("planModelWiki", () => {
  it("puts parents before children and makes orphans top-level", () => {
    const out = planModelWiki([
      { id: "c", slug: "barn", title: "Barn", order: 0, parentId: "a" },
      { id: "b", slug: "andra", title: "Andra", order: 1, parentId: null },
      { id: "a", slug: "forsta", title: "Första", order: 0, parentId: null },
      { id: "o", slug: "foraldralos", title: "Föräldralös", order: 2, parentId: "gone" },
    ]);
    expect(out.map((p) => p.id)).toEqual(["a", "c", "b", "o"]);
    expect(out.find((p) => p.id === "o")!.parentId).toBeNull();
  });
});
