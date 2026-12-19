"use client";

import { useEffect, type RefObject } from "react";

type Options = {
  // Set to true by the component when a person opens the panel. Without it,
  // a panel counts as opened by a person when focus was on a control.
  userOpened?: RefObject<boolean>;
  // Where focus goes back to on close, when the button that opened it is
  // re-rendered or gone (CoachDock hides its corner button while open).
  returnTo?: RefObject<HTMLElement | null>;
};

/**
 * Focus for a side panel that opens over the page: when someone opens it,
 * focus moves to the panel's first control; when it closes, focus goes back
 * to the button they used. A panel that opens on its own doesn't take focus.
 */
export function usePanelFocus(open: boolean, panelRef: RefObject<HTMLElement | null>, { userOpened, returnTo }: Options = {}) {
  useEffect(() => {
    if (!open) return;
    const active = document.activeElement;
    const opener = active instanceof HTMLElement && active !== document.body ? active : null;
    const panel = panelRef.current;
    const byPerson = userOpened ? userOpened.current : !!opener && !(panel?.contains(opener) ?? false);
    if (userOpened) userOpened.current = false;
    // After the panel has stopped being inert.
    if (byPerson && panel) requestAnimationFrame(() => panel.querySelector<HTMLElement>("button:not([disabled]),a[href],textarea,input")?.focus());
    return () => {
      if (!byPerson) return;
      const now = document.activeElement;
      const lost = !now || now === document.body || (panel?.contains(now) ?? false);
      if (!lost) return;
      requestAnimationFrame(() => {
        // Read now, not when opened: the button may have been re-mounted.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        const target = returnTo?.current ?? opener;
        if (target?.isConnected) target.focus();
      });
    };
  }, [open, panelRef, userOpened, returnTo]);
}
