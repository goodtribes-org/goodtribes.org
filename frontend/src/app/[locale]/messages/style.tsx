import { toProxyUrl } from "@/lib/storageUrl";
import { DISPLAY } from "../projects/[slug]/pageStyle";

// What the forum and the private conversations share (#970): the same white
// boxes on the sky as a project's own page.
export const primary = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-seagrass px-5 text-base font-semibold text-white hover:bg-seagrass/90 disabled:opacity-40";
export const quiet = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#C9D3CD] bg-white px-4 text-base font-semibold text-dark-slate hover:border-seagrass";
export const act = "inline-flex min-h-10 items-center gap-1.5 rounded-full px-2.5 text-[15px] font-medium text-dark-slate/80 hover:bg-[#EEF4F0] hover:text-dark-slate";
export const field = "w-full rounded-2xl border border-[#8FA399] bg-white px-4 py-2.5 text-[17px] text-dark-slate outline-none placeholder:text-dark-slate/70 focus:border-seagrass focus:ring-2 focus:ring-seagrass/30";
export const headRow = "flex shrink-0 items-center gap-3 border-b border-[#E6ECE8] px-4 py-3 sm:px-6";
export const backButton = "-ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-dark-slate hover:bg-[#EEF4F0]";
export const muted = "text-dark-slate/80";
/** A written text (renderBody) in reading size. */
export const BODY = "break-words text-[17px] leading-relaxed text-dark-slate [&_.prose]:!text-[17px] [&_.prose]:!leading-relaxed [&_.prose]:!text-dark-slate [&_.prose_p]:my-0 [&_.prose_p+p]:mt-3 [&>p]:!text-[17px] [&>p]:!text-dark-slate";

const TINTS = ["#D3E6F5", "#DDF0CF", "#FFDFD8", "#FFE5CC"];
const tint = (name: string | null) => TINTS[[...(name ?? "?")].reduce((n, c) => n + c.charCodeAt(0), 0) % TINTS.length];

export function Face({ name, image, size = 40 }: { name: string | null; image?: string | null; size?: number }) {
  if (image) return <img src={toProxyUrl(image)} alt="" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />;
  return (
    <span aria-hidden className="inline-flex shrink-0 items-center justify-center rounded-full font-bold text-dark-slate" style={{ width: size, height: size, background: tint(name), fontSize: size * 0.4 }}>
      {(name?.trim()[0] ?? "?").toUpperCase()}
    </span>
  );
}

export function Faces({ people, size = 34 }: { people: { id: string; name: string | null; image: string | null }[]; size?: number }) {
  return <span className="flex shrink-0 -space-x-2">{people.map((p) => <span key={p.id} className="flex rounded-full bg-white ring-2 ring-white"><Face name={p.name} image={p.image} size={size} /></span>)}</span>;
}

export function Mark({ name, image, color, size = 44 }: { name: string; image: string | null; color: string; size?: number }) {
  if (image) return <img src={image} alt="" className="shrink-0 rounded-2xl bg-white object-cover" style={{ width: size, height: size }} />;
  return <span aria-hidden className={`${DISPLAY} flex shrink-0 items-center justify-center rounded-2xl text-xl font-bold text-white`} style={{ background: color, width: size, height: size }}>{(name.trim()[0] ?? "?").toUpperCase()}</span>;
}

export function Unread({ n, label }: { n: number; label: string }) {
  if (n <= 0) return null;
  return <span className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-seagrass px-1.5 text-sm font-bold text-white">{n > 99 ? "99+" : n}<span className="sr-only"> {label}</span></span>;
}
