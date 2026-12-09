import fs from "fs";
import path from "path";
import { AI_INITIATORS, AI_TASKS, isAiTaskKey, isInitiatorAllowed, type AiTask } from "@/lib/aiTasks";
import { AI_TOOL_KEYS } from "@/lib/aiToolKeys";

// Uppgiftsregistret (AI-motorns plan, steg 1, #495): every AI call names a
// registered task and who set it off, and the registry holds no dead tasks.
// TypeScript already rejects an unknown task; this also catches a task that is
// built at runtime or a registry entry nobody uses any more.

const SRC = path.join(__dirname, "..");

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === "__tests__" ? [] : sourceFiles(p);
    return /\.(ts|tsx)$/.test(e.name) ? [p] : [];
  });
}

// The argument object of every getAiClientFor({ … }) call outside the gate
// itself, and the gate request of every runOrQueue({ … }, …) (#585).
function gateCalls(): { file: string; arg: string; via: string }[] {
  const calls: { file: string; arg: string; via: string }[] = [];
  for (const file of sourceFiles(SRC)) {
    if (file.endsWith(path.join("lib", "aiMode.ts"))) continue;
    const s = fs.readFileSync(file, "utf8");
    if (file.endsWith(path.join("lib", "aiBatch.ts"))) continue;
    const re = /(getAiClientFor|runOrQueue)\(\s*\{/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(s))) {
      let depth = 1;
      let i = m.index + m[0].length;
      while (depth > 0 && i < s.length) {
        if (s[i] === "{") depth++;
        else if (s[i] === "}") depth--;
        i++;
      }
      calls.push({ file: path.relative(SRC, file), arg: s.slice(m.index + m[0].length, i - 1), via: m[1] });
    }
  }
  return calls;
}

describe("AI task registry", () => {
  const calls = gateCalls();

  it("finds the gate calls", () => {
    expect(calls.length).toBeGreaterThan(30);
  });

  it("every call names a registered task as a literal, and an initiator", () => {
    const bad = calls.filter(({ arg }) => {
      const task = arg.match(/\btask:\s*"([^"]+)"/)?.[1];
      return !task || !isAiTaskKey(task) || !/\binitiator:/.test(arg) || /\bfeature:/.test(arg);
    });
    expect(bad.map((c) => `${c.file}: ${c.arg.replace(/\s+/g, " ").slice(0, 100)}`)).toEqual([]);
  });

  it("every registered task is used somewhere", () => {
    const used = new Set(calls.map(({ arg }) => arg.match(/\btask:\s*"([^"]+)"/)?.[1]));
    expect(Object.keys(AI_TASKS).filter((k) => !used.has(k))).toEqual([]);
  });

  it("a literal initiator is one the task allows", () => {
    const bad = calls.filter(({ arg }) => {
      const task = arg.match(/\btask:\s*"([^"]+)"/)?.[1];
      const initiators = [...arg.matchAll(/"(USER|BACKGROUND|AGENT)"/g)].map((x) => x[1] as (typeof AI_INITIATORS)[number]);
      return !!task && isAiTaskKey(task) && initiators.some((i) => !isInitiatorAllowed(task, i));
    });
    expect(bad.map((c) => c.file)).toEqual([]);
  });

  // Steg 9 (#552): a background job or agent names itself, so its calls can
  // be summed and capped. TypeScript requires it too; this catches a call
  // site that builds the request some other way.
  it("a BACKGROUND or AGENT call names its job", () => {
    const bad = calls.filter(({ arg }) => /initiator:\s*"(BACKGROUND|AGENT)"/.test(arg) && !/\bjobId\b/.test(arg));
    expect(bad.map((c) => c.file)).toEqual([]);
  });

  it("every task has a valid shape", () => {
    const toolKeys = new Set<string>(AI_TOOL_KEYS.map((t) => t.key));
    for (const [key, t] of Object.entries(AI_TASKS)) {
      expect(key).toMatch(/^[a-z-]+\.[a-z-]+$/);
      expect(t.initiators.length).toBeGreaterThan(0);
      for (const i of t.initiators) expect(AI_INITIATORS).toContain(i);
      // Only the background agents (steg 14b) run on their own initiative,
      // and only they; tool-gated features are ones a person uses.
      if (key.startsWith("agent.")) expect(t.initiators).toEqual(["AGENT"]);
      else expect(t.initiators).not.toContain("AGENT");
      if (toolKeys.has(t.feature) && !key.startsWith("agent.")) expect(t.initiators).toContain("USER");
    }
  });

  it("only GoodTribes' own work is paid from the platform pot", () => {
    for (const t of Object.values(AI_TASKS)) {
      expect(t.payer === "platform-pool").toBe(t.category === "platform");
    }
  });

  // Batch-kön (#585): a batchable task is work nobody waits for, and its call
  // goes through runOrQueue so it can be queued.
  it("only background and agent tasks are batchable, and they go through runOrQueue", () => {
    for (const [key, task] of Object.entries(AI_TASKS) as [string, AiTask][]) {
      if (!task.batchable) continue;
      expect([key, (task.initiators as readonly string[]).includes("USER")]).toEqual([key, false]);
      const sites = calls.filter((c) => c.arg.match(/\btask:\s*"([^"]+)"/)?.[1] === key);
      expect([key, sites.length > 0 && sites.every((c) => c.via === "runOrQueue")]).toEqual([key, true]);
    }
  });
});
