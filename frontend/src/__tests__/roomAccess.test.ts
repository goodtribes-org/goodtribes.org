import { getRoomAccess } from "../lib/roomAuth";

const db = { room: { findUnique: jest.fn() }, project: { count: jest.fn() } };
const role = jest.fn();
const admin = jest.fn();
jest.mock("../lib/prisma", () => ({ prisma: { room: { findUnique: (...a: unknown[]) => db.room.findUnique(...a) }, project: { count: (...a: unknown[]) => db.project.count(...a) } } }));
jest.mock("../lib/authz", () => ({ getProjectRole: (...a: unknown[]) => role(...a), isLeadRole: (r: string) => r === "FOUNDER" || r === "LEAD", isSiteAdmin: (...a: unknown[]) => admin(...a) }));
jest.mock("../lib/projectVisibility", () => ({ PUBLIC_PROJECT_WHERE: { hiddenAt: null, publishedAt: { not: null }, removedAt: null } }));

const onePlace = jest.fn();
jest.mock("../lib/featureFlags", () => ({ isOnePlace: (...a: unknown[]) => onePlace(...a) }));

// #970: a project's rooms are as open as the project. A draft's used to be
// readable by anyone with the address.
describe("reading a project's rooms", () => {
  const read = async (o: { open: boolean; role?: string | null; admin?: boolean; user?: string | null; policy?: string; room?: string; one?: boolean }) => {
    onePlace.mockResolvedValue(!!o.one);
    db.room.findUnique.mockResolvedValue({ id: "r", type: "PROJECT_CHANNEL", projectId: "p", name: o.room ?? "allmänt", postingPolicy: o.policy ?? "ALL_MEMBERS" });
    db.project.count.mockResolvedValue(o.open ? 1 : 0);
    role.mockResolvedValue(o.role ?? null);
    admin.mockResolvedValue(!!o.admin);
    const access = await getRoomAccess("r", o.user === undefined ? "u" : o.user);
    return [access?.canRead, access?.canPost];
  };

  test("a published project's rooms are open to read, also without an account", async () => {
    expect(await read({ open: true, user: null })).toEqual([true, false]);
    expect(await read({ open: true })).toEqual([true, false]);
    expect(db.project.count.mock.calls[0][0].where).toMatchObject({ hiddenAt: null, publishedAt: { not: null }, removedAt: null });
  });

  test("a draft's rooms are for its members and site admins", async () => {
    expect(await read({ open: false, user: null })).toEqual([false, false]);
    expect(await read({ open: false })).toEqual([false, false]);
    expect(await read({ open: false, role: "FOLLOWER" })).toEqual([false, false]);
    expect(await read({ open: false, role: "MEMBER" })).toEqual([true, true]);
    expect(await read({ open: false, admin: true })).toEqual([true, false]);
  });

  // #1073: a comment on a project is a topic in its general room.
  test("in one place, anyone logged in writes in a published project's general room, and only there", async () => {
    expect(await read({ open: true, one: true })).toEqual([true, true]);
    expect(await read({ open: true, one: true, role: "FOLLOWER" })).toEqual([true, true]);
    expect(await read({ open: true, one: true, user: null })).toEqual([true, false]);
    expect(await read({ open: true, one: true, room: "beslut" })).toEqual([true, false]);
    expect(await read({ open: true, one: true, room: "ideer" })).toEqual([true, false]);
    expect(await read({ open: true, one: true, policy: "LEADS_ONLY" })).toEqual([true, false]);
    expect(await read({ open: false, one: true })).toEqual([false, false]);
    expect(await read({ open: false, one: true, admin: true })).toEqual([true, false]);
  });

  test("where only leads write, a member reads", async () => {
    expect(await read({ open: true, role: "MEMBER", policy: "LEADS_ONLY" })).toEqual([true, false]);
    expect(await read({ open: true, role: "FOUNDER", policy: "LEADS_ONLY" })).toEqual([true, true]);
  });
});
