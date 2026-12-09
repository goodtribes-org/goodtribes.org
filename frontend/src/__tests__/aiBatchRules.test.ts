import { AI_BATCH_MAX_ATTEMPTS, nextStatusAfterResult } from "../lib/aiBatchRules";
import { costMicroUsd } from "../lib/aiCost";

// Batch-kön (#585).
describe("the batch queue's rules", () => {
  it("a request that got no answer is sent again until its last send, then fails", () => {
    for (const type of ["errored", "expired", "canceled"] as const) {
      expect(nextStatusAfterResult(type, 1)).toBe("QUEUED");
      expect(nextStatusAfterResult(type, AI_BATCH_MAX_ATTEMPTS - 1)).toBe("QUEUED");
      expect(nextStatusAfterResult(type, AI_BATCH_MAX_ATTEMPTS)).toBe("FAILED");
    }
  });

  it("a batch costs half for tokens and cache, the same for web searches", () => {
    const usage = { input_tokens: 1_000_000, output_tokens: 100_000, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, server_tool_use: { web_search_requests: 2 } } as never;
    const full = costMicroUsd("claude-sonnet-5-5", usage);
    const batch = costMicroUsd("claude-sonnet-5-5", usage, { batch: true });
    const searches = 2 * 10_000;
    expect(batch - searches).toBe(Math.ceil((full - searches) / 2));
  });
});
