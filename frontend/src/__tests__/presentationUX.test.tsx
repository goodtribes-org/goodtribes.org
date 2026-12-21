/** @jest-environment jsdom */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import sv from "../../messages/sv.json";
import en from "../../messages/en.json";
import DreamHero from "../components/ny-startsida/DreamHero";
import HomeDreamBox, { HomeStartProjectLink } from "../components/ny-startsida/HomeDreamBox";
import { countVisitEvent } from "../components/PageVisitBeacon";
import HubTabs from "../app/[locale]/projects/[slug]/HubTabs";

// Only client UI. Never call tracking, routing, authentication, AI or server actions.
const mockPush = jest.fn();
const mockFollowUp = jest.fn();
let mockPath = "";
jest.mock("../i18n/navigation", () => ({
  Link: "a",
  useRouter: () => ({ push: mockPush }),
  usePathname: () => mockPath,
}));
jest.mock("../components/PageVisitBeacon", () => ({ countVisitEvent: jest.fn() }));
jest.mock("../app/[locale]/projects/new/guide-actions", () => ({
  suggestGuideFollowUp: (...args: unknown[]) => mockFollowUp(...args),
}));
jest.mock("../components/ny-startsida/fonts", () => ({ newHomeDisplayFont: { className: "" } }));

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  jest.clearAllMocks();
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  localStorage.clear();
  sessionStorage.clear();
  Reflect.deleteProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT");
});

function enter(text: string) {
  const box = container.querySelector("textarea")!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(box, text);
    box.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const submit = () => container.querySelector<HTMLButtonElement>("button[type=submit]")!;
const click = async (button: HTMLButtonElement) => act(async () => { button.click(); });
const dream = "Vi vill rusta upp begagnade datorer tillsammans med elever på skolan.";

describe.each([["sv", sv], ["en", en]] as const)("%s", (locale, messages) => {
  function show(view: React.ReactNode) {
    act(() => root.render(
      <NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC">
        {view}
      </NextIntlClientProvider>
    ));
  }
  // The start page's box (#858, Codex 33251781): the active way into the guide.
  function typeDream(text: string) {
    const box = container.querySelector<HTMLInputElement>("#home-dream")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box, text);
      box.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }
  it("hands the start page's dream to the guide, labelled and counted once", async () => {
    show(<HomeDreamBox />);
    const box = container.querySelector<HTMLInputElement>("#home-dream")!;
    expect(container.querySelector('label[for="home-dream"]')?.textContent).toBe(messages.NewHomePage.scene.dreamPlaceholder);
    expect(submit().getAttribute("aria-label")).toBe(messages.NewHomePage.scene.dreamSubmit);
    expect(document.getElementById(box.getAttribute("aria-describedby")!)?.textContent).toBe(messages.NewHomePage.scene.dreamNote);
    expect(box.maxLength).toBe(2000);
    typeDream(dream);
    await click(submit());
    const saved = JSON.parse(sessionStorage.getItem("gt:dream-guide")!);
    expect(saved).toMatchObject({ answers: { dream }, fromHome: true, partial: true });
    expect(mockPush.mock.calls).toEqual([[`/projects/new?h=${saved.handoff}`]]);
    expect(countVisitEvent).toHaveBeenCalledTimes(1);
  });

  it("keeps the dream on the page when the browser won't save it", async () => {
    show(<HomeDreamBox />);
    typeDream(dream);
    const setItem = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("denied"); });
    await click(submit());
    setItem.mockRestore();
    expect(mockPush).not.toHaveBeenCalled();
    expect(container.querySelector<HTMLInputElement>("#home-dream")!.value).toBe(dream);
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(messages.NewHomePage.scene.dreamSaveFailed);
  });

  it("takes the box's text along from Starta ett projekt too, and stays when it can't", async () => {
    show(<><HomeDreamBox /><HomeStartProjectLink label="start" /></>);
    typeDream(dream);
    const link = container.querySelector<HTMLAnchorElement>("a")!;
    const setItem = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("denied"); });
    await act(async () => { link.click(); });
    setItem.mockRestore();
    expect(mockPush).not.toHaveBeenCalled();
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(messages.NewHomePage.scene.dreamSaveFailed);
    await act(async () => { link.click(); });
    const saved = JSON.parse(localStorage.getItem("gt:dream-guide")!);
    expect(saved.answers).toEqual({ dream });
    expect(mockPush.mock.calls).toEqual([[`/projects/new?h=${saved.handoff}`]]);
  });

  it("counts and leaves once, however many presses", async () => {
    show(<><HomeDreamBox /><HomeStartProjectLink label="start" /></>);
    typeDream(dream);
    await click(submit());
    await click(submit());
    await act(async () => { container.querySelector<HTMLAnchorElement>("a")!.click(); });
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(countVisitEvent).toHaveBeenCalledTimes(1);
  });

  it("preserves answers through back, skip and handoff without putting text in the URL", async () => {
    show(<DreamHero />);
    expect(container.textContent).toContain(messages.NewHomePage.hero.intro);
    expect(submit().disabled).toBe(true);
    const box = container.querySelector("textarea")!;
    expect(document.getElementById(box.getAttribute("aria-describedby")!)?.textContent).toBeTruthy();
    expect(document.getElementById(box.getAttribute("aria-labelledby")!)?.textContent).toBe(messages.DreamGuide.questions.dream.title);
    enter(dream);
    for (const options of [{ isComposing: true }, { shiftKey: true }]) {
      act(() => { box.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, ...options })); });
      expect(container.querySelector("textarea")).toBe(box);
    }
    await click(submit());
    expect(submit().getAttribute("aria-label")).toBe(messages.DreamGuide.next.replace(/\s*→$/, ""));
    await click(container.querySelector<HTMLButtonElement>("button[type=button]")!);
    expect(container.querySelector("textarea")!.value).toBe(dream);
    await click(submit());
    for (let i = 0; i < 4; i++) {
      const skip = [...container.querySelectorAll("button")].find(b => b.textContent === messages.DreamGuide.unknown)!;
      await click(skip);
    }
    const groups = container.querySelectorAll('[role="group"]');
    expect(groups).toHaveLength(3);
    const chip = groups[0].querySelector("button")!;
    await click(chip);
    expect(chip.getAttribute("aria-pressed")).toBe("true");
    expect(submit().textContent).toBe(messages.DreamGuide.conditions.toSummary.replace(/\s*→$/, ""));
    expect(mockPush).not.toHaveBeenCalled();
    await click(submit());
    const saved = JSON.parse(localStorage.getItem("gt:dream-guide")!);
    expect(mockPush.mock.calls).toEqual([[`/projects/new?h=${saved.handoff}`]]);
    expect(saved).toMatchObject({
      answers: { dream }, unknown: ["problem", "why_you", "idea", "people"], conditions: { time: "low" }, fromHome: true,
    });
    expect(mockFollowUp).not.toHaveBeenCalled();
  });

  it("offers a local question if the follow-up service is unavailable", async () => {
    mockFollowUp.mockRejectedValueOnce(new Error("offline"));
    show(<DreamHero />);
    enter("Skola");
    await click(submit());
    expect(container.querySelector("#nh-question")!.textContent).toBe(messages.DreamGuide.questions.dream.followUp);
    await click(submit());
    expect(container.querySelector("#nh-question")!.textContent).toBe(messages.DreamGuide.questions.problem.title);
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("marks the current page and hides lead-only links for a member", () => {
    mockPath = "/projects/demo/arbetsyta";
    show(<HubTabs slug="demo" />);
    expect(container.querySelector("nav")?.getAttribute("aria-label")).toBe(messages.ProjectSideNav.roomHome);
    expect(container.querySelectorAll('[aria-current="page"]')).toHaveLength(1);
    expect(container.querySelector('[aria-current="page"]')?.getAttribute("href")).toBe(mockPath);
    expect(container.querySelector('a[href$="/inkorg"]')).toBeNull();
    show(<HubTabs slug="demo" isLead />);
    expect(container.querySelector('a[href$="/inkorg"]')).not.toBeNull();
    mockPath = "/projects/demo/lean-canvas";
    show(<HubTabs slug="demo" />);
    expect(container.querySelector("nav")).toBeNull();
  });
});
