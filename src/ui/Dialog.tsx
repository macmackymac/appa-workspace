import { X } from "lucide-react";
import { useId, useLayoutEffect, useRef, type ReactNode } from "react";

type Props = { title: string; onClose: () => void; children: ReactNode };

/** A full page on the phone, a box on the laptop. The browser keeps the page behind it out of reach. */
export function Dialog({ title, onClose, children }: Props) {
  const box = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const dialog = box.current;
    dialog?.showModal();
    dialog?.querySelector<HTMLElement>("[data-first-focus]")?.focus();
    // Closing gives the focus back to the button that opened it.
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={box}
      className="dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="dialog-box">
        <header className="bar">
          <h2 id={titleId} className="bar-title">
            {title}
          </h2>
          <button type="button" className="bar-button" onClick={onClose}>
            <X size={20} aria-hidden="true" /> Close
          </button>
        </header>
        <div className="dialog-body">{children}</div>
      </div>
    </dialog>
  );
}
