import { MAX_VISION } from "@/lib/storyRules";

// What each part of the settings (#1073) may change, and nothing else: a part
// never empties a field that belongs to another one. Pure, so it can be tested.
export type SettingsPart = "text" | "pictures" | "about" | "skills" | "github";

type Fields = {
  title?: string; slogan?: string | null; summary?: string | null; description?: string | null; vision?: string | null;
  imageUrl?: string; coverImageUrl?: string | null; logoUrl?: string | null;
  orgId?: string | null; category?: string | null; tags?: string[]; sdgGoals?: number[];
};

/** null = the name is missing. A field the form didn't send stays as it was. */
export function readPart(part: "text" | "pictures" | "about", form: FormData, clean: (html: string) => string): Fields | null {
  const has = (key: string) => form.has(key);
  const text = (key: string) => ((form.get(key) as string | null) ?? "").trim() || null;
  if (part === "text") {
    const title = text("title");
    if (!title) return null;
    const description = text("description");
    return {
      title,
      ...(has("slogan") && { slogan: text("slogan") }),
      ...(has("summary") && { summary: text("summary") }),
      ...(has("description") && { description: description && clean(description) }),
      ...(has("vision") && { vision: text("vision")?.slice(0, MAX_VISION) ?? null }),
    };
  }
  if (part === "pictures") {
    // Only our own uploads (a path) or an http(s) address. The project's own picture can be changed, never emptied.
    const picture = (key: string) => { const raw = text(key); return raw && /^(\/(?!\/)|https?:\/\/)/.test(raw) ? raw : null; };
    const main = picture("imageUrl");
    return { ...(main && { imageUrl: main }), ...(has("coverImageUrl") && { coverImageUrl: picture("coverImageUrl") }), ...(has("logoUrl") && { logoUrl: picture("logoUrl") }) };
  }
  return {
    ...(has("orgId") && { orgId: text("orgId") }),
    ...(has("category") && { category: text("category") }),
    ...(has("tags") && { tags: (text("tags") ?? "").split(",").map((x) => x.trim()).filter(Boolean) }),
    // Unticked boxes send nothing, so the group says itself that it is there.
    ...(has("hasGoals") && { sdgGoals: form.getAll("sdgGoals").map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 17) }),
  };
}
