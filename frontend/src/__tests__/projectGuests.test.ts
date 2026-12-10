import fs from "fs";
import path from "path";
import { DREAM_GUEST_PAGES, guestHasAccess, isDreamDocument, isDreamField, joinOutcome, newGuestToken } from "../lib/projectGuestRules";

// Gästlänken till Drömfasen (#617).

describe("guest rules", () => {
  it("a guest comments only on the Dröm phase's documents", () => {
    expect(isDreamDocument("leanCanvas")).toBe(true);
    expect(isDreamDocument("valueProposition")).toBe(false);
    expect(isDreamDocument("launchPlan")).toBe(false);
    expect(isDreamDocument("project")).toBe(false);
    expect(isDreamField("leanCanvas.customerSegments")).toBe(true);
    expect(isDreamField("impactModel.issue")).toBe(false);
    expect(isDreamField("leanCanvas.nope")).toBe(false);
  });

  it("access lasts while the link is open, also for those already in", () => {
    expect(guestHasAccess({ link: { closedAt: null } })).toBe(true);
    expect(guestHasAccess({ link: { closedAt: new Date() } })).toBe(false);
    expect(guestHasAccess(null)).toBe(false);
  });

  it("opening a link", () => {
    expect(joinOutcome({ link: null, isMember: false })).toBe("not_found");
    expect(joinOutcome({ link: { closedAt: null }, isMember: true })).toBe("member");
    expect(joinOutcome({ link: { closedAt: new Date() }, isMember: false })).toBe("closed");
    expect(joinOutcome({ link: { closedAt: null }, isMember: false })).toBe("join");
  });

  it("tokens are long and unique", () => {
    const a = newGuestToken();
    expect(a.length).toBeGreaterThanOrEqual(24);
    expect(a).not.toBe(newGuestToken());
  });
});

// Static guard: the layouts let a guest through, so every other page must
// keep a guest out with the plain gate, and only the Dröm pages may let one in.
describe("a guest sees only the Dröm phase's pages", () => {
  const projectDir = path.join(__dirname, "..", "app", "[locale]", "projects", "[slug]");
  const pages = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? pages(path.join(dir, e.name)) : e.name === "page.tsx" ? [path.join(dir, e.name)] : [],
    );
  const dreamPage = (rel: string) => DREAM_GUEST_PAGES.some((p) => rel === path.join("(workspace)", p, "page.tsx"));
  // A redirect to a page with its own access check; it shows nothing itself.
  const redirectOnly = [path.join("(workspace)", "kanaler", "[channelId]", "page.tsx")];
  const all = pages(projectDir).map((f) => path.relative(projectDir, f));

  it.each(all.filter((r) => !dreamPage(r) && !redirectOnly.includes(r)).map((r) => [r]))("%s keeps guests out", (rel) => {
    const src = fs.readFileSync(path.join(projectDir, rel), "utf8");
    expect(src).toContain("notFoundUnlessVisible(slug)");
    expect(src).not.toContain('"dreamGuest"');
  });

  it.each(DREAM_GUEST_PAGES.map((p) => [p]))("%s lets guests in", (p) => {
    expect(fs.readFileSync(path.join(projectDir, "(workspace)", p, "page.tsx"), "utf8")).toContain('notFoundUnlessVisible(slug, "dreamGuest")');
  });

  it("the shared layouts let guests through, the visitor pages' layout doesn't", () => {
    expect(fs.readFileSync(path.join(projectDir, "layout.tsx"), "utf8")).toContain('notFoundUnlessVisible(slug, "dreamGuest")');
    expect(fs.readFileSync(path.join(projectDir, "(workspace)", "layout.tsx"), "utf8")).toContain('notFoundUnlessVisible(slug, "dreamGuest")');
    expect(fs.readFileSync(path.join(projectDir, "(public)", "layout.tsx"), "utf8")).toContain("notFoundUnlessVisible(slug)");
  });

  it("redirect-only pages really only redirect", () => {
    for (const rel of redirectOnly) {
      const src = fs.readFileSync(path.join(projectDir, rel), "utf8");
      expect(src).toContain("redirect(");
      expect(src).not.toContain("prisma");
    }
  });
});
