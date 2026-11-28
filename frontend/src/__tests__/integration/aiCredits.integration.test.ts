// Real-Postgres coverage for AI-krediter (#370): the Idé phase's pot is
// created once, spend draws it down, an application is granted at most the
// monthly cap and only once, however often it's submitted.
import { prisma } from "@/lib/prisma";
import { decideAiCreditRequest, getAiCreditStatus, hasAiCredits, recordAiCreditSpend, requestAiCredits } from "@/lib/aiCredits";

const s = `${process.pid}-ai-credits`;

async function seed() {
  const lead = await prisma.user.create({ data: { email: `lead-${s}@test.goodtribes.org`, name: "Lead" } });
  const admin = await prisma.user.create({ data: { email: `admin-${s}@test.goodtribes.org`, name: "Admin" } });
  const project = await prisma.project.create({ data: { slug: `ai-credits-${s}`, title: "AI-krediter", ownerId: lead.id, tags: [], sdgGoals: [] } });
  return { lead, admin, project };
}

describe("AI-krediter (integration)", () => {
  it("gives every project one pot of 200 credits and draws it down per call", async () => {
    const { lead, admin, project } = await seed();
    try {
      // Two concurrent first checks still make one pot.
      await Promise.all([hasAiCredits(project.id), hasAiCredits(project.id)]);
      expect(await prisma.aiCreditEntry.count({ where: { projectId: project.id, kind: "PHASE_GRANT" } })).toBe(1);
      expect(await getAiCreditStatus(project.id)).toMatchObject({ left: 200, total: 200, usedPct: 0 });

      await recordAiCreditSpend(project.id, 500_000, "critique"); // $0.50 = 50 credits
      expect(await getAiCreditStatus(project.id)).toMatchObject({ left: 150, usedPct: 25 });

      await recordAiCreditSpend(project.id, 1_500_000, "idea-fill");
      expect(await hasAiCredits(project.id)).toBe(false);
      expect((await getAiCreditStatus(project.id)).left).toBe(0);
    } finally {
      await prisma.project.delete({ where: { id: project.id } });
      await prisma.user.deleteMany({ where: { id: { in: [lead.id, admin.id] } } });
    }
  });

  it("grants an application once, within the monthly cap of 500", async () => {
    const { lead, admin, project } = await seed();
    try {
      expect(await requestAiCredits(project.id, lead.id, 600, "Vi behöver mer för intervjuerna.")).toEqual({ ok: false, error: "invalid_amount" });
      expect(await requestAiCredits(project.id, lead.id, 300, "kort")).toEqual({ ok: false, error: "motivation_required" });

      const first = await requestAiCredits(project.id, lead.id, 300, "Vi behöver mer för intervjuerna.");
      if (!first.ok) throw new Error("expected ok");
      expect(await requestAiCredits(project.id, lead.id, 100, "En till medan den första väntar.")).toEqual({ ok: false, error: "already_pending" });

      // A double submit grants once.
      const [a, b] = await Promise.all([
        decideAiCreditRequest(first.id, admin.id, { approve: true, credits: 300 }),
        decideAiCreditRequest(first.id, admin.id, { approve: true, credits: 300 }),
      ]);
      expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
      expect(await prisma.aiCreditEntry.count({ where: { projectId: project.id, kind: "GRANTED" } })).toBe(1);
      expect(await getAiCreditStatus(project.id)).toMatchObject({ left: 500, total: 500, grantableThisMonth: 200 });

      // The admin can't grant past the cap: asked 200, approved 400 → 200.
      const second = await requestAiCredits(project.id, lead.id, 200, "Lite till för grinden.");
      if (!second.ok) throw new Error("expected ok");
      const res = await decideAiCreditRequest(second.id, admin.id, { approve: true, credits: 400 });
      expect(res).toMatchObject({ ok: true, granted: 200 });
      expect(await requestAiCredits(project.id, lead.id, 50, "Ännu mer den här månaden.")).toEqual({ ok: false, error: "cap_reached" });

      const status = await getAiCreditStatus(project.id);
      expect(status).toMatchObject({ left: 700, grantableThisMonth: 0, pending: null });
      expect(status.lastDecision).toMatchObject({ status: "APPROVED", grantedCredits: 200 });
    } finally {
      await prisma.project.delete({ where: { id: project.id } });
      await prisma.user.deleteMany({ where: { id: { in: [lead.id, admin.id] } } });
    }
  });

  it("a rejection grants nothing and keeps the note", async () => {
    const { lead, admin, project } = await seed();
    try {
      const req = await requestAiCredits(project.id, lead.id, 100, "Vi vill testa AI-agenten.");
      if (!req.ok) throw new Error("expected ok");
      expect(await decideAiCreditRequest(req.id, admin.id, { approve: false, note: "Gör intervjuerna först." })).toMatchObject({ ok: true, granted: 0 });
      const status = await getAiCreditStatus(project.id);
      expect(status.left).toBe(200);
      expect(status.lastDecision).toMatchObject({ status: "REJECTED", note: "Gör intervjuerna först." });
    } finally {
      await prisma.project.delete({ where: { id: project.id } });
      await prisma.user.deleteMany({ where: { id: { in: [lead.id, admin.id] } } });
    }
  });
});
