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
/* Samtal (#1073): the list is as long as it is; a topic in the middle fits the window, with the writing field in view. */
[data-one] :is([data-forum], [data-topic]) { --color-seagrass: var(--c); }
[data-one] [data-forum] > [data-topic] { height: calc((100dvh - var(--header-h)) / var(--z) - 135px); min-height: 460px; }
[data-one] [data-forum] [data-new-topic] { background: transparent; border-radius: 0; border-block: 1px solid rgb(37 68 65 / .15); padding: 20px 0; margin-bottom: 20px; }
[data-one] [data-talk] { --main-action: #D14F00; }
@media (min-width: 1024px) {
  [data-one] { --top: calc(var(--header-h) / var(--z)); --column-h: calc(100vh / var(--z) - var(--top)); flex-direction: row; gap: 16px; padding-inline: 16px !important; }
  [data-one] [data-work] { flex: 1 1 0; width: auto; margin: 12px 0 24px; }
  [data-one] [data-forum] > [data-topic] { height: calc(var(--column-h) - 76px); }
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
/* Resan (#1073): the project's colour on what the steps let you do, and no boxes in the box. */
[data-one] { --color-action: var(--c); --color-action-hover: color-mix(in oklab, var(--c) 85%, black); }
[data-one] [data-main-action] { background: #D14F00; min-height: 48px; padding-inline: 24px; font-size: 16px; }
[data-one] [data-main-action]:hover { background: #B84500; }
[data-one] [data-phase-page] > :not([data-wide]), [data-one] [data-phase-line] { max-width: none; }
[data-one] [data-phase-page] [data-step-card] { margin-top: 0; padding: 0 8px !important; }
[data-one] [data-now] > section { border: 0; border-left: 5px solid var(--c); border-radius: 0; background: transparent; padding: 4px 0 4px 20px; }
[data-one] [data-now] > section > * > :is(a, button)[class*="bg-[var(--c)]"] { background: #D14F00; }
[data-one] [data-plain] .text-xs { font-size: 14.5px; }
[data-one] [data-plain] .text-sm { font-size: 16px; line-height: 1.5; }
[data-one] [data-plain] [class*="text-dark-slate/"] { color: rgb(37 68 65 / .85); }
[data-one] [data-plain] :is(a, button, p).text-seagrass, [data-one] [data-phase-page] :is(a, button).text-seagrass { color: var(--c); }
[data-one] [data-plain] .bg-seagrass, [data-one] [data-phase-page] :is(a, button).bg-seagrass:not([data-main-action]) { background: var(--c); }
[data-one] [data-plain] .bg-coral { background: #D14F00; }
[data-one] [data-plain] [data-flat] { border-width: 1px 0; border-radius: 0; padding-inline: 0; }
[data-one] :is([data-timeline], [data-pending], [data-talk]) { --tl-now: var(--c); --tl-done: var(--c); --tl-ink: var(--c); --tl-soft: var(--t); --tl-line: color-mix(in oklab, var(--c) 35%, white); }
[data-one] [data-room-title] { font-size: 34px; font-weight: 600; line-height: 1.08; letter-spacing: -.01em; }
[data-one] [data-timeline] [data-flat] { border: 0; border-top: 1px solid rgb(37 68 65 / .15); border-radius: 0; background: transparent; padding-inline: 0; }
[data-one] [data-result-detail] > div { border: 0; border-radius: 0; padding: 12px 0 0; background: transparent; }
[data-one] [data-result-add] > button { min-height: 44px; border-radius: 99px; padding-inline: 18px; font-size: 15px; font-weight: 600; color: #254441; box-shadow: inset 0 0 0 1px rgb(37 68 65 / .25); }
/* Dokument (#1073): the document is one surface. A box is a column under a line in its status's colour. */
[data-one] [data-doc] { container: doc / inline-size; padding: 12px 8px 0; }
[data-one] [data-doc] [data-status] { border-width: 3px 0 0; border-radius: 0; box-shadow: none; background: transparent; padding: 12px 0 20px; min-height: 0; }
[data-one] [data-doc] [data-status] h3 { font-size: 18px; font-weight: 700; letter-spacing: 0; text-transform: none; line-height: 1.25; }
[data-one] [data-doc] [data-status] :is(.text-xs, textarea) { font-size: 16px; line-height: 1.5; overflow-wrap: break-word; hyphens: auto; }
[data-one] [data-doc] [data-status] .text-\\[11px\\] { font-size: 14.5px; line-height: 1.4; }
[data-one] :is(.leancanvas-grid, .customermodel-grid, .impactmodel-chain) { gap: 12px 24px; }
[data-one] [data-doc] :is(.leancanvas-grid, .customermodel-grid) { grid-template-columns: minmax(0, 1fr); grid-template-areas: none; }
[data-one] [data-doc] :is(.leancanvas-grid, .customermodel-grid) > [data-area] { grid-area: auto; }
@container doc (min-width: 560px) {
  [data-one] [data-doc] :is(.leancanvas-grid, .customermodel-grid) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@container doc (min-width: 700px) {
  [data-one] [data-doc] .leancanvas-grid { grid-template-columns: repeat(6, minmax(0, 1fr)); }
  [data-one] [data-doc] .leancanvas-grid > [data-area] { grid-area: auto / span 2; }
  [data-one] [data-doc] .leancanvas-grid > :is([data-area="purpose"], [data-area="impact"]) { grid-area: auto / span 3; }
}
@container doc (min-width: 1160px) {
  [data-one] [data-doc] .leancanvas-grid { grid-template-columns: repeat(10, minmax(0, 1fr)); grid-template-areas: "purpose purpose purpose purpose purpose impact impact impact impact impact" "jobs jobs solution solution uvp uvp advantage advantage segments segments" "jobs jobs metrics metrics uvp uvp channels channels segments segments" "cost cost cost cost cost revenue revenue revenue revenue revenue"; }
${["purpose", "impact", "jobs", "solution", "metrics", "uvp", "advantage", "channels", "segments", "cost", "revenue"].map((a) => `  [data-one] [data-doc] .leancanvas-grid > [data-area="${a}"] { grid-area: ${a}; }`).join("\n")}
}
[data-one] [data-doc] [data-status] .text-\\[10px\\] { font-size: 13px; }
[data-one] [data-doc] [data-status] h3 { color: #254441; }
[data-one] [data-doc] [data-pending-marker] a { background: var(--t); color: var(--c); }
[data-one] :is([data-doc], [data-plain]) :is(a, button).text-coral { color: var(--c); }
[data-one] [data-doc-panel] { scroll-margin-top: 150px; padding-bottom: 56px; }
[data-one] [data-doc-panel] :is(button.bg-coral, a.bg-coral) { min-height: 44px; border-radius: 99px; padding-inline: 18px; }
[data-one] [data-doc-talk] h2 { display: none; }
[data-one] [data-doc-talk] > div { margin-top: 8px; }
[data-one] [data-doc-list] [data-room-action] button { min-height: 48px; border-radius: 99px; padding-inline: 20px; font-size: 16px; font-weight: 700; }
[data-one] [data-doc] .vp-side { padding: 0; border: 0; background: transparent; }
[data-one] [data-doc] .vp-side-head { font-size: 16px; color: rgb(37 68 65 / .9); }
[data-one] [data-doc] .vp-fit { display: none; }
[data-one] [data-doc] .vp-canvas-body { gap: 32px; }
@container (min-width: 640px) { [data-one] [data-doc] .vp-canvas-body { grid-template-columns: 1fr 1fr; } }
[data-one] [data-page-review] { border: 0; border-radius: 0; background: transparent; padding: 0; font-size: 15px; color: rgb(37 68 65 / .85); }
[data-one] [data-page-review="stale"] { color: #7A4B00; }
[data-one] [data-page-review] button { min-height: 44px; color: var(--c); }
[data-one] [data-page-review] > .ml-auto { margin-left: 0; }
[data-one] [data-doc-panel] { --color-coral: var(--c); }
[data-one] [data-doc-panel] section { margin-top: 12px; }
[data-one] [data-doc-panel] section > h2 { display: none; }
[data-one] [data-doc-panel] :is(li[id^="c-"], li[id^="r-"]) { border-width: 1px 0 0; border-radius: 0; background: transparent; padding: 16px 0; margin: 0; }
[data-one] [data-doc-panel] .text-\\[11px\\] { font-size: 14.5px; text-transform: none; letter-spacing: 0; }
[data-one] :is([data-doc-panel], [data-plain]) :is(textarea, select, input:not([type="checkbox"])) { font-size: 16px; min-height: 44px; }
/* Beslut (#1073): the decision one opened stands in the right column on its one white surface. */
[data-one] [data-decision-beside] { max-height: none; overflow: visible; border-radius: 24px; background: #fff; padding: 20px 20px 56px; }
[data-one] [data-decision-beside] > div { padding-inline: 0; overflow: visible; flex: none; border-color: rgb(37 68 65 / .15); }
[data-one] [data-decision-beside] > div:first-child { padding-top: 0; }
[data-one] [data-decision] :is(.text-xs, .text-\\[11px\\], .text-\\[10px\\]) { font-size: 14.5px; line-height: 1.45; text-transform: none; letter-spacing: 0; }
[data-one] [data-decision] .text-sm { font-size: 16px; line-height: 1.5; }
[data-one] [data-decision] h2 { font-size: 26px; line-height: 1.15; }
[data-one] [data-decision] [class*="text-dark-slate/"] { color: rgb(37 68 65 / .85); }
[data-one] [data-decision-beside] [class*="bg-[#F6F6F3]"] { background: transparent; border-radius: 0; border-block: 1px solid rgb(37 68 65 / .15); padding: 12px 0; }
[data-one] [data-decision-beside] [class*="bg-[#F6F6F3]"] > .flex { flex-wrap: wrap; column-gap: 12px; }
[data-one] [data-decision-beside] [class*="bg-[#F6F6F3]"] > .h-1\\.5 { background: var(--t); height: 8px; }
[data-one] [data-decision] :is(button.rounded-full, textarea, input) { min-height: 44px; }
[data-one] [data-decision] :is(textarea, input) { font-size: 16px; }
[data-one] [data-decision] [class*="text-[#C2410C]"] { color: var(--c); }
[data-one] [data-decision-beside] button[aria-label] { width: 44px; height: 44px; margin: -10px -8px -10px auto; font-size: 26px; }
[data-one] [data-poll-form] :is(input:not([type="checkbox"]), select, textarea) { font-size: 16px; min-height: 48px; border-radius: 10px; }
[data-one] [data-poll-form] :is(.text-sm, .text-xs) { font-size: 16px; }
[data-one] [data-poll-form] [class*="text-dark-slate/"] { color: rgb(37 68 65 / .85); }
[data-one] [data-poll-form] button[type="submit"] { min-height: 48px; border-radius: 99px; background: #D14F00; padding-inline: 24px; font-weight: 700; }
/* Ekonomi (#1073): the row's own boxes lie flat, and the older form and button get their size. */
[data-one] [data-money] :is(a, button)[class*="text-[#115C43]"], [data-one] [data-money] [class*="text-[#1F5F9E]"] { color: var(--c); border-color: currentColor; }
[data-one] [data-money] [class*="border-[#1F5F9E]"] { border-width: 0 0 0 5px; border-radius: 0; border-color: var(--c); padding: 2px 0 2px 16px; }
[data-one] [data-money] :is([class*="bg-[#EAF5EF]"], [class*="bg-[#F3F6F4]"]):not(button) { background: transparent; border-radius: 0; padding-inline: 0; }
[data-one] [data-end-source] button { min-height: 44px; font-size: 16px; font-weight: 600; color: var(--c); text-decoration: underline; text-underline-offset: 4px; }
[data-one] [data-poll-form] > form.border { border: 0; padding-inline: 0; background: transparent; }
/* Möten (#1073): the notes in the middle and what came of them beside, both without boxes. */
[data-one] [data-meeting] { padding: 12px 8px 0; max-width: none; }
#workspace-aside [data-meeting], [data-one] [data-meeting] [data-meeting] { padding: 0; }
#workspace-aside [data-meeting] > section:first-child > h2 { display: none; }
[data-one] [data-meeting] :is(input, select, textarea) { min-height: 48px; border-radius: 12px; border-color: #7F958B; font-size: 16px; line-height: 1.6; }
[data-one] [data-meeting] input.text-xl { font-size: 24px; }
@media (max-width: 639px) { [data-one] [data-meeting] input.text-xl { flex-basis: 100%; font-size: 21px; } }
[data-one] [data-meeting] textarea { field-sizing: content; min-height: 96px; }
[data-one] [data-meeting] label textarea { min-height: 320px; }
[data-one] [data-meeting] :is(.text-sm, .text-xs) { font-size: 16px; line-height: 1.5; }
[data-one] [data-meeting] :is(p, span).uppercase { letter-spacing: 0; text-transform: none; color: var(--c); }
[data-one] [data-meeting] [class*="text-dark-slate/"] { color: rgb(37 68 65 / .85); }
[data-one] [data-meeting] button { min-height: 44px; font-size: 16px; }
[data-one] [data-meeting] button.bg-coral { background: #D14F00; padding-inline: 20px; font-weight: 700; }
[data-one] [data-meeting] button.text-coral { color: var(--c); border-color: currentColor; }
[data-one] [data-meeting] :is(li[data-suggestion], form.border) { border-width: 1px 0 0; border-radius: 0; background: transparent; padding: 16px 0; }
[data-one] [data-meeting] li:not([data-suggestion]) { font-size: 16px; padding-inline: 0; background: transparent; }
/* Inställningar (#1073): the older parts lie flat in the row that is open, with sizes one can read and press. */
[data-one] [data-settings] :is(section, div, details, form)[class*="border"][class*="rounded"]:not(.ProseMirror, [role], .tiptap, .sticky, [data-editor] *) { border: 0; background: transparent; padding: 0; }
[data-one] [data-settings] .sticky { background: #fff; }
[data-one] [data-settings] .flex:has(> .flex-shrink-0) { flex-wrap: wrap; }
[data-one] [data-editor] button { min-height: 40px; min-width: 40px; }
[data-one] [data-settings] > div > section, [data-one] [data-settings] > section { margin-top: 0; padding-top: 0; border: 0; }
[data-one] [data-settings] :is(#ai-settings-heading, [data-founder-veto-section] > h2) { display: none; }
[data-one] [data-settings] :is(input:not([type="checkbox"], [type="radio"], [type="hidden"], [type="file"]), select, textarea) { min-height: 48px; border-radius: 12px; border: 1px solid #7F958B; padding: 10px 14px; font-size: 16px; }
[data-one] [data-settings] :is(input[type="checkbox"], input[type="radio"]):not(.sr-only) { width: 20px; height: 20px; flex: none; accent-color: var(--c); }
[data-one] [data-settings] :is(button, a)[class*="rounded"]:not([class*="min-h-"], .w-full, [role="radio"], [class*="border-dashed"], [data-editor] *) { display: inline-flex; align-items: center; justify-content: center; min-height: 44px; border-radius: 99px; padding-inline: 18px; font-size: 16px; font-weight: 600; }
[data-one] [data-settings] :is(button.text-seagrass, button.border-seagrass) { color: var(--c); border-color: currentColor; }
[data-one] [data-settings] [role="radio"] { padding: 16px; border-color: rgb(37 68 65 / .3); }
[data-one] [data-settings] [role="radio"][aria-checked="true"] { border-color: var(--c); background: var(--t); box-shadow: inset 0 0 0 1px var(--c); }
[data-one] [data-settings] label[class*="border-seagrass"] { border-color: var(--c); background: var(--t); }
[data-one] [data-settings] .opacity-45 { opacity: .75; }
[data-one] [data-settings] .text-watermelon { color: #A83A00; font-weight: 600; }
[data-one] [data-settings] summary { min-height: 44px; padding-block: 10px; font-weight: 600; color: var(--c); }
[data-one] [data-settings] :is(.text-\\[11px\\], .text-\\[10px\\], .text-\\[9px\\]) { font-size: 14.5px; letter-spacing: 0; text-transform: none; }
[data-one] [data-change] [data-flat], [data-one] [data-change] > div { max-width: 72ch; }
[data-one] [data-change] > p { max-width: 72ch; }
[data-one] [data-change] :is(button.rounded-full) { min-height: 48px; padding-inline: 20px; font-size: 16px; font-weight: 700; }
[data-one] [data-change] .justify-end { justify-content: flex-end; flex-direction: row-reverse; }
[data-one] [data-change] > p[class*="bg-dry-sage"] { margin: 12px 0 0; border-left: 5px solid var(--c); border-radius: 0; background: none; padding: 2px 0 2px 16px; font-size: 17px; }
[data-one] [data-change] input[type="checkbox"] { width: 20px; height: 20px; flex: none; accent-color: var(--c); }
[data-one] [data-form-room] { max-width: none; padding: 12px 8px 0; }
[data-one] [data-form-room] h1 { font-size: 30px; line-height: 1.1; }
[data-one] [data-form-room] li.border { border-width: 1px 0 0; border-radius: 0; background: transparent; padding: 18px 0; }
[data-one] [data-form-room] li button.underline { min-height: 44px; }
[data-one] [data-form-room] > a { display: inline-flex; min-height: 44px; align-items: center; color: var(--c); font-weight: 600; }
[data-one] [data-rows] { gap: 0; border-top: 1px solid rgb(37 68 65 / .15); }
[data-one] [data-rows] > * { border-width: 0 0 1px; border-radius: 0; background: transparent; padding: 16px 0; }
[data-one] [data-doc-list] { padding: 8px 8px 0; }
[data-one] [data-doc-list] .text-\\[10px\\] { font-size: 14px; }
[data-one] [data-reading] .prose { font-size: 17px; line-height: 1.65; max-width: 72ch; color: rgb(37 68 65); }
[data-one] [data-pending] { font-size: 16px; }
[data-one] [data-pending] li { font-size: 16px; }
[data-one] [data-pending] li p + p, [data-one] [data-pending] li div > a + p { font-size: 14.5px; }
@media (prefers-reduced-motion: no-preference) { [data-one] [data-one-menu] { transition: width .25s ease; } [data-one][data-dragging] [data-one-menu] { transition: none; } }
`;
