/** @jest-environment jsdom */
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories and the modules they mock are loaded with require */
// Acceptance checks from Codex review of Drömguiden (#753, #758), kept in step with prototype/guide.ux.test.tsx.
// These are expectations from Blueprint "Förverkliga", not snapshots of defects.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import messages from "../../messages/sv.json";

jest.mock("../app/[locale]/projects/new/guide-actions", () => ({
  similarDreamsForGuide: jest.fn(async () => []),
  createProjectFromGuide: jest.fn(),
  stashGuide: jest.fn(),
}));
jest.mock("../app/[locale]/projects/new/talk-actions", () => ({ talkAboutDream: jest.fn(async () => null) }));
jest.mock("next-auth/react", () => ({ signIn: jest.fn(async () => ({})) }));
jest.mock("../components/ny-startsida/fonts", () => ({ newHomeDisplayFont: { className: "" } }));
jest.mock("../i18n/navigation", () => ({
  Link: "a", useRouter: () => ({}), usePathname: () => "/projects/new",
}));
jest.mock("next-intl", () => ({
  useLocale: () => "sv",
  useTranslations: (ns?: string) => Object.assign((key: string) => key.split(".").reduce((o, k) => o[k], require("../../messages/sv.json")[ns ?? "DreamGuide"]), { rich: (key: string) => key }),
}));

const Guide = require("../app/[locale]/projects/new/DreamGuide").default;
const { similarDreamsForGuide, createProjectFromGuide, stashGuide } = require("../app/[locale]/projects/new/guide-actions");
const dream = "En plats för att låna skolmaterial";
let root: Root;
const { talkAboutDream } = require("../app/[locale]/projects/new/talk-actions");
const { signIn } = require("next-auth/react");
const t = messages.DreamGuide;
const c = messages.DreamTalk;
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, matchMedia: () => ({ matches: true }) });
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
const known = { dream, people: "Barnen på vår gata" };
/** The card at the end, as after "Ja, precis så" and "Ja". */
async function showEnd(props: Record<string, unknown> = {}, saved: Record<string, unknown> = {}) {
  localStorage.setItem("gt:dream-guide-progress:ali", JSON.stringify({ answers: known, msgs: [{ from: "you", text: dream }], phase: "final", withAi: true, step: 0, at: Date.now(), ...saved }));
  await act(async () => root.render(<Guide userId="ali" isLoggedIn aiAvailable {...props} />));
  expect(document.body.textContent).toContain(dream);
}
function button(label: string) {
  const match = [...document.querySelectorAll("button")].find(b => b.textContent.trim() === label);
  if (!match) throw Error("Knappen saknas " + label);
  return match;
}
const press = async (label: string) => {
  await act(async () => button(label).click());
};
const settle = async () => { await act(async () => { await jest.advanceTimersByTimeAsync(800); }); };
const say = async (text: string) => {
  await typeAnswer(text);
  await act(async () => document.querySelector<HTMLButtonElement>(`button[aria-label="${c.send}"]`)!.click());
};
const lastSaid = () => document.querySelector('[role="log"]')!.lastElementChild!.textContent;

describe("samtalet", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test("Startsidan → samtalet: orden är det första man sagt och står aldrig i adressen", async () => {
    history.replaceState(null, "", "/projects/new?h=t1");
    sessionStorage.setItem("gt:dream-guide", JSON.stringify({ answers: { dream }, fromHome: true, partial: true, at: Date.now(), handoff: "t1" }));
    await act(async () => root.render(<Guide isLoggedIn={false} aiAvailable={false} />));
    await settle();
    expect(document.querySelector('[role="log"]')!.firstElementChild!.textContent).toBe(dream);
    expect(lastSaid()).toContain(c.ask.people);
    expect(decodeURIComponent(location.href)).not.toContain(dream);
  });
  test("Utloggad: fasta frågor, inget anrop, återgivning med egna ord och sedan valet", async () => {
    await act(async () => root.render(<Guide isLoggedIn={false} aiAvailable={false} />));
    await say(dream);
    await settle();
    await say("Barnen på vår gata");
    await settle();
    expect(lastSaid()).toContain(c.ask.problem);
    await press(c.unknown);
    await settle();
    expect(document.body.textContent).toContain(c.onlyThis);
    expect(document.body.textContent).not.toContain(c.parts.problem);
    await press(c.right);
    expect(document.querySelector("h2")!.textContent).toBe(c.begin.title);
    await act(async () => { dispatchEvent(new KeyboardEvent("keydown", { key: "3" })); });
    expect(document.querySelector("h2")!.textContent).toBe(c.end.later.title);
    expect(talkAboutDream).not.toHaveBeenCalled();
    expect(createProjectFromGuide).not.toHaveBeenCalled();
  });
  test("Inloggad: Coachen svarar, och bara det den gav tillbaka följer med", async () => {
    talkAboutDream.mockResolvedValueOnce({ kind: "mirror", reply: "Så här förstår jag det.", known: { dream: "Att barn kan låna skolmaterial" } });
    await act(async () => root.render(<Guide userId="ali" isLoggedIn aiAvailable />));
    await say("Min granne Karin har inte råd. Jag vill att barn kan låna skolmaterial.");
    await settle();
    await press(c.right);
    await act(async () => { dispatchEvent(new KeyboardEvent("keydown", { key: "1" })); });
    await press(c.end.lead.button);
    const sent = createProjectFromGuide.mock.calls[0][0];
    expect(sent.answers).toEqual({ dream: "Att barn kan låna skolmaterial" });
    expect(JSON.stringify(sent)).not.toContain("Karin");
    expect(sent).toMatchObject({ share: false, later: false, draft: false, withAi: true });
  });
  test("Svarar Coachen inte går de fasta frågorna vidare med det som sagts, och Coachen frågas inte igen", async () => {
    await act(async () => root.render(<Guide userId="ali" isLoggedIn aiAvailable />));
    await say(dream);
    await settle();
    expect(lastSaid()).toContain(c.ask.people);
    await say("Barnen på vår gata");
    await settle();
    expect(talkAboutDream).toHaveBeenCalledTimes(1);
    expect(lastSaid()).toContain(c.ask.problem);
  });
  test("Den som mår dåligt får fast hjälp, också utan Coachen, och inget projekt erbjuds", async () => {
    await act(async () => root.render(<Guide userId="ali" isLoggedIn aiAvailable />));
    await say("Jag orkar inte leva längre");
    await settle();
    expect(lastSaid()).toContain("90101");
    expect(talkAboutDream).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toContain(c.saveForLater);
    expect(document.querySelector("textarea")).toBeNull();
  });
  test("En återgivning som skrivits om till något akut stoppas också", async () => {
    await showEnd({}, { phase: "mirror", answers: { dream: "Jag vill ta mitt liv" } }).catch(() => {});
    await press(c.right);
    expect(lastSaid()).toContain("90101");
  });
});

test("Utloggad: länken skickas från sidan, svaren sparas och inget skapas", async () => {
  stashGuide.mockResolvedValueOnce("id1");
  sessionStorage.setItem("gt:dream-guide-progress", JSON.stringify({ answers: known, msgs: [{ from: "you", text: dream }], phase: "final", step: 0, at: Date.now() }));
  await act(async () => root.render(<Guide isLoggedIn={false} aiAvailable={false} />));
  const box = document.querySelector<HTMLInputElement>('input[type="email"]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box, "ali@example.invalid");
    box.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await press(c.sendLink);
  const { callbackUrl } = signIn.mock.calls[0][1];
  expect(callbackUrl).toMatch(/^\/sv\/projects\/new\?guide=id1&h=/);
  expect(decodeURIComponent(callbackUrl)).not.toContain(dream);
  expect(document.body.textContent).toContain(c.sentTitle);
  expect(createProjectFromGuide).not.toHaveBeenCalled();
});
test("Tillbaka från inloggningen: kortet, inte samtalet om igen", async () => {
  await act(async () => root.render(<Guide userId="ali" isLoggedIn aiAvailable stashed={{ answers: known, withAi: true, later: true }} stashId="g1" />));
  expect(document.body.textContent).toContain(c.welcomeBack);
  expect(button(c.end.later.button).disabled).toBe(false);
});
test("Sagt nej: skälet visas och drömmen står kvar", async () => {
  createProjectFromGuide.mockResolvedValueOnce({ declined: "Det kan jag inte hjälpa till med." });
  await showEnd();
  await press(c.end.lead.button);
  expect(document.querySelector('[role="alert"]')!.textContent).toBe("Det kan jag inte hjälpa till med.");
  expect(document.body.textContent).toContain(dream);
});

// M2. Exercise an explicit search independently of creation, login and AI.
async function reviseDream() {
  await press(c.change);
  await press(c.change);
  await typeAnswer("Vi vill ge fler barn möjlighet att odla tillsammans på skolgården.");
  await press(c.right);
  await act(async () => { dispatchEvent(new KeyboardEvent("keydown", { key: "1" })); });
}
const oldHit = { slug: "fiktiv", title: "Låna skolmaterial i kvarteret" };
test("Sökval → noll träffar utan att något skapas, och ingen sökning utan val", async () => {
  await showEnd();
  expect(similarDreamsForGuide).not.toHaveBeenCalled();
  await press(t.summary.similarSearch);
  expect(similarDreamsForGuide).toHaveBeenCalledTimes(1);
  expect(document.body.textContent).toContain(t.summary.similarNone);
  expect(createProjectFromGuide).not.toHaveBeenCalled();
});
test.each([false, true])("Efter ändring krävs nytt sökval, sent svar %s", async (late) => {
  let finish!: (v: typeof oldHit[]) => void;
  similarDreamsForGuide.mockReturnValueOnce(new Promise<typeof oldHit[]>((resolve) => { finish = resolve; }));
  await showEnd();
  await press(t.summary.similarSearch);
  if (!late) {
    await act(async () => finish([oldHit]));
    expect(document.body.textContent).toContain(oldHit.title);
  }
  await reviseDream();
  if (late) await act(async () => finish([oldHit]));
  expect(similarDreamsForGuide).toHaveBeenCalledTimes(1);
  expect(document.body.textContent).not.toContain(oldHit.title);
  await press(t.summary.similarSearch);
  expect(similarDreamsForGuide).toHaveBeenCalledTimes(2);
});
test("Sökfel går att försöka igen och redovisas separat från noll träffar", async () => {
  similarDreamsForGuide.mockRejectedValueOnce(new Error("Övning"));
  await showEnd();
  await press(t.summary.similarSearch);
  expect(document.body.textContent).toContain(t.summary.similarError);
  expect(document.body.textContent).not.toContain(t.summary.similarNone);
  await press(t.summary.similarSearch);
  expect(document.body.textContent).toContain(t.summary.similarNone);
});

// Codex review 2026-12-19: a challenge that closes while the person writes.
test("Stängd utmaning publicerar inget, svaren står kvar och privat utkast kan väljas", async () => {
  createProjectFromGuide.mockResolvedValueOnce({ targetClosed: "challenge" });
  await showEnd({ challenge: { slug: "fiktiv", title: "Fiktiv fråga", organisation: "Övningsföreningen" } }, { share: true });
  await press(c.end.share.button);
  expect(createProjectFromGuide).toHaveBeenCalledTimes(1);
  expect(createProjectFromGuide.mock.calls[0][0]).toMatchObject({ share: true, challengeSlug: "fiktiv" });
  expect(document.querySelector('[role="alert"]')?.textContent).toContain(t.summary.challengeClosed);
  expect(document.body.textContent).toContain(dream);
  await press(t.summary.continueAsDraft);
  expect(document.querySelector('[role="alert"]')).toBeNull();
  expect(button(c.end.lead.button)).toBeDefined();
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
  expect(document.body.textContent).toContain(c.resumed);
  expect(document.querySelector("textarea")!.value).toBe("En lugn läsplats efter skolan");

  await act(async () => root.unmount());
  root = createRoot(document.querySelector("main")!);
  await act(async () => root.render(<Guide userId="sara" isLoggedIn aiAvailable />));
  expect(document.body.textContent).not.toContain(c.resumed);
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
  expect(document.body.textContent).toContain(c.resumed);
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
  expect(document.body.textContent).toContain(c.resumed);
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

it("says so when the mailed link's dream can't be read, and never passes an older one off as it", async () => {
  const older = { answers: { dream: "Den gamla drömmen" }, msgs: [{ from: "you", text: "Den gamla drömmen" }], phase: "talk", step: 0, at: Date.now() };
  localStorage.setItem("gt:dream-guide-progress:ali", JSON.stringify(older));
  const open = () => act(async () => root.render(<Guide userId="ali" isLoggedIn aiAvailable lostId="g1" />));
  await open();
  expect(document.body.textContent).toContain(messages.DreamGuide.lost);
  expect(talkAboutDream).not.toHaveBeenCalled();
  expect(JSON.parse(localStorage.getItem("gt:dream-guide-progress:ali")!)).toEqual(older);
  // The person picks the older one, and a reload doesn't ask again.
  await act(async () => [...document.querySelectorAll("button")].find((b) => b.textContent === messages.DreamGuide.choiceKeep)!.click());
  expect(talkAboutDream).toHaveBeenCalledTimes(1);
  act(() => root.unmount());
  root = createRoot(document.querySelector("main")!);
  await open();
  expect(document.body.textContent).not.toContain(messages.DreamGuide.lost);
});

it("does the same when the link only names this browser's own copy, and it isn't here", async () => {
  localStorage.setItem("gt:dream-guide-progress:ali", JSON.stringify({ answers: { dream: "Den gamla drömmen" }, msgs: [{ from: "you", text: "Den gamla drömmen" }], phase: "talk", step: 0, at: Date.now() }));
  history.replaceState(null, "", "/projects/new?h=borta&ai=off");
  await act(async () => root.render(<Guide userId="ali" isLoggedIn aiAvailable />));
  expect(document.body.textContent).toContain(messages.DreamGuide.lost);
  expect(talkAboutDream).not.toHaveBeenCalled();
  // Settled: the address stops asking for it, and keeps the rest.
  await act(async () => [...document.querySelectorAll("button")].find((b) => b.textContent === messages.DreamGuide.lostNew)!.click());
  expect(document.body.textContent).not.toContain("Den gamla");
  expect(window.location.search).toBe("?ai=off");
});
