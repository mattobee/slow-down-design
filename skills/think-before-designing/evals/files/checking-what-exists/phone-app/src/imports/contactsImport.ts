import { cleanPhone } from "../contacts/phoneUtil";

export function importRow(row: Record<string, string>) {
  return { name: row.name, phone: cleanPhone(row.phone) };
}
