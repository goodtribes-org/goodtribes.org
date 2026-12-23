import type { ValueKey } from "@/components/ny-startsida/values";

// The public lists (/projects, /micro-tasks, /ideas, /challenges, /utlysningar, /org, /hall-of-impact) look the same, each in
// its value's colour on the start page. Whole class names, so Tailwind finds them.
type Tone = { on: string; hover: string; tint: string; link: string; ring: string };
const TONES: Record<ValueKey, Tone> = {
  live: { on: "bg-seagrass text-white", hover: "hover:bg-[#DDF0CF]", tint: "bg-[#DDF0CF]", link: "text-seagrass", ring: "focus-visible:outline-seagrass" },
  feel: { on: "bg-navy text-white", hover: "hover:bg-[#D3E6F5]", tint: "bg-[#D3E6F5]", link: "text-navy", ring: "focus-visible:outline-navy" },
  do: { on: "bg-watermelon text-white", hover: "hover:bg-[#FFDFD8]", tint: "bg-[#FFDFD8]", link: "text-watermelon", ring: "focus-visible:outline-watermelon" },
  dream: { on: "bg-coral text-[#1B1F1D]", hover: "hover:bg-[#FFE5CC]", tint: "bg-[#FFE5CC]", link: "text-[#B23C00]", ring: "focus-visible:outline-[#1B1F1D]" },
};
export const tone = (value: ValueKey) => TONES[value];

export const CHIP = "inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-5 text-base font-semibold transition-colors focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2";
export function chip(value: ValueKey, on: boolean): string {
  const t = TONES[value];
  return `${CHIP} ${t.ring} ${on ? t.on : `bg-[#EDF0EC] text-[#1B1F1D] ${t.hover}`}`;
}
export const CHIP_ROW = "-mx-5 mt-7 flex gap-2 overflow-x-auto px-5 py-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0";
export const CONTROL = "h-11 max-w-full rounded-full border border-[#C9CEC9] bg-white px-4 text-base text-[#1B1F1D] hover:border-[#1B1F1D] focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-navy";
export const GRID = "grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4";
export const CARD = "group flex h-full flex-col overflow-hidden rounded-[20px] border border-[#DEE1DD] bg-white transition-[border-color,box-shadow] hover:border-[#B9BFB9] hover:shadow-[0_14px_30px_-18px_rgba(27,31,29,.4)] focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4";
export const PILL = "inline-flex min-h-12 items-center rounded-full px-6 py-3 text-base font-bold transition-colors focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2";
export const PILL_DARK = "bg-[#1B1F1D] text-white hover:bg-[#3A413D] focus-visible:outline-[#1B1F1D]";
