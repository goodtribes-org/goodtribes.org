import type { LucideIcon } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";

// The choices under the top of Upptäck and Förverkliga, as boxes (#1119).
// Four lie two and two on a phone, so all of them are seen.
const LOOK = {
  green: { on: "border-seagrass bg-[#EEF8E8]", off: "hover:border-seagrass", icon: "text-seagrass" },
  orange: { on: "border-[#B84300] bg-[#FFF1E5]", off: "hover:border-[#E25600]", icon: "text-[#B84300]" },
};
export type Way = { key: string; href: string; icon: LucideIcon; title: string; note: string };

export default function Ways({ label, color, ways, here, current }: { label: string; color: keyof typeof LOOK; ways: readonly Way[]; here: string; /** "page" when each is a page of its own. */ current: "page" | "true" }) {
  const look = LOOK[color];
  return (
    <nav aria-label={label} className={`mt-4 grid gap-2 sm:mt-5 sm:gap-3.5 ${ways.length === 4 ? "grid-cols-2 lg:grid-cols-4" : "grid-cols-3"}`}>
      {ways.map(({ key, href, icon: Icon, title, note }) => (
        <Link key={key} href={href} scroll={false} aria-current={key === here ? current : undefined} className={`flex min-w-0 flex-col gap-1.5 rounded-[18px] border-2 p-3 transition-colors focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-navy motion-reduce:transition-none sm:flex-row sm:items-center sm:gap-4 sm:px-5 sm:py-4 ${key === here ? look.on : `border-[#DEE1DD] bg-white ${look.off}`}`}>
          <Icon className={`h-6 w-6 shrink-0 sm:h-8 sm:w-8 ${look.icon}`} aria-hidden />
          <span className="min-w-0">
            <span className={`${newHomeDisplayFont.className} block hyphens-auto text-[17px] font-bold leading-tight max-[350px]:text-[14.5px] sm:text-[22px]`}>{title}</span>
            <span className="mt-0.5 block text-[13px] leading-snug text-[#4A514D] sm:text-base">{note}</span>
          </span>
        </Link>
      ))}
    </nav>
  );
}
