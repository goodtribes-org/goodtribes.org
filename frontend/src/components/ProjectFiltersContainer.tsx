"use client";

import { useRouter } from "@/i18n/navigation";
import ProjectFilters from "./ProjectFilters";

interface Props {
  sort: string;
  q?: string;
  phase?: string;
  category?: string;
  sdg?: string;
  behov?: string;
  basePath?: string;
}

export default function ProjectFiltersContainer(props: Props) {
  const router = useRouter();
  return <ProjectFilters {...props} onNavigate={(url) => router.push(url)} />;
}
