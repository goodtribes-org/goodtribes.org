import { useTranslations } from "next-intl";
import { ChevronDown } from "lucide-react";
import { htmlToPreviewText } from "@/lib/renderBody";
import { sanitizeHtml } from "@/lib/sanitizeHtml";

/** An emptied editor leaves "<p></p>", which is nothing to show. */
export const hasTaskText = (html: string | null | undefined): html is string => !!html && !!htmlToPreviewText(html).trim();

// What is to be done, in the words on the task (#1121): the same text on the
// card, before one takes it, when one hands it in and for whoever reads that.
export default function TaskText({ html, lang, className = "" }: { html: string; lang?: string; className?: string }) {
  const plain = !html.trimStart().startsWith("<");
  return <div lang={lang} className={`prose max-w-none leading-relaxed text-[#1D2B26] [overflow-wrap:anywhere] ${plain ? "whitespace-pre-line" : ""} ${className}`} dangerouslySetInnerHTML={{ __html: sanitizeHtml(html) }} />;
}

/** To read again beside the question or the answer. A long one starts folded, so it never pushes them away. */
export function TaskReminder({ html, className = "" }: { html: string | null | undefined; className?: string }) {
  const t = useTranslations("TaskCard");
  if (!hasTaskText(html)) return null;
  return (
    <details open={htmlToPreviewText(html).length <= 450} className={`group rounded-2xl border border-[#D5DDD8] bg-white px-4 ${className}`}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 text-[16px] font-bold text-[#1D2B26] [&::-webkit-details-marker]:hidden">
        <span className="flex-1">{t("what")}</span>
        <ChevronDown aria-hidden className="h-5 w-5 shrink-0 group-open:rotate-180" />
      </summary>
      <TaskText html={html} className="pb-4 text-[16px]" />
    </details>
  );
}
