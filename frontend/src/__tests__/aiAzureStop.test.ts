jest.mock("../lib/redis", () => ({ redisPub: { exists: jest.fn().mockResolvedValue(0), set: jest.fn().mockResolvedValue("OK"), get: jest.fn().mockResolvedValue(null) } }));
jest.mock("../lib/prisma", () => ({
  prisma: {
    aiCall: { aggregate: jest.fn().mockResolvedValue({ _sum: { costMicroUsd: 0 } }) },
    featureFlag: { findUnique: jest.fn() },
  },
}));

import { azureRouteFor, resetAzureStopCache } from "../lib/aiAzure";
import { prisma } from "../lib/prisma";

// The Azure stop (#736): flag ai-azure-stop on = nothing goes to Azure.

const ENV = {
  AZURE_AI_ENDPOINT: "https://x.openai.azure.com/openai/v1",
  AZURE_AI_API_KEY: "k",
  AZURE_AI_DEPLOYMENT: "small",
  AZURE_AI_PRICE_INPUT_USD: "0.4",
  AZURE_AI_PRICE_OUTPUT_USD: "1.6",
  AZURE_AI_TPM: "1000",
  AZURE_AI_TASKS: "idea.critique",
};
const now = new Date("2027-01-10T12:00:00Z");
const findUnique = prisma.featureFlag.findUnique as unknown as jest.Mock;

beforeAll(() => Object.assign(process.env, ENV));
afterAll(() => {
  for (const k of Object.keys(ENV)) delete process.env[k];
});
beforeEach(() => {
  resetAzureStopCache();
  findUnique.mockReset();
});

describe("the Azure stop (#736)", () => {
  it("routes to Azure when the stop has no row", async () => {
    findUnique.mockResolvedValue(null);
    expect(await azureRouteFor("idea.critique", now)).not.toBeNull();
  });

  it("routes to Azure when the stop is OFF", async () => {
    findUnique.mockResolvedValue({ state: "OFF" });
    expect(await azureRouteFor("idea.critique", now)).not.toBeNull();
  });

  it("sends everything to Claude when the stop is ON", async () => {
    findUnique.mockResolvedValue({ state: "ON" });
    expect(await azureRouteFor("idea.critique", now)).toBeNull();
  });

  it("fails closed: an unreadable flag means no Azure", async () => {
    findUnique.mockRejectedValue(new Error("db down"));
    expect(await azureRouteFor("idea.critique", now)).toBeNull();
  });
});
