"use client";

import { useState, useRef, useEffect } from "react";
import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { Search } from "lucide-react";
import { searchRoomMessages } from "./actions";

type Hit = { id: string; roomId: string; body: string; authorName: string; createdAt: number };

type Props = {
  // Scopes to "search within this room" when set; omitted, searches every
  // room the current user belongs to (see searchRoomMessages/
  // getSearchableRoomIds).
  roomId?: string;
  placeholder?: string;
};

function snippet(body: string) {
  const plain = body.replace(/<[^>]*>/g, "").trim();
  return plain.length > 140 ? `${plain.slice(0, 140)}…` : plain;
}

export function MessageSearchBox({ roomId, placeholder }: Props) {
  const t = useTranslations("MessageSearchBox");
  const effectivePlaceholder = placeholder ?? t("searchPlaceholderDefault");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Hit[]>([]);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const timeout = setTimeout(() => {
      searchRoomMessages(query, roomId)
        .then((hits) => {
          if (!cancelled) setResults(hits);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [query, roomId]);

  useEffect(() => {
    if (!open) return;
    function onClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [open]);

  return (
    <div ref={containerRef} className="relative shrink-0" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={t("searchAriaLabel")}
        title={t("searchAriaLabel")}
        aria-expanded={open}
        className="flex h-11 w-11 items-center justify-center rounded-full text-dark-slate hover:bg-[#EEF4F0]"
      >
        <Search className="h-5 w-5" aria-hidden />
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-1 w-[min(20rem,calc(100vw-56px))] rounded-[20px] border border-[#D5DDD8] bg-white p-3 shadow-xl">
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={effectivePlaceholder}
            aria-label={effectivePlaceholder}
            className="w-full rounded-2xl border border-[#8FA399] px-3.5 py-2 text-base placeholder:text-dark-slate/70 focus:border-seagrass focus:outline-none focus:ring-2 focus:ring-seagrass/30"
          />
          <div className="mt-2 max-h-72 overflow-y-auto">
            {loading && <p className="px-1 py-2 text-[15px] text-dark-slate/80">{t("searching")}</p>}
            {!loading && query.trim().length >= 2 && results.length === 0 && (
              <p className="px-1 py-2 text-[15px] text-dark-slate/80">{t("noResults")}</p>
            )}
            {results.map((hit) => (
              <Link
                key={hit.id}
                href={`/messages/${hit.roomId}?m=${hit.id}`}
                onClick={() => setOpen(false)}
                className="block rounded-xl px-2 py-2 text-[15px] hover:bg-[#EEF4F0]"
              >
                <span className="font-semibold text-dark-slate">{hit.authorName}</span>{" "}
                <span className="text-dark-slate/80">{snippet(hit.body)}</span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
