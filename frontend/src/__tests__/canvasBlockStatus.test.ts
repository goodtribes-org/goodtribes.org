import { canvasBlockStatus } from "../lib/canvasBlockStatus";
import { textHash } from "../lib/fieldTestRules";

describe("canvasBlockStatus (Blueprint: Ingen, Utkast, Antagande, Testat)", () => {
  it("empty or whitespace is empty, whatever is stored", () => {
    expect(canvasBlockStatus(null, { status: "VET" })).toBe("empty");
    expect(canvasBlockStatus("  ", { status: "ANTAR" })).toBe("empty");
  });
  it("content nobody confirmed is a draft — including no provenance row", () => {
    expect(canvasBlockStatus("Föräldrar i Rinkeby", { status: "ANTAR" })).toBe("draft");
    expect(canvasBlockStatus("Föräldrar i Rinkeby", null)).toBe("draft");
  });
  it("a confirmation (team or founder) makes it an assumption, never more", () => {
    expect(canvasBlockStatus("Föräldrar i Rinkeby", { status: "VET" })).toBe("assumption");
    expect(canvasBlockStatus("Föräldrar i Rinkeby", { status: "ANTAR", confirmedByFounder: true })).toBe("assumption");
  });
  it("a test of this exact version makes it tested", () => {
    const test = { outcome: "SUPPORTS" as const, method: "Fem intervjuer", at: "2026-12-21T10:00:00Z", hash: textHash("Föräldrar i Rinkeby") };
    expect(canvasBlockStatus("Föräldrar  i\nRinkeby ", { status: "VET", test })).toBe("tested");
    expect(canvasBlockStatus("Föräldrar i Tensta", { status: "VET", test })).toBe("assumption");
  });
});
