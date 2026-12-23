// What stands behind the three columns in every room (#929, #938, #962): the
// sky with its clouds from the project's own page, the hills and the meadow
// from edge to edge, the columns as white cards on it, and one of the hikers
// in each corner, both turned towards the work. Decoration only. When the
// figures show is in workspaceCss.ts.
const IMG = "/img/arbetsyta";

export default function WorkspaceScene() {
  return (
    <div aria-hidden data-scene className="pointer-events-none fixed inset-0 hidden bg-white lg:block">
      <div className="absolute inset-0 bg-gradient-to-b from-[#ACD9FC] via-[#C6E5FD] to-[#DDEFFD]">
        <div className="absolute inset-x-0 top-0 h-[1900px] bg-[url(/img/projekt/himmel.webp)] bg-[length:100%_1900px] bg-no-repeat" />
        <div className="absolute inset-x-0 bottom-0 h-[230px] bg-[length:auto_230px] bg-bottom bg-repeat-x [mask-image:linear-gradient(to_bottom,transparent,black_22%)]" style={{ backgroundImage: `url(${IMG}/kullar.webp)` }} />
      </div>
      <img data-only="menu-figure" src={`${IMG}/vandrare-rod.webp`} alt="" className="absolute bottom-2 left-4 h-[172px] w-auto max-w-none" />
      <img data-only="support-figure" src={`${IMG}/vandrare-bla.webp`} alt="" className="absolute bottom-2 right-[150px] h-[200px] w-auto max-w-none" />
    </div>
  );
}

// Without a right column he stands at the end of the page instead, under the
// work's card, so the card never cuts him in half as the page scrolls.
export function EndFigure() {
  return <img aria-hidden data-end-figure src={`${IMG}/vandrare-bla.webp`} alt="" className="pointer-events-none absolute bottom-2 right-[150px] hidden h-[190px] w-auto max-w-none" />;
}
