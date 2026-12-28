// Real-Postgres coverage for the welcome step after a first sign-in: the
// name is saved and onboarding is marked done, then the person goes back to
// where they were heading. The conversation keeps every answer as it comes and
// goes nowhere by itself. A callbackUrl to another site is ignored.

import { prisma } from "@/lib/prisma";

const mockAuth = jest.fn();
jest.mock("../../auth", () => ({ auth: () => mockAuth() }));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn(), revalidateTag: jest.fn(), unstable_cache: (fn: unknown) => fn }));
jest.mock("next-intl/server", () => ({ getLocale: async () => "sv" }));

import { keepWelcome, saveWelcome } from "@/app/[locale]/welcome/actions";

const s = `${process.pid}-welcome`;

// redirect() throws NEXT_REDIRECT; its digest carries the target.
async function redirectOf(fields: Record<string, string>): Promise<string> {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  try {
    await saveWelcome(fd);
  } catch (e) {
    const digest = (e as { digest?: string }).digest ?? "";
    if (digest.startsWith("NEXT_REDIRECT")) return digest.split(";")[2];
    throw e;
  }
  throw new Error("expected a redirect");
}

describe("the welcome step", () => {
  it("saves the name and returns the person to where they were going", async () => {
    const user = await prisma.user.create({ data: { email: `new-${s}@test.goodtribes.org` } });
    try {
      mockAuth.mockResolvedValue({ user: { id: user.id } });

      expect(await redirectOf({ name: "  Anna Andersson  ", callbackUrl: "/sv/projects/new/samtal/abc" })).toBe("/sv/projects/new/samtal/abc");
      expect(await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).toMatchObject({ name: "Anna Andersson", onboardingDone: true });

      expect(await redirectOf({ name: "Anna", callbackUrl: "https://evil.example/x" })).toBe("/sv/my-goodtribes");
      expect(await redirectOf({ name: "Anna", callbackUrl: "/sv" })).toBe("/sv/my-goodtribes");
      expect(await redirectOf({ name: "Anna" })).toBe("/sv/my-goodtribes");

      await expect(saveWelcome(Object.assign(new FormData(), {}))).rejects.toThrow("Namn krävs");
    } finally {
      await prisma.user.delete({ where: { id: user.id } });
    }
  });

  it("keeps each answer, and only a picture we stored ourselves", async () => {
    const user = await prisma.user.create({ data: { email: `kept-${s}@test.goodtribes.org` } });
    const keep = (fields: Record<string, string>) => {
      const fd = new FormData();
      for (const [k, v] of Object.entries(fields)) fd.set(k, v);
      return keepWelcome(fd);
    };
    const now = () => prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { name: true, bio: true, image: true, onboardingDone: true } });
    try {
      mockAuth.mockResolvedValue({ user: { id: user.id } });
      await keep({ name: "Maja Lind" });
      expect(await now()).toEqual({ name: "Maja Lind", bio: null, image: null, onboardingDone: true });
      await keep({ name: "Maja Lind", bio: " Odlar. ", image: "/storage/abc/maja.webp" });
      expect(await now()).toMatchObject({ bio: "Odlar.", image: "/storage/abc/maja.webp" });
      await keep({ name: "Maja Lind", image: "https://evil.example/x.png" });
      expect(await now()).toMatchObject({ bio: "Odlar.", image: "/storage/abc/maja.webp" });
    } finally {
      await prisma.user.delete({ where: { id: user.id } });
    }
  });
});
