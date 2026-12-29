// Ett projekt, en plats (#1073): the frame every page of a project stands in.
// Comes after WORKSPACE_CSS, whose rules for the pages' own parts still hold;
// the columns' widths are set here instead (columns.ts, FrameEdge).
//
// On a large screen the menu and the middle keep their widths in every room
// and the right column takes what's left (Niklas, 2026-12-29). Below that the
// middle gives way first; under 1280 px there is no right column and under
// 1024 px the menu is a row on top. --z is the enlargement of ProjectSky.
export const ONE_PLACE_CSS = `
[data-one] { --z: 1; --menu-now: var(--menu-w, 236px); --mid-now: var(--mid-w, 1064px); --side-now: var(--side-w, 340px); padding-inline: 8px; flex-direction: column; }
[data-one] [data-one-menu] { width: var(--menu-now); }
[data-one][data-narrow] { --menu-now: 76px; }
[data-one] [data-work] { width: 100%; min-width: 0; margin-inline: 0; }
[data-one] [data-page-frame] { max-width: none; padding-inline: 0; }
[data-one] [data-work][data-open-page] { background: transparent; box-shadow: none; padding: 0; border-radius: 0; margin-inline: 0; }
[data-one] [data-page-frame]:first-child { padding-top: 0; }
[data-one] [data-forum] { height: calc(100dvh / var(--z) - 190px); min-height: 460px; }
@media (min-width: 1024px) {
  [data-one] { --top: calc(75px / var(--z)); --column-h: calc(100vh / var(--z) - var(--top)); flex-direction: row; gap: 16px; padding-inline: 16px !important; }
  [data-one] [data-work] { flex: 1 1 0; width: auto; margin: 12px 0 24px; }
  [data-one] [data-forum] { height: calc(var(--column-h) - 36px); }
}
@media (min-width: 1280px) {
  [data-one] #workspace-aside { width: var(--side-now) !important; padding: 12px 0 !important; }
  [data-one] #workspace-aside > section { container-type: inline-size; }
}
@media (min-width: 1760px) {
  [data-one] [data-work] { flex: 0 1 var(--mid-now); min-width: 0; }
  [data-one] #workspace-aside { flex: 1 1 0; width: auto !important; min-width: 340px; }
  [data-one][data-wide-room] [data-work] { flex: 1 1 0; }
  [data-one][data-wide-room] #workspace-aside { flex: 0 0 clamp(420px, 30%, 640px); }
}
@media (min-width: 2200px) { [data-one] { --z: 1.3; margin-top: calc(-2rem / 1.3); } }
/* A task open beside the list: with room, the talk stands beside what is to be done. */
[data-one] #workspace-aside [data-task-frame] { container-type: inline-size; }
@container (min-width: 900px) { [data-task-body] { grid-template-columns: 1fr 1fr; column-gap: 48px; } [data-task-body] > [data-task-main] { display: grid; gap: 24px; align-content: start; } }
[data-one] #workspace-aside [data-first-aside] { padding: 0; box-shadow: none; }
[data-one] #workspace-aside [data-first-aside] > section { border: 0; padding-block: 0 28px; }
/* The first page is one surface (#1073): who we are across it, the rest in columns. */
[data-one] [data-who] { display: grid; gap: 24px; }
@container (min-width: 720px) { [data-one] [data-who] { grid-template-columns: 1fr 1fr; gap: 24px 48px; align-items: center; } }
/* The support stands in columns when there is room for it. */
@container (min-width: 720px) { [data-aside-flow] { columns: 2; column-gap: 40px; } [data-aside-flow] > * { break-inside: avoid; } }
@container (min-width: 1100px) { [data-aside-flow] { columns: 3; } }
@media (prefers-reduced-motion: no-preference) { [data-one] [data-one-menu] { transition: width .25s ease; } [data-one][data-dragging] [data-one-menu] { transition: none; } }
`;
