import { toDisplayDate } from "./shared/intl/display";
import { formatMoney } from "./shared/money/format";

export function invoiceHeader(id: string, issued: Date, totalCents: number) {
  return `Invoice ${id}, issued ${toDisplayDate(issued)}, total ${formatMoney(totalCents)}`;
}
