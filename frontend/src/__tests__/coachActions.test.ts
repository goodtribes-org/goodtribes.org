// Buttons under the coach's reply (#385). The model proposes them, so the
// parsing is what keeps a malformed or oversized proposal out; the stored
// JSON is read back the same careful way. Who may press what is checked
// against the database in resolveCoachActions/runCoachAction.
jest.mock("../lib/prisma", () => ({ prisma: {} }));
jest.mock("../lib/redis", () => ({ publishToKanban: jest.fn() }));
jest.mock("../lib/kanbanMove", () => ({ moveKanbanCard: jest.fn() }));
jest.mock("../lib/activity", () => ({ logActivity: jest.fn() }));
jest.mock("../lib/authz", () => ({ hasProjectRole: jest.fn(), isCardClaimant: jest.fn(), isRealMember: jest.fn(), PROJECT_LEAD_ROLES: [] }));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));

import { parseProposedActions, projectSlugFromPath, readCoachActions } from "../lib/coachActions";

describe("parseProposedActions", () => {
  it("keeps well-formed proposals", () => {
    expect(parseProposedActions([{ kind: "take_card", card_id: "ck123" }, { kind: "mark_done", card_id: "ck456" }])).toEqual([
      { kind: "take_card", cardId: "ck123" },
      { kind: "mark_done", cardId: "ck456" },
    ]);
  });

  it("drops unknown kinds, odd ids and duplicates, and keeps at most two", () => {
    expect(
      parseProposedActions([
        { kind: "delete_card", card_id: "ck1" },
        { kind: "take_card", card_id: "ck 1; drop" },
        { kind: "take_card", card_id: "" },
        { kind: "take_card", card_id: "ck2" },
        { kind: "take_card", card_id: "ck2" },
        { kind: "mark_done", card_id: "ck3" },
        { kind: "mark_done", card_id: "ck4" },
      ]),
    ).toEqual([
      { kind: "take_card", cardId: "ck2" },
      { kind: "mark_done", cardId: "ck3" },
    ]);
  });

  it("returns nothing for anything that isn't a list", () => {
    expect(parseProposedActions(undefined)).toEqual([]);
    expect(parseProposedActions({ kind: "take_card", card_id: "ck1" })).toEqual([]);
  });
});

describe("readCoachActions", () => {
  it("reads stored buttons and drops malformed ones", () => {
    expect(
      readCoachActions([
        { kind: "mark_done", cardId: "ck1", projectSlug: "p", title: "Ring skolan", review: true, doneAt: "2026-12-02T10:00:00.000Z" },
        { kind: "take_card", cardId: "ck2", projectSlug: "p" },
        { kind: "nope", cardId: "ck3", projectSlug: "p", title: "x" },
      ]),
    ).toEqual([{ kind: "mark_done", cardId: "ck1", projectSlug: "p", title: "Ring skolan", review: true, doneAt: "2026-12-02T10:00:00.000Z" }]);
    expect(readCoachActions(null)).toEqual([]);
  });
});

// "Lägg på min lista" (#421): a thing for your own list, proposed by the coach.
describe("add_todo", () => {
  it("keeps a proposal with text, optionally tied to a card", () => {
    expect(parseProposedActions([{ kind: "add_todo", text: "  Ring   Gunnel " }, { kind: "add_todo", text: "Skicka länken", card_id: "ck9" }])).toEqual([
      { kind: "add_todo", text: "Ring Gunnel" },
      { kind: "add_todo", text: "Skicka länken", cardId: "ck9" },
    ]);
  });

  it("drops one without text, with an odd card id, or repeated", () => {
    expect(
      parseProposedActions([
        { kind: "add_todo" },
        { kind: "add_todo", text: "   " },
        { kind: "add_todo", text: "x", card_id: "ck 1; drop" },
        { kind: "add_todo", text: "Ring" },
        { kind: "add_todo", text: "Ring" },
      ]),
    ).toEqual([{ kind: "add_todo", text: "Ring" }]);
  });

  it("reads a stored add_todo button without a card", () => {
    expect(readCoachActions([{ kind: "add_todo", projectSlug: "p", title: "Ring Gunnel" }])).toEqual([{ kind: "add_todo", projectSlug: "p", title: "Ring Gunnel" }]);
  });

  it("finds the project in the page path", () => {
    expect(projectSlugFromPath("/sv/projects/infos-datordonation/arbetsyta")).toBe("infos-datordonation");
    expect(projectSlugFromPath("/projects/test")).toBe("test");
    expect(projectSlugFromPath("/sv/projects/new")).toBeNull();
    expect(projectSlugFromPath("/sv/projects")).toBeNull();
    expect(projectSlugFromPath("/sv/ideas/abc")).toBeNull();
    expect(projectSlugFromPath(null)).toBeNull();
  });
});
