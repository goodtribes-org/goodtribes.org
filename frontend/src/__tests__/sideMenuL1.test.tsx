/** @jest-environment jsdom */
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories and the modules they mock are loaded with require */
// Acceptance checks from Codex review of the menu (L1, #753, #758). Exercise the product drawer in isolation, using its own labels, store and paths.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import sv from "../../messages/sv.json";
import en from "../../messages/en.json";
let path: string, language: Record<string, Record<string, string>>, signedIn: boolean;
jest.mock("next-auth/react", () => ({
  useSession: () => ({ data: signedIn ? { user: {} } : null }),
}));
jest.mock("next-intl", () => ({
  useTranslations: (ns: string) => (key: string) => language[ns][key],
}));
jest.mock("../i18n/navigation", () => ({ Link: "a", usePathname: () => path }));
const SideMenu = require("../components/SideMenu").default;
const { setProjectMenuContext } = require("../lib/projectMenuStore");

let root: Root;
const drawer = () => document.querySelector<HTMLElement>('[role="dialog"]')!;
const toggle = () => document.querySelector<HTMLButtonElement>("main button")!;
const labels = (selector: string) =>
  [...drawer().querySelectorAll(selector)].map(e => e.textContent.trim());
function open(location: string, project = false) {
  path = location;
  if (project) setProjectMenuContext({ slug: "demo", phase: "PILOT" } as Parameters<typeof setProjectMenuContext>[0]);
  act(() => root.render(<SideMenu />));
  toggle().focus();
  act(() => toggle().click());
  expect(drawer()).toBeTruthy();
}
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  document.body.innerHTML = "<main></main>";
  root = createRoot(document.querySelector("main")!);
  language = sv as unknown as typeof language;
  signedIn = true;
});
afterEach(() => {
  act(() => root.unmount());
  setProjectMenuContext(null);
  document.body.innerHTML = "";
});

test("Inloggad besökare hittar alla fyra ingångar i rätt ordning", () => {
  open("/");
  expect(labels("nav button[aria-expanded]")).toEqual(["Upptäck", "Förverkliga", "Organisationer", "Mitt GT"]);
});
test("Anonym besökare ser publika ingångar utan privata genvägar", () => {
  signedIn = false;
  open("/projects/new");
  expect(labels("nav button[aria-expanded]")).toEqual(["Upptäck", "Förverkliga", "Organisationer"]);
  expect(drawer().querySelector('a[href="/my-goodtribes"], a[href="/org/new"]')).toBeNull();
  expect(drawer().querySelector('[aria-current="page"]')?.getAttribute("href")).toBe(path);
});
test("Projekt med fasen Uppstart får fem rum och rätt mål för Resan", () => {
  open("/projects/demo/arbetsyta", true);
  expect(labels("nav a").slice(1, 6)).toEqual(["Hem", "Resan", "Arbetet", "Teamet", "Pengar och beslut"]);
  expect(drawer().querySelector('a[href="/projects/demo/uppstart"]')?.textContent).toBe("Resan");
});
test.each([
  ["arbetsyta", "Hem"], ["lean-canvas", "Resan"], ["tasks", "Arbetet"],
  ["wiki/start", "Teamet"], ["polls", "Pengar och beslut"],
])("Ett enda aktivt rum i menyn på %s", (subpath, name) => {
  open("/projects/demo/" + subpath, true);
  expect(labels('nav a[aria-current="page"]')).toEqual([name]);
});
test("Meny utan laddad projektkontext pekar ändå ut Resan för canvas", () => {
  open("/projects/demo/lean-canvas");
  expect(labels('nav a[aria-current="page"]')).toEqual(["Resan"]);
});
test("Öppning med tangentbord flyttar fokus in i dialogen", () => {
  open("/");
  expect(drawer().contains(document.activeElement)).toBe(true);
});
test("Escape stänger och återför fokus till den som öppnade", () => {
  open("/");
  drawer().querySelector<HTMLButtonElement>("aside button")!.focus();
  act(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
  expect(drawer()).toBeNull();
  expect(document.activeElement === toggle()).toBe(true);
});
test("Engelsk projektmeny lämnar inga svenska åtgärder", () => {
  language = en as unknown as typeof language;
  open("/projects/demo/tasks", true);
  expect(labels('nav a[aria-current="page"]')).toEqual(["Work"]);
  expect(drawer().textContent).not.toMatch(/Lossa menyn|Fäst menyn/);
});
