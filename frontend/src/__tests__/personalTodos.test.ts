
import { cleanTodoText, MAX_TODO_TEXT } from "../lib/personalTodoText";

describe("cleanTodoText (#421)", () => {
  it("trims and collapses whitespace", () => {
    expect(cleanTodoText("  ring \n Gunnel  ")).toBe("ring Gunnel");
  });
  it("returns null for nothing", () => {
    expect(cleanTodoText("   ")).toBeNull();
    expect(cleanTodoText(undefined)).toBeNull();
    expect(cleanTodoText(42)).toBeNull();
  });
  it("caps the length", () => {
    expect(cleanTodoText("a".repeat(500))).toHaveLength(MAX_TODO_TEXT);
  });
});
