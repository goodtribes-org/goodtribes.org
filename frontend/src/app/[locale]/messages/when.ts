/** "13.05" today, "igår 13.05", otherwise the date. */
export function whenLabel(iso: string, locale: string): string {
  const lang = locale === "en" ? "en-GB" : "sv-SE";
  const d = new Date(iso);
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((day(new Date()) - day(d)) / 86_400_000);
  const time = d.toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" });
  if (days === 0 || days === 1) return `${new Intl.RelativeTimeFormat(lang, { numeric: "auto" }).format(-days, "day")} ${time}`;
  return d.toLocaleDateString(lang, { day: "numeric", month: "long", ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }) });
}
