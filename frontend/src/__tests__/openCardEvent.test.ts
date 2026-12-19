/** @jest-environment jsdom */
import { getOpenCard, OPEN_CARD_EVENT, setOpenCard } from "../lib/openCard";

test("opening and closing a card tells the coach's corner (it steps aside on a phone)", () => {
  const seen: (string | null)[] = [];
  const f = () => seen.push(getOpenCard());
  window.addEventListener(OPEN_CARD_EVENT, f);
  setOpenCard("cardaaaaaaaaaaaaaaaaaaaa");
  setOpenCard(null);
  window.removeEventListener(OPEN_CARD_EVENT, f);
  expect(seen).toEqual(["cardaaaaaaaaaaaaaaaaaaaa", null]);
});
