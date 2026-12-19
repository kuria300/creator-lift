import { CheckCircle2, MessageSquare, X } from 'lucide-react'

/* a proposal a creator sent on one of the brand's requests (dashboard + /proposals page) */
export default function ProposalCard({ proposal, chatting, onAccept, onMessage, onDecline }) {
  const { username, title, avatar_url, delivery_days, status, tags, proposed_price } = proposal
  const locked = status !== 'pending'
  const lockedTitle = locked ? `This proposal is already ${status}` : undefined

  return (
    <div className="bg-white rounded-xl border shadow-sm p-5 transition-all duration-300 border-gray-100 hover:shadow-md hover:border-blue-100">
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <img src={avatar_url} alt={username} className="w-12 h-12 rounded-xl object-cover border border-gray-100 flex-shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="font-extrabold text-gray-900">{username}</p>
              <span className="px-2 py-0.5 bg-gray-50 border border-gray-100 rounded-md text-[10px] font-bold text-gray-500 capitalize">{status}</span>
            </div>
            <p className="text-xs text-gray-400 font-medium">{tags.slice(0, 2).join(' & ')}</p>
            <p className="text-[11px] text-gray-400 mt-0.5 truncate">
              For: <span className="text-gray-600 font-medium">{title}</span>
            </p>
          </div>
        </div>

        <div className="flex gap-4 flex-shrink-0 items-center">
          <div className="text-center">
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Proposed Price</p>
            <p className="text-lg font-extrabold text-gray-900">{proposed_price}</p>
          </div>
          <div className="text-center">
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Delivery</p>
            <p className="text-lg font-extrabold text-gray-900">{delivery_days}</p>
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center gap-2 flex-wrap">
        <button
          onClick={() => onAccept(proposal)}
          disabled={locked}
          title={lockedTitle}
          className="flex items-center gap-1.5 px-4 py-2 bg-gray-900 text-white font-bold text-xs rounded-xl hover:bg-gray-800 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <CheckCircle2 className="w-3.5 h-3.5" /> Accept & Start Deal
        </button>
        <button
          onClick={() => onMessage(proposal)}
          disabled={chatting}
          className="flex items-center gap-1.5 px-4 py-2 bg-white border border-gray-200 text-gray-700 font-bold text-xs rounded-xl hover:bg-gray-50 transition-all disabled:opacity-60"
        >
          <MessageSquare className="w-3.5 h-3.5" /> {chatting ? "Opening..." : "Message"}
        </button>
        <button
          onClick={() => onDecline(proposal)}
          disabled={locked}
          title={lockedTitle}
          className="flex items-center gap-1.5 px-4 py-2 bg-white border border-gray-200 text-gray-400 font-bold text-xs rounded-xl hover:bg-red-50 hover:border-red-200 hover:text-red-500 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <X className="w-3.5 h-3.5" /> Decline
        </button>
      </div>
    </div>
  )
}
