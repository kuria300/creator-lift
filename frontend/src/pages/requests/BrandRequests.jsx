import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, LoaderCircle, Plus } from 'lucide-react'
import { toast } from 'react-toastify'
import { fetchMyRequests } from '../../services/brands/BrandDashboard'
import { getAuthErrorMessage } from '../../utilities/authError'
import BrandRequestCard from '../../components/brands/BrandRequestCard'
import NewRequestModal from '../../components/ui/NewRequestModal'

const TABS = [
  { value: '', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'closed', label: 'Closed' },
  { value: 'cancelled', label: 'Cancelled' },
]

/* every request the brand has posted, filtered by status on the server */
export default function BrandRequests() {
  const navigate = useNavigate()
  const [status, setStatus] = useState('')
  const [loaded, setLoaded] = useState({ status: null, rows: [] }) // rows belong to loaded.status; anything else = loading
  const [reloadKey, setReloadKey] = useState(0)
  const [showNewRequest, setShowNewRequest] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetchMyRequests(status)
      .then((rows) => !cancelled && setLoaded({ status, rows }))
      .catch((err) => {
        if (cancelled) return
        setLoaded({ status, rows: [] })
        toast.error(getAuthErrorMessage(err, "Could not load your requests."))
      })
    return () => { cancelled = true }
  }, [status, reloadKey])

  const reload = useCallback(() => setReloadKey((k) => k + 1), [])
  const loading = loaded.status !== status

  return (
    <section className="py-12 px-6">
      <div className="max-w-[1200px] mx-auto">
        <Link to="/dashboard" className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800 mb-6">
          <ArrowLeft className="w-4 h-4" /> Dashboard
        </Link>

        <div className="flex items-center justify-between flex-wrap gap-3 mb-6">
          <div>
            <h1 className="text-2xl font-extrabold text-gray-900">Your requests</h1>
            <p className="text-sm text-gray-400 mt-0.5">Every brief you have posted for creators</p>
          </div>
          <button onClick={() => setShowNewRequest(true)} className="flex items-center gap-2 px-4 py-2 bg-gray-900 text-white text-sm font-semibold rounded-xl hover:bg-gray-800 transition">
            <Plus className="w-4 h-4" /> Post request
          </button>
        </div>

        <div className="flex bg-gray-100 rounded-lg p-1 gap-2 w-fit mb-6 flex-wrap">
          {TABS.map((tab) => (
            <button
              key={tab.value}
              onClick={() => setStatus(tab.value)}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all ${
                status === tab.value ? "bg-white text-gray-900 shadow-sm" : "text-gray-400 hover:text-gray-600 border border-gray-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="flex justify-center py-16"><LoaderCircle className="animate-spin w-6 h-6 text-sky-500" /></div>
        ) : loaded.rows.length === 0 ? (
          <p className="text-gray-400 text-sm">No requests here yet.</p>
        ) : (
          <div className="space-y-3">
            {loaded.rows.map((request) => (
              <BrandRequestCard key={request.id} request={request} onReview={(r) => navigate(`/proposals?request=${r.id}`)} />
            ))}
          </div>
        )}
      </div>

      <NewRequestModal open={showNewRequest} onClose={() => setShowNewRequest(false)} onCreated={reload} />
    </section>
  )
}
