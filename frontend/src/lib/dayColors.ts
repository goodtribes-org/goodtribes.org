// The numbers on Min dag (#1044) say by colour which project they belong to,
// so two projects must never look alike there, even when both have a red first
// goal. A project keeps its own colour unless an earlier one is too close.
// Pure, tested in myDayRules.test.ts. All carry white text.
export const SPARE = ["#14603F", "#1F5F9E", "#A84B05", "#6B3FA0", "#0B6E78", "#A21942", "#5E6412", "#5B4636", "#8A2E8F", "#12486C"];
const TOO_CLOSE = 0.12;

function lab(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
/** How different two colours look (OKLab). */
export const apart = (a: string, b: string) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]));

/** One colour per project, in the order given. */
export function dayColors(projects: { slug: string; color: string }[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const p of projects) {
    const used = [...out.values()];
    const nearest = (c: string) => Math.min(Infinity, ...used.map((u) => apart(c, u)));
    const spare = [...SPARE].sort((a, b) => nearest(b) - nearest(a))[0];
    out.set(p.slug, nearest(p.color) >= TOO_CLOSE || nearest(spare) <= nearest(p.color) ? p.color : spare);
  }
  return out;
}
