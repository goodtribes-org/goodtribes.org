import type { AiCreditTarget } from "@/lib/aiCredits";
import { getAiTask, type AiTaskKey } from "@/lib/aiTasks";

// Which account pays for an AI call (AI-motorns plan steg 5, #511), from the
// task's `payer` in the registry (lib/aiTasks.ts):
//   project        the project, or the introduction pool when there is none yet
//   intro-pool     always the introduction pool
//   platform-pool  always GoodTribes' own pool
// Pure: the gate (getAiClientFor) checks this account's balance and
// withSpendMetering charges it. The coach keeps its own budget until steg 6,
// so the gate doesn't ask this for a coach call.
export function chargeTarget(task: AiTaskKey, projectId: string | null): AiCreditTarget {
  switch (getAiTask(task).payer) {
    case "project":
      return projectId ? { account: "PROJECT", projectId } : { account: "INTRO_POOL" };
    case "intro-pool":
      return { account: "INTRO_POOL" };
    case "platform-pool":
      return { account: "PLATFORM_POOL" };
  }
}
