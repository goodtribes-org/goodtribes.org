// Which kanban card is open in a dialog right now, so the coach knows what
// the person is looking at (the board strips ?card= from the address once
// it has opened the card). Client-side only; the server checks the person
// may see the card before telling the coach anything about it.
let openCardId: string | null = null;
// Fired when a card dialog opens or closes, so the coach's corner can step
// aside on a phone while a card is open (its sentence covered Spara).
export const OPEN_CARD_EVENT = "gt:open-card";

export function setOpenCard(id: string | null): void {
  openCardId = id;
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(OPEN_CARD_EVENT));
}

export function getOpenCard(): string | null {
  return openCardId;
}

// Only a card id (a cuid) is passed on; anything else is dropped.
export function safeCardId(id: unknown): string | null {
  return typeof id === "string" && /^[a-z0-9]{20,32}$/i.test(id) ? id : null;
}
