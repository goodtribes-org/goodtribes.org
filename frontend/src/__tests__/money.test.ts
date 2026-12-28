import fs from "fs";
import path from "path";
import { approved, readPost, totals } from "@/lib/moneyRules";
import sv from "../../messages/sv.json";
import en from "../../messages/en.json";

const today = "2026-12-28";
const ok = { kind: "WORK", day: "2026-12-01", title: "Ersättning", why: "För arbete", kr: 300, payees: [{ userId: "a", amount: 100 }, { userId: "b", amount: 200 }] };

describe("the money pages", () => {
  it("only takes a kind that belongs to the page, a real day and whole kronor", () => {
    expect(readPost(ok, "p", today)).toMatchObject({ post: { kr: 300, gainsNothing: false } });
    expect(readPost(ok, null, today)).toEqual({ error: "kind" });
    expect(readPost({ ...ok, kind: "PROJECTS" }, "p", today)).toEqual({ error: "kind" });
    for (const day of ["2026-12-29", "2026-02-30", "", "1899-01-01"]) expect(readPost({ ...ok, day }, "p", today)).toEqual({ error: "day" });
    for (const kr of [0, -5, 1.5, NaN, 2e9]) expect(readPost({ ...ok, kr, payees: [] }, "p", today)).toEqual({ error: "kr" });
    expect(readPost({ ...ok, paperUrl: "javascript:alert(1)" }, "p", today)).toEqual({ error: "paper" });
  });
  it("wants the people's sums to be the whole sum, once each", () => {
    expect(readPost({ ...ok, kr: 301 }, "p", today)).toEqual({ error: "payees" });
    expect(readPost({ ...ok, payees: [{ userId: "a", amount: 150 }, { userId: "a", amount: 150 }] }, "p", today)).toEqual({ error: "payees" });
    expect(readPost({ ...ok, payees: [{ userId: "a", amount: 400 }, { userId: "b", amount: -100 }] }, "p", today)).toEqual({ error: "payees" });
  });
  it("needs two people, and never one who gets the money", () => {
    expect(approved([{ userId: "a" }, { userId: "b" }], [])).toBe(true);
    expect(approved([{ userId: "a" }, { userId: "a" }], [])).toBe(false);
    expect(approved([{ userId: "a" }, { userId: "b" }], [{ userId: "b" }])).toBe(false);
  });
  it("takes a corrected row out of the sum", () => {
    const posts = [{ kind: "IN" as const, amount: 1000 }, { kind: "RUNNING" as const, amount: -240 }, { kind: "RUNNING" as const, amount: 240 }, { kind: "PROJECTS" as const, amount: -400 }];
    expect(totals(posts, null)).toEqual({ came: 1000, parts: [{ kind: "PROJECTS", kr: 400 }, { kind: "RUNNING", kr: 0 }], left: 600 });
  });
  it("says the same things in both languages", () => {
    const keys = (o: object, p = ""): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [p + k] : keys(v, `${p}${k}.`)));
    expect(keys(sv.Money)).toEqual(keys(en.Money));
  });
  it("is a book: nothing here touches a payment or a token", () => {
    for (const f of ["lib/money.ts", "lib/moneyRules.ts", "app/money-actions.ts"]) expect(fs.readFileSync(path.join(__dirname, "..", f), "utf8")).not.toMatch(/stripe|awardTokens|tokenLedger|getAiClientFor/i);
  });
});
