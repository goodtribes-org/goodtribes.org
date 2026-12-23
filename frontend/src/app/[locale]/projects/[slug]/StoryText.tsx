import ReactMarkdown from "react-markdown";
import { newHomeDisplayFont } from "@/components/ny-startsida/fonts";
import { sanitizeHtml } from "@/lib/sanitizeHtml";

const TEXT = "prose story max-w-none";

// A part of the project's story as it was written: HTML from the editor or
// markdown. Large headings, easy to read (#962); the look is .story in globals.css.
export default function StoryText({ text, lang }: { text: string; lang: string | undefined }) {
  const style = { "--display": newHomeDisplayFont.style.fontFamily } as React.CSSProperties;
  if (text.trimStart().startsWith("<")) return <div lang={lang} className={TEXT} style={style} dangerouslySetInnerHTML={{ __html: sanitizeHtml(text) }} />;
  return <div lang={lang} className={TEXT} style={style}><ReactMarkdown>{text}</ReactMarkdown></div>;
}
