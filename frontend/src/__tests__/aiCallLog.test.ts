import { chargedToFor, usageColumns } from "@/lib/aiCallLog";

jest.mock("../lib/prisma", () => ({ prisma: {} }));
jest.mock("../lib/anthropic", () => ({ aiProvider: () => "anthropic" }));

describe("AiCall columns (#497)", () => {
  it("flattens a response's usage, cache and web searches included", () => {
    expect(
      usageColumns({ input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 3, cache_creation_input_tokens: 2, server_tool_use: { web_search_requests: 4 } } as never),
    ).toEqual({ inputTokens: 10, outputTokens: 5, cacheReadTokens: 3, cacheWriteTokens: 2, webSearches: 4 });
    expect(usageColumns(null)).toEqual({ inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, webSearches: 0 });
  });

  it("names the account a call is charged to today", () => {
    const project = { account: "PROJECT" as const, projectId: "p1" };
    expect(chargedToFor(project)).toBe("project");
    expect(chargedToFor(project, "u1")).toBe("project");
    expect(chargedToFor({ account: "INTRO_POOL" })).toBe("intro-pool");
    expect(chargedToFor({ account: "PLATFORM_POOL" })).toBe("platform-pool");
    expect(chargedToFor(null, "u1")).toBe("coach");
    expect(chargedToFor(null)).toBe("site");
  });
});
