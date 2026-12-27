// Det fungerar redan (#1028): which examples the people behind them know about
// and are happy with. Until an example is here only site admins see it, and
// with none here the page doesn't exist for anyone else. Kept apart from the
// texts so the tab row can read it without them.
export const CLEARED_EXAMPLES: readonly string[] = [];

export const provenPageOpen = () => CLEARED_EXAMPLES.length > 0;
export const isCleared = (id: string) => CLEARED_EXAMPLES.includes(id);
