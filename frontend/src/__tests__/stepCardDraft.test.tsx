/** @jest-environment jsdom */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import sv from "../../messages/sv.json";
import StepCards from "../app/[locale]/projects/[slug]/(workspace)/ide/StepCards";

// Codex, 59c8c7ed (#884): an unsent task stays for its own person, project
// and step, and never shows for someone else in the same tab.
jest.mock("next/navigation", () => ({ useRouter: () => ({ refresh: jest.fn() }) }));
jest.mock("../i18n/navigation", () => ({ Link: "a" }));
jest.mock("../app/[locale]/projects/[slug]/(workspace)/ide/actions", () => ({ createStepCard: jest.fn(), startStepCard: jest.fn() }));
jest.mock("../components/workspace/WorkspaceMode", () => ({ useThreeColumns: () => false }));

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  sessionStorage.clear();
});

function show(me: string | null, stepKey = "mvp_hypothesis") {
  act(() => root.render(
    <NextIntlClientProvider locale="sv" messages={sv} timeZone="UTC">
      <StepCards slug="p" stepKey={stepKey} cards={[]} canEdit me={me} inline />
    </NextIntlClientProvider>,
  ));
}
const field = () => container.querySelector<HTMLInputElement>('input[id^="new-step-card-"]')!;
function type(text: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field(), text);
    field().dispatchEvent(new Event("input", { bubbles: true }));
  });
}

it("keeps a draft for its own person and never shows it to the next one", () => {
  show("ali");
  type("Ring skolan på måndag");
  act(() => root.unmount());
  root = createRoot(container);
  show("ali");
  expect(field().value).toBe("Ring skolan på måndag");
  show("sara");
  expect(field().value).toBe("");
  type("Sara skriver");
  show("ali");
  expect(field().value).toBe("Ring skolan på måndag");
  show("sara");
  expect(field().value).toBe("Sara skriver");
});

it("keeps nothing for someone not signed in and nothing across steps", () => {
  show(null);
  type("utloggad");
  expect(sessionStorage.length).toBe(0);
  show("ali");
  type("steg ett");
  show("ali", "mvp_test_plan");
  expect(field().value).toBe("");
});
