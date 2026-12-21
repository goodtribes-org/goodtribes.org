/** @jest-environment jsdom */
import { GUIDE_KEY, peekGuideHandoff, saveGuideHandoff, takeGuideHandoff } from "@/lib/guideHandoff";

// Drömguidens svar per flik (Codex, 33251781 and 60b5a475). jsdom has one
// sessionStorage, so another tab is simulated by swapping its contents.
function otherTab(run: () => void) {
  const mine = sessionStorage.getItem(GUIDE_KEY);
  sessionStorage.clear();
  run();
  const theirs = sessionStorage.getItem(GUIDE_KEY);
  sessionStorage.clear();
  if (mine) sessionStorage.setItem(GUIDE_KEY, mine);
  return theirs;
}
const dreamOf = (g: Record<string, unknown> | null) => (g?.answers as { dream?: string } | undefined)?.dream;

afterEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});

describe("guideHandoff", () => {
  it("gives each tab its own dream, whichever tab saved last", () => {
    saveGuideHandoff({ answers: { dream: "A" } });
    const tabB = otherTab(() => saveGuideHandoff({ answers: { dream: "B" } }));
    expect(dreamOf(peekGuideHandoff())).toBe("A");
    expect(dreamOf(takeGuideHandoff().own)).toBe("A");
    // A's guide leaves B's shared copy alone.
    expect(dreamOf(JSON.parse(localStorage.getItem(GUIDE_KEY)!))).toBe("B");
    sessionStorage.setItem(GUIDE_KEY, tabB!);
    expect(dreamOf(takeGuideHandoff().own)).toBe("B");
    expect(localStorage.getItem(GUIDE_KEY)).toBeNull();
  });

  it("falls back to the shared copy in a tab that has none (a login link's new tab)", () => {
    otherTab(() => saveGuideHandoff({ answers: { dream: "A" }, toLogin: true }));
    const { own, shared } = takeGuideHandoff();
    expect(own).toBeNull();
    expect(dreamOf(shared)).toBe("A");
  });

  it("says nothing was saved when the browser refuses both stores", () => {
    const setItem = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("denied"); });
    expect(saveGuideHandoff({ answers: { dream: "A" } })).toBe(false);
    setItem.mockRestore();
  });
});
