import { upsertCard, type Card, type Columns } from "@/components/kanbanShared";

const empty = (): Columns => ({ BACKLOG: [], TODO: [], DOING: [], REVIEW: [], DONE: [] });
const card = (id: string, column: string, extra: Partial<Card> = {}) =>
  ({ id, column, title: id, ...extra }) as Card;

describe("upsertCard", () => {
  it("adds a new card to its column", () => {
    const next = upsertCard(empty(), card("a", "TODO"));
    expect(next.TODO.map((c) => c.id)).toEqual(["a"]);
  });

  it("shows a card once when both the action's answer and the broadcast arrive", () => {
    let cols = upsertCard(empty(), card("a", "TODO"));
    cols = upsertCard(cols, card("a", "TODO"));
    expect(Object.values(cols).flat()).toHaveLength(1);
  });

  it("moves a card to its new column and keeps what the board already had", () => {
    const withAvatar = upsertCard(empty(), card("a", "TODO", { assignee: { id: "u", name: "U", image: null } as Card["assignee"] }));
    const next = upsertCard(withAvatar, { id: "a", column: "DOING", title: "a" } as Card);
    expect(next.TODO).toHaveLength(0);
    expect(next.DOING[0].assignee?.id).toBe("u");
  });
});
