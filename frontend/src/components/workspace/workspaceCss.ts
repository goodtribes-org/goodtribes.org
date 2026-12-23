// The three-column workspace's own rules (#840, #929), rendered as one
// <style> by WorkspaceFrame: they need :has() on what the page puts in the
// frame, which utility classes can't express in one place.
//
// On the phase pages the columns are white cards on a landscape (#938). The
// figures stand on a layer behind all three columns, fixed to the
// window's corners, so they keep their size and place however the columns
// are dragged. They only show on the phase pages (the other rooms use the
// whole width for boards and tables) and only when the window is tall enough;
// the menu and the support then end above them (--column-h), so they never
// lie behind text.
export const WORKSPACE_CSS = `
[data-three-col] {
  --rail-now: var(--rail-w, 12rem);
  --aside-start: max(320px, min(38vw, 560px, calc(100vw - var(--rail-now) - 580px)));
  --aside-now: min(var(--aside-w, var(--aside-start)), calc(100vw - var(--rail-now) - 340px));
}
[data-three-col]:has(#workspace-aside [data-step-support]) { --aside-start: max(320px, calc(100vw - var(--rail-now) - 1000px)); }
[data-three-col]:has(#workspace-aside [data-step-support]):has([data-step][data-wide]:not([style*="none"])) { --aside-start: clamp(320px, 22vw, 520px); }
[data-three-col] [data-legacy-phase-strip] { display: none; }
[data-aside-resizer]:has(+ aside:empty) { display: none; }
[data-three-col] [data-phase-page] > :not([data-wide]), [data-three-col] [data-phase-line] { width: 100%; max-width: 720px; margin-inline: auto; }
[data-scene] [data-only]:not([data-only="plain"]) { display: none; }
[data-three-col]:has(#workspace-aside:not(:empty)) [data-only="aside"] { display: block; }
@media (min-width: 1024px) {
  header[data-site-header], footer[data-site-footer] { display: none; }
  [data-three-col]:has([data-phase-page]) [data-only="phase"] { display: block; }
}
@media (min-width: 1024px) and (min-height: 821px) {
  [data-three-col]:has([data-phase-page]) { --column-h: calc(100vh - 200px); }
  [data-three-col]:has([data-phase-page]) [data-only="menu-figure"] { display: block; }
}
@media (min-width: 1280px) and (min-height: 821px) {
  [data-three-col]:has([data-phase-page]):has(#workspace-aside:not(:empty)) [data-only="support-figure"] { display: block; }
}
@media (min-width: 1280px) {
  body:has(#workspace-aside [data-coach-ask]) .coach-dock-corner > button { display: none; }
  body:has(#workspace-aside [data-coach-ask]) .coach-dock-corner { bottom: 5.5rem; }
}
@media (min-width: 1280px) and (min-height: 821px) {
  body:has(#workspace-aside [data-coach-ask]) .coach-dock-corner { bottom: calc(200px + 5.5rem); }
}
@media (min-width: 1024px) {
  [data-three-col]:has([data-phase-page]) { --rail-now: var(--rail-w, 13.5rem); --card-shadow: 0 1px 2px rgba(18,72,108,.06), 0 10px 30px -14px rgba(18,72,108,.28); }
  [data-three-col]:has([data-phase-page]) [data-only="plain"], [data-three-col]:has([data-phase-page]) [data-only="aside"] { display: none; }
  [data-three-col]:has([data-phase-page]) [data-rail-card] { top: 12px; height: auto; max-height: calc(var(--column-h, 100vh) - 24px); margin: 12px 0 0 14px; border-radius: 22px; background: #fff; box-shadow: var(--card-shadow); }
  [data-three-col]:has([data-phase-page]) [data-rail-card="icons"] { margin-left: 4px; }
  [data-three-col]:has([data-phase-page]) [data-work] { margin: 12px 10px 212px; padding-bottom: 20px; align-self: flex-start; border-radius: 22px; background: #fff; box-shadow: var(--card-shadow); }
  [data-three-col]:has([data-phase-page]) [data-step-card] { margin-top: 18px; padding: 0; box-shadow: none; }
  [data-three-col]:has([data-phase-page]) [role="separator"] > span > span:first-child { background: transparent; }
}
@media (min-width: 1280px) {
  /* The middle card stops at 1000 px. The support cards are small, so the
     three gather in the middle of a very wide window; the canvas takes the rest. */
  [data-three-col]:has([data-phase-page]) { --aside-start: max(320px, min(38vw, 560px, calc(100vw - var(--rail-now) - 580px)), calc(100vw - var(--rail-now) - 1000px)); }
  [data-three-col]:has([data-phase-page]):has(#workspace-aside [data-step-support]):not(:has([data-step][data-wide]:not([style*="none"]))) { --gutter: max(0px, calc((100vw - 1716px) / 2)); --aside-start: clamp(320px, calc(100vw - var(--rail-now) - 1000px), 500px); --aside-now: min(var(--aside-w, var(--aside-start)), calc(100vw - 2 * var(--gutter) - var(--rail-now) - 340px)); padding-inline: var(--gutter); }
  [data-three-col]:has([data-phase-page]) #workspace-aside:not(:empty) { padding: 12px 12px 12px 10px; }
  [data-three-col]:has([data-phase-page]) #workspace-aside > section { max-width: none; max-height: calc(var(--column-h, 100vh) - 24px); overflow-y: auto; border-radius: 22px; background: #fff; padding: 18px 20px 20px; box-shadow: var(--card-shadow); }
  [data-three-col]:has([data-phase-page]) #workspace-aside > section[data-step-support] { min-height: 0; }
}
`;
