// What stands behind the three columns (#929, Niklas's sketch 2026-12-22):
// the menu's and the support's own ground, and on the phase pages the grass
// from edge to edge with a figure in each corner. Decoration only. When each
// part shows is in workspaceCss.ts.
const IMG = "/img/arbetsyta";

export default function WorkspaceScene() {
  return (
    <div aria-hidden data-scene className="pointer-events-none fixed inset-0 hidden bg-white lg:block">
      <div className="absolute inset-y-0 left-0 bg-gradient-to-b from-[#E6F3FC] to-[#F1F8FE]" style={{ width: "var(--rail-now)" }} />
      <div className="absolute inset-y-0 right-0 hidden xl:block">
        <div data-only="aside" className="h-full bg-gradient-to-b from-[#E6F2FC] via-[#F5FAFE] to-[#EEF6FD]" style={{ width: "var(--aside-now)" }} />
      </div>
      <div data-only="phase" className="absolute inset-x-0 bottom-0 h-[30px] bg-[length:auto_30px] bg-repeat-x mix-blend-multiply" style={{ backgroundImage: `url(${IMG}/gras.webp)` }} />
      <img data-only="menu-figure" src={`${IMG}/vattna.webp`} alt="" className="absolute bottom-0 left-0 w-[240px] max-w-none [mask-image:linear-gradient(to_right,black_82%,transparent)]" />
      <img data-only="support-figure" src={`${IMG}/vila.webp`} alt="" className="absolute bottom-0 right-0 w-[340px] max-w-none [mask-image:linear-gradient(to_right,transparent,black_14%)]" />
    </div>
  );
}
