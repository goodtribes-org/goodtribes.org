/** @jest-environment jsdom */
import { clearGuideProgressFor, saveGuideProgress } from "@/lib/guideProgress";
import { GUIDE_KEY, handoffFromUrl, peekGuideHandoff, saveGuideHandoff, takeGuideHandoff } from "@/lib/guideHandoff";

// Drömguidens svar per flik (Codex, 33251781 and 60b5a475). jsdom has one
// sessionStorage, so another tab is simulated by swapping its contents.
function otherTab(run: () => void): string | null {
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
    const a = saveGuideHandoff({ answers: { dream: "A" } });
    let b: string | null = null;
    const tabB = otherTab(() => { b = saveGuideHandoff({ answers: { dream: "B" } }); });
    expect(dreamOf(peekGuideHandoff(a))).toBe("A");
    expect(dreamOf(takeGuideHandoff(a).own)).toBe("A");
    // A's guide leaves B's shared copy alone.
    expect(dreamOf(JSON.parse(localStorage.getItem(GUIDE_KEY)!))).toBe("B");
    sessionStorage.setItem(GUIDE_KEY, tabB!);
    expect(dreamOf(takeGuideHandoff(b).own)).toBe("B");
    expect(localStorage.getItem(GUIDE_KEY)).toBeNull();
  });

  // Codex, b3c1f4b4: the shared copy only for the page that names it.
  it("uses the shared copy only when the address names it", () => {
    const a = otherTab(() => { saveGuideHandoff({ answers: { dream: "A" }, toLogin: true }); });
    const idA = JSON.parse(a!).handoff as string;
    otherTab(() => { saveGuideHandoff({ answers: { dream: "B" }, toLogin: true }); });
    // A's login page or return in a new tab: B is in the shared store, so nothing.
    expect(peekGuideHandoff(idA)).toBeNull();
    expect(takeGuideHandoff(idA).shared).toBeNull();
    // A new start without an id: nothing either.
    expect(takeGuideHandoff(null).shared).toBeNull();
    expect(dreamOf(JSON.parse(localStorage.getItem(GUIDE_KEY)!))).toBe("B");
  });

  it("finds the copy the address names when this tab couldn't keep it", () => {
    otherTab(() => { saveGuideHandoff({ answers: { dream: "B" }, toLogin: true }); });
    // Back on the start page in a tab whose own store holds an old B and refuses A.
    sessionStorage.setItem(GUIDE_KEY, JSON.stringify({ answers: { dream: "B" }, handoff: "old" }));
    const setItem = Storage.prototype.setItem;
    const spy = jest.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, k: string, v: string) {
      if (this === sessionStorage) throw new Error("denied");
      setItem.call(this, k, v);
    });
    const a = saveGuideHandoff({ answers: { dream: "A" } });
    spy.mockRestore();
    const { own, shared } = takeGuideHandoff(a);
    expect(own).toBeNull();
    expect(dreamOf(shared)).toBe("A");
  });

  it("reads the id from the address or the login page's return address", () => {
    expect(handoffFromUrl("http://x/sv/projects/new?h=abc")).toBe("abc");
    expect(handoffFromUrl(`http://x/sv/login?from=dream&callbackUrl=${encodeURIComponent("/sv/projects/new?guide=g1&h=abc")}`)).toBe("abc");
    expect(handoffFromUrl("http://x/sv/projects/new")).toBeNull();
  });

  it("says nothing was saved when the browser refuses both stores", () => {
    const setItem = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("denied"); });
    expect(saveGuideHandoff({ answers: { dream: "A" } })).toBeNull();
    setItem.mockRestore();
  });
});

describe("clearGuideProgressFor", () => {
  it("clears only the version that was made, not another dream or a newer version", () => {
    saveGuideProgress("ali", { answers: { dream: "B" } }, 1);
    clearGuideProgressFor("ali", { answers: { dream: "A" } });
    expect(localStorage.getItem("gt:dream-guide-progress:ali")).not.toBeNull();
    // Same dream, but the saved copy has a newer answer 2 (another tab).
    saveGuideProgress("ali", { answers: { dream: "B", problem: "nyare svar" } }, 2);
    clearGuideProgressFor("ali", { answers: { dream: "B" } });
    expect(localStorage.getItem("gt:dream-guide-progress:ali")).not.toBeNull();
    clearGuideProgressFor("ali", { answers: { dream: " B ", problem: "nyare svar" } });
    expect(localStorage.getItem("gt:dream-guide-progress:ali")).toBeNull();
  });

  it("keeps a newer name or choice in another tab (Codex, 1b3772c57)", () => {
    saveGuideProgress("ali", { answers: { dream: "B" }, name: "Nytt namn", microTask: false }, 6);
    clearGuideProgressFor("ali", { answers: { dream: "B" }, name: "", microTask: true });
    expect(localStorage.getItem("gt:dream-guide-progress:ali")).not.toBeNull();
    clearGuideProgressFor("ali", { answers: { dream: "B" }, name: "Nytt namn", microTask: false });
    expect(localStorage.getItem("gt:dream-guide-progress:ali")).toBeNull();
  });
});
