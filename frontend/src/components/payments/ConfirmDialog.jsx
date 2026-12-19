import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import Modal from "../ui/Modal";
import { getAuthErrorMessage } from "../../utilities/authError";

/*
  Confirm step before anything that moves money.
  noteMode: "none" | "optional" | "required" — admins explain their decision, brands don't need to.
  onConfirm(note) must return a promise; errors are shown inside the dialog.
*/
export default function ConfirmDialog({ title, message, confirmLabel, tone = "dark", noteMode = "none", noteMinLength = 5, onConfirm, onClose }) {
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const toneClass = tone === "green" ? "bg-green-600 hover:bg-green-700" : tone === "red" ? "bg-red-600 hover:bg-red-700" : "bg-gray-900 hover:bg-gray-800";

  const confirm = async () => {
    if (noteMode === "required" && note.trim().length < noteMinLength) {
      setError(`Please add a note of at least ${noteMinLength} characters.`);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onConfirm(note.trim());
      onClose();
    } catch (err) {
      setError(getAuthErrorMessage(err, "Something went wrong. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} locked={busy} title={title}>
      <div className="space-y-5">
        <p className="text-sm text-gray-600 leading-relaxed">{message}</p>
        {noteMode !== "none" && (
          <div>
            <label htmlFor="confirm-note" className="mb-2 block text-xs font-semibold uppercase tracking-wider text-gray-500">
              Note {noteMode === "optional" && "(optional)"}
            </label>
            <textarea id="confirm-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)}
              className="w-full rounded-xl border border-gray-200 bg-gray-50 py-3 px-4 text-sm outline-none resize-none focus:border-blue-300 focus:ring-2 focus:ring-blue-50" />
          </div>
        )}
        {error && <p className="text-xs text-red-500 bg-red-50 border border-red-200 rounded-md px-3 py-2">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy}
            className="px-4 py-2.5 bg-white border border-gray-200 text-gray-700 font-bold text-sm rounded-xl hover:bg-gray-50 disabled:opacity-40">
            Cancel
          </button>
          <button type="button" onClick={confirm} disabled={busy}
            className={`flex items-center gap-2 px-5 py-2.5 text-white text-sm font-semibold rounded-xl disabled:opacity-40 ${toneClass}`}>
            {busy && <LoaderCircle className="w-4 h-4 animate-spin" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
