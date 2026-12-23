import { Heart, Leaf, Lightbulb, ThumbsUp } from "lucide-react";

// The four values in GoodTribes' four colours, the same as on /about
// (components/Pillars.tsx). `light` is the same colour on a dark ground. Each has its own hiker, always in the same colour.
export const VALUES = {
  live: { id: "leva-gott", icon: Leaf, bg: "bg-seagrass", tint: "#DDF0CF", light: "#86D67F", ink: "text-white", person: "/img/home/vandrare-gron.webp" },
  feel: { id: "ma-gott", icon: ThumbsUp, bg: "bg-navy", tint: "#D3E6F5", light: "#8CC4F0", ink: "text-white", person: "/img/home/vandrare-bla.webp" },
  do: { id: "gora-gott", icon: Heart, bg: "bg-watermelon", tint: "#FFDFD8", light: "#FF9A8F", ink: "text-white", person: "/img/home/vandrare-rod.webp" },
  dream: { id: "drom-gott", icon: Lightbulb, bg: "bg-coral", tint: "#FFE5CC", light: "#FFB066", ink: "text-[#1B1F1D]", person: "/img/home/vandrare-orange.webp" },
} as const;

export type ValueKey = keyof typeof VALUES;
export const VALUE_KEYS = Object.keys(VALUES) as ValueKey[];
