// The sky behind a project's own pages and its workspace (#962, Niklas): it starts at the top,
// gets lighter towards the horizon and goes down behind the hills in the
// footer, whose own sky is see-through here (data-footer-sky, -veil).
// It is the body's background, so a short page never grows to fit the clouds.
const CSS = `
main:has([data-project-sky]){max-width:none;padding:2rem 0 0}
body:has([data-project-sky]){--clouds:1500px 1500px;background:url(/img/projekt/himmel.webp) center top/var(--clouds) no-repeat,linear-gradient(#ACD9FC,#C6E5FD 45%,#DDEFFD calc(100% - 560px),#F1F8FD calc(100% - 270px))}
@media(min-width:640px){body:has([data-project-sky]){--clouds:100% 1900px}}
body:has([data-project-sky]) :is(main,div:has(> main),[data-site-footer]){background:transparent}
body:has([data-project-sky]) [data-footer-sky]{background:transparent!important}
body:has([data-project-sky]) [data-footer-veil]{display:none}
[data-project-inner]{position:relative}
@media(min-width:2200px){[data-project-inner]{zoom:1.3}[data-project-inner] [role=dialog]{max-height:70vh}}
`;

// `picture`: the project's own background picture (#278), fading into the sky.
export default function ProjectSky({ picture }: { picture: string | null }) {
  return (
    <>
      {/* As raw text: escaped, the > in it would break the rule and the hydration. */}
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <span hidden data-project-sky />
      {picture && (
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[300px] bg-cover bg-center [mask-image:linear-gradient(black_45%,transparent)] lg:h-[420px]" style={{ backgroundImage: `url(${JSON.stringify(picture)})` }} />
      )}
    </>
  );
}
