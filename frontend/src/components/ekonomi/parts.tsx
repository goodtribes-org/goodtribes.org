import type { ReactNode } from "react";
import { DISPLAY, LEAD, TITLE } from "@/components/resan/styles";

// The shared pieces of the Ekonomi room (#1073): one surface, thin lines, no boxes.
export const LABEL = "block text-[16px] font-semibold";
export const INPUT = "mt-1.5 block min-h-12 w-full rounded-xl border border-[#7F958B] bg-white px-3.5 py-2.5 text-[16px] font-normal";
export const HINT = "m-0 mt-1 text-[15px] font-normal text-dark-slate/85";
export const LINKED = "font-semibold text-[var(--c)] underline underline-offset-4";
export const SUMMARY = "min-h-11 cursor-pointer py-2 text-[17px] font-semibold text-[var(--c)]";

export function RoomTop({ title, lead, children }: { title: string; lead: string; children?: ReactNode }) {
  return <header><h1 className={`${TITLE} m-0`}>{title}</h1><p className={`${LEAD} m-0`}>{lead}</p>{children}</header>;
}
export function Part({ title, lead, children }: { title: string; lead?: string; children: ReactNode }) {
  return <section className="mt-9"><h2 className={`${DISPLAY} m-0 text-[24px]`}>{title}</h2>{lead && <p className="m-0 mt-1 max-w-[62ch] text-[16px] text-dark-slate/85">{lead}</p>}{children}</section>;
}
/** A WorkspaceAside with orInline has its heading in the column only: this is the one in the page. */
export function InlineTitle({ children }: { children: ReactNode }) {
  return <h2 className={`${DISPLAY} m-0 mt-9 text-[24px] [#workspace-aside_&]:hidden`}>{children}</h2>;
}
export const ROOM = "px-1 pt-3 sm:px-2 sm:pt-5";
