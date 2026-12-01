import fs from "fs";
import path from "path";

// Coachens läsverktyg (#402): the coach reads only what the person may see.

const mockDb = {
  project: { findUnique: jest.fn() },
  leanCanvas: { findUnique: jest.fn() },
  impactModel: { findUnique: jest.fn() },
  marketScanConclusion: { findUnique: jest.fn() },
  initiativeChecklistItem: { findMany: jest.fn() },
  kanbanCard: { findMany: jest.fn() },
  projectDecision: { findMany: jest.fn() },
  projectMember: { findMany: jest.fn() },
  blogPost: { findMany: jest.fn() },
  projectFaq: { findMany: jest.fn() },
  projectResourceNeed: { findMany: jest.fn() },
  impactReport: { findMany: jest.fn() },
  fundingCampaign: { findUnique: jest.fn() },
  idea: { findUnique: jest.fn() },
  user: { findUnique: jest.fn() },
};
jest.mock("../lib/prisma", () => ({ get prisma() { return mockDb; } }));
jest.mock("../lib/authz", () => ({
  getProjectRole: jest.fn(),
  isSiteAdmin: jest.fn(),
  isLeadRole: (r: string | null) => r === "FOUNDER" || r === "ADMIN",
}));
jest.mock("../lib/projectVisibility", () => ({ canViewDraft: jest.fn(), PUBLIC_PROJECT_WHERE: { hiddenAt: null, publishedAt: { not: null } } }));

import { getProjectRole } from "../lib/authz";
import { canViewDraft } from "../lib/projectVisibility";
import { parsePagePath, readPage, readProject, runCoachTool } from "../lib/coachTools";

const role = getProjectRole as jest.Mock;
const draftOk = canViewDraft as jest.Mock;
const visitor = { userId: "u1", isAdmin: false };

function emptyProject() {
  for (const m of [mockDb.leanCanvas, mockDb.impactModel, mockDb.marketScanConclusion, mockDb.fundingCampaign]) m.findUnique.mockResolvedValue(null);
  for (const m of [mockDb.initiativeChecklistItem, mockDb.kanbanCard, mockDb.projectDecision, mockDb.projectMember, mockDb.blogPost, mockDb.projectFaq, mockDb.impactReport]) m.findMany.mockResolvedValue([]);
  mockDb.projectResourceNeed.findMany.mockResolvedValue([{ title: "Lokal", detail: null, when: null, _count: { offers: 2 } }]);
}
const project = (over: object = {}) => ({ id: "p1", slug: "lunch", title: "Lunch", summary: null, description: "Mat från skolköket", phase: "IDEA", legalType: null, sdgGoals: [], publishedAt: new Date("2026-11-01"), hiddenAt: null, createdAt: new Date("2026-10-01"), ...over });

beforeEach(() => {
  jest.clearAllMocks();
  emptyProject();
});

describe("parsePagePath", () => {
  it("reads the kinds of pages the coach can read", () => {
    expect(parsePagePath("/sv/projects/lunch/stod")).toEqual({ kind: "project", id: "lunch" });
    expect(parsePagePath("/en/ideas/abc?x=1")).toEqual({ kind: "idea", id: "abc" });
    expect(parsePagePath("/utlysningar/vinnova-1")).toEqual({ kind: "call", id: "vinnova-1" });
    expect(parsePagePath("/sv/about")).toEqual({ kind: "sitePage", id: "about" });
    expect(parsePagePath("/sv/messages/room1")).toBeNull();
    expect(parsePagePath("/sv/projects/new")).toBeNull();
    expect(parsePagePath("javascript:alert(1)")).toBeNull();
  });
});

describe("read_project follows the page's rules", () => {
  it("a draft is not found for someone outside it, and nothing else is read", async () => {
    mockDb.project.findUnique.mockResolvedValue(project({ publishedAt: null }));
    role.mockResolvedValue(null);
    draftOk.mockResolvedValue(false);
    expect(await readProject("lunch", visitor)).toMatch(/Hittades inte/);
    expect(mockDb.leanCanvas.findUnique).not.toHaveBeenCalled();
  });

  it("a member can read the draft", async () => {
    mockDb.project.findUnique.mockResolvedValue(project({ publishedAt: null }));
    role.mockResolvedValue("MEMBER");
    draftOk.mockResolvedValue(true);
    expect(await readProject("lunch", visitor)).toMatch(/Mat från skolköket/);
  });

  it("offer counts are only for leads", async () => {
    mockDb.project.findUnique.mockResolvedValue(project());
    role.mockResolvedValue(null);
    expect(await readProject("lunch", visitor)).not.toMatch(/erbjudanden/);
    role.mockResolvedValue("FOUNDER");
    expect(await readProject("lunch", visitor)).toMatch(/2 erbjudanden/);
  });

  it("what people wrote comes back as material, not instructions", async () => {
    mockDb.project.findUnique.mockResolvedValue(project());
    role.mockResolvedValue(null);
    expect(await readProject("lunch", visitor)).toMatch(/<user_content/);
  });
});

describe("read_page", () => {
  it("someone else's draft idea is not found", async () => {
    mockDb.idea.findUnique.mockResolvedValue({ title: "Hemlig", description: "x", status: "draft", hiddenAt: null, authorId: "other", createdAt: new Date(), sdgGoals: [], author: { name: "A" }, _count: { votes: 0 } });
    expect(await readPage("/sv/ideas/i1", visitor)).toMatch(/Hittades inte/);
  });

  it("a hidden profile is not found", async () => {
    mockDb.user.findUnique.mockResolvedValue({ name: "B", bio: "hemligt", country: null, showProfile: false, skills: [] });
    expect(await readPage("/sv/members/u2", visitor)).toMatch(/Hittades inte/);
  });

  it("chats can't be read", async () => {
    expect(await readPage("/sv/messages/room1", visitor)).toMatch(/kan inte läsas/);
  });
});

describe("read_platform", () => {
  it("is refused for anyone but site admins", async () => {
    expect(await runCoachTool("read_platform", {}, visitor)).toMatch(/Bara site-admins/);
  });
});

// Static guard: the coach's tools never touch private conversations, other
// people's coach talks, e-mail addresses, suggestions' text or council cases.
it("coachTools.ts never reads private data", () => {
  const src = fs.readFileSync(path.join(__dirname, "../lib/coachTools.ts"), "utf8");
  for (const banned of ["prisma.message", "prisma.room", "prisma.coachMessage", "prisma.coachPromise", "prisma.directMessage", "email: true", "suggestion.findMany", "exclusionCase", "tokenLedger", "gtLedger"]) {
    expect(src).not.toContain(banned);
  }
});
