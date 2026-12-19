import { ChevronRight, Clock, DollarSign, Instagram, Play, Users } from 'lucide-react'

const tagStyles = [
  "bg-blue-50 text-blue-600 border-blue-100",
  "bg-purple-50 text-purple-600 border-purple-100",
  "bg-amber-50 text-amber-600 border-amber-100",
]

/* one of the brand's own requests (dashboard "Your Active requests" + the /requests page) */
export default function BrandRequestCard({ request, onReview }) {
  const { platform, status, title, amount, deadline, num_proposals, tags } = request
  return (
    <div className="group bg-white rounded-xl border border-gray-100 shadow-sm p-5 flex flex-col sm:flex-row sm:items-center gap-4 hover:shadow-md hover:border-blue-100 transition-all">
      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2 mb-1.5">
          {/* this request's own tags, one chip each */}
          {tags.map((tag, i) => (
            <span key={tag} className={`px-2.5 py-0.5 rounded-lg text-[10px] font-bold border ${tagStyles[i % tagStyles.length]}`}>
              {tag}
            </span>
          ))}
          {platform && (
            <span className="flex items-center gap-1 px-2 py-0.5 bg-gray-50 border border-gray-100 rounded-lg text-[10px] font-bold text-gray-500">
              {platform === 'instagram' ? <Instagram className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span className="capitalize">{platform}</span>
            </span>
          )}
          <span className="flex items-center gap-1 text-[10px] text-gray-400">
            <span className="w-1.5 h-1.5 bg-green-400 rounded-full" />
            {status}
          </span>
        </div>

        <p className="font-bold text-gray-900">{title}</p>

        <div className="flex flex-wrap gap-4 mt-1.5">
          <span className="flex items-center gap-1 text-xs text-gray-400">
            <DollarSign className="w-3 h-3" />
            <span className="font-bold text-gray-700">{amount}</span>
          </span>
          <span className="flex items-center gap-1 text-xs text-gray-400">
            <Clock className="w-3 h-3" />
            Due {deadline}
          </span>
          <span className="flex items-center gap-1 text-xs text-gray-400">
            <Users className="w-3 h-3" />
            <span className="font-bold text-purple-600">{num_proposals} proposals</span>
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-shrink-0">
        <div className="text-center px-4 py-2 bg-purple-50 border border-purple-100 rounded-lg">
          <p className="text-xl font-extrabold text-purple-600">{num_proposals}</p>
          <p className="text-[9px] font-bold text-purple-400 uppercase tracking-wider">Proposals</p>
        </div>
        <button onClick={() => onReview(request)} className="flex items-center gap-1.5 px-4 py-2.5 bg-white border border-gray-200 text-gray-700 font-bold text-sm rounded-xl hover:bg-gray-50 transition-all">
          Review <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  )
}
