// The method status of a field (Blueprint, "Statusregler"): Ingen, Utkast,
// Antagande, Testat or Valt. It is worked out from what is stored and never
// set by hand. Pure, so the canvas boxes, the badge and the AI prompts read
// the same rule, on the server and in the browser.
//
// Stored in FieldProvenance without a migration:
// - confirmed (Antagande): status VET, or the founder's "Ja, det stämmer"
//   marker. Both are assumptions, never proof. An earlier "Ni vet" is read
//   as confirmed, not as tested: nothing was tested behind it.
// - tested (Testat): a `{ note: "tested" }` entry in sources that holds the
//   outcome and a hash of the text that was tested. The test belongs to that
//   version: once the text differs, the field is no longer Testat and the
//   test shows as the earlier version's.

export type MethodStatus = "empty" | "draft" | "assumption" | "tested" | "chosen";

// The outcome says what the test showed. Testat means the test was done, not
// that the assumption held (Blueprint).
export const TEST_OUTCOMES = ["SUPPORTS", "CONTRADICTS", "MIXED", "INSUFFICIENT"] as const;
export type TestOutcome = (typeof TEST_OUTCOMES)[number];

export type FieldTest = {
  outcome: TestOutcome;
  /** What was done, in the team's own words ("Fem intervjuer med föräldrar"). */
  method: string;
  /** ISO date-time the result was recorded. */
  at: string;
  /** textHash() of the version that was tested. */
  hash: string;
};

export const TESTED_NOTE = "tested";
export const EARLIER_TEST_NOTE = "earlierTest";
export const METHOD_MAX = 300;

export function isTestOutcome(v: unknown): v is TestOutcome {
  return typeof v === "string" && (TEST_OUTCOMES as readonly string[]).includes(v);
}

// Whitespace and line breaks don't make a new version.
export function normalizeText(text: string | null | undefined): string {
  return (text ?? "").replace(/\s+/g, " ").trim();
}

// FNV-1a, 32 bit: small, synchronous and the same in Node and the browser.
// It only tells versions apart, it protects nothing.
export function textHash(text: string | null | undefined): string {
  const s = normalizeText(text);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

function asTest(entry: unknown): FieldTest | null {
  if (!entry || typeof entry !== "object") return null;
  const o = entry as Record<string, unknown>;
  if (!isTestOutcome(o.outcome) || typeof o.hash !== "string") return null;
  return {
    outcome: o.outcome,
    method: typeof o.method === "string" ? o.method : "",
    at: typeof o.at === "string" ? o.at : "",
    hash: o.hash,
  };
}

/** The current test and the latest earlier one, read from FieldProvenance.sources. */
export function readTests(sources: unknown): { test?: FieldTest; earlierTest?: FieldTest } {
  if (!Array.isArray(sources)) return {};
  const out: { test?: FieldTest; earlierTest?: FieldTest } = {};
  for (const s of sources) {
    const note = s && typeof s === "object" ? (s as { note?: unknown }).note : undefined;
    const t = asTest(s);
    if (!t) continue;
    if (note === TESTED_NOTE) out.test = t;
    else if (note === EARLIER_TEST_NOTE) out.earlierTest = t;
  }
  return out;
}

export function testEntry(test: FieldTest): Record<string, string> {
  return { note: TESTED_NOTE, ...test };
}

/**
 * Sources after the text changed: the current test becomes the earlier
 * version's (kept as a reference, Blueprint), an older earlier test goes,
 * and `drop` lists other markers that only held for the old words.
 */
export function sourcesAfterTextChange(sources: unknown, drop: readonly string[] = []): unknown[] {
  if (!Array.isArray(sources)) return [];
  const hasCurrent = sources.some((s) => s && typeof s === "object" && (s as { note?: unknown }).note === TESTED_NOTE);
  return sources.flatMap((s) => {
    const note = s && typeof s === "object" ? (s as { note?: unknown }).note : undefined;
    if (note === TESTED_NOTE) return [{ ...(s as object), note: EARLIER_TEST_NOTE }];
    if (note === EARLIER_TEST_NOTE && hasCurrent) return [];
    if (typeof note === "string" && drop.includes(note)) return [];
    return [s];
  });
}

/** Sources with `test` as the current test (any earlier current test is replaced). */
export function sourcesWithTest(sources: unknown, test: FieldTest): unknown[] {
  const rest = Array.isArray(sources) ? sources.filter((s) => !(s && typeof s === "object" && (s as { note?: unknown }).note === TESTED_NOTE)) : [];
  return [...rest, testEntry(test)];
}

/** Sources without the current test (undo). Earlier tests stay. */
export function sourcesWithoutTest(sources: unknown): unknown[] {
  return Array.isArray(sources) ? sources.filter((s) => !(s && typeof s === "object" && (s as { note?: unknown }).note === TESTED_NOTE)) : [];
}

export type StatusInput = {
  status?: "VET" | "ANTAR" | null;
  confirmedByFounder?: boolean;
  test?: FieldTest;
};

/** Whether the field's text has been confirmed as the team's (or founder's) assumption. */
export function isConfirmed(info: StatusInput | null | undefined): boolean {
  return info?.status === "VET" || !!info?.confirmedByFounder;
}

/** The test that holds for this exact text, if any. */
export function currentTest(value: string | readonly unknown[] | null | undefined, info: StatusInput | null | undefined): FieldTest | undefined {
  if (!info?.test || typeof value !== "string") return undefined;
  return info.test.hash === textHash(value) ? info.test : undefined;
}

export function hasContent(value: string | readonly unknown[] | null | undefined): boolean {
  if (value == null) return false;
  if (Array.isArray(value)) return value.length > 0;
  return normalizeText(value as string) !== "";
}

/**
 * The rule. `chosen` marks a field that is a choice rather than an
 * assumption (the global goals): with content it is Valt.
 */
export function methodStatus(
  value: string | readonly unknown[] | null | undefined,
  info: StatusInput | null | undefined,
  opts: { chosen?: boolean } = {},
): MethodStatus {
  if (!hasContent(value)) return "empty";
  if (opts.chosen) return "chosen";
  if (currentTest(value, info)) return "tested";
  return isConfirmed(info) ? "assumption" : "draft";
}

/**
 * What a change of the text undoes: a box that was Antagande or Testat
 * becomes an Utkast again, and the team should hear about it (#913). Null
 * when it was an Utkast (or empty, or unchanged), so nothing is said.
 */
export function confirmationUndoneBy(
  before: string | readonly unknown[] | null | undefined,
  after: string | readonly unknown[] | null | undefined,
  info: StatusInput | null | undefined,
): "assumption" | "tested" | null {
  if (typeof before === "string" && typeof after === "string" && normalizeText(before) === normalizeText(after)) return null;
  const was = methodStatus(before, info);
  return was === "assumption" || was === "tested" ? was : null;
}

/** A canvas box counts as done (for a phase's counter) when it is Antagande, Testat or Valt. */
export function isDone(status: MethodStatus): boolean {
  return status === "assumption" || status === "tested" || status === "chosen";
}

/** The status as one word in AI prompts (the prompts explain the words). */
export function promptLabel(status: MethodStatus, test?: FieldTest): string {
  if (status === "tested") return `TESTAT: ${test?.outcome ?? "?"}`;
  if (status === "assumption") return "ANTAGANDE";
  if (status === "chosen") return "VALT";
  return "UTKAST";
}

/** The status word for a field's line in an AI prompt. */
export function promptStatus(value: string | null | undefined, info: StatusInput | null | undefined): string {
  return promptLabel(methodStatus(value, info), currentTest(value, info));
}

/** How the prompts explain the status words (one line, shared). */
export const PROMPT_STATUS_LEGEND =
  "UTKAST = inte bekräftat av teamet, ANTAGANDE = bekräftat av teamet men inte prövat, TESTAT: <utfall> = prövat mot verkligheten (SUPPORTS stödjer, CONTRADICTS motsäger, MIXED blandat, INSUFFICIENT otillräckligt underlag). Inget av dem är ett bevis i sig.";
