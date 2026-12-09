const memberFindUnique = jest.fn();
const userFindUnique = jest.fn();

jest.mock("../auth", () => ({ auth: jest.fn() }));
jest.mock("../lib/prisma", () => ({
  prisma: {
    projectMember: { findUnique: (...a: unknown[]) => memberFindUnique(...a) },
    user: { findUnique: (...a: unknown[]) => userFindUnique(...a) },
  },
}));

import { canEditProjectContent } from "../lib/authz";

describe("canEditProjectContent (#581)", () => {
  beforeEach(() => {
    memberFindUnique.mockReset();
    userFindUnique.mockReset();
  });

  it("lets the project's leads write", async () => {
    memberFindUnique.mockResolvedValue({ role: "FOUNDER" });
    expect(await canEditProjectContent("p1", "lead")).toBe(true);
    memberFindUnique.mockResolvedValue({ role: "ADMIN" });
    expect(await canEditProjectContent("p1", "lead2")).toBe(true);
  });

  it("lets a site admin who isn't in the project write", async () => {
    memberFindUnique.mockResolvedValue(null);
    userFindUnique.mockResolvedValue({ siteRole: "ADMIN" });
    expect(await canEditProjectContent("p1", "admin")).toBe(true);
    userFindUnique.mockResolvedValue({ siteRole: "OWNER" });
    expect(await canEditProjectContent("p1", "owner")).toBe(true);
  });

  it("keeps ordinary members and visitors out", async () => {
    memberFindUnique.mockResolvedValue({ role: "MEMBER" });
    userFindUnique.mockResolvedValue({ siteRole: "USER" });
    expect(await canEditProjectContent("p1", "member")).toBe(false);
    memberFindUnique.mockResolvedValue(null);
    userFindUnique.mockResolvedValue({ siteRole: null });
    expect(await canEditProjectContent("p1", "visitor")).toBe(false);
  });
});
