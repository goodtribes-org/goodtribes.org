/** @jest-environment jsdom */
import { act, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useDialogFocus } from "@/lib/useDialogFocus";

function Sheet({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(ref, onClose);
  return (
    <div ref={ref} role="dialog" aria-modal="true" tabIndex={-1}>
      <button id="first">Stäng</button>
      <textarea id="mid" />
      <button id="last">Skicka</button>
    </div>
  );
}
function Page() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button id="opener" onClick={() => setOpen(true)}>Läs om uppgiften</button>
      {open && <Sheet onClose={() => setOpen(false)} />}
    </>
  );
}
let root: Root;
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  document.body.innerHTML = "<main></main>";
  root = createRoot(document.querySelector("main")!);
  // jsdom has no layout; treat every element as visible.
  Object.defineProperty(HTMLElement.prototype, "offsetParent", { configurable: true, get() { return document.body; } });
});
afterEach(() => act(() => root.unmount()));
const key = (k: string, shiftKey = false) => act(() => { document.dispatchEvent(new KeyboardEvent("keydown", { key: k, shiftKey, bubbles: true })); });

test("fokus går in i dialogen, Tab stannar kvar och Escape lämnar tillbaka fokus", () => {
  act(() => root.render(<Page />));
  const opener = document.getElementById("opener")!;
  opener.focus();
  act(() => opener.click());
  expect(document.activeElement?.getAttribute("role")).toBe("dialog");
  document.getElementById("last")!.focus();
  key("Tab");
  expect(document.activeElement?.id).toBe("first");
  key("Tab", true);
  expect(document.activeElement?.id).toBe("last");
  key("Escape");
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(document.activeElement).toBe(opener);
});
