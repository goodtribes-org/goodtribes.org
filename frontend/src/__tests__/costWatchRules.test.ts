import {
  alertNotification,
  flagsToSwitchOn,
  assessCostWatch,
  buildChecks,
  compareDay,
  daysBetween,
  forecastMonthEnd,
  newAlerts,
  parseAnthropicCostReport,
  parseAzureQuery,
  watchWindow,
  type ProviderInput,
} from "../lib/costWatchRules";

const M = 1_000_000;

describe("compareDay", () => {
  it("is ok within 15 %", () => {
    expect(compareDay({ day: "2026-12-10", actualMicroUsd: 5.5 * M, loggedMicroUsd: 5 * M }).status).toBe("ok");
  });
  it("differs above 15 %, either way", () => {
    expect(compareDay({ day: "d", actualMicroUsd: 6 * M, loggedMicroUsd: 5 * M })).toMatchObject({ status: "differs", diffPct: 20 });
    expect(compareDay({ day: "d", actualMicroUsd: 4 * M, loggedMicroUsd: 5 * M })).toMatchObject({ status: "differs", diffPct: -20 });
  });
  it("ignores tiny days", () => {
    expect(compareDay({ day: "d", actualMicroUsd: 0.4 * M, loggedMicroUsd: 0.1 * M }).status).toBe("small");
  });
  it("flags cost we never logged", () => {
    expect(compareDay({ day: "d", actualMicroUsd: 0.2 * M, loggedMicroUsd: 0 }).status).toBe("unlogged");
    expect(compareDay({ day: "d", actualMicroUsd: 0.05 * M, loggedMicroUsd: 0 }).status).toBe("small");
  });
  it("has no data when the provider has no figure", () => {
    expect(compareDay({ day: "d", actualMicroUsd: null, loggedMicroUsd: 3 * M }).status).toBe("no_data");
  });
  it("flags a foreign-currency cost on a day we logged nothing", () => {
    expect(compareDay({ day: "d", actualMicroUsd: null, loggedMicroUsd: 0, foreign: { amount: 3, currency: "SEK" } }).status).toBe("unlogged");
    expect(compareDay({ day: "d", actualMicroUsd: null, loggedMicroUsd: 1, foreign: { amount: 3, currency: "SEK" } }).status).toBe("currency");
  });
});

describe("forecastMonthEnd", () => {
  it("forecasts to the end of a credit period when one is given (#738)", () => {
    // 5 of 31 days into the period, 10 USD so far: 62 USD at its end.
    const period = { start: new Date("2026-12-14T20:04:00Z"), end: new Date("2027-01-14T20:04:00Z") };
    const now = new Date("2026-12-19T20:04:00Z");
    expect(forecastMonthEnd({ now, loggedMonthMicroUsd: 10 * M, checks: [], period })).toEqual({ forecastMicroUsd: 62 * M, factor: 1 });
    // Days before the period don't raise the factor.
    const before = buildChecks({ days: ["2026-12-10"], actual: new Map([["2026-12-10", { amount: 9, currency: "USD" }]]), logged: new Map([["2026-12-10", 1 * M]]) });
    expect(forecastMonthEnd({ now, loggedMonthMicroUsd: 10 * M, checks: before, period }).factor).toBe(1);
    const inside = buildChecks({ days: ["2026-12-16"], actual: new Map([["2026-12-16", { amount: 2, currency: "USD" }]]), logged: new Map([["2026-12-16", 1 * M]]) });
    expect(forecastMonthEnd({ now, loggedMonthMicroUsd: 10 * M, checks: inside, period }).factor).toBe(2);
  });

  const now = new Date("2026-12-11T00:00:00Z"); // 10 days into a 31-day month
  it("projects the log linearly", () => {
    expect(forecastMonthEnd({ now, loggedMonthMicroUsd: 10 * M, checks: [] })).toEqual({ forecastMicroUsd: 31 * M, factor: 1 });
  });
  it("raises it by how much more the provider charged, never lowers it", () => {
    const higher = buildChecks({ days: ["2026-12-09"], actual: new Map([["2026-12-09", 2 * M]]), logged: new Map([["2026-12-09", 1 * M]]) });
    expect(forecastMonthEnd({ now, loggedMonthMicroUsd: 10 * M, checks: higher })).toEqual({ forecastMicroUsd: 62 * M, factor: 2 });
    const lower = buildChecks({ days: ["2026-12-09"], actual: new Map([["2026-12-09", 0.5 * M]]), logged: new Map([["2026-12-09", 1 * M]]) });
    expect(forecastMonthEnd({ now, loggedMonthMicroUsd: 10 * M, checks: lower }).factor).toBe(1);
  });
  it("ignores last month's days", () => {
    const checks = buildChecks({ days: ["2026-11-30"], actual: new Map([["2026-11-30", 9 * M]]), logged: new Map([["2026-11-30", 1 * M]]) });
    expect(forecastMonthEnd({ now, loggedMonthMicroUsd: 10 * M, checks }).factor).toBe(1);
  });
  it("adds cost the provider shows when we logged nothing", () => {
    const checks = buildChecks({ days: ["2026-12-09"], actual: new Map([["2026-12-09", 5 * M]]), logged: new Map() });
    expect(forecastMonthEnd({ now, loggedMonthMicroUsd: 0, checks }).forecastMicroUsd).toBe(15.5 * M);
  });
});

describe("assessCostWatch", () => {
  const now = new Date("2026-12-11T06:00:00Z");
  const base = (over: Partial<ProviderInput>): ProviderInput => ({
    provider: "anthropic",
    setup: { configured: true },
    checks: [],
    loggedMonthMicroUsd: 0,
    capMicroUsd: 140 * M,
    ...over,
  });

  it("is quiet when all is well", () => {
    const r = assessCostWatch({ now, brakeOn: false, providers: [base({ loggedMonthMicroUsd: 10 * M })] });
    expect(r.alerts).toEqual([]);
    expect(r.suggestions).toEqual([]);
  });

  it("warns when the forecast goes over the cap and suggests the brake", () => {
    const r = assessCostWatch({ now, brakeOn: false, providers: [base({ loggedMonthMicroUsd: 60 * M })] });
    expect(r.alerts.map((a) => a.kind)).toEqual(["forecast_over_cap"]);
    expect(r.suggestions.map((s) => s.key)).toEqual(["background-brake"]);
  });

  it("doesn't suggest the brake when it's already on", () => {
    const r = assessCostWatch({ now, brakeOn: true, providers: [base({ loggedMonthMicroUsd: 60 * M })] });
    expect(r.suggestions).toEqual([]);
  });

  it("suggests switching Azure off on cost we didn't log", () => {
    const checks = buildChecks({ days: ["2026-12-10"], actual: new Map([["2026-12-10", { amount: 3, currency: "USD" }]]), logged: new Map() });
    const r = assessCostWatch({ now, brakeOn: false, providers: [base({ provider: "azure", capMicroUsd: 150 * M, checks })] });
    expect(r.alerts.find((a) => a.kind === "unlogged")).toMatchObject({ danger: true, day: "2026-12-10" });
    expect(r.suggestions.map((s) => s.key)).toEqual(["azure-off"]);
  });

  it("an Azure figure below ours is worth a look, not a danger", () => {
    const checks = buildChecks({ days: ["2026-12-10"], actual: new Map([["2026-12-10", { amount: 1, currency: "USD" }]]), logged: new Map([["2026-12-10", 2 * M]]) });
    const r = assessCostWatch({ now, brakeOn: false, providers: [base({ provider: "azure", capMicroUsd: 150 * M, checks, loggedMonthMicroUsd: 2 * M })] });
    expect(r.alerts).toEqual([expect.objectContaining({ kind: "differs", danger: false })]);
    expect(r.suggestions).toEqual([]);
  });

  it("says nothing about a provider that isn't set up, but reports a failed fetch", () => {
    const off = assessCostWatch({ now, brakeOn: false, providers: [base({ setup: { configured: false, missing: ["ANTHROPIC_ADMIN_API_KEY"] } })] });
    expect(off.alerts).toEqual([]);
    const failed = assessCostWatch({ now, brakeOn: false, providers: [base({ fetchError: "401" })] });
    expect(failed.alerts.map((a) => a.kind)).toEqual(["fetch_failed"]);
  });

  it("sends each alert once", () => {
    const r = assessCostWatch({ now, brakeOn: false, providers: [base({ loggedMonthMicroUsd: 60 * M })] });
    expect(newAlerts(r.alerts, new Set(r.alerts.map((a) => a.key)))).toEqual([]);
    const n = alertNotification(r.alerts, r.suggestions)!;
    expect(n.title).toMatch(/Analytikern/);
    expect(alertNotification([], [])).toBeNull();
  });
});

describe("the watch acts on danger (#736)", () => {
  const now = new Date("2026-12-11T06:00:00Z");
  const base = (over: Partial<ProviderInput>): ProviderInput => ({
    provider: "anthropic",
    setup: { configured: true },
    checks: [],
    loggedMonthMicroUsd: 0,
    capMicroUsd: 140 * M,
    ...over,
  });
  const unlogged = buildChecks({ days: ["2026-12-10"], actual: new Map([["2026-12-10", { amount: 3, currency: "USD" }]]), logged: new Map() });

  it("switches the background brake on for Claude and the Azure stop for Azure", () => {
    const r = assessCostWatch({
      now,
      brakeOn: false,
      azureStopped: false,
      providers: [base({ loggedMonthMicroUsd: 60 * M }), base({ provider: "azure", capMicroUsd: 150 * M, checks: unlogged })],
    });
    expect(flagsToSwitchOn(r.suggestions)).toEqual([
      { key: "azure-off", flag: "ai-azure-stop", state: "ON" },
      { key: "background-brake", flag: "ai-background-stop", state: "ON" },
    ]);
  });

  it("never switches anything off, and leaves a stop that's already on alone", () => {
    const r = assessCostWatch({
      now,
      brakeOn: true,
      azureStopped: true,
      providers: [base({ loggedMonthMicroUsd: 60 * M }), base({ provider: "azure", capMicroUsd: 150 * M, checks: unlogged })],
    });
    expect(r.alerts.some((a) => a.danger)).toBe(true);
    expect(flagsToSwitchOn(r.suggestions)).toEqual([]);
    for (const key of ["background-brake", "azure-off"] as const) {
      expect(flagsToSwitchOn([{ key, text: "" }]).every((a) => a.state === "ON")).toBe(true);
    }
  });

  it("does nothing on a failed fetch or a difference that isn't a danger", () => {
    const below = buildChecks({ days: ["2026-12-10"], actual: new Map([["2026-12-10", { amount: 1, currency: "USD" }]]), logged: new Map([["2026-12-10", 2 * M]]) });
    const r = assessCostWatch({
      now,
      brakeOn: false,
      azureStopped: false,
      providers: [base({ fetchError: "401" }), base({ provider: "azure", capMicroUsd: 150 * M, checks: below, loggedMonthMicroUsd: 2 * M })],
    });
    expect(r.alerts.length).toBeGreaterThan(0);
    expect(flagsToSwitchOn(r.suggestions)).toEqual([]);
  });

  it("says in the notification what it switched on, and what it couldn't", () => {
    const r = assessCostWatch({ now, brakeOn: false, providers: [base({ loggedMonthMicroUsd: 60 * M })] });
    const n = alertNotification(r.alerts, r.suggestions, { taken: ["background-brake"], failed: [] })!;
    expect(n.title).toBe("Analytikern har stoppat AI-kostnad");
    expect(n.body).toMatch(/Vakten har slagit på/);
    expect(n.body).toMatch(/feature-flags/);
    const failed = alertNotification([], r.suggestions, { taken: [], failed: ["background-brake"] })!;
    expect(failed.body).toMatch(/kunde inte slå på/);
  });
});

describe("parsing the providers' answers", () => {
  it("reads Anthropic's cost report: amount in cents, per UTC day", () => {
    const page = {
      data: [
        { starting_at: "2026-12-09T00:00:00Z", ending_at: "2026-12-10T00:00:00Z", results: [{ amount: "123.45", currency: "USD" }, { amount: "100", currency: "USD" }] },
        { starting_at: "2026-12-10T00:00:00Z", ending_at: "2026-12-11T00:00:00Z", results: [] },
      ],
      has_more: false,
      next_page: null,
    };
    const m = parseAnthropicCostReport([page]);
    expect(m.get("2026-12-09")).toBe(2_234_500);
    expect(m.get("2026-12-10")).toBe(0);
  });

  it("refuses an answer it doesn't understand", () => {
    expect(() => parseAnthropicCostReport([{}])).toThrow();
    expect(() => parseAzureQuery([{ properties: { columns: [{ name: "X" }], rows: [] } }])).toThrow();
  });

  it("reads Azure's query rows by column name", () => {
    const page = {
      properties: {
        columns: [{ name: "PreTaxCost", type: "Number" }, { name: "UsageDate", type: "Number" }, { name: "Currency", type: "String" }],
        rows: [[1.25, 20261209, "USD"], [0.75, 20261209, "USD"], [2, 20261210, "USD"]],
        nextLink: null,
      },
    };
    const m = parseAzureQuery([page]);
    expect(m.get("2026-12-09")).toEqual({ amount: 2, currency: "USD" });
    expect(m.get("2026-12-10")).toEqual({ amount: 2, currency: "USD" });
  });

  it("converts another currency only with a rate", () => {
    const actual = new Map([["2026-12-09", { amount: 100, currency: "SEK" }]]);
    const logged = new Map([["2026-12-09", 9 * M]]);
    expect(buildChecks({ days: ["2026-12-09"], actual, logged })[0].status).toBe("currency");
    expect(buildChecks({ days: ["2026-12-09"], actual, logged, usdPerUnit: 0.09 })[0]).toMatchObject({ status: "ok", actualMicroUsd: 9 * M });
  });
});

describe("the window", () => {
  it("covers the month so far, and at least a week, up to yesterday", () => {
    expect(watchWindow(new Date("2026-12-15T05:00:00Z"))).toEqual({ from: "2026-12-01", to: "2026-12-15" });
    expect(watchWindow(new Date("2026-12-03T05:00:00Z"))).toEqual({ from: "2026-11-26", to: "2026-12-03" });
    expect(daysBetween("2026-11-29", "2026-12-02")).toEqual(["2026-11-29", "2026-11-30", "2026-12-01"]);
  });
});
