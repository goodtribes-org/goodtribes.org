import { BarChart3, Flag, Layers, Rocket, Sprout, Users, type LucideIcon } from "lucide-react";
import type { ProjectPhaseValue } from "@/lib/projectPhase";

/** The phases' symbols, the same wherever a phase is shown. */
export const PHASE_ICONS: Record<Exclude<ProjectPhaseValue, "SPRINT">, LucideIcon> = {
  IDEA: Sprout,
  PILOT: Users,
  PRODUCTION: Rocket,
  ESTABLISH: Layers,
  SCALE: BarChart3,
  IMPACT: Flag,
};
