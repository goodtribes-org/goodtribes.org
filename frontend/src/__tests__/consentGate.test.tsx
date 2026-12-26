/** @jest-environment jsdom */
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories and the modules they mock are loaded with require */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import messages from "../../messages/sv.json";

const mockRouter = { refresh: jest.fn() };
let mockPath = "/sv/projects/new";
jest.mock("../app/[locale]/agreements-actions", () => ({ acceptAgreements: jest.fn(), acceptAgreementsFromSignup: jest.fn() }));
jest.mock("next-auth/react", () => ({ signOut: jest.fn() }));
jest.mock("next/navigation", () => ({ usePathname: () => mockPath, useRouter: () => mockRouter }));
jest.mock("../components/LocaleSwitcher", () => ({ __esModule: true, default: () => null }));
jest.mock("../components/ny-startsida/fonts", () => ({ newHomeDisplayFont: { className: "" } }));
jest.mock("next-intl", () => ({ useTranslations: () => (key: string) => require("../../messages/sv.json").Consent[key] }));

const Gate = require("../components/ConsentGate").default;
const Waits = require("../components/ConsentWaits").default;
const { acceptAgreements, acceptAgreementsFromSignup } = require("../app/[locale]/agreements-actions");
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
  document.cookie = "gt_signup_consent=; max-age=0";
  document.body.innerHTML = "<div id=app></div>";
  root = createRoot(document.getElementById("app")!);
});
afterEach(() => act(() => root.unmount()));

const show = (waits?: object) => act(async () => root.render(<><Gate texts={texts} />{waits && <Waits {...waits} />}</>));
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
  expect(acceptAgreements).toHaveBeenCalledWith(true, true);
  expect(mockRouter.refresh).toHaveBeenCalled();
});

it("says so when saving fails, and keeps the ticks", async () => {
  await show();
  await act(async () => boxes().forEach((b) => b.click()));
  (acceptAgreements as jest.Mock).mockRejectedValue(new Error("offline"));
  await act(async () => button(t.continue).click());
  expect(document.body.textContent).toContain(t.failed);
  expect(boxes().every((b) => b.checked)).toBe(true);
  expect(mockRouter.refresh).not.toHaveBeenCalled();
});

it("shows the full text in place, and its links open beside it", async () => {
  await show();
  await act(async () => button(t.agreementRead).click());
  const link = document.querySelector<HTMLAnchorElement>("[role=region] a")!;
  link.addEventListener("click", (e) => e.preventDefault());
  await act(async () => link.click());
  expect(link.target).toBe("_blank");
});

it("says what is waiting: the dream or the invite, else nothing", async () => {
  await show();
  expect(document.body.textContent).not.toContain(t.waitsDream);
  await show({ kind: "dream", text: "Lånecyklar i Tensta" });
  expect(document.body.textContent).toContain(`${t.waitsDream}Lånecyklar i Tensta`);
  await show({ kind: "invite", text: "Cykelköket" });
  expect(document.body.textContent).toContain(`${t.waitsInvite}Cykelköket`);
  await show();
  expect(document.body.textContent).not.toContain("Cykelköket");
});

it("stays away from the texts' own pages, and from anyone who has accepted", async () => {
  mockPath = "/sv/code-of-conduct";
  await show();
  expect(document.querySelector("dialog")).toBeNull();
  mockPath = "/sv";
  await act(async () => root.render(<Gate texts={null} />));
  expect(document.querySelector("dialog")).toBeNull();
});

it("doesn't ask again right after both were ticked when signing up", async () => {
  document.cookie = "gt_signup_consent=x";
  (acceptAgreementsFromSignup as jest.Mock).mockResolvedValue({ ok: true });
  await show();
  expect(document.querySelector("dialog")).toBeNull();
  expect(mockRouter.refresh).toHaveBeenCalled();
});
