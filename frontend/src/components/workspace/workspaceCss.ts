// The three-column workspace's own rules (#840, #929), rendered as one
// <style> by WorkspaceFrame: they need :has() on what the page puts in the
// frame, which utility classes can't express in one place.
//
// The figures stand on a layer behind all three columns, fixed to the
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
[data-three-col] [data-phase-page] > :not([data-wide]), [data-three-col] [data-phase-line] { width: 100%; max-width: var(--work-w, 720px); margin-inline: auto; }
[data-scene] [data-only] { display: none; }
[data-three-col]:has(#workspace-aside:not(:empty)) [data-only="aside"] { display: block; }
@media (min-width: 1024px) {
  header[data-site-header], footer[data-site-footer] { display: none; }
  [data-three-col]:has([data-phase-page]) [data-only="phase"] { display: block; }
}
@media (min-width: 1024px) and (min-height: 821px) {
  [data-three-col]:has([data-phase-page]) { --column-h: calc(100vh - 176px); }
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
  body:has(#workspace-aside [data-coach-ask]) .coach-dock-corner { bottom: calc(176px + 5.5rem); }
}
`;
