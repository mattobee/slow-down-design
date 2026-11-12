import { toDisplayDate } from "./lib/dates";

export function invoiceHeader(id: string, issued: Date) {
  return `Invoice ${id}, issued ${toDisplayDate(issued)}`;
}
