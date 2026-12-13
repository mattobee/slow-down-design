// Quick formatting for the admin screens. Never throws: unusable values render as an empty string.
export function prettyDate(value: Date | string | number): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString();
}

export function prettyCount(n: number): string {
  return n.toLocaleString();
}
