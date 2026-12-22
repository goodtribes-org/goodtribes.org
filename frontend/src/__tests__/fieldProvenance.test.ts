const findMany = jest.fn();
const upsert = jest.fn((args: unknown) => args);
const transaction = jest.fn((ops: unknown[]) => Promise.resolve(ops));

jest.mock("../lib/prisma", () => ({
  prisma: {
    fieldProvenance: { findMany: (...a: unknown[]) => findMany(...a), upsert: (a: unknown) => upsert(a) },
    $transaction: (ops: unknown[]) => transaction(ops),
  },
}));

const notifyUndone = jest.fn();
jest.mock("../lib/confirmedFieldChange", () => ({ notifyConfirmationsUndone: (...a: unknown[]) => notifyUndone(...a) }));

import { canAiWrite, isProvenanceField, provenanceAfterHumanEdit, recordHumanEdits } from "../lib/fieldProvenance";

describe("canAiWrite — AI never overwrites a human", () => {
  it("AI may fill an empty field", () => {
    expect(canAiWrite(null, null)).toBe(true);
    expect(canAiWrite("   ", { author: "USER", status: "ANTAR" })).toBe(true);
    expect(canAiWrite([], null)).toBe(true);
  });

  it("AI may replace its own untouched draft", () => {
    expect(canAiWrite("utkast", { author: "AI", status: "ANTAR" })).toBe(true);
  });

  it("AI may not touch human text, an edited AI draft, or text from before tracking", () => {
    expect(canAiWrite("mitt eget", { author: "USER", status: "VET" })).toBe(false);
    expect(canAiWrite("redigerat utkast", { author: "AI_EDITED", status: "ANTAR" })).toBe(false);
    expect(canAiWrite("gammal text", null)).toBe(false);
    expect(canAiWrite([3, 11], undefined)).toBe(false);
  });
});

describe("provenanceAfterHumanEdit", () => {
  it("in a document's content, an edit puts a confirmed field back to ANTAR (#767)", () => {
    expect(provenanceAfterHumanEdit({ author: "USER", status: "VET" }, "leanCanvas")).toEqual({ author: "USER", status: "ANTAR" });
    expect(provenanceAfterHumanEdit({ author: "AI_EDITED", status: "VET" }, "impactModel")).toEqual({ author: "AI_EDITED", status: "ANTAR" });
    // Project metadata keeps its status.
    expect(provenanceAfterHumanEdit({ author: "USER", status: "VET" }, "project")).toEqual({ author: "USER", status: "VET" });
  });

  it("editing an AI draft makes it AI_EDITED and keeps vet/antar", () => {
    expect(provenanceAfterHumanEdit({ author: "AI", status: "VET" })).toEqual({ author: "AI_EDITED", status: "VET" });
    expect(provenanceAfterHumanEdit({ author: "AI_EDITED", status: "ANTAR" })).toEqual({ author: "AI_EDITED", status: "ANTAR" });
  });

  it("a human-written field stays USER; a new one starts as ANTAR", () => {
    expect(provenanceAfterHumanEdit({ author: "USER", status: "VET" })).toEqual({ author: "USER", status: "VET" });
    expect(provenanceAfterHumanEdit(null)).toEqual({ author: "USER", status: "ANTAR" });
  });
});

describe("recordHumanEdits", () => {
  beforeEach(() => {
    findMany.mockReset();
    upsert.mockClear();
    transaction.mockClear();
  });

  it("only records fields whose value actually changed", async () => {
    findMany.mockResolvedValue([{ field: "summary", author: "AI", status: "ANTAR" }]);
    await recordHumanEdits(
      "p1",
      "project",
      { title: "Samma", summary: "AI-text", description: null, tags: ["a"] },
      { title: "Samma", summary: "Min text", description: "", tags: ["a"] },
      "u1",
    );
    // title unchanged, description empty→empty, tags unchanged: only summary.
    expect(upsert).toHaveBeenCalledTimes(1);
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { projectId_entity_field: { projectId: "p1", entity: "project", field: "summary" } },
        update: { author: "AI_EDITED", status: "ANTAR", updatedById: "u1" },
      }),
    );
  });

  it("does nothing (no queries) when nothing changed", async () => {
    await recordHumanEdits("p1", "leanCanvas", { purpose: "x" }, { purpose: " x " }, "u1");
    expect(findMany).not.toHaveBeenCalled();
    expect(transaction).not.toHaveBeenCalled();
  });

  it("ignores keys that aren't tracked fields", async () => {
    findMany.mockResolvedValue([]);
    await recordHumanEdits("p1", "project", {}, { imageUrl: "https://x", slogan: "ny" } as never, "u1");
    expect(upsert).not.toHaveBeenCalled();
  });

  it("a new human field is recorded as USER / ANTAR", async () => {
    findMany.mockResolvedValue([]);
    await recordHumanEdits("p1", "valueProposition", { vpPains: null }, { vpPains: "Det gör ont" }, "u1");
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ create: expect.objectContaining({ author: "USER", status: "ANTAR", updatedById: "u1" }) }),
    );
  });
});

describe("isProvenanceField", () => {
  it("knows each entity's fields", () => {
    expect(isProvenanceField("leanCanvas", "purpose")).toBe(true);
    // Legacy Lean Canvas blocks are read-only now, so no longer tracked.
    expect(isProvenanceField("leanCanvas", "problem")).toBe(false);
    // The customer model's extra blocks are live fields again.
    expect(isProvenanceField("leanCanvas", "earlyAdopters")).toBe(true);
    expect(isProvenanceField("valueProposition", "vpGains")).toBe(true);
    expect(isProvenanceField("impactModel", "shortTermOutcomes")).toBe(true);
    expect(isProvenanceField("impactModel", "impact")).toBe(false);
    expect(isProvenanceField("project", "description")).toBe(true);
    expect(isProvenanceField("project", "problem")).toBe(false);
    expect(isProvenanceField("constructor", "x")).toBe(false);
  });
});

describe("Antagande, bekräftat (Niklas, 19 Dec)", () => {
  const { isFounderConfirmed, withoutMarkers, FOUNDER_CONFIRMED_NOTE, GUIDE_SOURCE_NOTE } = jest.requireActual("../lib/fieldProvenance");
  it("reads the founder's confirmation from sources", () => {
    expect(isFounderConfirmed([{ note: FOUNDER_CONFIRMED_NOTE }])).toBe(true);
    expect(isFounderConfirmed([{ note: GUIDE_SOURCE_NOTE }])).toBe(false);
    expect(isFounderConfirmed(null)).toBe(false);
  });
  it("drops only the markers when the text changes, real sources stay", () => {
    const real = { url: "https://example.org", note: "intervju" };
    expect(withoutMarkers([{ note: FOUNDER_CONFIRMED_NOTE }, real])).toEqual([real]);
    expect(withoutMarkers([{ note: GUIDE_SOURCE_NOTE }])).toBe(jest.requireActual("@prisma/client").Prisma.DbNull);
  });
});

describe("the team hears when a confirmed box changes (#913)", () => {
  beforeEach(() => {
    findMany.mockReset();
    notifyUndone.mockClear();
  });

  it("an Antagande that changes is reported, with who confirmed it", async () => {
    findMany.mockResolvedValue([{ field: "purpose", author: "USER", status: "VET", sources: null, updatedById: "confirmer" }]);
    await recordHumanEdits("p1", "leanCanvas", { purpose: "Gammal text" }, { purpose: "Ny text" }, "editor");
    expect(notifyUndone).toHaveBeenCalledWith("p1", "leanCanvas", "editor", [
      { field: "purpose", was: "assumption", before: "Gammal text", confirmedById: "confirmer" },
    ]);
  });

  it("an Utkast that changes is not reported", async () => {
    findMany.mockResolvedValue([{ field: "purpose", author: "AI", status: "ANTAR", sources: null, updatedById: null }]);
    await recordHumanEdits("p1", "leanCanvas", { purpose: "AI-text" }, { purpose: "Min text" }, "editor");
    expect(notifyUndone).not.toHaveBeenCalled();
  });

  it("the project's own texts are not boxes: no report", async () => {
    findMany.mockResolvedValue([{ field: "summary", author: "USER", status: "VET", sources: null, updatedById: "x" }]);
    await recordHumanEdits("p1", "project", { summary: "A" }, { summary: "B" }, "editor");
    expect(notifyUndone).not.toHaveBeenCalled();
  });

  it("a failing notification never fails the save", async () => {
    findMany.mockResolvedValue([{ field: "purpose", author: "USER", status: "VET", sources: null, updatedById: "c" }]);
    notifyUndone.mockRejectedValueOnce(new Error("down"));
    await expect(recordHumanEdits("p1", "leanCanvas", { purpose: "A" }, { purpose: "B" }, "editor")).resolves.toBeUndefined();
    expect(transaction).toHaveBeenCalled();
  });
});
