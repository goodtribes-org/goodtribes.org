import type { AiAgentRole } from "@/lib/aiTasks";
import { AGENT_LOOKS } from "@/lib/agentLooks";

/** An agent's round picture. The name always stands beside it, so it's silent. */
export default function AgentFace({ role, size = 40 }: { role: AiAgentRole; size?: number }) {
  const look = AGENT_LOOKS[role];
  return <img src={look.face} alt="" width={size} height={size} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size, background: look.tint }} />;
}
