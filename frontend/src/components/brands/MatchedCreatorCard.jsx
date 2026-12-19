import { MessageSquare, Sparkles } from 'lucide-react'

/* a creator ranked for the brand by shared specialities (dashboard + /matches page) */
export default function MatchedCreatorCard({ creator, messaging, onInvite, onMessage }) {
  const { username_profile, avatar_url, speciality_data, match_percent } = creator
  return (
    <div className="group bg-white rounded-xl shadow-sm hover:shadow-lg border border-gray-100 hover:border-blue-200 flex flex-col transition-all duration-200 p-6">
      <div className="flex items-center gap-3">
        <img
          src={avatar_url}
          alt={username_profile}
          className="w-12 h-12 rounded-xl object-cover border border-gray-100 group-hover:scale-105 transition-transform"
        />
        <div>
          <p className="font-extrabold text-gray-900 text-sm">{username_profile}</p>
          <p className="text-[11px] text-gray-400 font-medium">{speciality_data.slice(0, 2).join(' & ')}</p>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between my-4">
          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Match</span>
          <span className="text-xs font-extrabold text-blue-600 flex items-center gap-1">
            <Sparkles className="w-3 h-3" />
            {match_percent}%
          </span>
        </div>
        <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
          <div className="h-full bg-gradient-to-r from-blue-400 to-blue-600 rounded-full transition-all" style={{ width: `${match_percent}%` }} />
        </div>
      </div>

      <div className="flex flex-wrap gap-1 my-4">
        {speciality_data.map((tag) => (
          <span key={tag} className="px-2 py-0.5 bg-gray-50 border border-gray-100 text-gray-400 text-[9px] font-bold uppercase tracking-wider rounded-md">
            {tag}
          </span>
        ))}
      </div>

      <button
        onClick={() => onInvite(creator)}
        className="mt-auto w-full py-2 bg-white border border-blue-300 text-gray-700 font-bold text-xs rounded-xl hover:border-blue-500 transition-all"
      >
        Invite to Apply
      </button>
      <button
        onClick={() => onMessage(creator)}
        disabled={messaging}
        className="mt-2 w-full py-2 bg-gray-900 border border-gray-200 text-white font-bold text-xs rounded-xl hover:bg-gray-800 hover:border-gray-900 transition-all flex items-center justify-center gap-2"
      >
        <span>{messaging ? "Opening..." : "Message"}</span>
        <MessageSquare size={14} />
      </button>
    </div>
  )
}
