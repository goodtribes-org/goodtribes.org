jest.mock("../lib/prisma", () => ({ prisma: {} }));
jest.mock("../lib/aiParticipant", () => ({ getAiParticipantUser: async () => ({ id: "ai", name: "GoodTribes" }) }));

import { limitReason, monthBaseMicro, type LimitFacts } from "../lib/aiLimits";

const credits = (n: number) => n * 10_000;
const project = { account: "PROJECT" as const, projectId: "p1" };
const base = credits(200);

const user = (personSpentMicro: number, extra: Partial<LimitFacts> = {}): LimitFacts => ({ target: project, initiator: "USER", hasUser: true, baseMicro: base, personSpentMicro, solo: false, ...extra });

describe("monthBaseMicro (steg 8)", () => {
  it("is the balance when the month began plus what was given since, and never counts a negative start", () => {
    expect(monthBaseMicro(credits(150), credits(100))).toBe(credits(250));
    expect(monthBaseMicro(credits(-5), credits(200))).toBe(credits(200));
    expect(monthBaseMicro(0, 0)).toBe(0);
  });
});

describe("limitReason", () => {
  const env = { ...process.env };
  afterEach(() => { process.env = { ...env }; });

  it("person_share: a person may use up to half the base, not more", () => {
    expect(limitReason(user(credits(99)))).toBeNull();
    expect(limitReason(user(credits(100)))).toBe("person_share");
  });

  it("someone alone in the project is exempt from the person share", () => {
    expect(limitReason(user(credits(190), { solo: true }))).toBeNull();
  });

  it("background_share counts BACKGROUND and AGENT against 40 %, and the person share doesn't apply to them", () => {
    const bg = (initiator: "BACKGROUND" | "AGENT", spent: number): LimitFacts => ({ target: project, initiator, hasUser: false, baseMicro: base, backgroundSpentMicro: spent, solo: true });
    expect(limitReason(bg("BACKGROUND", credits(79)))).toBeNull();
    expect(limitReason(bg("BACKGROUND", credits(80)))).toBe("background_share");
    expect(limitReason(bg("AGENT", credits(80)))).toBe("background_share");
    // A person's own call isn't held back by what the background spent.
    expect(limitReason({ ...user(0), backgroundSpentMicro: credits(150) })).toBeNull();
  });

  it("intro_person_month: 100 credits a month per person on the introduction pool", () => {
    const intro = (spent: number, hasUser = true): LimitFacts => ({ target: { account: "INTRO_POOL" }, initiator: "USER", hasUser, introPersonSpentMicro: spent });
    expect(limitReason(intro(credits(99)))).toBeNull();
    expect(limitReason(intro(credits(100)))).toBe("intro_person_month");
    expect(limitReason(intro(credits(500), false))).toBeNull();
  });

  it("the platform pool has no limits per person", () => {
    expect(limitReason({ target: { account: "PLATFORM_POOL" }, initiator: "USER", hasUser: true })).toBeNull();
  });

  it("the shares can be set by environment", () => {
    process.env.AI_PERSON_SHARE_PCT = "25";
    expect(limitReason(user(credits(50)))).toBe("person_share");
    process.env.AI_INTRO_PERSON_MONTHLY_CREDITS = "10";
    expect(limitReason({ target: { account: "INTRO_POOL" }, initiator: "USER", hasUser: true, introPersonSpentMicro: credits(10) })).toBe("intro_person_month");
  });
});
