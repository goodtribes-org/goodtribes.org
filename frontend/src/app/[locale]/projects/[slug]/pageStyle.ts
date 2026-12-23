import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";

// The project's page (#962): white boxes on the sky. --c is the project's own
// colour and --t a light tone of it, both set by the (public) layout.
export const DISPLAY = newHomeDisplayFont.className;
export const BOX = "rounded-[24px] bg-white shadow-[0_14px_40px_-22px_rgba(18,72,108,.45)]";
export const ASIDE_HEADING = `${DISPLAY} text-lg font-bold leading-tight text-dark-slate`;
