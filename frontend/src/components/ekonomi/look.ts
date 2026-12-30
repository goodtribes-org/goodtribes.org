import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";

export const CARD = "rounded-[28px] bg-white p-6 shadow-[0_12px_40px_rgba(20,60,90,.12)] sm:p-8";
export const H2 = `${newHomeDisplayFont.className} m-0 text-[26px] font-bold`;
// Colours belong to the use, never the order.
export const COLOR: Record<string, string> = { PROJECTS: "#2A8F4B", RUNNING: "#1F5F9E", ACTIVITIES: "#2A8F4B", WORK: "#1F5F9E", left: "#A9B5AE" };
export const QUIET = "text-[#4B5F57]";
export const GREEN = "inline-flex min-h-12 items-center justify-center rounded-full bg-[#115C43] px-6 text-[16px] font-semibold text-white hover:bg-[#0c4733] disabled:opacity-50";
export const OUTLINE = "inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-[#115C43] px-5 text-[15px] font-semibold text-[#115C43] hover:bg-[#EAF5EF]";
export const LINK = "inline-flex min-h-11 items-center gap-2 text-left text-[15px] font-semibold text-[#115C43] underline underline-offset-4";
export const FIELD = "mt-1.5 block min-h-12 w-full rounded-2xl border border-[#7F958B] bg-white px-3.5 py-2.5 text-[16px] font-normal";
export const WRONG = "m-0 text-[15px] font-bold text-[#A33B00]";

export const kr = (n: number) => `${n < 0 ? "−" : ""}${Math.abs(n).toLocaleString("sv-SE").replace(/\s/g, "\u00a0")}\u00a0kr`;
export const signed = (n: number) => (n > 0 ? `+${kr(n)}` : kr(n));
