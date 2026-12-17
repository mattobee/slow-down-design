import { useEffect, useRef } from "react";

// Built on the native <dialog> element. Returns focus to the opener on close.
export function Sheet({ open, title, onClose, children, initialFocusRef }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      const opener = document.activeElement;
      dialog.showModal();
      initialFocusRef?.current?.focus();
      return () => opener?.focus?.();
    }
    if (!open && dialog.open) dialog.close();
  }, [open, initialFocusRef]);
  return (
    <dialog ref={ref} aria-labelledby="sheet-title" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <h2 id="sheet-title">{title}</h2>
      {children}
    </dialog>
  );
}
