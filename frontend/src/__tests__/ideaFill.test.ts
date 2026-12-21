jest.mock("../lib/prisma", () => ({ prisma: {} }));
jest.mock("../lib/aiMode", () => ({ getAiClientFor: jest.fn() }));
jest.mock("../lib/aiParticipant", () => ({ getAiParticipantUser: jest.fn() }));
jest.mock("../lib/logger", () => ({ logger: { error: jest.fn(), info: jest.fn(), warn: jest.fn(), debug: jest.fn() } }));

import type Anthropic from "@anthropic-ai/sdk";
import {
  coerceBasics,
  coerceMarketScan,
  coerceMarketScanConclusion,
  coerceProposals,
  impactModelContext,
  interviewGuideHtml,
  isFillInProgress,
  initialFillStatus,
  IDEA_FILL_DEFAULT_SECTIONS,
  parseFillStatus,
  searchResultUrls,
  statusFor,
} from "../lib/ideaFill";

describe("coerceBasics", () => {
  it("enforces at most 3 SDG goals, a known category and sane conditions", () => {
    const b = coerceBasics({
      title: { value: " Digital vardag ", basis: "inferred" },
      summary: { value: "Kort", basis: "user" },
      description: { value: "Lång", basis: "user" },
      category: "Space",
      tags: ["a", "", "b"],
      sdg_goals: [3, 10, 3, 11, 4, 42],
      weekly_hours: 5.4,
      team_mode: "SOLO",
      ambition: "WORLD_DOMINATION",
      open_questions: ["Hur många?", "Hur många?", ""],
    });
    expect(b.title).toEqual({ value: "Digital vardag", basis: "inferred" });
    expect(b.category).toBe("");
    expect(b.tags).toEqual(["a", "b"]);
    expect(b.sdgGoals).toEqual([3, 10, 11]);
    expect(b.conditions).toEqual({ weeklyHours: 5, teamMode: "SOLO", ambition: null });
    expect(b.openQuestions).toEqual(["Hur många?"]);
  });

  it("survives garbage", () => {
    expect(coerceBasics(null).title.value).toBe("");
  });
});

describe("coerceProposals", () => {
  it("keeps only known fields with content", () => {
    const p = coerceProposals(
      { problem: { value: "X", basis: "user" }, channels: { value: "", basis: "user" }, bogus: { value: "Y", basis: "user" } },
      ["problem", "channels"],
    );
    expect(p).toEqual({ problem: { value: "X", basis: "user" } });
  });

  it("AI text is a draft whatever its basis (Blueprint: never an Antagande of its own)", () => {
    expect(statusFor("user")).toBe("ANTAR");
    expect(statusFor("inferred")).toBe("ANTAR");
  });
});

describe("market scan — AI never makes up sources", () => {
  const content = [
    { type: "text", text: "Söker…" },
    {
      type: "web_search_tool_result",
      tool_use_id: "t1",
      content: [
        { type: "web_search_result", url: "https://seniorer.example.se/om-oss/", title: "Seniorer", encrypted_content: "", page_age: null },
        { type: "web_search_result", url: "https://kommun.example.se/digital", title: "Kommun", encrypted_content: "", page_age: null },
      ],
    },
  ] as unknown as Anthropic.ContentBlock[];

  it("collects the URLs that really came back from the search", () => {
    expect([...searchResultUrls(content)].sort()).toEqual(["https://kommun.example.se/digital", "https://seniorer.example.se/om-oss"]);
  });

  it("drops entries whose source wasn't in the search results, or that lack one", () => {
    const allowed = searchResultUrls(content);
    const entries = coerceMarketScan(
      {
        entries: [
          { type: "COMPETITOR", name: "Seniorer", description: "Hjälper äldre", source_url: "https://seniorer.example.se/om-oss" },
          { type: "PARTNER_PROSPECT", name: "Påhittad förening", description: "Finns inte", source_url: "https://invented.example.org" },
          { type: "TREND", name: "Utan källa", description: "Ingen url" },
          { type: "WEIRD", name: "Kommun", description: "Digital hjälp", source_url: "https://KOMMUN.example.se/digital#top" },
        ],
      },
      allowed,
    );
    expect(entries.map((e) => e.name)).toEqual(["Seniorer", "Kommun"]);
    expect(entries[1].type).toBe("COMPETITOR"); // unknown type falls back
  });

  it("keeps a find's canvas link only when it's a known field (#207)", () => {
    const allowed = searchResultUrls(content);
    const known = new Set(["leanCanvas.customerSegments"]);
    const entries = coerceMarketScan(
      {
        entries: [
          { type: "COMPETITOR", name: "Seniorer", description: "Hjälper äldre", source_url: "https://seniorer.example.se/om-oss", linked_field: "leanCanvas.customerSegments" },
          { type: "TREND", name: "Kommun", description: "Digital hjälp", source_url: "https://kommun.example.se/digital", linked_field: "made.up" },
        ],
      },
      allowed,
      known,
    );
    expect(entries.map((e) => e.linkedField)).toEqual(["leanCanvas.customerSegments", null]);
  });

  it("reads the scan's conclusion, or none when it's empty", () => {
    expect(coerceMarketScanConclusion({ conclusion: { strengths: "Kurser finns", gap: "", first_contacts: "Biblioteket" } })).toEqual({
      strengths: "Kurser finns",
      gap: "",
      firstContacts: "Biblioteket",
    });
    expect(coerceMarketScanConclusion({ conclusion: { strengths: " ", gap: "" } })).toBeNull();
    expect(coerceMarketScanConclusion({})).toBeNull();
  });
});

describe("interviewGuideHtml", () => {
  it("escapes model text and needs a few real questions", () => {
    const html = interviewGuideHtml({ purpose: "<script>x</script>", who: "Äldre", questions: ["Berätta om…", "Hur gör du?", "Vad är svårast?"] });
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
    expect(interviewGuideHtml({ questions: ["En fråga"] })).toBeNull();
  });

  it("shows which assumption each question tests, escaped", () => {
    const html = interviewGuideHtml({
      questions: [
        { question: "Berätta om dig själv.", tests: "" },
        { question: "Berätta om senast du behövde en dator.", tests: "Kundsegment <b>" },
        "Vem mer borde vi prata med?",
      ],
    });
    expect(html).toContain("Berätta om senast du behövde en dator.<br><em>Testar: Kundsegment &lt;b&gt;</em>");
    expect(html).not.toContain("Berätta om dig själv.<br>");
    expect(html).toContain("Vem mer borde vi prata med?");
  });
});

describe("fill status", () => {
  it("parses known states and knows when work is still in progress", () => {
    const s = parseFillStatus({ about: "done", leanCanvas: "running", marketScan: "weird" });
    expect(s).toEqual({ about: "done", leanCanvas: "running" });
    expect(isFillInProgress(s)).toBe(true);
    expect(isFillInProgress({ about: "done", marketScan: "failed", interviewGuide: "skipped" })).toBe(false);
  });
});

describe("interviewGuideHtml markdown", () => {
  it("turns **bold** into <strong> after escaping", () => {
    const html = interviewGuideHtml({ purpose: "x", who: "**Skolkökspersonal** och <b>familjer</b>", questions: ["a", "b", "c"] })!;
    expect(html).toContain("<strong>Skolkökspersonal</strong>");
    expect(html).toContain("&lt;b&gt;familjer&lt;/b&gt;");
    expect(html).not.toContain("**");
  });
});

describe("impactModelContext", () => {
  it("adds the canvas text the chain builds on, skipping empty fields", () => {
    const c = impactModelContext("Projekt: X", { purpose: "Rena stränder", impact: " Mindre plast ", solution: "", problem: "Plast ökar" });
    expect(c).toContain("Projekt: X");
    expect(c).toContain("- Syfte: Rena stränder");
    expect(c).toContain("- Impact (kedjans slutpunkt): Mindre plast");
    expect(c).toContain("- Problem (från tidigare Lean Canvas): Plast ökar");
    expect(c).not.toContain("Lösning");
  });

  it("is just the base when there's no canvas yet", () => {
    expect(impactModelContext("Projekt: X", null)).toBe("Projekt: X");
  });
});

describe("parseFillStatus", () => {
  it("knows the impact model section", () => {
    expect(parseFillStatus({ impactModel: "running" })).toEqual({ impactModel: "running" });
  });
});

describe("initialFillStatus", () => {
  it("only marks pending what the fill runs, so the page stops waiting when it's done", () => {
    const agent = initialFillStatus(true);
    expect(agent).toEqual({ about: "done", leanCanvas: "pending", marketScan: "pending", interviewGuide: "pending", critique: "pending" });
    expect(Object.keys(agent).filter((k) => agent[k as keyof typeof agent] === "pending").sort()).toEqual([...IDEA_FILL_DEFAULT_SECTIONS].sort());
    // Every section the fill runs, done → nothing left in progress.
    const finished = { ...agent };
    for (const s of IDEA_FILL_DEFAULT_SECTIONS) finished[s] = "done";
    expect(isFillInProgress(finished)).toBe(false);
  });
  it("skips research, the interview guide and Kritikern in ASSIST", () => {
    expect(initialFillStatus(false)).toEqual({ about: "done", leanCanvas: "pending", marketScan: "skipped", interviewGuide: "skipped", critique: "skipped" });
  });
});
