import { buildThreads, checkCommentBody, commentRecipients, reviewTargetFor, MAX_FIELD_COMMENT, type CommentRow } from "../lib/fieldCommentRules";

const row = (id: string, minutes: number, extra: Partial<CommentRow> = {}): CommentRow => ({
  id, field: "launchPlan.targetAudience", parentId: null, authorId: "u1", body: id, viaAssistant: false, resolvedAt: null,
  createdAt: new Date(Date.UTC(2026, 11, 9, 12, minutes)), ...extra,
});

describe("checkCommentBody", () => {
  it("trims and accepts text", () => {
    expect(checkCommentBody("  Varför just äldre?  ")).toEqual({ ok: true, value: "Varför just äldre?" });
  });
  it("refuses empty, non-text and too long", () => {
    expect(checkCommentBody("   ")).toEqual({ ok: false, error: "empty" });
    expect(checkCommentBody(undefined)).toEqual({ ok: false, error: "empty" });
    expect(checkCommentBody("x".repeat(MAX_FIELD_COMMENT + 1))).toEqual({ ok: false, error: "too_long" });
  });
});

describe("buildThreads", () => {
  it("groups replies under their first comment, in time order", () => {
    const threads = buildThreads([
      row("r2", 5, { parentId: "a" }),
      row("b", 3, { resolvedAt: new Date() }),
      row("a", 1),
      row("r1", 2, { parentId: "a" }),
    ]);
    expect(threads.map((t) => t.root.id)).toEqual(["a", "b"]);
    expect(threads[0].replies.map((r) => r.id)).toEqual(["r1", "r2"]);
    expect(threads.map((t) => t.resolved)).toEqual([false, true]);
  });
  it("leaves out a reply without its thread", () => {
    expect(buildThreads([row("r", 1, { parentId: "gone" })])).toEqual([]);
  });
});

describe("commentRecipients", () => {
  it("notifies leads, the one responsible and the thread, never the author", () => {
    expect(commentRecipients({ authorId: "me", leadIds: ["lead", "me"], ownerId: "owner", participantIds: ["p", "lead", "me"] }).sort()).toEqual(["lead", "owner", "p"]);
  });
  it("works without someone responsible", () => {
    expect(commentRecipients({ authorId: "me", leadIds: [], ownerId: null, participantIds: [] })).toEqual([]);
  });
});

describe("reviewTargetFor", () => {
  it("only the documents someone can be responsible for", () => {
    expect(reviewTargetFor("leanCanvas")).toBe("leanCanvas");
    expect(reviewTargetFor("impactModel")).toBe("impactModel");
    expect(reviewTargetFor("launchPlan")).toBeNull();
  });
});
