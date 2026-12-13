import { useEffect, useRef } from "react";

// The app's confirmation dialog for irreversible actions. Opens as a modal, so the page behind it
// can't be reached. Focus starts on Cancel, Escape cancels, focus returns to whatever opened it,
// and the confirm button is red and sits on the right.
export default function ConfirmDialog({ title, body, confirmLabel, onConfirm, onCancel }) {
  const dialogRef = useRef();
  const cancelRef = useRef();
  useEffect(() => {
    const opener = document.activeElement;
    dialogRef.current.showModal();
    cancelRef.current.focus();
    return () => opener && opener.focus();
  }, []);
  return (
    <dialog ref={dialogRef} role="alertdialog" aria-labelledby="cd-title" aria-describedby="cd-body"
      onCancel={(e) => { e.preventDefault(); onCancel(); }}>
      <h2 id="cd-title">{title}</h2>
      <p id="cd-body">{body}</p>
      <button ref={cancelRef} onClick={onCancel}>Cancel</button>
      <button className="danger" onClick={onConfirm}>{confirmLabel}</button>
    </dialog>
  );
}
