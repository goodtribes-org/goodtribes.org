/** @jest-environment jsdom */
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories and the modules they mock are loaded with require */
// Codex H3: a person can say what the coach sees, and that they can do it themselves.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import sv from "../../messages/sv.json";
import en from "../../messages/en.json";

let language: Record<string, unknown>;
let openCard: string | null;
const lookup = (ns: string, key: string) => `${ns}.${key}`.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], language) as string;
jest.mock("next-intl", () => ({
  useLocale: () => "sv",
  useTranslations: (ns: string) => (key: string, values?: Record<string, string>) =>
    (lookup(ns, key) ?? key).replace(/\{(\w+)\}/g, (_: string, k: string) => values?.[k] ?? ""),
}));
jest.mock("../i18n/navigation", () => ({ Link: "a", usePathname: () => "/projects/demo/tasks", useRouter: () => ({ push: jest.fn() }) }));
jest.mock("../app/coach-actions", () => ({ changeCoachLevel: jest.fn(), pressCoachAction: jest.fn(), sendToCoach: jest.fn() }));
jest.mock("../lib/openCard", () => ({ getOpenCard: () => openCard }));
const CoachThread = require("../components/CoachThread").default;

let root: Root;
function render() {
  act(() => root.render(<CoachThread state={{ available: true, level: "CALM", messages: [] }} onState={() => {}} onHuman={() => {}} thinking={false} />));
  return [...document.querySelectorAll("details li")].map((li) => li.textContent);
}
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  document.body.innerHTML = "<main></main>";
  root = createRoot(document.querySelector("main")!);
  language = sv;
  openCard = null;
  Element.prototype.scrollIntoView = jest.fn();
});
afterEach(() => act(() => root.unmount()));

test("Vad ser coachen? namnger sidan, utelämnar kortet när inget är öppet och säger att man kan göra det själv", () => {
  const items = render();
  expect(document.querySelector("details summary")?.textContent).toBe("Vad ser coachen?");
  expect(items[0]).toBe("Sidan du står på nu (/projects/demo/tasks).");
  expect(items).not.toContain("Titeln och kolumnen på kortet du har öppet.");
  expect(items.at(-1)).toBe("Allt coachen föreslår kan du också göra själv, utan den.");
});

test("Ett öppet kort nämns, och engelskan har samma rader", () => {
  openCard = "card-1";
  expect(render()).toContain("Titeln och kolumnen på kortet du har öppet.");
  act(() => root.unmount());
  root = createRoot(document.querySelector("main")!);
  language = en;
  const items = render();
  expect(items).toContain("The title and column of the card you have open.");
  expect(items).toHaveLength(6);
});
