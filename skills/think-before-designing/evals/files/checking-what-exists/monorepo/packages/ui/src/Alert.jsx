export function Alert({ tone = "info", children }) {
  return <div role={tone === "error" ? "alert" : "status"} className={`alert alert--${tone}`}>{children}</div>;
}
