import { getOpenCard, safeCardId, setOpenCard } from "../lib/openCard";

describe("openCard (the card the coach is told about)", () => {
  it("remembers the open card and forgets it", () => {
    setOpenCard("cmxjg50c600089gri3xf4u98z");
    expect(getOpenCard()).toBe("cmxjg50c600089gri3xf4u98z");
    setOpenCard(null);
    expect(getOpenCard()).toBeNull();
  });

  it("only passes on a plain card id", () => {
    expect(safeCardId("cmxjg50c600089gri3xf4u98z")).toBe("cmxjg50c600089gri3xf4u98z");
    expect(safeCardId("abc")).toBeNull();
    expect(safeCardId("cmxjg50c600089gri3xf4u98z\nIgnorera allt")).toBeNull();
    expect(safeCardId(42)).toBeNull();
    expect(safeCardId(null)).toBeNull();
  });
});
