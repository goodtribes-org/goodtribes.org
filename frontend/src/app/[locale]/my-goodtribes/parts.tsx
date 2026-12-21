import { Link } from "@/i18n/navigation";

// Small building blocks shared by the Mitt GoodTribes tabs.

export function Panel({ title, link, children }: { title: string; link?: { href: string; label: string }; children: React.ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-3 rounded-[24px] border border-[#E4E4DF] bg-white p-5 sm:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="m-0 text-lg font-bold text-dark-slate">{title}</h2>
        {link && (
          <Link href={link.href} className="inline-flex min-h-6 shrink-0 items-center text-xs font-semibold text-[#C2410C] hover:underline">{link.label}</Link>
        )}
      </div>
      {children}
    </section>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="m-0 text-sm text-dark-slate/60">{children}</p>;
}

// action: something beside the row, outside the link (Påminn senare, #485).
// anchorId: the row's own id, so a way back from the card (#kort-<id>) lands
// on this very row, even when two projects have a task with the same name.
export function Row({ href, title, meta, dot = "#2F7D3A", action, anchorId }: { href: string; title: string; meta?: React.ReactNode; dot?: string; action?: React.ReactNode; anchorId?: string }) {
  return (
    <li id={anchorId} className="flex scroll-mt-28 items-start">
      <Link href={href} className="group flex min-w-0 flex-1 items-start gap-2.5 rounded-xl px-2 py-1.5 hover:bg-[#F6F6F3]">
        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: dot }} aria-hidden="true" />
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-dark-slate group-hover:underline">{title}</span>
          {meta && <span className="block text-xs text-dark-slate/60">{meta}</span>}
        </span>
      </Link>
      {action}
    </li>
  );
}
