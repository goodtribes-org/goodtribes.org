import type { ReactNode } from "react";
import HelpButton from "./HelpButton";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";

// Shared header for every project workspace subpage (Kalender, Wiki,
// Omröstningar, ...) — see the "Undersidestandarden" design proposal.
// No back-to-project link here: the project name next to the logo in the
// site header (ProjectTopNav) already names and links to the project, so
// repeating it here would just be the same fact twice.
export default function WorkspacePageHeader({
  title,
  description,
  help,
  helpMoreHref,
  helpMoreLabel,
  action,
  lead,
}: {
  title: string;
  description?: string;
  help?: string;
  helpMoreHref?: string;
  helpMoreLabel?: string;
  action?: ReactNode;
  /** One sentence under the heading, only where the project is one place (#1073). */
  lead?: string;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <h1 data-room-title className="text-2xl font-bold text-dark-slate in-[[data-one]]:[font-family:var(--room-font)]" style={{ "--room-font": newHomeDisplayFont.style.fontFamily } as React.CSSProperties}>{title}</h1>
          {help && <HelpButton text={help} moreHref={helpMoreHref} moreLabel={helpMoreLabel} />}
        </div>
        {lead && <p className="m-0 mt-1.5 hidden max-w-[62ch] text-[17px] leading-relaxed text-dark-slate/85 in-[[data-one]]:block">{lead}</p>}
        {description && <p className="mt-1 max-w-prose text-sm text-dark-slate/60">{description}</p>}
      </div>
      {action && <div data-room-action className="shrink-0">{action}</div>}
    </div>
  );
}
