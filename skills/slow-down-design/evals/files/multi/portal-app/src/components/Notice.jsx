// A page-level message. tone is "info" or "warning". Announced to screen readers.
export default function Notice({ tone = "info", title, children, action }) {
  return (
    <div className={`notice notice-${tone}`} role="alert">
      <strong>{title}</strong> {children} {action}
    </div>
  );
}
