import Link from "next/link";

// The project's menu row (#383): what you want to know on the left, the way
// into the work on the right, the chosen one with an orange line right under
// its label. Everyone sees every entry — it's all open to read.
export type ProjectMenuKey = "projektet" | "stod" | "teamet" | "uppdateringar" | "arbetsyta";

export default function ProjectMenuRow({
  slug,
  active,
  labels,
}: {
  slug: string;
  active: ProjectMenuKey;
  labels: { project: string; support: string; team: string; updates: string; workspace: string };
}) {
  const base = `/projects/${slug}`;
  const info: { key: ProjectMenuKey; label: string; href: string }[] = [
    { key: "projektet", label: labels.project, href: base },
    { key: "stod", label: labels.support, href: `${base}#stod` },
    { key: "teamet", label: labels.team, href: `${base}/members` },
    { key: "uppdateringar", label: labels.updates, href: `${base}/updates` },
  ];
  const item = (key: ProjectMenuKey, label: string, href: string) => {
    const on = key === active;
    return (
      <Link key={key} href={href} aria-current={on ? "page" : undefined} className={`shrink-0 px-3 pb-2 pt-4 text-[15px] font-semibold ${on ? "text-dark-slate" : "text-[#3E4541] hover:text-dark-slate"}`}>
        <span className="inline-block pb-1.5" style={{ boxShadow: on ? "inset 0 -3px 0 #E8531F" : "none" }}>{label}</span>
      </Link>
    );
  };
  return (
    <nav className="sticky top-0 z-20 mt-8 bg-[#FCFCFB]/95 pb-2 backdrop-blur" aria-label={labels.project}>
      <div className="mx-auto flex max-w-[1160px] items-center gap-1 overflow-x-auto px-4 sm:px-8 lg:justify-center lg:gap-1.5" style={{ scrollbarWidth: "none" }}>
        {info.map((i) => item(i.key, i.label, i.href))}
        <span className="mx-2 h-6 w-px shrink-0 bg-[#D5D2CA]" aria-hidden />
        {item("arbetsyta", labels.workspace, `${base}/arbetsyta`)}
      </div>
    </nav>
  );
}
