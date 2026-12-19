import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'react-toastify'
import InviteCreatorModal from '../ui/InviteCreatorModal'
import { startConversation } from '../../services/Sockets/AcceptMessages'

/*
  Invite to Apply / Message for a matched creator, shared by the dashboard and the /matches page.
  onPostRequest opens the page's NewRequestModal (the invite modal offers it when there is no open request).
  Render `inviteModal` once in the page; pass the handlers to each MatchedCreatorCard.
*/
export default function useCreatorActions(onPostRequest) {
  const navigate = useNavigate()
  const [messagingId, setMessagingId] = useState(null)
  const [inviting, setInviting] = useState(null) // { id, name } of the creator being invited

  const message = async (creator) => {
    if (messagingId) return // blocks double clicks
    setMessagingId(creator.usersdata_id)
    try {
      const res = await startConversation({ creator_id: creator.usersdata_id })
      const id = res?.data?.id
      if (!id) throw new Error("No conversation id returned")
      navigate(`/message?c=${id}`)
    } catch (err) {
      console.error(err)
      toast.error("Could not open the chat. Please try again.")
    } finally {
      setMessagingId(null)
    }
  }

  const invite = (creator) => setInviting({ id: creator.usersdata_id, name: creator.username_profile })

  const inviteModal = <InviteCreatorModal creator={inviting} onClose={() => setInviting(null)} onPostRequest={onPostRequest} />

  return { messagingId, message, invite, inviteModal }
}
