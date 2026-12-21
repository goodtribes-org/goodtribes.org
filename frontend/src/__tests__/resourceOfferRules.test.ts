import { offerChain, parseQuantity, publicProjectLink } from "@/lib/resourceOfferRules";

// L6 (#882): Codex's acceptance cases.
describe("offerChain", () => {
  it("30 offered and nothing received stays exactly that", () => {
    const c = offerChain(30, []);
    expect(c.offered).toBe(30);
    expect(c.received).toEqual({ known: 0, knownSteps: 0, unknown: 0, any: false });
    expect(c.distributed).toEqual({ known: 0, knownSteps: 0, unknown: 0, any: false });
  });

  it("keeps a partial delivery next to what was offered, never folded together", () => {
    const c = offerChain(30, [{ kind: "RECEIVED", quantity: 12 }]);
    expect(c.offered).toBe(30);
    expect(c.received.known).toBe(12);
  });

  it("shows an unknown quantity as unknown, not as 0 and not summed", () => {
    const c = offerChain(null, [
      { kind: "RECEIVED", quantity: null },
      { kind: "RECEIVED", quantity: 5 },
      { kind: "DISTRIBUTED", quantity: null },
    ]);
    expect(c.offered).toBeNull();
    expect(c.received).toEqual({ known: 5, knownSteps: 1, unknown: 1, any: true });
    expect(c.distributed).toEqual({ known: 0, knownSteps: 0, unknown: 1, any: true });
  });

  it("keeps a known 0 apart from an unknown quantity (0 and unknown, not just unknown)", () => {
    const c = offerChain(30, [{ kind: "RECEIVED", quantity: 0 }, { kind: "RECEIVED", quantity: null }]);
    expect(c.received).toEqual({ known: 0, knownSteps: 1, unknown: 1, any: true });
  });

  it("counts a step once, whatever the organisation confirmed", () => {
    const step = { kind: "RECEIVED" as const, quantity: 10, orgConfirmedAt: new Date() };
    expect(offerChain(30, [step]).received.known).toBe(10);
  });
});

describe("parseQuantity", () => {
  it("takes whole numbers, leaves an empty field as unknown, refuses the rest", () => {
    expect(parseQuantity("30")).toBe(30);
    expect(parseQuantity(" 0 ")).toBe(0);
    expect(parseQuantity("")).toBeNull();
    expect(parseQuantity(null)).toBeNull();
    expect(parseQuantity("-1")).toBe("bad");
    expect(parseQuantity("2.5")).toBe("bad");
    expect(parseQuantity("tjugo")).toBe("bad");
    expect(parseQuantity("99999999")).toBe("bad");
  });
});

describe("publicProjectLink", () => {
  const base = { slug: "datordonation", title: "Datordonation", publishedAt: new Date(), hiddenAt: null, removedAt: null };
  it("names a public project", () => expect(publicProjectLink(base)).toEqual({ slug: "datordonation", title: "Datordonation" }));
  it("never names a draft, a hidden or a removed project", () => {
    expect(publicProjectLink({ ...base, publishedAt: null })).toBeNull();
    expect(publicProjectLink({ ...base, hiddenAt: new Date() })).toBeNull();
    expect(publicProjectLink({ ...base, removedAt: new Date() })).toBeNull();
  });
});
