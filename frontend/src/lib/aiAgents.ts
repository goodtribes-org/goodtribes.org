import { prisma } from "@/lib/prisma";
import { AI_TASKS, type AiAgentRole, type AiTaskKey } from "@/lib/aiTasks";

// AI-motorns plan steg 14 (#526): the AI works in six roles, each with its own
// user, and the Tribe Tokens its work earns go to the stewardship account
// "Stiftelsen GoodTribes", which has no vote and no profit share (Niklas,
// 2026-12-06). None of these accounts is a person: none can sign in (their
// addresses end in .invalid), none votes, and none is counted when votes,
// objections, profit shares or fork credits are weighed (votingHolders).
//
// An agent only writes through the approval paths: drafts and suggestions a
// person confirms, cards in Review a lead approves, posts in a conversation.
// It never publishes, invites, moves tokens or money, or deletes.

export type AgentRole = AiAgentRole;

export type AgentDefinition = {
  email: string;
  name: { sv: string; en: string };
  // How the role sounds, one line, for prompts that speak as the role.
  tone: string;
  // What the role may write, in words (the approval paths above).
  writesThrough: string[];
  // Its profile picture, a static file under public/agents/ (#643).
  image: string;
};

export const AGENT_ROLES: Record<AgentRole, AgentDefinition> = {
  coach: {
    email: "coachen@agent.invalid",
    name: { sv: "Coachen", en: "The coach" },
    tone: "Varm och rak, ställer en fråga i taget och lämnar besluten till människorna.",
    writesThrough: ["svar i samtal", "utkast som en människa sparar"],
    image: "/agents/coachen.svg",
  },
  strategist: {
    email: "strategen@agent.invalid",
    name: { sv: "Strategen", en: "The strategist" },
    tone: "Saklig och framåtblickande, skiljer på det teamet vet och det som är antaganden.",
    writesThrough: ["fasernas utkast", "underlag inför grindarna", "kort i Review"],
    image: "/agents/strategen.svg",
  },
  "project-lead": {
    email: "projektledaren@agent.invalid",
    name: { sv: "Projektledaren", en: "The project lead" },
    tone: "Konkret och kortfattad, bryter ner arbetet i nästa steg.",
    writesThrough: ["förslag på uppgifter", "kort i Review"],
    image: "/agents/projektledaren.svg",
  },
  "idea-developer": {
    email: "ideutvecklaren@agent.invalid",
    name: { sv: "Idéutvecklaren", en: "The idea developer" },
    tone: "Nyfiken och öppen, bygger vidare på det människorna har sagt.",
    writesThrough: ["inlägg i Idéverkstaden", "utkast i drömfasen", "kort i Review"],
    image: "/agents/ideutvecklaren.svg",
  },
  analyst: {
    email: "analytikern@agent.invalid",
    name: { sv: "Analytikern", en: "The analyst" },
    tone: "Noggrann och ärlig, anger källor och säger när underlaget är tunt.",
    writesThrough: ["omvärldsbevakning", "granskningar och sammanställningar", "kostnadsvaktens larm till site-admins (#734, bara förslag, inga AI-anrop)"],
    image: "/agents/analytikern.svg",
  },
  communications: {
    email: "kommunikatoren@agent.invalid",
    name: { sv: "Kommunikatören", en: "The communicator" },
    tone: "Tydlig och mänsklig, skriver så att någon utanför projektet förstår.",
    writesThrough: ["utkast till uppdateringar, översättningar och ansökningar"],
    image: "/agents/kommunikatoren.svg",
  },
};

export const AGENT_ROLE_KEYS = Object.keys(AGENT_ROLES) as AgentRole[];

export const STEWARD = {
  email: "stiftelsen@agent.invalid",
  name: "Stiftelsen GoodTribes",
  image: "/agents/stiftelsen.svg",
} as const;

// The AI participant from before steg 14 (lib/aiParticipant.ts). It still
// answers @AI mentions; its tokens are counted like the others' (not at all).
export const LEGACY_AI_EMAIL = "ai@goodtribes.org";

const AGENT_EMAILS = [STEWARD.email, LEGACY_AI_EMAIL, ...AGENT_ROLE_KEYS.map((r) => AGENT_ROLES[r].email)];

/** Which tasks a role carries out: read from the registry (lib/aiTasks.ts). */
export function tasksForRole(role: AgentRole): AiTaskKey[] {
  return (Object.keys(AI_TASKS) as AiTaskKey[]).filter((k) => AI_TASKS[k].agentRole === role);
}

export function isAgentEmail(email: string | null | undefined): boolean {
  return !!email && AGENT_EMAILS.includes(email.toLowerCase());
}

type AgentUser = { id: string; name: string | null };
const cache = new Map<string, AgentUser>();

// Found or created lazily and cached in-process, like the AI participant.
// The picture is set on every first use in a process, so an account made
// before it had one (or with an older one) gets the current one.
async function ensureUser(email: string, name: string, image: string): Promise<AgentUser> {
  const hit = cache.get(email);
  if (hit) return hit;
  const user = await prisma.user.upsert({
    where: { email },
    create: { email, name, image, showProfile: false },
    update: { image },
    select: { id: true, name: true },
  });
  cache.set(email, user);
  agentIds?.ids.add(user.id);
  return user;
}

/** The user a role writes as. */
export function getAgentUser(role: AgentRole, lang: "sv" | "en" = "sv"): Promise<AgentUser> {
  const def = AGENT_ROLES[role];
  return ensureUser(def.email, def.name[lang], def.image);
}

/** The stewardship account that holds the Tribe Tokens AI work earns. */
export function getStewardUser(): Promise<AgentUser> {
  return ensureUser(STEWARD.email, STEWARD.name, STEWARD.image);
}

let agentIds: { ids: Set<string>; at: number } | null = null;
const AGENT_IDS_TTL_MS = 60_000;

/** Every agent account's id: the roles, the steward and the old AI participant. */
export async function agentUserIds(): Promise<Set<string>> {
  if (agentIds && Date.now() - agentIds.at < AGENT_IDS_TTL_MS) return agentIds.ids;
  const rows = await prisma.user.findMany({ where: { email: { in: AGENT_EMAILS } }, select: { id: true } });
  agentIds = { ids: new Set(rows.map((r) => r.id)), at: Date.now() };
  return agentIds.ids;
}

export async function isAgentUserId(userId: string | null | undefined): Promise<boolean> {
  return !!userId && (await agentUserIds()).has(userId);
}
