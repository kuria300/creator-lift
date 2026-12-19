import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, LoaderCircle } from 'lucide-react'
import { toast } from 'react-toastify'
import { fetchMatchedCreators } from '../../services/brands/BrandDashboard'
import { getAuthErrorMessage } from '../../utilities/authError'
import MatchedCreatorCard from '../../components/brands/MatchedCreatorCard'
import useCreatorActions from '../../components/brands/useCreatorActions'
import NewRequestModal from '../../components/ui/NewRequestModal'

/* every creator ranked for the brand by shared specialities (server orders by match) */
export default function BrandMatches() {
  const [creators, setCreators] = useState(null) // null = loading
  const [showNewRequest, setShowNewRequest] = useState(false)
  const { messagingId, message, invite, inviteModal } = useCreatorActions(() => setShowNewRequest(true))

  useEffect(() => {
    let cancelled = false
    fetchMatchedCreators()
      .then((rows) => !cancelled && setCreators(rows))
      .catch((err) => {
        if (cancelled) return
        setCreators([])
        toast.error(getAuthErrorMessage(err, "Could not load matched creators."))
      })
    return () => { cancelled = true }
  }, [])

  return (
    <section className="py-12 px-6">
      <div className="max-w-[1200px] mx-auto">
        <Link to="/dashboard" className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800 mb-6">
          <ArrowLeft className="w-4 h-4" /> Dashboard
        </Link>

        <div className="mb-6">
          <h1 className="text-2xl font-extrabold text-gray-900">Creators matched to your brand</h1>
          <p className="text-sm text-gray-400 mt-0.5">Ranked by how many of your specialities they share</p>
        </div>

        {creators === null ? (
          <div className="flex justify-center py-16"><LoaderCircle className="animate-spin w-6 h-6 text-sky-500" /></div>
        ) : creators.length === 0 ? (
          <p className="text-gray-400 text-sm">No creators matching your brand yet.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {creators.map((creator) => (
              <MatchedCreatorCard
                key={creator.id}
                creator={creator}
                messaging={messagingId === creator.usersdata_id}
                onInvite={invite}
                onMessage={message}
              />
            ))}
          </div>
        )}
      </div>

      {inviteModal}
      <NewRequestModal open={showNewRequest} onClose={() => setShowNewRequest(false)} />
    </section>
  )
}
