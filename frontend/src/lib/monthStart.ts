// Månadens framsteg (#537): where "this month" begins. Pure, so it can be tested.

/** The first moment of the current month in Swedish time, as a UTC Date. */
export function monthStart(now: Date): Date {
  const [y, m] = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Stockholm", year: "numeric", month: "2-digit" }).format(now).split("-").map(Number);
  // Midnight in Stockholm is 22:00 or 23:00 UTC the day before; taking the
  // earlier one only ever includes an hour of the previous month's last day.
  return new Date(Date.UTC(y, m - 1, 1) - 2 * 60 * 60 * 1000);
}
