export function Button({ variant = "primary", ref, ...props }) {
  return <button ref={ref} className={`btn btn--${variant}`} {...props} />;
}
