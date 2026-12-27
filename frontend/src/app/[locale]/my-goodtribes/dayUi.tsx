import type { ReactNode } from "react";
import { CalendarDays, Clock, HandHelping, Zap, type LucideIcon } from "lucide-react";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import type { DayBox, Placed } from "@/lib/myDayRules";
import type { MyDayItem } from "@/lib/myDay";

// What the parts of Min dag (#1044) share: looks, and what a row is.
export const display = newHomeDisplayFont.className;
export const INK = "text-[#1D2B26]";
export const QUIET = "text-[#56605B]";
const PILL = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-[14px] font-bold disabled:opacity-50";
export const SOLID = `${PILL} bg-[#1D2B26] text-white hover:opacity-90`;
export const OUTLINE = `${PILL} border-2 border-[#1D2B26] bg-white text-[#1D2B26] hover:bg-[#F1F4F2]`;
export const SOFT = `${PILL} bg-[#E2E8E4] text-[#1D2B26] hover:bg-[#D3DCD6]`;
export const LINK = `inline-flex min-h-11 items-center gap-2 text-[15px] font-semibold underline underline-offset-4 ${INK}`;
export const H2 = `m-0 text-[16px] font-bold ${INK}`;
export const ICON: Record<DayBox, LucideIcon> = { now: Zap, plan: CalendarDays, help: HandHelping, later: Clock };
export const TINT: Record<DayBox, string> = { now: "#E2E8E4", plan: "#EEF2EF", help: "#EEF2EF", later: "#EEF2EF" };

/** One thing of mine, with its number and where it lies now. n is the same in
    the box, in the list and under "I dag". */
export type Mine = Omit<Placed<MyDayItem>, "chosen"> & { key: string; n: number; box: DayBox; name: string; done: boolean; review: boolean };

export function Face({ name, image, size = 28 }: { name: string | null; image: string | null; size?: number }) {
  const style = { width: size, height: size };
  if (image) return <img src={image} alt="" style={style} className="shrink-0 rounded-full object-cover" />;
  return <span aria-hidden style={style} className="grid shrink-0 place-items-center rounded-full bg-[#2F3E38] text-[12px] font-bold text-white">{(name?.trim()[0] ?? "?").toUpperCase()}</span>;
}
export const Square = ({ title, color }: { title: string; color: string }) => <span aria-hidden style={{ background: color }} className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[13px] font-bold text-white">{title.trim()[0]?.toUpperCase()}</span>;
export const Waits = ({ label }: { label: string }) => <span role="img" aria-label={label} title={label} className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#E2611C]" />;
export const Card = ({ children, className = "" }: { children: ReactNode; className?: string }) => <div className={`min-w-0 rounded-[24px] bg-white shadow-[0_1px_2px_rgba(18,72,108,.06),0_10px_30px_-14px_rgba(18,72,108,.28)] ${className}`}>{children}</div>;
