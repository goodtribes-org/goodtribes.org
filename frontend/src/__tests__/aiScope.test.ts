import type AnthropicSdk from "@anthropic-ai/sdk";
import { AI_SCOPE_RULE, isScopedTask, withScopeClient, withScopeRule } from "@/lib/aiScope";
import { AI_TASKS, type AiTaskKey } from "@/lib/aiTasks";

// Ändamålsregeln (AI-motorns plan steg 7, #509).

function fakeClient() {
  const seen: AnthropicSdk.MessageCreateParams[] = [];
  const client = { messages: { create: async (p: AnthropicSdk.MessageCreateParams) => { seen.push(p); return { content: [] }; } } } as unknown as AnthropicSdk;
  return { client, seen };
}

const params = (system?: AnthropicSdk.MessageCreateParams["system"]) =>
  ({ model: "claude-sonnet-5-5", max_tokens: 10, messages: [{ role: "user", content: "hej" }], ...(system !== undefined ? { system } : {}) }) as AnthropicSdk.MessageCreateParams;

describe("the purpose rule (steg 7)", () => {
  it("covers exactly the open conversations: the coach, @AI and Drömsamtalet", () => {
    const scoped = (Object.keys(AI_TASKS) as AiTaskKey[]).filter(isScopedTask).sort();
    expect(scoped).toEqual(["coach.turn", "dream.reply", "dream.talk", "ideaverkstad.thread-reply"]);
  });

  it.each(["coach.turn", "ideaverkstad.thread-reply", "dream.reply", "dream.talk"] as AiTaskKey[])("is in the system prompt of %s", async (task) => {
    const { client, seen } = fakeClient();
    await withScopeClient(client, task).messages.create(params("Du är Coachen."));
    expect(seen[0].system).toBe(`Du är Coachen.\n\n${AI_SCOPE_RULE}`);
  });

  it.each(["idea.fill", "phase.fill", "dream.create-project"] as AiTaskKey[])("is not added to %s", async (task) => {
    const { client, seen } = fakeClient();
    expect(withScopeClient(client, task)).toBe(client);
    await withScopeClient(client, task).messages.create(params("Fyll canvasen."));
    expect(seen[0].system).toBe("Fyll canvasen.");
  });

  it("goes after cached system blocks and is never added twice", () => {
    const blocks = [{ type: "text" as const, text: "Fast del", cache_control: { type: "ephemeral" as const } }];
    const once = withScopeRule(blocks);
    expect(once).toEqual([...blocks, { type: "text", text: AI_SCOPE_RULE }]);
    expect(withScopeRule(once)).toEqual(once);
    expect(withScopeRule(undefined)).toBe(AI_SCOPE_RULE);
    expect(withScopeRule(`x\n\n${AI_SCOPE_RULE}`)).toBe(`x\n\n${AI_SCOPE_RULE}`);
  });
});
