import { readdirSync, readFileSync, statSync } from "fs";
import path from "path";
jest.mock("../lib/prisma", () => ({ prisma: {} }));
jest.mock("../lib/redis", () => ({}));
import {
  CALL_SELECT, CHALLENGE_SELECT, IDEA_SELECT, PAGE_MAX, PROJECT_SELECT, REPORT_SELECT,
  callJson, ideaWhere, paged, parsePage, projectWhere, reportJson,
} from "../lib/publicApi";
import { PUBLIC_PROJECT_WHERE } from "../lib/projectVisibility";

// Det publika API:t (#607): only what the public pages show, no personal data.

const PERSONAL = /^(email|name|image|owner|ownerId|author|authorId|user|userId|createdBy|createdById|verifiedBy|verifiedById|publishedById|hiddenById|members|initiator|initiatorId)$/;

function keysDeep(select: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(select).flatMap(([k, v]) => {
    const here = prefix ? `${prefix}.${k}` : k;
    const inner = v && typeof v === "object" && "select" in (v as object) ? (v as { select: Record<string, unknown> }).select : null;
    return [here, ...(inner ? keysDeep(inner, here) : [])];
  });
}

describe("the public API", () => {
  it("selects no personal data", () => {
    for (const select of [PROJECT_SELECT, REPORT_SELECT, IDEA_SELECT, CHALLENGE_SELECT, CALL_SELECT]) {
      const personal = keysDeep(select as Record<string, unknown>).filter((k) => PERSONAL.test(k.split(".").pop()!) && !/^(organisation|fundingSource)\.name$/.test(k));
      expect(personal).toEqual([]);
    }
  });

  it("never gives the funder's source text or the AI's provenance", () => {
    for (const k of ["sourceDescription", "eligibilityText", "amountText", "provenance"]) expect(Object.keys(CALL_SELECT)).not.toContain(k);
    const json = callJson({ id: "c1", slug: "s", title: "T", summary: "<p>Vår</p>", url: "javascript:alert(1)", applyUrl: "https://vinnova.se/x", opensAt: null, deadline: null, rolling: true, applicantTypes: [], amountMinSek: null, amountMaxSek: null, sdgGoals: [], tags: [], createdAt: new Date(), fundingSource: { name: "Vinnova" } });
    expect(json).toMatchObject({ summary: "Vår", funderUrl: null, applyUrl: "https://vinnova.se/x" });
  });

  it("projects always pass the public filter, whatever the query says", () => {
    for (const q of ["", "sdg=3", "phase=idea", "phase=PILOT", "phase=nonsense", "sdg=99"]) {
      expect(projectWhere(new URLSearchParams(q))).toMatchObject(PUBLIC_PROJECT_WHERE);
    }
    expect(projectWhere(new URLSearchParams("phase=idea"))).toMatchObject({ phase: { in: ["IDEA", "SPRINT"] } });
  });

  it("ideas are never drafts or hidden", () => {
    expect(ideaWhere(new URLSearchParams(""))).toMatchObject({ hiddenAt: null, status: { not: "draft" } });
    expect(ideaWhere(new URLSearchParams("status=draft"))).toMatchObject({ hiddenAt: null, status: { not: "draft" } });
    expect(ideaWhere(new URLSearchParams("status=open"))).toMatchObject({ hiddenAt: null, status: "open" });
  });

  it("impact reports keep their qualifiers and never link anything but http(s)", () => {
    const r = reportJson({ id: "r", sdgGoals: [4], metricDescription: "Datorer", metricValue: 25000, metricUnit: "st", kind: "DELIVERED", valueQualifier: "AT_LEAST", isCumulative: true, sourceName: null, periodStart: null, periodEnd: null, evidenceUrl: "javascript:x", verifiedAt: new Date(), createdAt: new Date(), project: { slug: "infos" } });
    expect(r).toMatchObject({ value: 25000, valueQualifier: "AT_LEAST", isCumulative: true, kind: "DELIVERED", evidenceUrl: null, project: "infos" });
  });

  it("pages are bounded and the cursor is the last item", () => {
    expect(parsePage(new URLSearchParams("limit=1000")).limit).toBe(PAGE_MAX);
    expect(parsePage(new URLSearchParams("limit=-3")).limit).toBe(20);
    expect(parsePage(new URLSearchParams("cursor=' OR 1=1")).cursor).toBeNull();
    const rows = [{ id: "a" }, { id: "b" }, { id: "c" }];
    expect(paged(rows, { limit: 2, cursor: null }, (r) => r.id)).toEqual({ items: ["a", "b"], nextCursor: "b" });
    expect(paged(rows.slice(0, 2), { limit: 2, cursor: null }, (r) => r.id)).toEqual({ items: ["a", "b"], nextCursor: null });
  });

  it("every route goes through the wrapper and reads through the public filters", () => {
    const dir = path.join(__dirname, "..", "app", "api", "v1");
    const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(path.join(d, f)).isDirectory() ? walk(path.join(d, f)) : [path.join(d, f)]));
    const routes = walk(dir).filter((f) => f.endsWith("route.ts"));
    expect(routes.length).toBe(7);
    for (const f of routes) {
      const src = readFileSync(f, "utf8");
      expect([f, /publicApi\(request/.test(src)]).toEqual([f, true]);
      for (const m of src.matchAll(/prisma\.\w+\.find\w+\(\{([\s\S]*?)\n?\s*\}\)/g)) {
        expect([f, /where: (projectWhere|ideaWhere|CHALLENGE_WHERE|\{ \.\.\.callWhere|\{ \.\.\.VERIFIED_REPORT_WHERE|\{ slug, \.\.\.PUBLIC_PROJECT_WHERE)/.test(m[1])]).toEqual([f, true]);
      }
    }
  });
});
