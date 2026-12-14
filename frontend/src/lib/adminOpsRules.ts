import { timingSafeEqual } from "crypto";
import { LEAN_CANVAS_FIELDS, type LeanCanvasField } from "@/app/[locale]/projects/[slug]/(workspace)/lean-canvas/fields";
import { isAgentRole } from "@/lib/agentKeyRules";
import type { AgentRole } from "@/lib/aiAgents";

// The admin API's rules (#584), pure so they can be unit-tested. The route is
// /api/admin/ops; lib/adminOps.ts runs what these rules let through.
//
// The API only does what a site admin can already do by hand on a project's
// pages, through the same functions. It never publishes, invites, moves
// tokens or money, deletes, votes or decides a gate: none of that is on the
// list below, and __tests__/adminOps.test.ts keeps it that way.
// ownership.set (#641) is a site admin's transfer from the project's
// settings, with "Startat av" too, and like it always needs a reason.
// membership.leave (#645) is the "Lämna projektet" button for the caller's
// own membership only: it never removes anyone else.
// uppstart.prefill (#725) starts the Uppstart fill a new project gets straight
// from the dream (#723), for a project already in Idé: drafts marked as
// assumptions, never over anything written.

export const ADMIN_OPS = ["status", "canvas.set-block", "market-scan", "gate.brief", "ownership.set", "membership.leave", "uppstart.prefill"] as const;
export type AdminOp = (typeof ADMIN_OPS)[number];

/** Ops that call the AI run as background jobs (AiJob), one per project. */
export const BACKGROUND_OPS: readonly AdminOp[] = ["market-scan", "gate.brief"];

export const MAX_PROJECTS_PER_REQUEST = 50;
const MAX_BLOCK_LENGTH = 4000;

export type AdminOpRequest = {
  action: AdminOp;
  projects: string[];
  // The site admin the work is done for (user id or email), with the shared
  // ADMIN_OPS_TOKEN only: they are recorded as the author of any edit, and
  // their account must be a site admin's. With an API key (#588) the key's
  // owner acts and this is ignored.
  actingAs?: string;
  // Who asked, for the log (e.g. "claude-code via Niklas").
  requestedBy: string;
  // canvas.set-block: the blocks to write. Filled blocks are kept unless
  // overwrite is true, the same "never overwrite" rule the AI fills follow.
  blocks?: Partial<Record<LeanCanvasField, string>>;
  overwrite?: boolean;
  // ownership.set: who gets the projects, why, whether they're also recorded
  // as the one who started them (default yes), and a dry run that only says
  // what would change.
  owner?: OwnerTarget;
  reason?: string;
  initiator?: boolean;
  dryRun?: boolean;
};

/** A person (user id or email) or one of the agent roles ("agent:idea-developer"). */
export type OwnerTarget = { kind: "user"; idOrEmail: string } | { kind: "agent"; role: AgentRole };

const MAX_REASON_LENGTH = 500;

export function parseOwnerTarget(v: unknown): OwnerTarget | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  if (t.startsWith("agent:")) {
    const role = t.slice(6);
    return isAgentRole(role) ? { kind: "agent", role } : null;
  }
  if (/^[^\s@]+@[^\s@]+$/.test(t)) return { kind: "user", idOrEmail: t.toLowerCase() };
  if (/^[a-z0-9]{10,40}$/i.test(t)) return { kind: "user", idOrEmail: t };
  return null;
}

const isOp = (v: unknown): v is AdminOp => typeof v === "string" && (ADMIN_OPS as readonly string[]).includes(v);
const SLUG = /^[a-z0-9][a-z0-9-]{0,120}$/;

export function parseAdminOpRequest(body: unknown): { ok: true; req: AdminOpRequest } | { ok: false; error: string } {
  const o = (body ?? {}) as Record<string, unknown>;
  if (!isOp(o.action)) return { ok: false, error: `unknown action; allowed: ${ADMIN_OPS.join(", ")}` };
  const projects = Array.isArray(o.projects) ? [...new Set(o.projects.filter((p): p is string => typeof p === "string").map((p) => p.trim()))] : [];
  if (!projects.length) return { ok: false, error: "projects: a list of project slugs is required" };
  if (projects.length > MAX_PROJECTS_PER_REQUEST) return { ok: false, error: `at most ${MAX_PROJECTS_PER_REQUEST} projects per request` };
  if (projects.some((p) => !SLUG.test(p))) return { ok: false, error: "projects: invalid slug" };
  const rawActor = typeof o.actingAs === "string" ? o.actingAs.trim() : "";
  const actingAs = rawActor.includes("@") ? rawActor.toLowerCase() : rawActor;
  if (actingAs && !/^[^\s@]+@[^\s@]+$|^[a-z0-9]{10,40}$/i.test(actingAs)) return { ok: false, error: "actingAs: a site admin's user id or email" };
  const requestedBy = typeof o.requestedBy === "string" && o.requestedBy.trim() ? o.requestedBy.trim().slice(0, 200) : "";
  if (!requestedBy) return { ok: false, error: "requestedBy is required" };

  const req: AdminOpRequest = { action: o.action, projects, ...(actingAs ? { actingAs } : {}), requestedBy };
  if (o.action === "canvas.set-block") {
    if (projects.length !== 1) return { ok: false, error: "canvas.set-block takes exactly one project" };
    const raw = (o.blocks ?? {}) as Record<string, unknown>;
    const blocks: Partial<Record<LeanCanvasField, string>> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (!(LEAN_CANVAS_FIELDS as readonly string[]).includes(k)) return { ok: false, error: `blocks: unknown field ${k}` };
      if (typeof v !== "string" || !v.trim()) return { ok: false, error: `blocks.${k}: text is required` };
      if (v.length > MAX_BLOCK_LENGTH) return { ok: false, error: `blocks.${k}: at most ${MAX_BLOCK_LENGTH} characters` };
      blocks[k as LeanCanvasField] = v.trim();
    }
    if (!Object.keys(blocks).length) return { ok: false, error: "blocks: at least one block is required" };
    req.blocks = blocks;
    req.overwrite = o.overwrite === true;
  }
  if (o.action === "ownership.set") {
    const owner = parseOwnerTarget(o.to);
    if (!owner) return { ok: false, error: "to: a user id, an email or agent:<role>" };
    const reason = typeof o.reason === "string" ? o.reason.trim() : "";
    if (!reason) return { ok: false, error: "reason is required" };
    if (reason.length > MAX_REASON_LENGTH) return { ok: false, error: `reason: at most ${MAX_REASON_LENGTH} characters` };
    req.owner = owner;
    req.reason = reason;
    req.initiator = o.initiator !== false;
    req.dryRun = o.dryRun === true;
  }
  return { ok: true, req };
}

/** Which blocks to write: filled ones are left alone unless overwrite is set. */
export function blocksToWrite(
  existing: Partial<Record<string, unknown>> | null,
  blocks: Partial<Record<LeanCanvasField, string>>,
  overwrite: boolean,
): { write: [LeanCanvasField, string][]; kept: LeanCanvasField[] } {
  const write: [LeanCanvasField, string][] = [];
  const kept: LeanCanvasField[] = [];
  for (const [field, value] of Object.entries(blocks) as [LeanCanvasField, string][]) {
    const current = existing?.[field];
    if (!overwrite && typeof current === "string" && current.trim()) kept.push(field);
    else write.push([field, value]);
  }
  return { write, kept };
}

/** The Idé gate brief only: other phases' briefs aren't wired to the API yet. */
export function gateBriefAllowed(phase: string): boolean {
  return phase === "IDEA" || phase === "SPRINT";
}

/** Bearer check that fails closed and doesn't leak the secret's length through timing. */
export function checkBearer(header: string | null, secret: string | undefined): "ok" | "not_configured" | "unauthorized" {
  if (!secret) return "not_configured";
  const given = header?.startsWith("Bearer ") ? header.slice(7) : "";
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  if (a.length !== b.length) return "unauthorized";
  return timingSafeEqual(a, b) ? "ok" : "unauthorized";
}
