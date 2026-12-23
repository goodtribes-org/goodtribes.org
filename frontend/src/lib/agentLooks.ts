import type { AiAgentRole } from "@/lib/aiTasks";

// What the agents look like (#942, Niklas 2026-12-23): the hikers are the
// people, the leaf figures are the help. A leaf figure is only shown where an
// agent did something or offers to help, never as decoration,
// except in the footer (components/FooterScene.tsx). The strategist
// and the communicator keep their drawn pictures until they get a figure.
//
// Kept apart from aiAgents.ts so client components can use it (that one opens
// the database). The .svg files of the four with a figure stay in
// public/agents/: accounts still point at them until refreshAgentPictures.
export type AgentLook = {
  /** Round profile picture. */
  face: string;
  /** The whole figure on a transparent background, with its real size. */
  figure?: { src: string; width: number; height: number };
  /** The role's colour, behind the figure. */
  tint: string;
};

export const AGENT_LOOKS: Record<AiAgentRole, AgentLook> = {
  coach: { face: "/agents/coachen.webp", figure: { src: "/agents/coachen-figur.webp", width: 699, height: 468 }, tint: "#D3E6F5" },
  strategist: { face: "/agents/strategen.svg", tint: "#E9ECE7" },
  "project-lead": { face: "/agents/projektledaren.webp", figure: { src: "/agents/projektledaren-figur.webp", width: 610, height: 610 }, tint: "#FFDFD8" },
  "idea-developer": { face: "/agents/ideutvecklaren.webp", figure: { src: "/agents/ideutvecklaren-figur.webp", width: 682, height: 777 }, tint: "#FFE5CC" },
  analyst: { face: "/agents/analytikern.webp", figure: { src: "/agents/analytikern-figur.webp", width: 580, height: 817 }, tint: "#DDF0CF" },
  communications: { face: "/agents/kommunikatoren.svg", tint: "#E9ECE7" },
};
