import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { toast } from "react-toastify"
import Modal from "./Modal"
import { fetchMyRequests } from "../../services/brands/BrandDashboard"
import { inviteCreator } from "../../services/Sockets/AcceptMessages"
import { getAuthErrorMessage } from "../../utilities/authError"

/*
  Brand invites a creator to send a proposal on one of its open requests.
  creator: { id (the creator's user id), name } or null when closed.
  The invite arrives as a chat message, so on success we open that chat.
*/
export default function InviteCreatorModal({ creator, onClose, onPostRequest }) {
  const navigate = useNavigate()
  // open requests stored with the creator they were loaded for; anything else counts as still loading
  const [loaded, setLoaded] = useState({ creator: null, requests: [] })
  const [picked, setPicked] = useState({ creator: null, requestId: "" })
  const [sending, setSending] = useState(false)

  useEffect(() => {
    if (!creator) return
    let cancelled = false
    fetchMyRequests("open")
      .then((rows) => !cancelled && setLoaded({ creator, requests: rows }))
      .catch((err) => {
        if (cancelled) return
        setLoaded({ creator, requests: [] })
        toast.error(getAuthErrorMessage(err, "Could not load your open requests."))
      })
    return () => { cancelled = true }
  }, [creator])

  const requests = loaded.creator === creator ? loaded.requests : null // null = loading
  const requestId = picked.creator === creator ? picked.requestId : ""
  const setRequestId = (value) => setPicked({ creator, requestId: value })

  const send = async () => {
    if (!requestId || sending) return
    setSending(true)
    try {
      const res = await inviteCreator(requestId, creator.id)
      toast.success(`Invite sent to ${creator.name}.`)
      onClose()
      navigate(`/message?c=${res.data.conversation_id}`)
    } catch (err) {
      toast.error(getAuthErrorMessage(err, "Could not send the invite. Please try again."))
    } finally {
      setSending(false)
    }
  }

  return (
    <Modal
      open={Boolean(creator)}
      onClose={onClose}
      locked={sending}
      title={`Invite ${creator?.name ?? ""} to apply`}
      subtitle="They get a chat message asking them to send a proposal."
    >
      {requests === null ? (
        <p className="text-sm text-gray-400">Loading your open requests...</p>
      ) : requests.length === 0 ? (
        <div className="space-y-3">
          <p className="text-sm text-gray-500">You have no open requests to invite them to.</p>
          {onPostRequest && (
            <button onClick={() => { onClose(); onPostRequest() }} className="px-4 py-2 bg-gray-900 text-white text-xs font-bold rounded-xl">
              Post a request
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <label htmlFor="invite-request" className="block text-xs font-bold text-gray-600">Request</label>
          <select id="invite-request" value={requestId} onChange={(e) => setRequestId(e.target.value)} className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm">
            <option value="">Choose an open request</option>
            {requests.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
          </select>
          <button onClick={send} disabled={!requestId || sending} className="w-full py-2 bg-gray-900 text-white text-xs font-bold rounded-xl disabled:opacity-50">
            {sending ? "Sending..." : "Send invite"}
          </button>
        </div>
      )}
    </Modal>
  )
}
