import { readFileSync } from "fs";
import { cleanText, dreamTitle, isHideReason, lookTwice, mixed } from "@/lib/givenDreamRules";
import { isGivenDreamPage } from "@/lib/projectPagePath";

test("nothing in the table can say who gave a dream away", () => {
  const model = readFileSync("prisma/schema/given-dreams.prisma", "utf8").match(/model GivenDream \{[\s\S]*?\n\}/)![0];
  const fields = model.split("\n").filter((l) => /^ {2}[a-z]/.test(l)).map((l) => l.trim().split(/\s+/)[0]);
  expect(fields).toEqual(["id", "text", "original", "locale", "status", "hideReason", "reviewedById", "reviewedAt", "createdAt", "thoughts", "projects"]);
});

test("giving away never asks who it is or logs anything", () => {
  const src = readFileSync("src/app/[locale]/projects/new/guide-actions.ts", "utf8");
  const fn = src.slice(src.indexOf("export async function giveDreamAway"), src.indexOf('// "Skapa mitt projekt"'));
  expect(fn).toContain("giveAwayDream(text");
  expect(fn).not.toMatch(/auth\(|session\.|logger|console/);
  const lib = readFileSync("src/lib/givenDreams.ts", "utf8");
  expect(lib.slice(lib.indexOf("export async function giveAwayDream"), lib.indexOf("const VISIBLE_THOUGHTS"))).not.toMatch(/logger|console|auth/);
});

test("the text is kept as written, without stray space", () => {
  expect(cleanText("  Att   alla\r\n\n\n\nfår äta \t ")).toBe("Att alla\n\nfår äta");
  expect(cleanText(undefined)).toBe("");
  expect(cleanText("a".repeat(9000)).length).toBeLessThan(9000);
  expect(dreamTitle("Att ingen äldre i kvarteret ska behöva äta ensam.").length).toBeGreaterThan(5);
});

test("says when a dream deserves a second look", () => {
  expect(lookTwice("Ring mig på 070-123 45 67")).toEqual(["contact"]);
  expect(lookTwice("Att de på Storgatan 12 får hjälp")).toEqual(["address"]);
  expect(lookTwice("Jag vill att Karin Ek får hjälp")).toEqual(["name"]);
  expect(lookTwice("Att min chef slutar skrika")).toEqual(["person"]);
  expect(lookTwice("Att ingen äldre i kvarteret ska behöva äta ensam. Alla får plats 2030.")).toEqual([]);
});

test("open dreams and given ones share one list, the newest first", () => {
  const at = (d: number) => new Date(2026, 0, d);
  const open = [{ id: "a", at: at(5) }, { id: "b", at: at(1) }];
  const given = [{ id: "c", at: at(3) }];
  expect(mixed(open, given, 0, 2)).toEqual([{ kind: "open", id: "a" }, { kind: "given", id: "c" }]);
  expect(mixed(open, given, 2, 2)).toEqual([{ kind: "open", id: "b" }]);
});

test("reasons and addresses", () => {
  expect(isHideReason("HARMFUL")).toBe(true);
  expect(isHideReason("NO")).toBe(false);
  expect(isGivenDreamPage("/ideas/given/abc")).toBe(true);
  expect(isGivenDreamPage("/ideas")).toBe(false);
});
