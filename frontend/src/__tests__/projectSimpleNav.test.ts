import { buildSimpleProjectNav, hubForPath, hubsFor, isJourneyPath, PROJECT_HUBS, visibleTabs } from "../lib/projectSimpleNav";

// Fem rum i varje projekt (målbilden, beslut 1).
const t = (k: string) => k;
const base = "/projects/p";

describe("the project's five rooms", () => {
  it("are Hem, Resan, Arbetet, Teamet and Pengar och beslut, for everyone", () => {
    const member = buildSimpleProjectNav(t, { slug: "p", phase: "PILOT" });
    expect(member.map((e) => e.key)).toEqual(["home", "journey", "work", "team", "money"]);
    expect(member.map((e) => e.href)).toEqual([
      "/projects/p/arbetsyta",
      "/projects/p/uppstart",
      "/projects/p/tasks",
      "/messages?project=p",
      "/projects/p/polls",
    ]);
  });

  it("shows the inbox count on Hem to leads only", () => {
    expect(buildSimpleProjectNav(t, { slug: "p", isOwner: true, inboxCount: 3 })[0].badge).toBe(3);
    expect(buildSimpleProjectNav(t, { slug: "p", inboxCount: 3 })[0].badge).toBeUndefined();
  });

  it("puts each page in its room, as the plan says", () => {
    const room = (path: string) => hubForPath(`${base}${path}`, base)?.key ?? (isJourneyPath(`${base}${path}`, base) ? "journey" : null);
    expect(room("/arbetsyta")).toBe("home");
    expect(room("/changes")).toBe("home");
    expect(room("/puls")).toBe("home");
    expect(room("/ide")).toBe("journey");
    expect(room("/lean-canvas")).toBe("journey");
    expect(room("/impact")).toBe("journey");
    expect(room("/impact-model")).toBe("journey");
    expect(room("/scaling-plan")).toBe("journey");
    expect(room("/tidslinje")).toBe("work");
    expect(room("/moten")).toBe("work");
    expect(room("/wiki/start")).toBe("team");
    expect(room("/members")).toBe("team");
    expect(room("/tokens")).toBe("money");
    expect(room("/legal-type")).toBe("money");
    expect(hubForPath("/messages", base)?.key).toBe("team");
  });

  it("keeps settings and the inbox for leads, profit sharing for commercial projects", () => {
    const team = PROJECT_HUBS.find((h) => h.key === "team")!;
    expect(visibleTabs(team, false, false).map((x) => x.key)).toEqual(["chat", "wiki", "files", "updates"]);
    const money = PROJECT_HUBS.find((h) => h.key === "money")!;
    expect(visibleTabs(money, false, false).map((x) => x.key)).not.toContain("profit");
    expect(visibleTabs(money, true, true).map((x) => x.key)).toContain("profit");
  });
});

describe("Arbetet in the three-column workspace (#840)", () => {
  const base = "/projects/p";
  it("has Uppgifter and Planering (Möten inside it), and Pengar och beslut gets Beslut", () => {
    const hubs = hubsFor(true);
    const work = hubs.find((h) => h.key === "work")!;
    expect(visibleTabs(work, true, true).map((t) => t.key)).toEqual(["tasks", "planning"]);
    // The meeting pages still belong to Arbetet.
    expect(hubForPath(`${base}/moten/abc`, base, true)?.key).toBe("work");
    expect(hubs.find((h) => h.key === "money")!.tabs.map((t) => t.key)).toContain("decisions");
    // Without the flag nothing changes.
    expect(hubsFor(false)).toBe(PROJECT_HUBS);
  });
  it("puts the phase overview (/tidslinje) in Resan, and keeps old addresses in their rooms", () => {
    expect(isJourneyPath(`${base}/tidslinje`, base, true)).toBe(true);
    expect(hubForPath(`${base}/tidslinje`, base, true)).toBeNull();
    expect(hubForPath(`${base}/calendar`, base, true)?.key).toBe("work");
    expect(hubForPath(`${base}/beslut`, base, true)?.key).toBe("money");
    expect(hubForPath(`${base}/tidslinje`, base)?.key).toBe("work");
  });
});
