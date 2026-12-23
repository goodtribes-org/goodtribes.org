// The three-column workspace's own rules (#840, #929), rendered as one
// <style> by WorkspaceFrame: they need :has() on what the page puts in the
// frame, which utility classes can't express in one place.
//
// In every room the columns are white cards on a landscape (#938, #962): a
// sky with clouds, hills and a meadow, the same as on the project's own page.
// The figures stand on a layer behind all three columns, fixed to the
// window's corners, so they keep their size and place however the columns
// are dragged. They only show when the window is tall enough; the menu and the
// support then end above them (--column-h), so they never lie behind text.
// The phase pages stop the middle card at 1000 px; boards, tables and canvases
// take the whole width. On a phone the work is one card on the same sky, which
// goes down behind the footer's hills.
//
// The site's header is at the top here as on every other page (Niklas,
// 2026-12-23) and stays there, since the columns scroll under it: --top is
// its height, and everything that sticks starts below it.
export const WORKSPACE_CSS = `
[data-three-col] {
  --top: 0px;
  --rail-now: var(--rail-w, 12rem);
  --aside-start: max(320px, min(38vw, 560px, calc(100vw - var(--rail-now) - 580px)));
  --aside-now: min(var(--aside-w, var(--aside-start)), calc(100vw - var(--rail-now) - 340px));
}
[data-three-col]:has(#workspace-aside [data-step-support]) { --aside-start: max(320px, calc(100vw - var(--rail-now) - 1000px)); }
[data-three-col]:has(#workspace-aside [data-step-support]):has([data-step][data-wide]:not([style*="none"])) { --aside-start: clamp(320px, 22vw, 520px); }
[data-three-col] [data-legacy-phase-strip] { display: none; }
[data-aside-resizer]:has(+ aside:empty) { display: none; }
[data-three-col] [data-phase-page] > :not([data-wide]), [data-three-col] [data-phase-line] { width: 100%; max-width: 720px; margin-inline: auto; }
[data-scene] [data-only] { display: none; }
[data-three-col] [data-step-card] { margin-top: 18px; padding: 0; box-shadow: none; }
@media (min-width: 1024px) {
  footer[data-site-footer] { display: none; }
  body:has([data-three-col]) header[data-site-header] { position: sticky; top: 0; background: #fff; }
  /* The project is named in the left column, so the header keeps GoodTribes. */
  body:has([data-three-col]) #project-title-slot { display: none; }
  body:has([data-three-col]) #site-brand span { display: inline; }
  [data-three-col] { --top: 75px; --column-h: calc(100vh - var(--top)); min-height: calc(100vh - var(--top)); }
  #workspace-aside { top: var(--top); }
}
@media (max-width: 1023px) {
  body:has([data-three-col]) { background: url(/img/projekt/himmel.webp) center top / 1500px 1500px no-repeat, linear-gradient(#ACD9FC, #C6E5FD 45%, #DDEFFD calc(100% - 560px), #F1F8FD calc(100% - 270px)); }
  body:has([data-three-col]) :is(main, div:has(> main), [data-site-footer]) { background: transparent; }
  body:has([data-three-col]) [data-footer-sky] { background: transparent !important; }
  body:has([data-three-col]) [data-footer-veil] { display: none; }
  [data-three-col] [data-work] { margin: 10px 8px 0; border-radius: 22px; background: #fff; box-shadow: 0 10px 30px -14px rgba(18,72,108,.28); }
}
@media (min-width: 1024px) and (min-height: 821px) {
  [data-three-col] { --column-h: calc(100vh - var(--top) - 200px); }
  [data-three-col] [data-only="menu-figure"] { display: block; }
}
@media (min-width: 1280px) and (min-height: 821px) {
  [data-three-col]:has(#workspace-aside:not(:empty)) [data-only="support-figure"] { display: block; }
  [data-three-col]:has(#workspace-aside:empty) [data-end-figure] { display: block; }
}
@media (min-width: 1280px) {
  body:has(#workspace-aside [data-coach-ask]) .coach-dock-corner > button { display: none; }
  body:has(#workspace-aside [data-coach-ask]) .coach-dock-corner { bottom: 5.5rem; }
}
@media (min-width: 1280px) and (min-height: 821px) {
  body:has(#workspace-aside [data-coach-ask]) .coach-dock-corner { bottom: calc(200px + 5.5rem); }
}
@media (min-width: 1024px) {
  [data-three-col] { --rail-now: var(--rail-w, 13.5rem); --card-shadow: 0 1px 2px rgba(18,72,108,.06), 0 10px 30px -14px rgba(18,72,108,.28); }
  [data-three-col] [data-rail-card] { top: calc(var(--top) + 12px); height: auto; max-height: calc(var(--column-h, 100vh) - 24px); margin: 12px 0 0 14px; border-radius: 22px; background: #fff; box-shadow: var(--card-shadow); }
  [data-three-col] [data-rail-card="icons"] { margin-left: 4px; }
  [data-three-col] [data-work] { margin: 12px 10px 212px; padding-bottom: 20px; align-self: flex-start; border-radius: 22px; background: #fff; box-shadow: var(--card-shadow); }
  [data-three-col] [role="separator"] > span > span:first-child { background: transparent; }
}
@media (min-width: 1280px) {
  /* The middle card stops at 1000 px. The support cards are small, so the
     three gather in the middle of a very wide window; the canvas takes the rest. */
  [data-three-col]:has([data-phase-page]) { --aside-start: max(320px, min(38vw, 560px, calc(100vw - var(--rail-now) - 580px)), calc(100vw - var(--rail-now) - 1000px)); }
  [data-three-col]:has([data-phase-page]):has(#workspace-aside [data-step-support]):not(:has([data-step][data-wide]:not([style*="none"]))) { --gutter: max(0px, calc((100vw - 1716px) / 2)); --aside-start: clamp(320px, calc(100vw - var(--rail-now) - 1000px), 500px); --aside-now: min(var(--aside-w, var(--aside-start)), calc(100vw - 2 * var(--gutter) - var(--rail-now) - 340px)); padding-inline: var(--gutter); }
  [data-three-col] #workspace-aside:not(:empty) { padding: 12px 12px 12px 10px; }
  [data-three-col] #workspace-aside > section { max-width: none; max-height: calc(var(--column-h, 100vh) - 24px); overflow-y: auto; border-radius: 22px; background: #fff; padding: 18px 20px 20px; box-shadow: var(--card-shadow); }
  [data-three-col] #workspace-aside > section[data-step-support] { min-height: 0; }
}
`;
