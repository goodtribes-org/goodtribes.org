import { BOX } from "../pageStyle";

// The white box a tab's content stands in, as wide as the card above it.
// `narrow` keeps text to a readable line inside it.
export default function PagePanel({ narrow = false, children }: { narrow?: boolean; children: React.ReactNode }) {
  return (
    <div data-page-frame className="mx-auto w-full max-w-[1012px] px-4 pb-6 pt-5 sm:max-w-[1044px] sm:px-8">
      <div className={`${BOX} px-4 py-7 sm:px-8 sm:py-9`}>{narrow ? <div className="mx-auto max-w-[680px]">{children}</div> : children}</div>
    </div>
  );
}
