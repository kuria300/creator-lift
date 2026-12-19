import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'react-toastify'
import ConfirmDialog from '../payments/ConfirmDialog'
import { acceptProposal, rejectProposal, startConversationFromProposal } from '../../services/Sockets/AcceptMessages'
import { formatKES } from '../../utilities/format'

/*
  Accept / Decline / Message for a brand's proposals, shared by the dashboard and the /proposals page.
  onChanged runs after a decline so the caller can reload its list.
  Render `dialogs` once in the page; pass the handlers to each ProposalCard.
*/
export default function useProposalActions(onChanged) {
  const navigate = useNavigate()
  const [accepting, setAccepting] = useState(null) // proposal waiting for the accept confirm
  const [declining, setDeclining] = useState(null) // proposal waiting for the decline confirm
  const [chattingId, setChattingId] = useState(null)

  const openChat = async (proposal) => {
    if (chattingId) return // blocks double clicks
    setChattingId(proposal.id)
    try {
      const res = await startConversationFromProposal({ proposal_id: proposal.id })
      const id = res?.data?.id
      if (!id) throw new Error("No conversation id returned")
      navigate(`/message?c=${id}`)
    } catch (err) {
      console.error(err)
      toast.error("Could not open the chat. Please try again.")
    } finally {
      setChattingId(null)
    }
  }

  // ConfirmDialog shows the error itself if these throw
  const confirmAccept = async () => {
    const res = await acceptProposal(accepting.id)
    toast.success("Proposal accepted. The deal has started.")
    const conversationId = res?.data?.conversation_id
    navigate(conversationId ? `/message?c=${conversationId}` : '/deal')
  }

  const confirmDecline = async () => {
    await rejectProposal(declining.id)
    toast.success(`Declined ${declining.username}'s proposal.`)
    setDeclining(null)
    onChanged?.()
  }

  const dialogs = (
    <>
      {declining && (
        <ConfirmDialog
          title="Decline this proposal?"
          message={`${declining.username}'s proposal for "${declining.title}" will be marked declined. This can't be undone.`}
          confirmLabel="Decline"
          tone="red"
          onConfirm={confirmDecline}
          onClose={() => setDeclining(null)}
        />
      )}
      {accepting && (
        <ConfirmDialog
          title="Accept this proposal?"
          message={`${accepting.username} will start "${accepting.title}" for ${formatKES(accepting.proposed_price)}. A deal is created and the proposal is marked accepted.`}
          confirmLabel="Accept & start deal"
          onConfirm={confirmAccept}
          onClose={() => setAccepting(null)}
        />
      )}
    </>
  )

  return { chattingId, openChat, askAccept: setAccepting, askDecline: setDeclining, dialogs }
}
