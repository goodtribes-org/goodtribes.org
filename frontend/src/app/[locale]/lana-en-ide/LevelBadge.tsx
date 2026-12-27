import { Check, FlaskConical, Lightbulb } from "lucide-react";
import type { Level } from "@/lib/borrowIdeas";

const ICONS: Record<Level, typeof Check> = { idea: Lightbulb, tried: FlaskConical, proven: Check };

// How far an idea has come: a new thought must never look as sure as a proven one.
export default function LevelBadge({ level, label }: { level: Level; label: string }) {
  const Icon = ICONS[level];
  return <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-base font-bold text-[#1B1F1D] shadow-sm"><Icon className="h-[18px] w-[18px]" aria-hidden />{label}</span>;
}
