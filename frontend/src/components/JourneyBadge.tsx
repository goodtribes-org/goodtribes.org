import { VALUES, type ValueKey } from "@/components/ny-startsida/values";

// A value's own icon and colour, beside something that happened (Min resa).
export default function JourneyBadge({ v, size = 40 }: { v: ValueKey; size?: number }) {
  const { icon: Icon, bg, ink } = VALUES[v];
  return <span aria-hidden style={{ width: size, height: size }} className={`grid shrink-0 place-items-center rounded-full ${bg} ${ink}`}><Icon size={size * 0.5} /></span>;
}
