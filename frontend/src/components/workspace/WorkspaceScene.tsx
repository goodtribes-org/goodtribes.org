// What stands behind the three columns (#929, #938, Niklas's sketches): in
// most rooms the menu's and the support's own ground; on the phase pages a
// landscape from edge to edge, the columns as white cards on it, and one of
// the hikers in each corner, both turned towards the work. Decoration only. When each
// part shows is in workspaceCss.ts.
const IMG = "/img/arbetsyta";

export default function WorkspaceScene() {
  return (
    <div aria-hidden data-scene className="pointer-events-none fixed inset-0 hidden bg-white lg:block">
      <div data-only="plain" className="absolute inset-y-0 left-0 bg-[#FBFBF9]" style={{ width: "var(--rail-now)" }} />
      <div className="absolute inset-y-0 right-0 hidden xl:block">
        <div data-only="aside" className="h-full bg-gradient-to-b from-[#E6F2FC] via-[#F5FAFE] to-[#EEF6FD]" style={{ width: "var(--aside-now)" }} />
      </div>
      <div data-only="phase" className="absolute inset-0 bg-gradient-to-b from-[#A9D7FB] via-[#CBE5FD] to-[#DCEDFD]">
        <div className="absolute inset-x-0 bottom-0 h-[230px] bg-[length:auto_230px] bg-bottom bg-repeat-x [mask-image:linear-gradient(to_bottom,transparent,black_22%)]" style={{ backgroundImage: `url(${IMG}/landskap.webp)` }} />
      </div>
      <img data-only="menu-figure" src={`${IMG}/vandrare-rod.webp`} alt="" className="absolute bottom-2 left-4 h-[172px] w-auto max-w-none" />
      <img data-only="support-figure" src={`${IMG}/vandrare-bla.webp`} alt="" className="absolute bottom-2 right-[150px] h-[200px] w-auto max-w-none" />
    </div>
  );
}
