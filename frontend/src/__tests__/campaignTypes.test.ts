/** @jest-environment node */
// Money never gives a vote (#982).
import { readdirSync, readFileSync } from "fs";
import path from "path";
import { isOpenCampaignType } from "../lib/campaignTypes";

const campaignCreate = jest.fn();
const campaignFind = jest.fn();
const pledgeCreate = jest.fn();

jest.mock("next-intl/server", () => ({ getLocale: async () => "sv" }));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("next/navigation", () => ({ redirect: jest.fn() }));
jest.mock("../auth", () => ({ auth: async () => ({ user: { id: "u1" } }) }));
jest.mock("../lib/email", () => ({ sendEmail: jest.fn() }));
jest.mock("../lib/authz", () => ({ hasProjectRole: async () => true, PROJECT_LEAD_ROLES: [] }));
jest.mock("../lib/prisma", () => ({
  prisma: {
    fundingCampaign: { create: (...a: unknown[]) => campaignCreate(...a), findUnique: (...a: unknown[]) => campaignFind(...a) },
    fundingPledge: { create: (...a: unknown[]) => pledgeCreate(...a) },
    user: { findUnique: async () => ({ name: "Test" }) },
  },
}));

import { createCampaign, pledge } from "../app/[locale]/projects/[slug]/(workspace)/funding/actions";

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [k, v] of Object.entries(fields)) data.set(k, v);
  return data;
};
const campaign = (campaignType: string) => ({status: "active", 
  id: "c1", title: "T", currency: "SEK", campaignType, tokenExchangeRate: 100, project: { title: "P", slug: "p", members: [] },
});

beforeEach(() => jest.clearAllMocks());

test("only gifts and rewards are open", () => {
  expect(["donation", "reward", "token", "", "other"].filter(isOpenCampaignType)).toEqual(["donation", "reward"]);
});

test("a token campaign can't be started, not even with a direct call", async () => {
  await createCampaign("p1", "p", form({ title: "T", goal: "1000", campaignType: "token", tokenExchangeRate: "100" }));
  expect(campaignCreate).not.toHaveBeenCalled();
  await createCampaign("p1", "p", form({ title: "T", goal: "1000", campaignType: "donation" }));
  expect(campaignCreate).toHaveBeenCalledTimes(1);
});

test("an existing token campaign takes no support, a gift still works", async () => {
  campaignFind.mockResolvedValue(campaign("token"));
  await pledge("c1", "p", form({ amount: "100000" }));
  expect(pledgeCreate).not.toHaveBeenCalled();
  campaignFind.mockResolvedValue(campaign("donation"));
  await pledge("c1", "p", form({ amount: "100" }));
  expect(pledgeCreate).toHaveBeenCalledTimes(1);
});

test("a closed fundraiser takes no promise (#1073)", async () => {
  campaignFind.mockResolvedValue({ ...campaign("donation"), status: "closed" });
  pledgeCreate.mockClear();
  await pledge("c1", "p", form({ amount: "100" }));
  expect(pledgeCreate).not.toHaveBeenCalled();
});

test("no code that handles money mints tokens", () => {
  const src = path.join(__dirname, "..");
  const files = ["app/api/stripe", "app/[locale]/projects/[slug]/(workspace)/funding"].flatMap((dir) =>
    readdirSync(path.join(src, dir), { recursive: true, encoding: "utf8" })
      .filter((f) => /\.tsx?$/.test(f))
      .map((f) => path.join(src, dir, f)),
  );
  expect(files.length).toBeGreaterThan(4);
  for (const f of files) expect(readFileSync(f, "utf8")).not.toMatch(/awardTokens|tokenLedger|lib\/tokens/);
});
