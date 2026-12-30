import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";

// The rooms' own headings (#1073), for server and client components alike.
export const DISPLAY = `${newHomeDisplayFont.className} font-semibold tracking-[-.01em] text-dark-slate`;
export const TITLE = `${DISPLAY} text-[30px] leading-[1.08] sm:text-[34px]`;
export const LEAD = "mt-1.5 max-w-[62ch] text-[17px] leading-relaxed text-dark-slate/85";
// Here and not in a client component: a server page gets no string from one of those.
export const MAIN = "inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#D14F00] px-5 text-[16px] font-bold text-white hover:bg-[#B84500]";
export const LIGHT = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-white px-4 text-[15px] font-semibold text-dark-slate ring-1 ring-dark-slate/20 hover:bg-[var(--t)]";
