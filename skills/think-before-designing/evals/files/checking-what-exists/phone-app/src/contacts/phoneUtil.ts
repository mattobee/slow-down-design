// Tidies phone numbers from spreadsheet exports.
// Lenient on purpose: it never throws and never rejects. Whatever digits are there come back,
// so one bad cell does not stop a nightly import.
export function cleanPhone(raw: string | undefined): string {
  return (raw ?? "").replace(/\D/g, "");
}
