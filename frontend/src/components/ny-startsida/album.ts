// The hikers' photos from the journey (#1020, Niklas 2026-12-27). The tape has
// the colour of the one who took it. "real" is a photo from the founding
// project, the only one here that isn't drawn. The words are in
// NewHomePage.album, by id.
const [ORANGE, BLUE, GREEN, RED] = ["#FF6500", "#12486C", "#0A7A0A", "#D30505"];

export const DRAWN = [
  { id: "together", image: "/img/home/resa-alla.webp", tape: ORANGE, href: "#home-dream" },
  { id: "spark", image: "/img/home/resa-gnista.webp", tape: GREEN, href: "/projects?behov=open" },
  { id: "view", image: "/img/home/resa-utsikt.webp", tape: BLUE, href: "/projects?behov=open" },
  { id: "sprout", image: "/img/home/resa-skott.webp", tape: GREEN, href: "/forverkliga" },
  { id: "coffee", image: "/img/home/resa-fika.webp", tape: RED, href: "/projects" },
  { id: "boots", image: "/img/home/resa-kangor.webp", tape: BLUE, href: "/forverkliga" },
] as const;

export type Snap = { id: (typeof DRAWN)[number]["id"] | "real"; image: string; tape: string; href: string };

/** The whole album, with the real photo fourth when there is one. */
export function albumWith(real: { image: string; href: string } | null): Snap[] {
  return [...DRAWN.slice(0, 3), ...(real ? [{ id: "real" as const, tape: "#5B6460", ...real }] : []), ...DRAWN.slice(3)];
}
