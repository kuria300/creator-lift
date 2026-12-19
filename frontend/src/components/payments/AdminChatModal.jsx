import { useEffect, useState } from "react"
import { LoaderCircle, Paperclip } from "lucide-react"
import Modal from "../ui/Modal"
import { fetchAdminConversation } from "../../services/Payments"
import { getAuthErrorMessage } from "../../utilities/authError"
import { formatDate } from "../../utilities/escrow"

/*
  Read-only view of the brand <-> creator chat so an admin can check what was agreed
  before settling a dispute. Admins can't send messages here.
  conversationId: string or null (null = closed)
*/
export default function AdminChatModal({ conversationId, onClose }) {
  // result is stored with the id it belongs to, so switching chats shows the loader instead of the old chat
  const [loaded, setLoaded] = useState({ id: null, chat: null, error: null })

  useEffect(() => {
    if (!conversationId) return
    let cancelled = false
    fetchAdminConversation(conversationId)
      .then((res) => !cancelled && setLoaded({ id: conversationId, chat: res.data, error: null }))
      .catch((err) => !cancelled && setLoaded({ id: conversationId, chat: null, error: getAuthErrorMessage(err, "Could not load this chat.") }))
    return () => { cancelled = true }
  }, [conversationId])

  const current = loaded.id === conversationId
  const chat = current ? loaded.chat : null
  const error = current ? loaded.error : null

  return (
    <Modal
      open={Boolean(conversationId)}
      onClose={onClose}
      title="Chat (read-only)"
      subtitle={chat ? `${chat.brand} and ${chat.creator}` : undefined}
    >
      {error ? (
        <p className="text-sm text-red-500">{error}</p>
      ) : !chat ? (
        <div className="flex justify-center py-6"><LoaderCircle className="w-5 h-5 animate-spin text-sky-500" /></div>
      ) : chat.messages.length === 0 ? (
        <p className="text-sm text-gray-400">No messages in this chat yet.</p>
      ) : (
        <div className="max-h-[55vh] overflow-y-auto space-y-3 pr-1">
          {chat.messages.map((m) => {
            const fromBrand = m.sender_username === chat.brand
            return (
              <div key={m.id} className={`flex ${fromBrand ? "justify-start" : "justify-end"}`}>
                <div className={`max-w-[80%] rounded-xl px-3 py-2 text-sm ${fromBrand ? "bg-gray-100 text-gray-800" : "bg-blue-50 text-blue-900"}`}>
                  <p className="text-[10px] font-bold text-gray-400 mb-0.5">{m.sender_username} · {formatDate(m.created_at)}</p>
                  {m.message && <p className="whitespace-pre-line break-words">{m.message}</p>}
                  {m.attachment_url && (
                    <a href={m.attachment_url} target="_blank" rel="noreferrer" className="mt-1 flex items-center gap-1 text-xs font-bold text-blue-600 hover:underline">
                      <Paperclip className="w-3 h-3" /> {m.attachment_type || "Attachment"}
                    </a>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </Modal>
  )
}
