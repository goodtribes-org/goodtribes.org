import { newerText, sameText } from "@/lib/seenText";

test("line breaks from a form and spaces around are the same text", () => {
  expect(sameText("a\r\nb ", "a\nb")).toBe(true);
  expect(sameText(null, "")).toBe(true);
  expect(sameText("a", "b")).toBe(false);
});

test("a colleague's newer words stop the save and are shown", () => {
  expect(newerText("A", "B", "C")).toEqual({ newer: "B" });
  expect(newerText("A", null, "C")).toEqual({ newer: "" });
  expect(newerText("", "B", "C")).toEqual({ newer: "B" });
});

test("nothing stops when the box says what was seen, or already what was written", () => {
  expect(newerText("A\r\nB", "A\nB", "C")).toBeNull();
  expect(newerText("A", "C", "C")).toBeNull();
  // Other ways to save don't send what was seen.
  expect(newerText(null, "B", "C")).toBeNull();
});
