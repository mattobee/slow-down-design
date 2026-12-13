import { useId, useState } from "react";

// A labelled file input. `accept` limits the types, `maxBytes` rejects large files before upload
// and says why. `error` shows a message from the caller, such as a failed upload.
export default function FilePicker({ label, accept, maxBytes, onPick, error }) {
  const id = useId();
  const [tooBig, setTooBig] = useState(null);
  const message = tooBig || error;
  const pick = (e) => {
    const f = e.target.files[0];
    if (!f) return;
    if (maxBytes && f.size > maxBytes) {
      setTooBig(`${f.name} is larger than ${+(maxBytes / 1048576).toFixed(1)}MB. Choose a smaller file.`);
      return;
    }
    setTooBig(null);
    onPick(f);
  };
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <input id={id} type="file" accept={accept} aria-invalid={!!message} aria-describedby={message ? `${id}-err` : undefined} onChange={pick} />
      {message && <p id={`${id}-err`} role="alert">{message}</p>}
    </div>
  );
}
