import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { toast } from "react-toastify"
import { Clock } from "lucide-react"
import Modal from "./Modal"
import OfferImage from "./OfferImage"
import { enquireOffer } from "../../services/CreatorOffers"
import { getAuthErrorMessage } from "../../utilities/authError"
import { formatKES } from "../../utilities/format"

const NOTE_MAX = 500

/*
  Offer details, from data the page already loaded (offer = null when closed).
  canEnquire (brands only): shows an optional note + "Message creator". That posts a chat message
  about the offer to the creator (no deal is created) and opens the chat.
*/
export default function OfferDetailsModal({ offer, onClose, canEnquire = false }) {
  const navigate = useNavigate()
  // note is stored with the offer it was typed for, so reopening another offer starts empty
  const [draft, setDraft] = useState({ offerId: null, note: "" })
  const [sending, setSending] = useState(false)

  const note = draft.offerId === offer?.id ? draft.note : ""
  const creatorName = offer?.creator_username || offer?.username

  const send = async () => {
    if (!offer || sending) return
    setSending(true)
    try {
      const res = await enquireOffer(offer.id, note.trim())
      toast.success(`Message sent to ${creatorName || "the creator"}.`)
      onClose()
      navigate(`/message?c=${res.conversation_id}`)
    } catch (err) {
      toast.error(getAuthErrorMessage(err, "Could not message the creator. Please try again."))
    } finally {
      setSending(false)
    }
  }

  return (
    <Modal
      open={Boolean(offer)}
      onClose={onClose}
      locked={sending}
      title={offer?.title ?? ""}
      subtitle={creatorName ? `Offer by ${creatorName}` : undefined}
    >
      {offer && (
        <div className="space-y-4">
          <OfferImage src={offer.image_url} alt={offer.title} className="w-full h-48 rounded-xl" />

          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="px-2.5 py-1 bg-blue-600 text-white rounded-lg text-xs font-bold">{formatKES(offer.amount)}</span>
            <span className="flex items-center gap-1.5 text-gray-500">
              <Clock className="w-4 h-4" />
              {offer.delivery_days} day{offer.delivery_days === 1 ? "" : "s"} delivery
            </span>
            {offer.content_type && (
              <span className="px-2 py-0.5 bg-gray-50 text-gray-500 text-[10px] font-bold uppercase tracking-wide rounded-md border border-gray-100">
                {offer.content_type}
              </span>
            )}
          </div>

          {offer.description && <p className="text-sm text-gray-600 whitespace-pre-line">{offer.description}</p>}

          {(offer.tags || []).length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {offer.tags.map((tag) => (
                <span key={tag} className="px-2 py-0.5 bg-gray-50 text-gray-400 text-[10px] font-bold uppercase tracking-wide rounded-md border border-gray-100">
                  {tag}
                </span>
              ))}
            </div>
          )}

          {canEnquire && (
            <div className="space-y-3 pt-2 border-t border-gray-100">
              <label htmlFor="offer-note" className="block text-xs font-bold text-gray-600 pt-3">
                Note to the creator (optional)
              </label>
              <textarea
                id="offer-note"
                rows={3}
                maxLength={NOTE_MAX}
                value={note}
                onChange={(e) => setDraft({ offerId: offer.id, note: e.target.value })}
                placeholder="e.g. timeline, product details..."
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-50"
              />
              <p className="text-[11px] text-gray-400">
                The creator gets a chat message about this offer. No deal is created yet.
              </p>
              <button
                onClick={send}
                disabled={sending}
                className="w-full py-2 bg-gray-900 text-white text-xs font-bold rounded-xl disabled:opacity-50"
              >
                {sending ? "Sending..." : "Message creator"}
              </button>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}
