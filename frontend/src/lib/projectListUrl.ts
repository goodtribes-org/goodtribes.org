import { listUrl } from "@/lib/listUrl";

// The project list's address for a set of choices (/projects?phase=…).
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
  return listUrl("/projects", params, change);
}
