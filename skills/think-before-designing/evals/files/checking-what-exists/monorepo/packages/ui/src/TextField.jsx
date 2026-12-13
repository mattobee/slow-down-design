import { useId } from "react";

export function TextField({ label, hint, ...props }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {hint && <p id={`${id}-hint`} className="field__hint">{hint}</p>}
      <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} {...props} />
    </div>
  );
}
