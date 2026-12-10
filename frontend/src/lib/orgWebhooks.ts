import { randomUUID } from "crypto";
import dns from "dns";
import https from "https";
import type { LookupFunction } from "net";
import { prisma } from "@/lib/prisma";
import { enqueueOutboxEvent, registerOutboxHandler } from "@/lib/outbox";
import { createNotification } from "@/lib/notify";
import { logger } from "@/lib/logger";
import { PUBLIC_PROJECT_WHERE } from "@/lib/projectVisibility";
import { CHALLENGE_SELECT, CHALLENGE_WHERE, challengeJson, IDEA_SELECT, ideaJson, PROJECT_SELECT, projectJson } from "@/lib/publicApi";
import {
  afterDelivery,
  checkWebhookUrl,
  decryptSecret,
  encryptSecret,
  isOrgWebhookEvent,
  isPrivateAddress,
  MAX_WEBHOOKS_PER_ORG,
  newWebhookSecret,
  signDelivery,
  WEBHOOK_TIMEOUT_MS,
  type OrgWebhookEvent,
} from "@/lib/orgWebhookRules";

export * from "@/lib/orgWebhookRules";

// Webhooks för organisationer (#609, steg 4 av #586). Each event becomes one
// outbox event per webhook ("org-webhook.deliver"), so a failed delivery is
// retried by the sweep. The body is built at delivery time from public data
// only (the public API's shapes, #607): an idea hidden by moderation since,
// or a project that is still a draft, is never sent. No personal data.

const OUTBOX_TYPE = "org-webhook.deliver";

type Refs = { challengeId?: string; ideaId?: string; projectId?: string };
type DeliverPayload = { webhookId: string; event: OrgWebhookEvent; deliveryId: string; refs: Refs; at: string };

// ─── Managing ───────────────────────────────────────────────────────────────

export type CreateResult = { ok: true; id: string; secret: string } | { ok: false; reason: "invalid" | "not_https" | "credentials" | "private" | "no_events" | "too_many" };

export async function createOrgWebhook(organisationId: string, userId: string, rawUrl: string, events: string[]): Promise<CreateResult> {
  const url = checkWebhookUrl(rawUrl);
  if (!url.ok) return url;
  const chosen = [...new Set(events.filter(isOrgWebhookEvent))];
  if (chosen.length === 0) return { ok: false, reason: "no_events" };
  if ((await prisma.orgWebhook.count({ where: { organisationId } })) >= MAX_WEBHOOKS_PER_ORG) return { ok: false, reason: "too_many" };
  const secret = newWebhookSecret();
  const row = await prisma.orgWebhook.create({ data: { organisationId, url: url.url, events: chosen, secretEncrypted: encryptSecret(secret), createdById: userId }, select: { id: true } });
  return { ok: true, id: row.id, secret };
}

export async function deleteOrgWebhook(organisationId: string, id: string): Promise<void> {
  await prisma.orgWebhook.deleteMany({ where: { id, organisationId } });
}

export async function enableOrgWebhook(organisationId: string, id: string): Promise<void> {
  await prisma.orgWebhook.updateMany({ where: { id, organisationId }, data: { disabledAt: null, disabledReason: null, failuresInRow: 0 } });
}

export async function listOrgWebhooks(organisationId: string) {
  return prisma.orgWebhook.findMany({
    where: { organisationId },
    orderBy: { createdAt: "asc" },
    select: {
      id: true, url: true, events: true, disabledAt: true, disabledReason: true, failuresInRow: true, lastDeliveryAt: true, createdAt: true,
      deliveries: { orderBy: { createdAt: "desc" }, take: 5, select: { id: true, event: true, ok: true, httpStatus: true, error: true, createdAt: true } },
    },
  });
}

// ─── Sending ────────────────────────────────────────────────────────────────

/** Queue the event for every enabled webhook of the organisation that listens to it. Never throws. */
export async function emitOrgWebhookEvent(organisationId: string, event: OrgWebhookEvent, refs: Refs): Promise<number> {
  try {
    const hooks = await prisma.orgWebhook.findMany({ where: { organisationId, disabledAt: null, events: { has: event } }, select: { id: true } });
    for (const h of hooks) await queue(h.id, event, refs);
    return hooks.length;
  } catch (err) {
    logger.error("org webhook: emit failed", { organisationId, event, error: err instanceof Error ? err.message : String(err) });
    return 0;
  }
}

/** "Skicka test": one webhook.test delivery, sent now. Returns whether it got through. */
export async function sendTestWebhook(organisationId: string, id: string): Promise<boolean> {
  const hook = await prisma.orgWebhook.findFirst({ where: { id, organisationId }, select: { id: true } });
  if (!hook) return false;
  const deliveryId = await queue(hook.id, "webhook.test", {});
  const last = await prisma.orgWebhookDelivery.findFirst({ where: { webhookId: hook.id, deliveryId }, orderBy: { createdAt: "desc" }, select: { ok: true } });
  return !!last?.ok;
}

async function queue(webhookId: string, event: OrgWebhookEvent, refs: Refs): Promise<string> {
  const deliveryId = randomUUID();
  const payload: DeliverPayload = { webhookId, event, deliveryId, refs, at: new Date().toISOString() };
  await enqueueOutboxEvent(prisma, OUTBOX_TYPE, payload);
  return deliveryId;
}

/** The public data an event carries, read now. null = nothing public to send. */
export async function eventData(event: OrgWebhookEvent, refs: Refs): Promise<Record<string, unknown> | null> {
  if (event === "webhook.test") return { message: "Det här är ett test från GoodTribes.org." };
  const challenge = refs.challengeId ? await prisma.challenge.findFirst({ where: { id: refs.challengeId, ...CHALLENGE_WHERE }, select: CHALLENGE_SELECT }) : null;
  const idea = refs.ideaId ? await prisma.idea.findFirst({ where: { id: refs.ideaId, hiddenAt: null, status: { not: "draft" } }, select: IDEA_SELECT }) : null;
  if (!challenge) return null;
  // Since #619 a dream shared to a challenge is an open project, not an
  // idea: the same event, with idea null and the project.
  if (!idea) {
    if (event !== "challenge.idea_shared" || !refs.projectId) return null;
    const project = await prisma.project.findFirst({ where: { id: refs.projectId, ...PUBLIC_PROJECT_WHERE }, select: PROJECT_SELECT });
    return project ? { challenge: challengeJson(challenge), idea: null, project: projectJson(project) } : null;
  }
  const data: Record<string, unknown> = { challenge: challengeJson(challenge), idea: ideaJson(idea) };
  if (event === "challenge.idea_driven") {
    const project = refs.projectId ? await prisma.project.findFirst({ where: { id: refs.projectId, ...PUBLIC_PROJECT_WHERE }, select: PROJECT_SELECT }) : null;
    data.project = project ? projectJson(project) : null;
  }
  return data;
}

// Resolves the name and refuses private addresses, inside the connection
// itself: what's checked is what's connected to.
export const safeLookup: LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, "", 0);
    const list = addresses as unknown as dns.LookupAddress[];
    if (list.length === 0 || list.some((a) => isPrivateAddress(a.address))) {
      return callback(Object.assign(new Error("address not allowed"), { code: "EPRIVATE" }), "", 0);
    }
    if ((options as { all?: boolean }).all) return (callback as unknown as (e: null, a: dns.LookupAddress[]) => void)(null, list);
    callback(null, list[0].address, list[0].family);
  });
};

export type PostResult = { ok: boolean; httpStatus: number | null; error: string | null; durationMs: number };

/** One POST, no redirects, a hard timeout, the answer's body ignored. */
export function postWebhook(url: string, headers: Record<string, string>, body: string, lookup: LookupFunction = safeLookup): Promise<PostResult> {
  const started = Date.now();
  return new Promise((resolve) => {
    const done = (r: Omit<PostResult, "durationMs">) => resolve({ ...r, durationMs: Date.now() - started });
    let req: ReturnType<typeof https.request>;
    try {
      req = https.request(url, { method: "POST", headers: { ...headers, "Content-Length": Buffer.byteLength(body).toString() }, lookup, timeout: WEBHOOK_TIMEOUT_MS }, (res) => {
        res.resume();
        const status = res.statusCode ?? 0;
        done({ ok: status >= 200 && status < 300, httpStatus: status, error: status >= 300 && status < 400 ? "redirect not followed" : null });
      });
    } catch (err) {
      return done({ ok: false, httpStatus: null, error: err instanceof Error ? err.message : String(err) });
    }
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", (err) => done({ ok: false, httpStatus: null, error: (err as NodeJS.ErrnoException).code === "EPRIVATE" ? "address not allowed" : err.message }));
    req.end(body);
  });
}

export async function deliverOrgWebhook(p: DeliverPayload, post: typeof postWebhook = postWebhook): Promise<void> {
  const hook = await prisma.orgWebhook.findUnique({ where: { id: p.webhookId }, include: { organisation: { select: { id: true, slug: true, name: true } } } });
  // Removed or switched off since: nothing to send, nothing to retry.
  if (!hook || hook.disabledAt) return;
  const data = await eventData(p.event, p.refs);
  if (!data) return;
  const body = JSON.stringify({ id: p.deliveryId, event: p.event, createdAt: p.at, organisation: { slug: hook.organisation.slug, name: hook.organisation.name }, data });
  const timestamp = Math.floor(Date.now() / 1000);
  const result = await post(hook.url, {
    "Content-Type": "application/json",
    "User-Agent": "GoodTribes-Webhooks/1",
    "X-GoodTribes-Event": p.event,
    "X-GoodTribes-Delivery": p.deliveryId,
    "X-GoodTribes-Timestamp": String(timestamp),
    "X-GoodTribes-Signature": signDelivery(decryptSecret(hook.secretEncrypted), timestamp, body),
  }, body);

  await prisma.orgWebhookDelivery.create({ data: { webhookId: hook.id, event: p.event, deliveryId: p.deliveryId, ok: result.ok, httpStatus: result.httpStatus, error: result.error?.slice(0, 300) ?? null, durationMs: result.durationMs } });
  // A test never switches a webhook off.
  const next = p.event === "webhook.test" ? { failuresInRow: result.ok ? 0 : hook.failuresInRow, disable: false } : afterDelivery(hook.failuresInRow, result.ok);
  await prisma.orgWebhook.update({
    where: { id: hook.id },
    data: { failuresInRow: next.failuresInRow, lastDeliveryAt: new Date(), ...(next.disable ? { disabledAt: new Date(), disabledReason: "failures" } : {}) },
  });
  if (next.disable) await notifySwitchedOff(hook.organisation, hook.url);
  // A test isn't retried; an event is, by the outbox sweep.
  if (!result.ok && p.event !== "webhook.test" && !next.disable) throw new Error(`webhook delivery failed: ${result.error ?? result.httpStatus}`);
}

async function notifySwitchedOff(org: { id: string; slug: string; name: string }, url: string) {
  const leads = await prisma.organisationMember.findMany({ where: { organisationId: org.id, role: { in: ["OWNER", "ADMIN"] } }, select: { userId: true } });
  await Promise.all(
    leads.map((l) =>
      createNotification({ userId: l.userId, type: "org_webhook_disabled", title: `En webhook för ${org.name} har stängts av`, body: `${new URL(url).host} svarade inte på många leveranser i rad.`, url: `/org/${org.slug}/webhooks` }).catch(() => {}),
    ),
  );
}

registerOutboxHandler(OUTBOX_TYPE, async (payload) => deliverOrgWebhook(payload as DeliverPayload));
