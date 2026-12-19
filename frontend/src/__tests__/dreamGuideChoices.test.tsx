/** @jest-environment jsdom */
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories and the modules they mock are loaded with require */
// Acceptance checks from Codex review of Drömguiden (#753, #758).
// These are expectations from Blueprint "Förverkliga", not snapshots of defects.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import messages from "../../messages/sv.json";

jest.mock("../app/[locale]/projects/new/guide-actions", () => ({
  similarDreamsForGuide: jest.fn(async () => []),
  suggestGuideFollowUp: jest.fn(async () => null),
  createProjectFromGuide: jest.fn(),
  stashGuide: jest.fn(),
}));
jest.mock("../components/ny-startsida/fonts", () => ({ newHomeDisplayFont: { className: "" } }));
jest.mock("../i18n/navigation", () => ({
  Link: "a", useRouter: () => ({}), usePathname: () => "/projects/new",
}));
jest.mock("next-intl", () => ({
  useTranslations: () => Object.assign((key: string) => key.split(".").reduce((o, k) => o[k], require("../../messages/sv.json").DreamGuide), { rich: (key: string) => key }),
}));

const Guide = require("../app/[locale]/projects/new/DreamGuide").default;
const { similarDreamsForGuide, suggestGuideFollowUp } = require("../app/[locale]/projects/new/guide-actions");
const dream = "En plats för att låna skolmaterial";
let root: Root;
const t = messages.DreamGuide;
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  jest.clearAllMocks();
  document.body.innerHTML = "<main></main>";
  root = createRoot(document.querySelector("main")!);
});
afterEach(() => {
  act(() => root.unmount());
  localStorage.clear();
});
async function showSummary(withoutAi = false) {
  localStorage.setItem("gt:dream-guide", JSON.stringify({
    answers: { dream }, fromHome: true, withAi: true, at: Date.now(),
  }));
  await act(async () => root.render(<Guide isLoggedIn aiAvailable withoutAi={withoutAi} />));
  expect(document.querySelector("h1")?.textContent).toBe(t.summary.heading);
  expect(document.body.textContent).toContain(dream);
}
function button(label: string) {
  const match = [...document.querySelectorAll("button")].find(b => b.textContent.trim() === label);
  if (!match) throw Error("Knappen saknas " + label);
  return match;
}
test("Startsidan → guide behåller orden utan att skriva dem i adressen", async () => {
  await showSummary();
  expect(decodeURIComponent(location.href)).not.toContain(dream);
});
test("Privata svar används först efter ett aktivt sökval", async () => {
  await showSummary();
  expect(similarDreamsForGuide).not.toHaveBeenCalled();
});
test("Utan AI förblir valt när svar från startsidan återställs", async () => {
  await showSummary(true);
  expect(button(t.summary.withoutAi).getAttribute("aria-pressed")).toBe("true");
});
test("Utan AI ger lokal följdfråga utan att anropa tjänsten", async () => {
  await act(async () => root.render(<Guide isLoggedIn aiAvailable withoutAi />));
  const box = document.querySelector("textarea")!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(box, "Skola");
    box.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => button(t.next).click());
  expect(document.body.textContent).toContain(t.questions.dream.followUp);
  expect(suggestGuideFollowUp).not.toHaveBeenCalled();
});
test("Sökningen körs först när personen ber om den", async () => {
  await showSummary();
  await act(async () => button(t.summary.similarSearch).click());
  expect(similarDreamsForGuide).toHaveBeenCalledTimes(1);
  expect(document.body.textContent).toContain(t.summary.similarNone);
});
