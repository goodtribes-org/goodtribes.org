// The work in the open (#1073, Niklas 2026-12-30): what a team writes from this
// day on can be read by everyone who sees the project: why it decided
// something, objections, and comments and proposals on the documents. What was
// written before stays with the team, since whoever wrote it was told so. The
// flag went on for everyone on 30 December 2026, and the day is the one after. It
// must never lie before the day the flag is switched on for everyone: until
// then nobody has been told that it is open. Pure, also for the browser.
export const OPEN_FROM = new Date(process.env.NEXT_PUBLIC_OPEN_WORK_FROM || "2026-12-31T00:00:00+01:00");

export const isOpenWork = (writtenAt: Date | string) => new Date(writtenAt).getTime() >= OPEN_FROM.getTime();
