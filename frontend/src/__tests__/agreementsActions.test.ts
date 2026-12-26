const mockAuth = jest.fn();
const mockUpdate = jest.fn();
jest.mock("../auth", () => ({ auth: () => mockAuth() }));
jest.mock("next/headers", () => ({ cookies: jest.fn() }));
jest.mock("../lib/dreamGuideStash", () => ({ isStashId: (id: unknown) => id === "g1", readStashedGuideInput: async () => ({ answers: { dream: "Lånecyklar" } }) }));
jest.mock("../lib/prisma", () => ({ prisma: {
  user: { findUnique: async () => ({ acceptedParticipantAgreementAt: null, acceptedCodeOfConductAt: null }), update: (a: unknown) => mockUpdate(a) },
  projectInvite: { findUnique: async ({ where }: { where: { token: string } }) => ({ usedAt: where.token === "used" ? new Date() : null, expiresAt: new Date(Date.now() + 1000), project: { title: "Cykelköket" } }) },
} }));
import { acceptAgreements, whatWaits } from "../app/[locale]/agreements-actions";
import { ANOTHER_USER } from "../lib/signupConsent";

beforeEach(() => jest.clearAllMocks());

it("accepts only for the person whose page it was", async () => {
  mockAuth.mockResolvedValue({ user: { id: "b" } });
  expect(await acceptAgreements("a", true, true)).toEqual({ error: ANOTHER_USER });
  mockAuth.mockResolvedValue(null);
  expect(await acceptAgreements("a", true, true)).toEqual({ error: ANOTHER_USER });
  mockAuth.mockResolvedValue({ user: { id: "a" } });
  expect(await acceptAgreements("a", true, false)).toHaveProperty("error");
  expect(mockUpdate).not.toHaveBeenCalled();
  expect(await acceptAgreements("a", true, true)).toEqual({ ok: true });
  expect(mockUpdate.mock.calls[0][0].where).toEqual({ id: "a" });
});

it("says what waits only to someone signed in, and not a used invite", async () => {
  mockAuth.mockResolvedValue(null);
  expect(await whatWaits({ invite: "t" })).toBeNull();
  mockAuth.mockResolvedValue({ user: { id: "a" } });
  expect(await whatWaits({ invite: "t" })).toEqual({ kind: "invite", text: "Cykelköket" });
  expect(await whatWaits({ invite: "used" })).toBeNull();
  expect(await whatWaits({ guide: "g1" })).toEqual({ kind: "dream", text: "Lånecyklar" });
  expect(await whatWaits({ guide: "x" })).toBeNull();
});
