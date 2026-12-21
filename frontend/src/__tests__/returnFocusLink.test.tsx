/** @jest-environment jsdom */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import ReturnFocusLink from "../components/ReturnFocusLink";

// Codex, a2c0dabb8: Hem → "Visa uppgifter i Arbetet" → Back gives the link focus again.
jest.mock("../i18n/navigation", () => ({ Link: "a" }));

let root: Root;
let main: HTMLElement;
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  main = document.createElement("main");
  document.body.append(main);
  root = createRoot(main);
  history.replaceState(null, "", "/sv/projects/p/arbetsyta");
});
afterEach(() => {
  act(() => root.unmount());
  main.remove();
  sessionStorage.clear();
});

const show = () => act(() => root.render(<ReturnFocusLink id="visa-uppgifter" href="/projects/p/tasks">Visa</ReturnFocusLink>));

it("remembers the click and puts focus back on the link when the page comes back", () => {
  show();
  act(() => document.getElementById("visa-uppgifter")!.click());
  expect(sessionStorage.getItem("gt:return-focus")).toBe("/sv/projects/p/arbetsyta#visa-uppgifter");
  act(() => root.unmount());
  root = createRoot(main);
  show();
  expect(document.activeElement?.id).toBe("visa-uppgifter");
  expect(sessionStorage.getItem("gt:return-focus")).toBeNull();
});

it("does nothing on another page or without a click", () => {
  sessionStorage.setItem("gt:return-focus", "/sv/projects/annat/arbetsyta#visa-uppgifter");
  show();
  expect(document.activeElement?.id).not.toBe("visa-uppgifter");
});
