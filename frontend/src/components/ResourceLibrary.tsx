"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { formatDate } from "@/lib/formatDate";

export type ResourceFile = {
  id: string;
  key: string;
  name: string;
  size: number;
  mimeType: string;
  createdAt: string;
};

type Props = {
  organisationId?: string;
  projectId?: string;
  files: ResourceFile[];
  canUpload: boolean;
};

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Uploads a chosen file to the project or organisation, and shows it. */
export function useUpload({ organisationId, projectId }: { organisationId?: string; projectId?: string }) {
  const t = useTranslations("ResourceLibrary");
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("visibility", "private");
      if (organisationId) formData.append("organisationId", organisationId);
      if (projectId) formData.append("projectId", projectId);

      const res = await fetch("/api/upload", { method: "POST", body: formData });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error((data as { error?: string }).error ?? t("uploadFailed"));
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("uploadFailed"));
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return { inputRef, uploading, error, handleChange };
}

export default function ResourceLibrary({ organisationId, projectId, files, canUpload }: Props) {
  const t = useTranslations("ResourceLibrary");
  const { inputRef, uploading, error, handleChange } = useUpload({ organisationId, projectId });

  return (
    <div className="flex flex-col gap-4">
      {canUpload && (
        <div>
          <input ref={inputRef} type="file" className="hidden" onChange={handleChange} />
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="bg-coral text-white rounded-md px-4 py-2 text-sm font-medium hover:bg-watermelon transition-colors disabled:opacity-50"
          >
            {uploading ? t("uploading") : t("uploadFile")}
          </button>
          {error && <p className="text-xs text-watermelon mt-1">{error}</p>}
        </div>
      )}

      {files.length === 0 ? (
        <p className="text-dark-slate/40 italic text-sm">{t("noResourcesYet")}</p>
      ) : (
        <div className="flex flex-col divide-y divide-muted-teal/20 border border-muted-teal/30 rounded-lg overflow-hidden">
          {files.map((f) => (
            <a
              key={f.id}
              href={`/api/files/${f.key}`}
              className="flex items-center justify-between gap-4 px-4 py-3 bg-white hover:bg-dry-sage/10 transition-colors"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-dark-slate truncate">{f.name}</p>
                <p className="text-xs text-dark-slate/40">
                  {formatSize(f.size)} · {formatDate(f.createdAt, "sv-SE")}
                </p>
              </div>
              <span className="text-xs text-coral flex-shrink-0">{t("download")}</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
