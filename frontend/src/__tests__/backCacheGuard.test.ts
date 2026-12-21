/** @jest-environment jsdom */
import { checkRestoredPage } from "@/components/BackCacheGuard";

// Codex, d986c8a3 (#884): a page shown from the browser's back/forward
// cache is hidden and inert from the first frame until the person is known.
// jsdom has no Response: the guard only calls .json().
const answer = (id: string | null) => ({ json: async () => (id ? { user: { id } } : null) }) as unknown as Response;
const session = (id: string | null) => async () => answer(id);

afterEach(() => {
  document.documentElement.style.visibility = "";
  document.body.inert = false;
});

it("hides the page before the answer, and gives it back to the same person", async () => {
  let release!: () => void;
  const reload = jest.fn();
  const pending = checkRestoredPage("ali", () => new Promise<Response>((r) => (release = () => r(answer("ali")))), reload);
  expect(document.documentElement.style.visibility).toBe("hidden");
  expect(document.body.inert).toBe(true);
  release();
  await pending;
  expect(document.documentElement.style.visibility).toBe("");
  expect(document.body.inert).toBe(false);
  expect(reload).not.toHaveBeenCalled();
});

it("stays hidden and reloads for someone else, someone signed out, or no answer", async () => {
  const cases: [string, () => Promise<Response>][] = [
    ["sara", session("sara")],
    ["signed out", session(null)],
    ["offline", async () => { throw new Error("offline"); }],
  ];
  for (const [, fetchSession] of cases) {
    const reload = jest.fn();
    await checkRestoredPage("ali", fetchSession, reload);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(document.documentElement.style.visibility).toBe("hidden");
    expect(document.body.inert).toBe(true);
  }
});

it("gives the page back to a signed-out visitor who is still signed out", async () => {
  const reload = jest.fn();
  await checkRestoredPage(null, session(null), reload);
  expect(reload).not.toHaveBeenCalled();
  expect(document.body.inert).toBe(false);
});
