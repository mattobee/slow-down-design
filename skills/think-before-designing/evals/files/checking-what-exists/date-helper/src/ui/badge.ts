export function badge(label: string, tone: "ok" | "warn" = "ok") {
  return `<span class="badge badge-${tone}">${label}</span>`;
}
