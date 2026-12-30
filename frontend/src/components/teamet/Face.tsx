import Image from "next/image";

export default function Face({ name, image, size = 56 }: { name: string; image: string | null; size?: number }) {
  return (
    <span aria-hidden className="relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-[var(--t)] ring-2 ring-white font-bold text-[var(--c)]" style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {image ? <Image src={image} alt="" fill className="object-cover" unoptimized /> : name.charAt(0).toUpperCase()}
    </span>
  );
}
