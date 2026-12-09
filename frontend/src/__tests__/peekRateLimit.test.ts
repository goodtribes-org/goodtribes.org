const get = jest.fn();
const incr = jest.fn();
jest.mock("../lib/redis", () => ({ redisPub: { get: (...a: unknown[]) => get(...a), incr: (...a: unknown[]) => incr(...a), expire: jest.fn() } }));

import { peekRateLimit } from "../lib/rateLimit";

// #571: a question before the real request reads the window without counting.
describe("peekRateLimit", () => {
  beforeEach(() => { get.mockReset(); incr.mockReset(); });

  it("lets one more through while the count is under the limit, and never counts", async () => {
    get.mockResolvedValue("9");
    await expect(peekRateLimit("rl:ai:u1", 10)).resolves.toBe(true);
    get.mockResolvedValue("10");
    await expect(peekRateLimit("rl:ai:u1", 10)).resolves.toBe(false);
    get.mockResolvedValue(null);
    await expect(peekRateLimit("rl:ai:u1", 10)).resolves.toBe(true);
    expect(incr).not.toHaveBeenCalled();
  });

  it("fails open when Redis is down", async () => {
    get.mockRejectedValue(new Error("down"));
    await expect(peekRateLimit("rl:ai:u1", 10)).resolves.toBe(true);
  });
});
