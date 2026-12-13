// Who approves the work a member's own assistant did (#590, #710). Pure.
//
// The rule from 2026-12-09: another lead approves it, so nobody pays
// themselves for what their assistant wrote. Since 2026-12-13 (Niklas,
// #710) a founder who leads the project alone may approve it themselves:
// nobody else could, and a project must work for one person with AI.
// Agents never count as another lead — they can't approve anything.

/** True when someone other than the member must approve their assistant's card. */
export function anotherLeadMustApprove(otherLeadIds: readonly string[], agentIds: ReadonlySet<string>): boolean {
  return otherLeadIds.some((id) => !agentIds.has(id));
}
