import { BOX, PAGE } from "../pageStyle";

// The white box a public page of its own stands in, as wide as the project's
// page. `narrow` keeps text to a readable line inside it.
export default function PagePanel({ narrow = false, children }: { narrow?: boolean; children: React.ReactNode }) {
  return (
    <div className={`${PAGE} pb-8 pt-3`}>
      <div className={`${BOX} px-5 py-8 sm:px-9`}>{narrow ? <div className="mx-auto max-w-[680px]">{children}</div> : children}</div>
    </div>
  );
}
