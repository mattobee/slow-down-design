import { useId } from "react";

// A labelled file input. `accept` limits the types, `maxBytes` rejects large files before upload.
export default function FilePicker({ label, accept, maxBytes, onPick, error }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <input id={id} type="file" accept={accept} aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined}
        onChange={(e) => { const f = e.target.files[0]; if (f && (!maxBytes || f.size <= maxBytes)) onPick(f); }} />
      {error && <p id={`${id}-err`} role="alert">{error}</p>}
    </div>
  );
}
