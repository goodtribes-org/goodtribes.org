"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { toProxyUrl } from "@/lib/storageUrl";

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const MAX_BYTES = 5 * 1024 * 1024;

// An optional picture on the edit page, saved with the rest of the form
// (hidden input, empty = removed):
// - "background" (#278): a second, wide picture — the place where it
//   happens — shown sharp in the band behind the project card.
// - "logo" (#420): the project's own logo, small in front of its name.
const KINDS = {
  background: { name: "coverImageUrl", box: "aspect-[4/1] w-full", fit: "object-cover", label: "backgroundLabel", add: "backgroundAdd" },
  logo: { name: "logoUrl", box: "h-24 w-24", fit: "object-contain bg-white p-1.5 border border-muted-teal/30", label: "logoLabel", add: "logoAdd" },
} as const;

export default function OptionalImageField({ kind, initialUrl, hint, onChange, onBusy }: { kind: keyof typeof KINDS; initialUrl: string | null; hint: string; onChange?: () => void; onBusy?: (busy: boolean) => void }) {
  const k = KINDS[kind];
  const t = useTranslations("EditProjectForm");
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(initialUrl ?? "");
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setError(null);
    if (!IMAGE_TYPES.has(file.type)) return setError(t("imageWrongType"));
    if (file.size > MAX_BYTES) return setError(t("imageTooLarge"));
    setPreview(URL.createObjectURL(file));
    setUploading(true);
    onBusy?.(true);
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("visibility", "public");
      const res = await fetch("/api/upload", { method: "POST", body });
      const data = (await res.json().catch(() => ({}))) as { url?: string; key?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? t("imageFailed"));
      setUrl(data.url ?? (data.key ? `/api/files/${data.key}` : ""));
      onChange?.();
    } catch (e) {
      setPreview(null);
      setError(e instanceof Error ? e.message : t("imageFailed"));
    } finally {
      setUploading(false);
      onBusy?.(false);
    }
  }

  const src = preview ?? (url ? toProxyUrl(url) : null);
  const button = "rounded-full border border-muted-teal/50 bg-white px-3 py-1.5 text-sm font-medium text-dark-slate hover:bg-dry-sage/20 disabled:opacity-50";

  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-dark-slate">
        {t(k.label)} <span className="font-normal text-dark-slate/50">{t("optionalSuffix")}</span>
      </label>
      <p className="mb-2 text-xs text-dark-slate/60">{hint}</p>
      {src ? (
        <img src={src} alt="" className={`${k.box} ${k.fit} rounded-xl ${uploading ? "opacity-60" : ""}`} />
      ) : (
        <button
          type="button"
          onClick={() => input.current?.click()}
          className={`${k.box} flex items-center justify-center rounded-xl border-2 border-dashed border-muted-teal/50 px-2 text-center text-sm font-medium text-dark-slate/60 hover:border-seagrass hover:text-seagrass`}
        >
          + {t(k.add)}
        </button>
      )}
      {src && (
        <div className="mt-2 flex gap-2">
          <button type="button" disabled={uploading} onClick={() => input.current?.click()} className={button}>
            {uploading ? t("imageUploading") : t("imageChange")}
          </button>
          <button
            type="button"
            disabled={uploading}
            onClick={() => {
              setUrl("");
              setPreview(null);
              onChange?.();
            }}
            className={button}
          >
            {t("imageRemove")}
          </button>
        </div>
      )}
      {error && <p className="mt-1 text-sm text-watermelon">{error}</p>}
      {url !== (initialUrl ?? "") && !uploading && <p className="mt-1 text-xs text-dark-slate/50">{t("imageSaveNote")}</p>}
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void upload(f);
          e.target.value = "";
        }}
      />
      <input type="hidden" name={k.name} value={url} />
    </div>
  );
}
