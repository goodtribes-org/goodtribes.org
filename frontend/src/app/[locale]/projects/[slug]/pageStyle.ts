import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";

// The project's page (#962): white boxes on the sky. --c is the project's own
// colour and --t a light tone of it, both set by the (public) layout.
export const DISPLAY = newHomeDisplayFont.className;
export const BOX = "rounded-[24px] bg-white shadow-[0_14px_40px_-22px_rgba(18,72,108,.45)]";

// The one public page (#1064).
export const PAGE = "mx-auto w-full max-w-[1100px] px-4 sm:px-8";
export const CARD = `${BOX} scroll-mt-24 px-5 py-8 sm:px-9`;
export const H2 = `${DISPLAY} m-0 text-[26px] font-bold leading-tight text-dark-slate sm:text-[30px]`;
export const H3 = `${DISPLAY} m-0 text-[20px] font-bold leading-tight text-dark-slate`;
export const TEXT = "m-0 text-[17px] leading-relaxed text-dark-slate";
export const ORANGE = "inline-flex min-h-12 items-center justify-center rounded-xl bg-[#FF6200] px-6 text-center text-[17px] font-bold text-white hover:bg-[#E85900] disabled:opacity-60";
export const QUIET = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#C9D2CE] bg-white px-4 text-center text-[15px] font-semibold text-dark-slate hover:bg-[#F3F6F4] disabled:opacity-60";
export const LINK = "inline-flex min-h-11 items-center gap-1.5 text-[16px] font-semibold text-dark-slate underline underline-offset-4";
export const BAR_BUTTON = `${ORANGE} !min-h-11 shrink-0 !px-5 !text-[16px]`;
