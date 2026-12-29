import { splitLinks } from "@/lib/textLinks";

/** Plain text with its web addresses clickable. */
export default function LinkedText({ text }: { text: string }) {
  return splitLinks(text).map((p, i) =>
    p.href ? (
      <a key={i} href={p.href} rel="nofollow ugc noopener" className="font-medium text-seagrass underline underline-offset-2 [overflow-wrap:anywhere] hover:no-underline">{p.text}</a>
    ) : (
      p.text
    ),
  );
}
