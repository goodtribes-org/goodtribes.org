import { chargeTarget } from "@/lib/aiCharge";
import { pickSource, splitSources } from "@/lib/aiCredits";

jest.mock("../lib/prisma", () => ({ prisma: {} }));

// Konton i kreditledgern (AI-motorns plan steg 5, #511).

describe("chargeTarget", () => {
  it("payer project: the project, or the introduction pool when there is none", () => {
    expect(chargeTarget("idea.fill", "p1")).toEqual({ account: "PROJECT", projectId: "p1" });
    expect(chargeTarget("ideaverkstad.thread-reply", null)).toEqual({ account: "INTRO_POOL" });
  });
  it("payer intro-pool: always the introduction pool, even with a project", () => {
    expect(chargeTarget("dream.reply", null)).toEqual({ account: "INTRO_POOL" });
    expect(chargeTarget("dream.create-project", "p1")).toEqual({ account: "INTRO_POOL" });
  });
  it("payer platform-pool: always GoodTribes' own pool", () => {
    expect(chargeTarget("funding-call.suggest-fields", null)).toEqual({ account: "PLATFORM_POOL" });
    expect(chargeTarget("funding-call.suggest-fields", "p1")).toEqual({ account: "PLATFORM_POOL" });
  });
});

const at = (min: number) => new Date(Date.UTC(2026, 11, 7, 12, min));

describe("splitSources and pickSource", () => {
  it("draws from the Idé pot first, then applications oldest first", () => {
    const rows = [
      { sourceRef: "request:a", amountMicroUsd: 1_000_000, createdAt: at(0) },
      { sourceRef: "idea-pot", amountMicroUsd: 2_000_000, createdAt: at(1) },
      { sourceRef: "request:b", amountMicroUsd: 500_000, createdAt: at(2) },
    ];
    expect(splitSources(rows).map((s) => s.ref)).toEqual(["idea-pot", "request:a", "request:b"]);
    expect(pickSource(splitSources(rows))).toBe("idea-pot");
  });

  it("takes attributed spend off its source, and older spend without a source off the sources in order", () => {
    const rows = [
      { sourceRef: "idea-pot", amountMicroUsd: 2_000_000, createdAt: at(0) },
      { sourceRef: null, amountMicroUsd: -1_500_000, createdAt: at(1) }, // from before steg 5
      { sourceRef: "request:a", amountMicroUsd: 1_000_000, createdAt: at(2) },
      { sourceRef: "idea-pot", amountMicroUsd: -500_000, createdAt: at(3) },
      { sourceRef: "request:a", amountMicroUsd: -200_000, createdAt: at(4) },
    ];
    const sources = splitSources(rows);
    expect(sources).toEqual([
      { ref: "idea-pot", grantedMicro: 2_000_000, leftMicro: 0 },
      { ref: "request:a", grantedMicro: 1_000_000, leftMicro: 800_000 },
    ]);
    expect(pickSource(sources)).toBe("request:a");
  });

  it("spills unattributed spend over to the next source", () => {
    const sources = splitSources([
      { sourceRef: "idea-pot", amountMicroUsd: 1_000_000, createdAt: at(0) },
      { sourceRef: "request:a", amountMicroUsd: 1_000_000, createdAt: at(1) },
      { sourceRef: null, amountMicroUsd: -1_300_000, createdAt: at(2) },
    ]);
    expect(sources.map((s) => s.leftMicro)).toEqual([0, 700_000]);
  });

  it("an overshooting run is put on the last source; no source at all gives null", () => {
    const sources = splitSources([
      { sourceRef: "idea-pot", amountMicroUsd: 1_000_000, createdAt: at(0) },
      { sourceRef: "idea-pot", amountMicroUsd: -1_200_000, createdAt: at(1) },
    ]);
    expect(pickSource(sources)).toBe("idea-pot");
    expect(pickSource([])).toBeNull();
  });
});
