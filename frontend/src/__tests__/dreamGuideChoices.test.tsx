/** @jest-environment jsdom */
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories and the modules they mock are loaded with require */
// Acceptance checks from Codex review of Drömguiden (#753, #758), kept in step with prototype/guide.ux.test.tsx.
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
  useTranslations: (ns?: string) => Object.assign((key: string) => key.split(".").reduce((o, k) => o[k], require("../../messages/sv.json")[ns ?? "DreamGuide"]), { rich: (key: string) => key }),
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
  sessionStorage.clear();
  history.replaceState(null, "", "/");
});
async function showSummary(withoutAi = false) {
  // As the start page hands it over: with its id in the copy and the address.
  history.replaceState(null, "", "/projects/new?h=t1");
  sessionStorage.setItem("gt:dream-guide", JSON.stringify({
    answers: { dream }, fromHome: true, withAi: true, at: Date.now(), handoff: "t1",
  }));
  await act(async () => root.render(<Guide isLoggedIn aiAvailable withoutAi={withoutAi} />));
  expect(document.querySelector("h1")?.textContent).toBe(t.summary.dreamHeading);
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
  const draft = [...document.querySelectorAll("label")].find((l) => l.textContent!.startsWith(t.summary.withAi))!;
  expect(draft.querySelector("input")!.checked).toBe(false);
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

// M2. Exercise an explicit search independently of creation, login and AI.
const press = async (label: string) => {
  await act(async () => button(label).click());
};
async function reviseDream(skip = false) {
  window.scrollTo = jest.fn();
  await press(`${t.change} ${t.questions.dream.area}`);
  const box = document.querySelector<HTMLTextAreaElement>("#guide-dream")!;
  expect(box.value).toBe(dream);
  await typeAnswer(skip ? "" : "Vi vill ge fler barn möjlighet att odla tillsammans på skolgården.");
  if (!skip) await press(t.summary.dreamDone);
  expect(document.querySelector("h1")?.textContent).toBe(t.summary.dreamHeading);
}
const oldHit = { slug: "fiktiv", title: "Låna skolmaterial i kvarteret" };
test("Sökval → noll träffar utan AI eller projektskapande", async () => {
  await showSummary(true);
  await press(t.summary.similarSearch);
  expect(similarDreamsForGuide).toHaveBeenCalledTimes(1);
  expect(document.body.textContent).toContain(t.summary.similarNone);
  expect(suggestGuideFollowUp).not.toHaveBeenCalled();
  expect(require("../app/[locale]/projects/new/guide-actions").createProjectFromGuide).not.toHaveBeenCalled();
});
test("Svar som valts bort ingår inte i sökningen", async () => {
  await showSummary(true);
  await reviseDream(true);
  expect(document.body.textContent).not.toContain(dream);
  const search = [...document.querySelectorAll("button")].find(b => b.textContent.trim() === t.summary.similarSearch);
  if (search) await act(async () => search.click());
  expect(similarDreamsForGuide.mock.calls.flat().join(" ")).not.toContain(dream);
});
test.each([false,true])("Efter ändring krävs nytt sökval, sent svar %s", async (late) => {
  let finish!: (v: typeof oldHit[]) => void;
  const response = new Promise<typeof oldHit[]>(resolve => { finish = resolve; });
  similarDreamsForGuide.mockReturnValueOnce(response);
  await showSummary(true);
  await press(t.summary.similarSearch);
  if (!late) {
    await act(async () => finish([oldHit]));
    expect(document.body.textContent).toContain(oldHit.title);
  }
  await reviseDream();
  if (late) await act(async () => finish([oldHit]));
  expect(similarDreamsForGuide).toHaveBeenCalledTimes(1);
  expect(document.body.textContent.includes(oldHit.title)).toBe(false);
  expect(button(t.summary.similarSearch).disabled).toBe(false);
  await press(t.summary.similarSearch);
  expect(similarDreamsForGuide).toHaveBeenCalledTimes(2);
});
test("Sökfel går att försöka igen och redovisas separat från noll träffar", async () => {
  similarDreamsForGuide.mockRejectedValueOnce(new Error("Övning"));
  await showSummary(true);
  await press(t.summary.similarSearch);
  expect(document.body.textContent.includes(t.summary.similarNone)).toBe(false);
  const retry = [...document.querySelectorAll("button")].find(b =>
    [t.summary.similarSearch, "Försök igen"].includes(b.textContent.trim()));
  expect(retry).toBeDefined();
  await act(async () => retry!.click());
  expect(similarDreamsForGuide).toHaveBeenCalledTimes(2);
  expect(document.body.textContent).toContain(t.summary.similarNone);
});

// Codex review 2026-12-19: a challenge that closes while the person writes.
test("Stängd utmaning publicerar inget, svaren står kvar och privat utkast kan väljas", async () => {
  const { createProjectFromGuide } = require("../app/[locale]/projects/new/guide-actions");
  createProjectFromGuide.mockResolvedValueOnce({ targetClosed: "challenge" });
  history.replaceState(null, "", "/projects/new?h=t2");
  sessionStorage.setItem("gt:dream-guide", JSON.stringify({ answers: { dream }, fromHome: true, withAi: false, at: Date.now(), handoff: "t2" }));
  await act(async () => root.render(<Guide isLoggedIn aiAvailable withoutAi challenge={{ slug: "fiktiv", title: "Fiktiv fråga", organisation: "Övningsföreningen" }} />));
  await act(async () => document.querySelectorAll<HTMLInputElement>('input[name="guide-share"]')[1].click());
  await press(t.summary.shareDreamButton);
  expect(createProjectFromGuide).toHaveBeenCalledTimes(1);
  expect(document.querySelector('[role="alert"]')?.textContent).toContain(t.summary.challengeClosed);
  expect(document.body.textContent).toContain(dream);
  await press(t.summary.continueAsDraft);
  expect(document.querySelector('[role="alert"]')).toBeNull();
  expect(button(t.summary.create)).toBeDefined();
  expect(createProjectFromGuide).toHaveBeenCalledTimes(1);
});

// Deltagartestets uppgift 2 (2026-12-21): sluta halvvägs och hitta tillbaka.
async function typeAnswer(text: string) {
  const box = document.querySelector("textarea")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(box, text);
    box.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
test("Det man skrivit finns kvar när man kommer tillbaka, bara för samma person", async () => {
  await act(async () => root.render(<Guide userId="ali" isLoggedIn aiAvailable />));
  await typeAnswer("En lugn läsplats efter skolan");
  await act(async () => root.unmount());
  root = createRoot(document.querySelector("main")!);
  await act(async () => root.render(<Guide userId="ali" isLoggedIn aiAvailable />));
  expect(document.body.textContent).toContain(t.resumed);
  expect(document.querySelector("textarea")!.value).toBe("En lugn läsplats efter skolan");

  await act(async () => root.unmount());
  root = createRoot(document.querySelector("main")!);
  await act(async () => root.render(<Guide userId="sara" isLoggedIn aiAvailable />));
  expect(document.body.textContent).not.toContain(t.resumed);
  expect(document.querySelector("textarea")!.value).toBe("");
});
test("Börja om tömmer det sparade", async () => {
  await act(async () => root.render(<Guide userId="ali" isLoggedIn aiAvailable />));
  await typeAnswer("Något att börja om från");
  await act(async () => root.unmount());
  root = createRoot(document.querySelector("main")!);
  await act(async () => root.render(<Guide userId="ali" isLoggedIn aiAvailable />));
  await act(async () => button(t.startOver).click());
  expect(document.querySelector("textarea")!.value).toBe("");
  expect(localStorage.getItem("gt:dream-guide-progress:ali")).toBeNull();
});

test("En ny dröm från startsidan frågar innan den ersätter en påbörjad", async () => {
  localStorage.setItem("gt:dream-guide-progress:ali", JSON.stringify({ answers: { dream: "Den gamla drömmen" }, step: 1, at: Date.now() }));
  history.replaceState(null, "", "/projects/new?h=n1");
  sessionStorage.setItem("gt:dream-guide", JSON.stringify({ answers: { dream: "Den nya drömmen" }, fromHome: true, partial: true, at: Date.now(), handoff: "n1" }));
  await act(async () => root.render(<Guide userId="ali" isLoggedIn aiAvailable />));
  expect(document.body.textContent).toContain(t.choiceKeep);
  // Nothing saved over the begun one while the choice waits.
  expect(JSON.parse(localStorage.getItem("gt:dream-guide-progress:ali")!).answers.dream).toBe("Den gamla drömmen");
  await act(async () => button(t.choiceKeep).click());
  expect(document.body.textContent).toContain(t.resumed);
});
test("En kvarlämnad överlämning utan id följer inte med till nästa person", async () => {
  sessionStorage.setItem("gt:dream-guide", JSON.stringify({ answers: { dream: "Alis dröm" }, fromHome: true, partial: true, at: Date.now(), handoff: "a1" }));
  await act(async () => root.render(<Guide userId="sara" isLoggedIn aiAvailable />));
  expect(document.querySelector("textarea")!.value).toBe("");
  expect(document.body.textContent).not.toContain("Alis dröm");
});

// Codex, 0ffcf116 (omprov 2 av #898).
test("Fortsätt med den påbörjade tar tillbaka allt, även namn och val", async () => {
  localStorage.setItem("gt:dream-guide-progress:ali", JSON.stringify({ answers: { dream: "Läsplatsen" }, name: "Läsplatsen", withAi: false, microTask: false, step: 1, at: Date.now() }));
  history.replaceState(null, "", "/projects/new?h=c1");
  sessionStorage.setItem("gt:dream-guide", JSON.stringify({ answers: { dream: "Cykelverkstan" }, fromHome: true, partial: true, at: Date.now(), handoff: "c1" }));
  await act(async () => root.render(<Guide userId="ali" isLoggedIn aiAvailable />));
  await act(async () => button(t.choiceKeep).click());
  const saved = JSON.parse(localStorage.getItem("gt:dream-guide-progress:ali")!);
  expect(saved).toMatchObject({ name: "Läsplatsen", withAi: false, microTask: false });
  expect(saved.answers.dream).toBe("Läsplatsen");
});
test("Samma dröm igen från startsidan fortsätter med svaren", async () => {
  localStorage.setItem("gt:dream-guide-progress:ali", JSON.stringify({ answers: { dream: "Läsplatsen", problem: "Inget lugnt rum" }, step: 2, at: Date.now() }));
  history.replaceState(null, "", "/projects/new?h=s1");
  sessionStorage.setItem("gt:dream-guide", JSON.stringify({ answers: { dream: "Läsplatsen" }, fromHome: true, partial: true, at: Date.now(), handoff: "s1" }));
  await act(async () => root.render(<Guide userId="ali" isLoggedIn aiAvailable />));
  expect(document.body.textContent).toContain(t.resumed);
  expect(document.body.textContent).not.toContain(t.choiceKeep);
  expect(JSON.parse(localStorage.getItem("gt:dream-guide-progress:ali")!).answers.problem).toBe("Inget lugnt rum");
});
test("Valet spärrar guiden och den nya drömmen finns kvar vid omladdning", async () => {
  localStorage.setItem("gt:dream-guide-progress:ali", JSON.stringify({ answers: { dream: "Läsplatsen" }, step: 1, at: Date.now() }));
  history.replaceState(null, "", "/projects/new?h=r1");
  sessionStorage.setItem("gt:dream-guide", JSON.stringify({ answers: { dream: "Cykelverkstan" }, fromHome: true, partial: true, at: Date.now(), handoff: "r1" }));
  await act(async () => root.render(<Guide userId="ali" isLoggedIn aiAvailable />));
  expect(document.querySelector("[inert]")).not.toBeNull();
  // A reload before choosing: the new dream is still there to choose.
  expect(JSON.parse(sessionStorage.getItem("gt:dream-guide")!).answers.dream).toBe("Cykelverkstan");
  await act(async () => button(t.choiceNew).click());
  expect(document.querySelector("[inert]")).toBeNull();
  expect(sessionStorage.getItem("gt:dream-guide")).toBeNull();
});

// Codex, a2c0dabb8 (omprov 3 av #900).
test("En omladdning av inloggningens returlänk behåller det man valt sedan", async () => {
  localStorage.setItem("gt:dream-guide-progress:ali", JSON.stringify({ answers: { dream: "Läsplatsen" }, microTask: false, stashId: "g1", step: 6, at: Date.now() }));
  const stashed = { answers: { dream: "Läsplatsen" }, microTask: true, withAi: true };
  await act(async () => root.render(<Guide userId="ali" isLoggedIn aiAvailable stashed={stashed} stashId="g1" />));
  expect(JSON.parse(localStorage.getItem("gt:dream-guide-progress:ali")!).microTask).toBe(false);
});
test("Den nya drömmen från reservkopian finns kvar vid omladdning före valet", async () => {
  localStorage.setItem("gt:dream-guide-progress:ali", JSON.stringify({ answers: { dream: "Läsplatsen" }, step: 1, at: Date.now() }));
  history.replaceState(null, "", "/projects/new?h=x1");
  // Only the shared copy (a login link opened in a new tab): nothing in this tab.
  localStorage.setItem("gt:dream-guide", JSON.stringify({ answers: { dream: "Cykelverkstan" }, fromHome: true, partial: true, at: Date.now(), handoff: "x1" }));
  await act(async () => root.render(<Guide userId="ali" isLoggedIn aiAvailable />));
  expect(document.body.textContent).toContain(t.choiceKeep);
  expect(JSON.parse(sessionStorage.getItem("gt:dream-guide")!).answers.dream).toBe("Cykelverkstan");
  await act(async () => root.unmount());
  root = createRoot(document.querySelector("main")!);
  await act(async () => root.render(<Guide userId="ali" isLoggedIn aiAvailable />));
  expect(document.body.textContent).toContain(t.choiceKeep);
});

// #984: one answer is enough, the rest is asked once the project exists.
test("Drömmen från startsidan går rakt till sammanfattningen och kan bli ett projekt", async () => {
  history.replaceState(null, "", "/projects/new?h=k1");
  sessionStorage.setItem("gt:dream-guide", JSON.stringify({ answers: { dream }, fromHome: true, partial: true, at: Date.now(), handoff: "k1" }));
  await act(async () => root.render(<Guide isLoggedIn aiAvailable />));
  expect(document.querySelector("h1")?.textContent).toBe(t.summary.dreamHeading);
  expect(button(t.summary.create).disabled).toBe(false);
  // Closed, but it says what applies.
  expect(document.querySelector<HTMLElement>("#guide-more")!.hidden).toBe(true);
  expect(document.body.textContent).toContain("{choices}");
});
test("Svara nu tar de öppna frågorna i rad och slutar på sammanfattningen", async () => {
  window.scrollTo = jest.fn();
  await showSummary(true);
  await press(t.summary.answerNow);
  const long = "Barn på vår gata saknar en trygg plats att läsa läxor på efter skolan.";
  await typeAnswer(long);
  await press(t.next);
  expect(document.querySelector("h1")?.textContent).toBe(t.questions.why_you.title);
  await press(t.unknown);
  await press(t.unknown);
  await press(t.unknown);
  expect(document.querySelector("h1")?.textContent).toBe(t.summary.dreamHeading);
  expect(document.body.textContent).toContain(long);
});
test("Vet inte än på drömmen leder till en annan fråga, inte till ett tomt projekt", async () => {
  window.scrollTo = jest.fn();
  await act(async () => root.render(<Guide isLoggedIn aiAvailable withoutAi />));
  await press(t.unknown);
  expect(document.querySelector("h1")?.textContent).toBe(t.questions.problem.title);
});
