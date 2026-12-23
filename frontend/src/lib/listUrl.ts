// The address of a public list for a set of choices (/ideas?sdg=4). A new
// choice always starts over from the first page.
export type ListParams = Record<string, string | undefined>;

export function listUrl(base: string, params: ListParams, change: ListParams = {}): string {
  const all = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...params, page: undefined, ...change })) if (v) all.set(k, v);
  const s = all.toString();
  return `${base}${s ? `?${s}` : ""}`;
}
