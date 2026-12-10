import type { Prisma } from "@prisma/client";
import { PUBLIC_PROJECT_WHERE } from "@/lib/projectVisibility";
import { OPEN_DREAM_WHERE } from "@/lib/openDreams";
import { PUBLIC_CHALLENGE_WHERE } from "@/lib/challenges";
import { publicCallWhere } from "@/lib/fundingCalls/public";
import { safeExternalUrl } from "@/lib/impactReports";
import { htmlToText } from "@/lib/htmlToText";
import { toProxyUrl } from "@/lib/storageUrl";
import { toDisplayPhase } from "@/lib/projectPhase";

// Det publika API:t (#607, steg 2 av #586): what anyone can already see on the
// site, as JSON. Every read goes through the same filters as the public pages,
// and every field is picked by an explicit select below, so a new column in the
// schema never leaks on its own. No personal data: no names, emails or user
// ids. Impact figures are shown as reported, never summed (a cumulative report
// overlaps the period reports, see lib/impactReports.ts).

export const API_VERSION = "v1";
export const PAGE_MAX = 50;
export const PAGE_DEFAULT = 20;
/** Requests per minute and IP. */
export const PUBLIC_API_RATE_LIMIT = 60;

const SITE = (process.env.NEXTAUTH_URL ?? "https://goodtribes.org").replace(/\/$/, "");

const text = (html: string | null | undefined) => (html ? htmlToText(html) || null : null);
const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);
function imageUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const proxied = toProxyUrl(url);
  if (proxied.startsWith("/")) return `${SITE}${proxied}`;
  return safeExternalUrl(proxied);
}

// ─── Paging ─────────────────────────────────────────────────────────────────

export type Page = { limit: number; cursor: string | null };

export function parsePage(params: URLSearchParams): Page {
  const n = Number(params.get("limit"));
  const limit = Number.isInteger(n) && n > 0 ? Math.min(n, PAGE_MAX) : PAGE_DEFAULT;
  const cursor = params.get("cursor");
  return { limit, cursor: cursor && /^[a-z0-9]{10,40}$/i.test(cursor) ? cursor : null };
}

/** Prisma paging args: newest first, one extra row to know whether there's more. */
export function pageArgs(page: Page) {
  return {
    take: page.limit + 1,
    orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }],
    ...(page.cursor ? { cursor: { id: page.cursor }, skip: 1 } : {}),
  };
}

export function paged<T extends { id: string }, R>(rows: T[], page: Page, toJson: (row: T) => R) {
  const more = rows.length > page.limit;
  const items = more ? rows.slice(0, page.limit) : rows;
  return { items: items.map(toJson), nextCursor: more ? items[items.length - 1].id : null };
}

export function parseSdg(params: URLSearchParams): number | null {
  const n = Number(params.get("sdg"));
  return Number.isInteger(n) && n >= 1 && n <= 17 ? n : null;
}

// ─── Projects ───────────────────────────────────────────────────────────────

export const PUBLIC_PHASES = ["IDEA", "PILOT", "PRODUCTION", "ESTABLISH", "SCALE", "IMPACT"] as const;

export function projectWhere(params: URLSearchParams): Prisma.ProjectWhereInput {
  const sdg = parseSdg(params);
  const phase = params.get("phase")?.toUpperCase();
  return {
    ...PUBLIC_PROJECT_WHERE,
    ...(sdg ? { sdgGoals: { has: sdg } } : {}),
    // Idé covers SPRINT too (lib/projectPhase.ts).
    ...(phase === "IDEA" ? { phase: { in: ["IDEA", "SPRINT"] } } : phase && (PUBLIC_PHASES as readonly string[]).includes(phase) ? { phase: phase as Prisma.EnumProjectPhaseFilter["equals"] } : {}),
  };
}

export const PROJECT_SELECT = {
  id: true,
  slug: true,
  title: true,
  summary: true,
  description: true,
  phase: true,
  sdgGoals: true,
  tags: true,
  imageUrl: true,
  contentLocale: true,
  legalType: true,
  publishedAt: true,
  archivedAt: true,
  createdAt: true,
  openForHelpAt: true,
  challenge: { select: { slug: true, publishedAt: true, organisation: { select: { isPublic: true } } } },
  dreamFundingCall: { select: { slug: true, status: true } },
} satisfies Prisma.ProjectSelect;
export type PublicProjectRow = Prisma.ProjectGetPayload<{ select: typeof PROJECT_SELECT }>;

export function projectJson(p: PublicProjectRow) {
  return {
    slug: p.slug,
    url: `${SITE}/${p.contentLocale === "en" ? "en" : "sv"}/projects/${p.slug}`,
    title: p.title,
    summary: text(p.summary),
    description: text(p.description),
    phase: toDisplayPhase(p.phase),
    sdgGoals: p.sdgGoals,
    tags: p.tags,
    image: imageUrl(p.imageUrl),
    language: p.contentLocale,
    // Commercial or nonprofit; the four legal forms are in lib/legalType.ts.
    legalType: p.legalType,
    // Ended projects stay public in Hall of Impact.
    ended: !!p.archivedAt,
    // An open dream (#619): anyone may comment on it or offer to take it on.
    openForHelp: !!p.openForHelpAt && (p.phase === "IDEA" || p.phase === "SPRINT"),
    // The challenge or funding call it answers, when those are public.
    challenge: p.challenge && p.challenge.publishedAt && p.challenge.organisation.isPublic ? p.challenge.slug : null,
    fundingCall: p.dreamFundingCall?.status === "PUBLISHED" ? p.dreamFundingCall.slug : null,
    publishedAt: iso(p.publishedAt),
    createdAt: iso(p.createdAt),
  };
}

// ─── Impact reports ─────────────────────────────────────────────────────────

export const VERIFIED_REPORT_WHERE = { verifiedAt: { not: null }, project: PUBLIC_PROJECT_WHERE } satisfies Prisma.ImpactReportWhereInput;

export const REPORT_SELECT = {
  id: true,
  sdgGoals: true,
  metricDescription: true,
  metricValue: true,
  metricUnit: true,
  kind: true,
  valueQualifier: true,
  isCumulative: true,
  sourceName: true,
  periodStart: true,
  periodEnd: true,
  evidenceUrl: true,
  verifiedAt: true,
  createdAt: true,
  project: { select: { slug: true } },
} satisfies Prisma.ImpactReportSelect;
export type PublicReportRow = Prisma.ImpactReportGetPayload<{ select: typeof REPORT_SELECT }>;

export function reportJson(r: PublicReportRow) {
  return {
    id: r.id,
    project: r.project.slug,
    // DELIVERED = impact out; SUPPORT_RECEIVED = grants and sponsorship in, never impact.
    kind: r.kind,
    description: r.metricDescription,
    value: r.metricValue,
    unit: r.metricUnit,
    // EXACT, AT_LEAST ("över 25 000") or APPROXIMATE.
    valueQualifier: r.valueQualifier,
    // A "total since start" figure overlaps the period reports: never add them up.
    isCumulative: r.isCumulative,
    sdgGoals: r.sdgGoals,
    source: r.sourceName,
    periodStart: iso(r.periodStart),
    periodEnd: iso(r.periodEnd),
    evidenceUrl: safeExternalUrl(r.evidenceUrl),
    verifiedAt: iso(r.verifiedAt),
  };
}

// ─── Open dreams ────────────────────────────────────────────────────────────

// Idéflödet's ideas became open dreams (#620): /ideas lists those, as projects.
export function openDreamWhere(params: URLSearchParams): Prisma.ProjectWhereInput {
  const sdg = parseSdg(params);
  return { ...OPEN_DREAM_WHERE, ...(sdg ? { sdgGoals: { has: sdg } } : {}) };
}

// ─── Challenges ─────────────────────────────────────────────────────────────

export const CHALLENGE_WHERE = PUBLIC_CHALLENGE_WHERE;

export const CHALLENGE_SELECT = {
  id: true,
  slug: true,
  title: true,
  description: true,
  closesAt: true,
  publishedAt: true,
  createdAt: true,
  organisation: { select: { name: true, slug: true } },
  // Answers: open dreams and what they became (#619, #620).
  _count: { select: { projects: { where: PUBLIC_PROJECT_WHERE } } },
} satisfies Prisma.ChallengeSelect;
export type PublicChallengeRow = Prisma.ChallengeGetPayload<{ select: typeof CHALLENGE_SELECT }>;

export function challengeJson(c: PublicChallengeRow, now = new Date()) {
  return {
    slug: c.slug,
    url: `${SITE}/sv/challenges/${c.slug}`,
    title: c.title,
    description: text(c.description),
    // An organisation, never a person.
    organisation: { name: c.organisation.name, slug: c.organisation.slug },
    closesAt: iso(c.closesAt),
    open: c.closesAt > now,
    dreams: c._count.projects,
    publishedAt: iso(c.publishedAt),
  };
}

// ─── Funding calls ──────────────────────────────────────────────────────────

export const callWhere = (now = new Date()) => publicCallWhere(now);

// Our own summary and facts, and a link to the funder: never the source text
// (sourceDescription, eligibilityText, amountText) or the AI's provenance.
export const CALL_SELECT = {
  id: true,
  slug: true,
  title: true,
  summary: true,
  url: true,
  applyUrl: true,
  opensAt: true,
  deadline: true,
  rolling: true,
  applicantTypes: true,
  amountMinSek: true,
  amountMaxSek: true,
  sdgGoals: true,
  tags: true,
  createdAt: true,
  fundingSource: { select: { name: true } },
} satisfies Prisma.FundingCallSelect;
export type PublicCallRow = Prisma.FundingCallGetPayload<{ select: typeof CALL_SELECT }>;

export function callJson(c: PublicCallRow) {
  return {
    slug: c.slug,
    url: `${SITE}/sv/utlysningar/${c.slug}`,
    title: c.title,
    funder: c.fundingSource.name,
    summary: text(c.summary),
    funderUrl: safeExternalUrl(c.url),
    applyUrl: safeExternalUrl(c.applyUrl),
    opensAt: iso(c.opensAt),
    deadline: iso(c.deadline),
    rolling: c.rolling,
    applicantTypes: c.applicantTypes,
    amountMinSek: c.amountMinSek,
    amountMaxSek: c.amountMaxSek,
    sdgGoals: c.sdgGoals,
    tags: c.tags,
  };
}

// ─── The index ──────────────────────────────────────────────────────────────

export function apiIndex() {
  const base = `${SITE}/api/${API_VERSION}`;
  return {
    name: "GoodTribes.org öppna data",
    version: API_VERSION,
    about: "Det som redan syns för alla på goodtribes.org, som JSON. Ingen inloggning. Inga personuppgifter.",
    rateLimit: `${PUBLIC_API_RATE_LIMIT} anrop per minut och IP`,
    paging: `?limit= (högst ${PAGE_MAX}, standard ${PAGE_DEFAULT}) och ?cursor= med föregående svars nextCursor`,
    endpoints: {
      projects: { url: `${base}/projects`, filters: ["sdg (1–17)", `phase (${PUBLIC_PHASES.join(", ")})`] },
      project: { url: `${base}/projects/{slug}`, includes: "verifierade impactrapporter" },
      ideas: { url: `${base}/ideas`, filters: ["sdg"], note: "öppna drömmar (#620): projekt i Drömfasen som vem som helst kan hjälpa till med, i samma form som /projects" },
      challenges: { url: `${base}/challenges` },
      fundingCalls: { url: `${base}/funding-calls`, note: "öppna utlysningar; vår sammanfattning och en länk till finansiären" },
      impactReports: { url: `${base}/impact-reports`, filters: ["sdg", "project (slug)"] },
    },
    impactNote:
      "Siffrorna visas som de rapporterats och har verifierats av GoodTribes. Lägg aldrig ihop dem: en rapport med isCumulative överlappar periodrapporterna, och SUPPORT_RECEIVED är stöd in, inte effekt ut.",
  };
}
