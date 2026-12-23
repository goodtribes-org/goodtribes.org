// The project list's address for a set of choices (/projects?phase=…). A new
// choice always starts over from the first page.
export type ProjectListParams = {
  sort?: string;
  q?: string;
  phase?: string;
  category?: string;
  sdg?: string;
  behov?: string;
  page?: string;
};

export const PROJECTS_PER_PAGE = 16;

export function projectListUrl(params: ProjectListParams, change: ProjectListParams = {}): string {
  const all = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...params, page: undefined, ...change })) if (v) all.set(k, v);
  const s = all.toString();
  return `/projects${s ? `?${s}` : ""}`;
}
