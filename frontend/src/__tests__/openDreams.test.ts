import { readFileSync } from "fs";
import { join } from "path";
import { checkOpenForHelp, isOpenDream, MAX_OPEN_DREAMS, parseOpenDream } from "../lib/openDreamRules";

// Öppen för hjälp (#619): Idéflödet går upp i Drömfasen.
describe("open dreams", () => {
  const now = new Date();
  const dream = { openForHelpAt: now, publishedAt: now, removedAt: null, hiddenAt: null, phase: "IDEA" as const };

  it("is open while marked, public and in the Dröm phase", () => {
    expect(isOpenDream(dream)).toBe(true);
    expect(isOpenDream({ ...dream, phase: "SPRINT" })).toBe(true);
    expect(isOpenDream({ ...dream, openForHelpAt: null })).toBe(false);
    expect(isOpenDream({ ...dream, publishedAt: null })).toBe(false);
    expect(isOpenDream({ ...dream, removedAt: now })).toBe(false);
    expect(isOpenDream({ ...dream, hiddenAt: now })).toBe(false);
    expect(isOpenDream({ ...dream, phase: "PILOT" })).toBe(false);
  });

  it("leads switch it on for a published dream, and off whenever", () => {
    const base = { isLead: true, open: true, published: true, removed: false, phase: "IDEA" as const };
    expect(checkOpenForHelp(base)).toBeNull();
    expect(checkOpenForHelp({ ...base, isLead: false })).toBe("not_lead");
    expect(checkOpenForHelp({ ...base, published: false })).toBe("not_published");
    expect(checkOpenForHelp({ ...base, phase: "PILOT" })).toBe("not_dream_phase");
    expect(checkOpenForHelp({ ...base, removed: true })).toBe("removed");
    expect(checkOpenForHelp({ ...base, open: false, phase: "PILOT", published: false })).toBeNull();
    expect(checkOpenForHelp({ ...base, open: false, isLead: false })).toBe("not_lead");
  });

  it("reads Drömguiden's mark from a conversation's state", () => {
    expect(parseOpenDream(null)).toBeNull();
    expect(parseOpenDream({ covered: [] })).toBeNull();
    expect(parseOpenDream({ openDream: {} })).toEqual({ challengeId: null, fundingCallId: null });
    expect(parseOpenDream({ openDream: { challengeId: "c1", fundingCallId: "f1" } })).toEqual({ challengeId: "c1", fundingCallId: "f1" });
    expect(parseOpenDream({ openDream: { challengeId: 5 } })).toEqual({ challengeId: null, fundingCallId: null });
  });

  it("caps open dreams nobody has joined at ten (Niklas, 2026-12-10)", () => {
    expect(MAX_OPEN_DREAMS).toBe(10);
  });

  // The source: an open dream is published, outside MAX_DRAFTS and capped.
  it("is created published, outside the draft limit and under its own cap", () => {
    const src = readFileSync(join(__dirname, "../lib/createProject.ts"), "utf8");
    expect(src).toMatch(/if \(openDream\) await assertOpenDreamRoom\(ownerId\);\s*else if \(!publish/);
    expect(src).toMatch(/const publish = !fundingCallId && \(!!openDream/);
    const guide = readFileSync(join(__dirname, "../app/[locale]/projects/new/guide-actions.ts"), "utf8");
    expect(guide).toContain("countLonelyOpenDreams(userId)) >= MAX_OPEN_DREAMS");
    expect(guide).not.toContain("shareAsIdea");
  });

  it("only lists public projects", () => {
    const src = readFileSync(join(__dirname, "../lib/openDreams.ts"), "utf8");
    expect(src).toMatch(/OPEN_DREAM_WHERE = \{\s*\.\.\.PUBLIC_PROJECT_WHERE/);
  });
});
