import { useLocale } from "next-intl";
import { sdgIconPath, sdgIconPathDark, sdgLabelsFor } from "@/lib/sdg";

export function SdgIcon({ n, size = 28, dark = false }: { n: number; size?: number; dark?: boolean }) {
  // The goal's name in the page's language (it was English on /sv too).
  const label = sdgLabelsFor(useLocale())[n] ?? `SDG ${n}`;
  return (
    <img
      src={dark ? sdgIconPathDark(n) : sdgIconPath(n)}
      alt={`SDG ${n}: ${label}`}
      width={size}
      height={size}
      className="flex-shrink-0"
    />
  );
}
