// Display formatting for dates and times shown to customers.
// Throws a RangeError for an invalid Date, so a bad value never reaches an email or an invoice.
export function toDisplayDate(d: Date, locale = "en-US"): string {
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(d);
}

export function toDisplayTime(d: Date, locale = "en-US"): string {
  return new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }).format(d);
}
