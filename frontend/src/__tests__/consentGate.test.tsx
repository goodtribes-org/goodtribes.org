/** @jest-environment jsdom */
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories and the modules they mock are loaded with require */
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import messages from "../../messages/sv.json";

const mockReload = jest.fn();
const mockLeave = jest.fn();
jest.mock("../lib/signupConsent", () => ({ ...jest.requireActual("../lib/signupConsent"), reloadPage: () => mockReload(), leaveForStart: (p: string) => mockLeave(p) }));
let mockPath = "/sv/projects/new";
jest.mock("../app/[locale]/agreements-actions", () => ({ acceptAgreements: jest.fn(), acceptAgreementsFromSignup: jest.fn(), whatWaits: jest.fn() }));
jest.mock("next-auth/react", () => ({ signOut: jest.fn() }));
jest.mock("next/navigation", () => ({ usePathname: () => mockPath, useSearchParams: () => new URLSearchParams(window.location.search) }));
jest.mock("../components/LocaleSwitcher", () => ({ __esModule: true, default: () => null }));
jest.mock("../components/ny-startsida/fonts", () => ({ newHomeDisplayFont: { className: "" } }));
jest.mock("next-intl", () => ({ useTranslations: () => (key: string) => require("../../messages/sv.json").Consent[key] }));

const Gate = require("../components/ConsentGate").default;
const { acceptAgreements, acceptAgreementsFromSignup, whatWaits } = require("../app/[locale]/agreements-actions");
const t = messages.Consent;
const texts = { agreement: '<p>Hela avtalet <a href="/code-of-conduct">koden</a></p>', code: "<p>Hela koden</p>" };
let root: Root;

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  jest.resetAllMocks();
  mockPath = "/sv/projects/new";
  document.cookie = "gt_signup_consent=; path=/; max-age=0";
  localStorage.clear();
  sessionStorage.clear();
  history.replaceState(null, "", mockPath);
  (whatWaits as jest.Mock).mockResolvedValue(null);
  Page.mockImplementation(() => <h1>Sidan</h1>);
  document.body.innerHTML = "<main id=app></main>";
  root = createRoot(document.getElementById("app")!);
});
afterEach(() => act(() => root.unmount()));

const Page = jest.fn();
const show = (t: object | null = texts) => act(async () => root.render(<Gate texts={t} userId="ali" email="ali@example.org"><Page /></Gate>));
const button = (name: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === name)!;
const boxes = () => [...document.querySelectorAll<HTMLInputElement>("input[type=checkbox]")];

it("asks for both, with nothing ticked, before anything is saved", async () => {
  await show();
  expect(boxes().map((b) => b.checked)).toEqual([false, false]);
  expect(button(t.continue).disabled).toBe(true);
  await act(async () => boxes()[0].click());
  expect(button(t.continue).disabled).toBe(true);
  expect(document.body.textContent).toContain(t.oneLeft);
  await act(async () => boxes()[1].click());
  (acceptAgreements as jest.Mock).mockResolvedValue({ ok: true });
  await act(async () => button(t.continue).click());
  expect(acceptAgreements).toHaveBeenCalledWith("ali", true, true);
  expect(mockReload).toHaveBeenCalled();
});

it("says so when saving fails, and keeps the ticks", async () => {
  await show();
  await act(async () => boxes().forEach((b) => b.click()));
  (acceptAgreements as jest.Mock).mockRejectedValue(new Error("offline"));
  await act(async () => button(t.continue).click());
  expect(document.body.textContent).toContain(t.failed);
  expect(boxes().every((b) => b.checked)).toBe(true);
  expect(mockReload).not.toHaveBeenCalled();
});

it("shows the full text in place, and its links open beside it", async () => {
  await show();
  await act(async () => button(t.agreementRead).click());
  const link = document.querySelector<HTMLAnchorElement>("[role=region] a")!;
  link.addEventListener("click", (e) => e.preventDefault());
  await act(async () => link.click());
  expect(link.target).toBe("_blank");
});

it("says what is waiting: the invite, the dream the link names, or the one begun here", async () => {
  mockPath = "/sv/invite/abc";
  history.replaceState(null, "", mockPath);
  (whatWaits as jest.Mock).mockResolvedValue({ kind: "invite", text: "Cykelköket" });
  await show();
  expect(whatWaits).toHaveBeenCalledWith({ invite: "abc" });
  expect(document.body.textContent).toContain(`${t.waitsInvite}Cykelköket`);
  act(() => root.unmount());

  root = createRoot(document.getElementById("app")!);
  mockPath = "/sv/projects/new";
  localStorage.setItem("gt:dream-guide-progress:ali", JSON.stringify({ answers: { dream: "Den gamla" }, step: 0, at: Date.now() }));
  history.replaceState(null, "", mockPath);
  await show();
  expect(document.body.textContent).toContain(`${t.waitsDream}Den gamla`);
  act(() => root.unmount());

  // The link's own dream can't be read: never the older one in its place.
  root = createRoot(document.getElementById("app")!);
  history.replaceState(null, "", `${mockPath}?guide=g1`);
  (whatWaits as jest.Mock).mockResolvedValue(null);
  await show();
  expect(document.body.textContent).not.toContain("Den gamla");
});

it("keeps the page itself away until both are accepted", async () => {
  await show();
  expect(Page).not.toHaveBeenCalled();
  await show(null);
  expect(Page).toHaveBeenCalled();
});

it("doesn't load the page while the signup's ticks are being recorded", async () => {
  document.cookie = "gt_signup_consent=x; path=/";
  (acceptAgreementsFromSignup as jest.Mock).mockReturnValue(new Promise(() => {}));
  await show();
  expect(Page).not.toHaveBeenCalled();
});

it("leaves the page when someone else has signed in meanwhile", async () => {
  await show();
  await act(async () => boxes().forEach((b) => b.click()));
  (acceptAgreements as jest.Mock).mockResolvedValue({ error: "another_user" });
  await act(async () => button(t.continue).click());
  expect(mockReload).not.toHaveBeenCalled();
  expect(mockLeave).toHaveBeenCalledWith("/sv/projects/new");
});

it("records the signup's ticks once, drops the cookie and loads the page again", async () => {
  document.cookie = "gt_signup_consent=x; path=/";
  (acceptAgreementsFromSignup as jest.Mock).mockClear().mockResolvedValue({ ok: true });
  await act(async () => root.render(<StrictMode><Gate texts={texts} userId="ali" email="ali@example.org"><Page /></Gate></StrictMode>));
  expect(acceptAgreementsFromSignup).toHaveBeenCalledTimes(1);
  expect(mockReload).toHaveBeenCalledTimes(1);
  expect(document.cookie).not.toContain("gt_signup_consent");
  expect(document.querySelector("dialog")).toBeNull();
});

it("locks the ticks while saving, and says who is signed in", async () => {
  await show();
  await act(async () => boxes().forEach((b) => b.click()));
  (acceptAgreements as jest.Mock).mockReturnValue(new Promise(() => {}));
  await act(async () => button(t.continue).click());
  expect(boxes().every((b) => b.disabled)).toBe(true);
  expect(document.body.textContent).toContain(t.signedInAs);
});

it("stays away from the texts' own pages, and from anyone who has accepted", async () => {
  mockPath = "/sv/code-of-conduct";
  await show();
  expect(document.querySelector("dialog")).toBeNull();
  mockPath = "/sv";
  await show(null);
  expect(document.querySelector("dialog")).toBeNull();
});

it("doesn't ask again right after both were ticked when signing up", async () => {
  document.cookie = "gt_signup_consent=x; path=/";
  (acceptAgreementsFromSignup as jest.Mock).mockResolvedValue({ ok: true });
  await show();
  expect(document.querySelector("dialog")).toBeNull();
  expect(mockReload).toHaveBeenCalled();
});

it("shows, saves and does nothing of a personal address someone else opened before a reload", async () => {
  // Also with nobody signed in in between, and in the other language.
  for (const search of ["?guide=g1", "?h=abc", "?do=like"]) {
    sessionStorage.setItem(`gt:opened-by:/projects/new${search}`, "bo");
    history.replaceState(null, "", `/sv/projects/new${search}`);
    for (const asked of [texts, null]) {
      await show(asked);
      expect(document.querySelector("dialog")).toBeNull();
    }
    expect(mockLeave).toHaveBeenCalledWith("/sv/projects/new");
    mockLeave.mockClear();
    act(() => root.unmount());
    root = createRoot(document.getElementById("app")!);
  }
  expect(Page).not.toHaveBeenCalled();
  expect(whatWaits).not.toHaveBeenCalled();
});

it("lets the right person in on a personal address, first time and after a reload", async () => {
  history.replaceState(null, "", "/sv/projects/new?guide=g1");
  await show();
  expect(whatWaits).toHaveBeenCalledWith({ guide: "g1" });
  act(() => root.unmount());
  root = createRoot(document.getElementById("app")!);
  await show(null);
  expect(Page).toHaveBeenCalled();
  expect(mockLeave).not.toHaveBeenCalled();
});

// Last: from here on this tab was opened by someone else.
it("shows the next person nothing of the page someone else opened, also after a change of language", async () => {
  await show(null);
  Page.mockClear();
  act(() => root.unmount());
  root = createRoot(document.getElementById("app")!);
  mockPath = "/en/projects/new";
  await act(async () => root.render(<Gate texts={texts} userId="bo" email="bo@example.org"><Page /></Gate>));
  expect(mockLeave).toHaveBeenCalledWith("/en/projects/new");
  expect(Page).not.toHaveBeenCalled();
  expect(document.querySelector("dialog")).toBeNull();
});
