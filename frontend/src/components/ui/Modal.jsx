import { useEffect } from "react";
import { X } from "lucide-react";

// overlay + panel shared by the New Offer / New Request forms
// closes on Escape, the X or a backdrop click, unless `locked` (e.g. while a form is submitting)
export default function Modal({ open, onClose, title, subtitle, locked = false, children }) {
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e) => {
      if (e.key === "Escape" && !locked) onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    // stop the page behind the modal from scrolling
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, locked, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 p-4"
      onClick={() => !locked && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white rounded-2xl border border-gray-100 shadow-xl"
      >
        <div className="flex items-start justify-between gap-4 p-6 pb-0">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight text-gray-900">{title}</h2>
            {subtitle && <p className="text-sm text-gray-500 mt-1">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={locked}
            aria-label="Close"
            className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}
