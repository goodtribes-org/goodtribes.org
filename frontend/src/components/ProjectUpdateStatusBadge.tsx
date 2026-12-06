import type { ProjectUpdateStatus } from "@prisma/client";

// How a project update's status looks everywhere (#469). Calm colours on
// purpose: "Står still" is grey, never red — it's information, not a ranking.
export const UPDATE_STATUS_STYLE: Record<ProjectUpdateStatus, { fg: string; bg: string }> = {
  ON_TRACK: { fg: "#2F6B35", bg: "#E6F2E7" },
  NEEDS_HELP: { fg: "#92400E", bg: "#FFF3DF" },
  STILL: { fg: "#5B625E", bg: "#EEEDE8" },
};

export default function ProjectUpdateStatusBadge({ status, label }: { status: ProjectUpdateStatus; label: string }) {
  const s = UPDATE_STATUS_STYLE[status];
  return (
    <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold" style={{ background: s.bg, color: s.fg }}>
      {label}
    </span>
  );
}
