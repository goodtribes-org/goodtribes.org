// Webhooks för organisationer (#609) against a real Postgres: what a delivery
// carries and how it's signed, that hidden ideas and personal data never go
// out, that failures count up to the switch-off, and that a name resolving
// to a private address is refused at connection time.
import { prisma } from "@/lib/prisma";

jest.mock("../../lib/redis", () => ({
  redisPub: { publish: async () => 1, incr: async () => 1, expire: async () => 1, get: async () => null, set: async () => "OK", del: async () => 1 },
  redisSub: { subscribe: async () => {}, on: () => {} },
}));

import {
  createOrgWebhook, deliverOrgWebhook, emitOrgWebhookEvent, postWebhook, verifyDelivery,
  WEBHOOK_FAILURE_LIMIT, type PostResult,
} from "@/lib/orgWebhooks";

const s = `${process.pid}-hooks`;

describe("org webhooks (integration)", () => {
  let userId = "", orgId = "", challengeId = "", projectId = "", hiddenProjectId = "";
  const sent: { url: string; headers: Record<string, string>; body: string }[] = [];
  const answer = (r: Partial<PostResult>) => async (url: string, headers: Record<string, string>, body: string): Promise<PostResult> => {
    sent.push({ url, headers, body });
    return { ok: true, httpStatus: 200, error: null, durationMs: 1, ...r };
  };

  beforeAll(async () => {
    process.env.AUTH_SECRET = process.env.AUTH_SECRET || "test-secret";
    const user = await prisma.user.create({ data: { email: `lead-${s}@test.goodtribes.org`, name: "Hemlig Ledare" } });
    userId = user.id;
    const org = await prisma.organisation.create({ data: { name: `Org ${s}`, slug: `org-${s}`, verified: true, ownerId: userId, members: { create: { userId, role: "OWNER" } } } });
    orgId = org.id;
    const ch = await prisma.challenge.create({ data: { slug: `ch-${s}`, organisationId: orgId, title: "Utmaningen", closesAt: new Date(Date.now() + 864e5), publishedAt: new Date(), createdById: userId } });
    challengeId = ch.id;
    // Answers are open dreams (projects) since #619/#620.
    const open = { ownerId: userId, tags: [], sdgGoals: [], challengeId, publishedAt: new Date(), openForHelpAt: new Date() };
    projectId = (await prisma.project.create({ data: { ...open, slug: `svar-${s}`, title: `Svar ${s}` } })).id;
    hiddenProjectId = (await prisma.project.create({ data: { ...open, slug: `dold-${s}`, title: `Dold ${s}`, hiddenAt: new Date() } })).id;
  });

  afterAll(async () => {
    await prisma.outboxEvent.deleteMany({ where: { type: "org-webhook.deliver", payload: { path: ["refs", "challengeId"], equals: challengeId } } });
    await prisma.project.deleteMany({ where: { challengeId } });
    await prisma.challenge.deleteMany({ where: { id: challengeId } });
    await prisma.organisation.delete({ where: { id: orgId } }).catch(() => {});
    await prisma.notification.deleteMany({ where: { userId } });
    await prisma.user.delete({ where: { id: userId } }).catch(() => {});
  });

  it("refuses private addresses when saving", async () => {
    expect(await createOrgWebhook(orgId, userId, "https://127.0.0.1/hook", ["challenge.idea_shared"])).toEqual({ ok: false, reason: "private" });
    expect(await createOrgWebhook(orgId, userId, "http://hooks.example.org", ["challenge.idea_shared"])).toEqual({ ok: false, reason: "not_https" });
    expect(await createOrgWebhook(orgId, userId, "https://hooks.example.org", ["nope"])).toEqual({ ok: false, reason: "no_events" });
  });

  it("refuses a name that resolves to a private address at connection time", async () => {
    const r = await postWebhook("https://localhost:9/hook", {}, "{}");
    expect(r).toMatchObject({ ok: false, error: "address not allowed" });
  });

  it("delivers a signed body with public data only", async () => {
    const made = await createOrgWebhook(orgId, userId, "https://hooks.example.invalid/gt", ["challenge.idea_shared"]);
    if (!made.ok) throw new Error(made.reason);
    sent.length = 0;
    await deliverOrgWebhook({ webhookId: made.id, event: "challenge.idea_shared", deliveryId: "d-1", refs: { challengeId, projectId }, at: new Date().toISOString() }, answer({}));
    expect(sent).toHaveLength(1);
    const { headers, body } = sent[0];
    expect(headers["X-GoodTribes-Event"]).toBe("challenge.idea_shared");
    expect(verifyDelivery(made.secret, Number(headers["X-GoodTribes-Timestamp"]), body, headers["X-GoodTribes-Signature"])).toBe(true);
    const parsed = JSON.parse(body);
    expect(parsed).toMatchObject({ id: "d-1", event: "challenge.idea_shared", organisation: { slug: `org-${s}` }, data: { challenge: { slug: `ch-${s}` }, idea: null, project: { title: `Svar ${s}` } } });
    for (const secretish of ["Hemlig Ledare", `lead-${s}`, userId, made.secret]) expect(body).not.toContain(secretish);
    const row = await prisma.orgWebhookDelivery.findFirst({ where: { webhookId: made.id }, select: { ok: true, httpStatus: true } });
    expect(row).toEqual({ ok: true, httpStatus: 200 });
  });

  it("never sends a hidden answer", async () => {
    const hook = await prisma.orgWebhook.findFirstOrThrow({ where: { organisationId: orgId } });
    sent.length = 0;
    await deliverOrgWebhook({ webhookId: hook.id, event: "challenge.idea_shared", deliveryId: "d-2", refs: { challengeId, projectId: hiddenProjectId }, at: new Date().toISOString() }, answer({}));
    expect(sent).toHaveLength(0);
  });

  it("emits one outbox event per listening webhook", async () => {
    const before = await prisma.outboxEvent.count({ where: { type: "org-webhook.deliver" } });
    expect(await emitOrgWebhookEvent(orgId, "challenge.idea_shared", { challengeId, projectId })).toBe(1);
    expect(await emitOrgWebhookEvent(orgId, "challenge.idea_driven", { challengeId, projectId })).toBe(0);
    expect(await prisma.outboxEvent.count({ where: { type: "org-webhook.deliver" } })).toBe(before + 1);
  });

  it("counts failures, retries through the outbox, and switches off at the limit", async () => {
    const hook = await prisma.orgWebhook.findFirstOrThrow({ where: { organisationId: orgId } });
    await prisma.orgWebhook.update({ where: { id: hook.id }, data: { failuresInRow: WEBHOOK_FAILURE_LIMIT - 2 } });
    const p = { webhookId: hook.id, event: "challenge.idea_shared" as const, deliveryId: "d-3", refs: { challengeId, projectId }, at: new Date().toISOString() };
    await expect(deliverOrgWebhook(p, answer({ ok: false, httpStatus: 500 }))).rejects.toThrow(/failed/);
    // The last failure switches it off instead of asking for a retry, and tells the leads.
    await expect(deliverOrgWebhook(p, answer({ ok: false, httpStatus: 500 }))).resolves.toBeUndefined();
    const after = await prisma.orgWebhook.findUniqueOrThrow({ where: { id: hook.id } });
    expect(after.failuresInRow).toBe(WEBHOOK_FAILURE_LIMIT);
    expect(after.disabledAt).not.toBeNull();
    sent.length = 0;
    await deliverOrgWebhook(p, answer({}));
    expect(sent).toHaveLength(0); // switched off: nothing goes out
    await new Promise((r) => setTimeout(r, 200));
    expect(await prisma.notification.count({ where: { userId, type: "org_webhook_disabled" } })).toBe(1);
  });
});
