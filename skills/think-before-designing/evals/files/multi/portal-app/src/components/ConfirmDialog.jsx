import { useEffect, useRef } from "react";

// The app's confirmation dialog for irreversible actions. Focus starts on Cancel, Escape cancels,
// the confirm button is red and sits on the right.
export default function ConfirmDialog({ title, body, confirmLabel, onConfirm, onCancel }) {
  const cancelRef = useRef();
  useEffect(() => { cancelRef.current && cancelRef.current.focus(); }, []);
  return (
    <div role="alertdialog" aria-modal="true" aria-labelledby="cd-title" aria-describedby="cd-body" onKeyDown={(e) => e.key === "Escape" && onCancel()}>
      <h2 id="cd-title">{title}</h2>
      <p id="cd-body">{body}</p>
      <button ref={cancelRef} onClick={onCancel}>Cancel</button>
      <button className="danger" onClick={onConfirm}>{confirmLabel}</button>
    </div>
  );
}
