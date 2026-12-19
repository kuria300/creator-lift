import React, { useEffect, useState } from 'react'
import { Instagram, Play, Send } from 'lucide-react'
import { useAuth } from '../../context/context'
import { ShoppingBag, Clock, Briefcase, ChevronRight, LoaderCircle} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'react-toastify'
import { fetchCreatorDashboard } from '../../services/CreatorDashboard'
import { sendProposal } from '../../services/CreatorListBrands'
import { formatKES, welcomeSummary } from '../../utilities/format'
import { getAuthErrorMessage } from '../../utilities/authError'
import Modal from '../../components/ui/Modal'
import OfferDetailsModal from '../../components/ui/OfferDetailsModal'
import ScrollArrows from '../../components/ui/ScrollArrows'
import useHorizontalScroll from '../../hooks/useHorizontalScroll'

const proposalInputClass = "w-full rounded-xl border border-gray-200 bg-gray-50 py-3 px-4 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-50"

const DashboardCreator = () => {
  const {user , loading}= useAuth()
  const [dashData, setDashData]= useState(null)
  const [dashLoading, setDashLoading] = useState(true)
  const [dashError, setDashError]= useState(null)
  const [proposalFor, setProposalFor] = useState(null) // matched request the proposal modal is open for
  const [proposalForm, setProposalForm] = useState({ proposed_price: '', delivery_days: '' })
  const [proposalError, setProposalError] = useState('')
  const [submittingProposal, setSubmittingProposal] = useState(false)
  const [proposedIds, setProposedIds] = useState([])
  const [selectedOffer, setSelectedOffer] = useState(null) // offer the details modal is open for
  const offersRow = useHorizontalScroll()
  const requestsRow = useHorizontalScroll()
  const navigate = useNavigate()

  const openProposal = (req) => {
    setProposalFor(req)
    setProposalForm({ proposed_price: req.amount ?? '', delivery_days: '' })
    setProposalError('')
  }

  // same validation and payload as Send Proposal on the brand detail page
  const submitProposal = async (e) => {
    e.preventDefault()
    const price = Number(proposalForm.proposed_price)
    const days = Number(proposalForm.delivery_days)
    if (!(price > 0) || !Number.isInteger(days) || days < 1) {
      setProposalError("Enter a price above 0 and delivery days of at least 1.")
      return
    }
    setSubmittingProposal(true)
    setProposalError('')
    try {
      await sendProposal({ request_id: proposalFor.id, proposed_price: price.toFixed(2), delivery_days: days })
      setProposedIds((prev) => [...prev, proposalFor.id])
      setProposalFor(null)
      toast.success("Proposal sent.")
    } catch (err) {
      setProposalError(getAuthErrorMessage(err, "Failed to send proposal. Please try again later."))
    } finally {
      setSubmittingProposal(false)
    }
  }

  useEffect(()=>{
   console.log(user)
  }, [])

  useEffect(() => {
      if (!user) return
      const load = async () => {
          try {
              const data = await fetchCreatorDashboard()
              setDashData(data)
          } catch (err) {
              setDashError('Failed to load dashboard')
              console.error(err)
          } finally {
              setDashLoading(false)
          }
      }
      load()
  }, [user])

  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  if (loading || dashLoading) return (
      <div className="flex items-center justify-center min-h-screen">
          <LoaderCircle className="animate-spin w-6 h-6 text-sky-500" />
      </div>
  )

  const { works, offers, requests, summary } = dashData ?? []

  return (
      <>
        {/* Welcome header */}
        <section className='py-6 px-4 sm:py-12 sm:px-6'>
          <div className="max-w-[1200px] mx-auto">
            <p className='text-[11px] sm:text-sm tracking-[0.2em] uppercase text-sky-500 mb-1.5 sm:mb-3'>
              {days[new Date().getDay()]}, {months[new Date().getMonth()]} <span className='text-sm'>{new Date().getDate()}</span>
            </p>
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-gray-900 break-words">
              Welcome back, {user.username || user.data.username}
            </h1>
            <p className="text-sm sm:text-base text-gray-500 mt-1">
              {welcomeSummary(summary, 'creator')}
            </p>
          </div>
        </section>

        {dashError && <p className="text-red-500 p-8">{dashError}</p>}

        <div className='space-y-4 sm:space-y-14 pb-2'>

          {/* Your Work Section */}
          <section className='py-6 px-4 sm:py-12 sm:px-6'>
            <div className="max-w-[1200px] mx-auto">
              <div className="flex items-center justify-between gap-3 mb-4 sm:mb-8">
                <h2 className="text-xl sm:text-3xl font-bold text-gray-900 tracking-tight whitespace-nowrap">
                  Your Work
                </h2>

                <button onClick={() => navigate('/portfolio')} className="text-xs sm:text-sm whitespace-nowrap font-semibold text-blue-600 hover:text-blue-700 transition-colors">
                  View All
                </button>
              </div>

              {works.length === 0 ? (
                <p className="text-gray-400 text-sm">No portfolio items yet.</p>
              ) : (
                <div className='flex overflow-x-auto scrollbar-hide -mx-4 px-4 sm:-mx-6 sm:px-6 pb-4 sm:pb-6 gap-4 sm:gap-6'>
                  {works.map((item) => (
                    <div
                      key={item.id}
                      className='flex-shrink-0 w-[240px] sm:w-[280px] bg-white rounded-xl border border-gray-100 overflow-hidden group hover:shadow-lg transition-all duration-300'
                    >
                      <div className="relative h-[160px] sm:h-[200px] bg-gray-100 overflow-hidden">
                        {item.thumbnail_url
                            ? <img src={item.thumbnail_url} alt={item.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                            : <div className="w-full h-full flex items-center justify-center text-gray-400 text-sm">No image</div>
                        }
                        <div className="absolute top-3 left-3 px-2 py-1 bg-white/90 rounded-lg text-[10px] font-bold uppercase tracking-wide text-gray-900 flex items-center gap-1.5 shadow-sm">
                          {item.platform === 'Instagram' ? <Instagram size={12} /> : <Play size={12} />}
                          {item.platform}
                        </div>
                      </div>

                      <div className='p-4 space-y-2'>
                        <h3 className='font-bold group-hover:text-blue-500 transition-colors text-gray-900 line-clamp-1'>
                          {item.title}
                        </h3>
                        <p className="text-sm text-gray-500 line-clamp-1 italic">
                          "{item.description}"
                        </p>

                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {item.tags.map((tag) => (
                            <span
                              key={tag}
                              className="px-2 py-1 bg-gray-50 text-gray-400 text-[10px] font-semibold uppercase tracking-wider rounded-md border border-gray-100"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Your Offers Section */}
          <section className="py-6 px-4 sm:py-12 sm:px-6">
            <div className="max-w-[1200px] mx-auto">

              <div className="flex items-center justify-between gap-3 mb-4 sm:mb-8">
                <h2 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight whitespace-nowrap">
                  Your Offers
                </h2>

                <div className="flex items-center gap-4">
                  <button onClick={() => navigate('/offer')} className="text-xs sm:text-sm whitespace-nowrap font-semibold text-blue-600 hover:text-blue-700 transition-colors">
                    Manage Offers
                  </button>
                  {/* phones swipe the row; arrows from sm up keep the header from overflowing */}
                  {offers.length > 0 && <ScrollArrows scroller={offersRow} label="offers" className="hidden sm:flex" />}
                </div>
              </div>

              {offers.length === 0 ? (
                <p className="text-gray-400 text-sm">No offers yet. Create your first offer.</p>
              ) : (
                <div ref={offersRow.ref} className="flex overflow-x-auto scrollbar-hide -mx-4 px-4 sm:-mx-6 sm:px-6 pb-4 gap-4 snap-x">
                  {offers.map((offer) => (
                    <div key={offer.id} className="flex-shrink-0 w-[260px] sm:w-[280px] snap-start group bg-white rounded-xl border border-gray-100 p-4 sm:p-6 shadow-sm hover:shadow-lg hover:border-blue-100 transition-all duration-300">
                      <div className="space-y-4">
                        <div className="flex items-start justify-between">
                          <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl group-hover:scale-110 transition-transform">
                            <ShoppingBag className="w-5 h-5" />
                          </div>
                          <div className="text-lg sm:text-xl font-bold text-gray-900 whitespace-nowrap">{formatKES(offer.amount)}</div>
                        </div>
                        <div className="space-y-1">
                          <h3 className="font-bold text-gray-900 line-clamp-2 group-hover:text-blue-600 transition-colors">{offer.title}</h3>
                          <div className="flex items-center gap-2 text-xs text-gray-500">
                            <Clock className="w-3.5 h-3.5" />
                            <span>{offer.delivery_days} day{offer.delivery_days > 1 ? 's' : ''} delivery</span>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5 pt-2">
                          {offer.tags.map((tag, i) => (
                            <span key={i} className="px-2 py-0.5 bg-gray-50 text-gray-400 text-[10px] font-bold uppercase tracking-wider rounded-md border border-gray-100">{tag}</span>
                          ))}
                        </div>
                        <button onClick={() => setSelectedOffer(offer)} className="w-full py-2.5 bg-gray-50 text-gray-900 font-bold text-xs uppercase tracking-widest rounded-xl hover:bg-gray-900 hover:text-white transition-all duration-300">
                          Select Offer
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

            </div>
          </section>

          {/* Matched Requests Section */}
          <section className="py-6 px-4 sm:py-12 sm:px-6">
            <div className="max-w-[1200px] mx-auto">

              <div className="flex items-center justify-between gap-3 mb-4 sm:mb-8">
                <h2 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight whitespace-nowrap">
                  Matched Requests
                </h2>

                <div className="flex items-center gap-4">
                  <Link
                    to="/browse"
                    className="text-xs sm:text-sm whitespace-nowrap font-semibold text-blue-600 hover:text-blue-700 transition-colors"
                  >
                    View All Matches
                  </Link>
                  {requests.length > 0 && <ScrollArrows scroller={requestsRow} label="matched requests" className="hidden sm:flex" />}
                </div>
              </div>

              {requests.length === 0 ? (
                <p className="text-gray-400 text-sm">No open requests right now.</p>
              ) : (
                <div ref={requestsRow.ref} className="flex overflow-x-auto scrollbar-hide -mx-4 px-4 sm:-mx-6 sm:px-6 pb-4 gap-4 sm:gap-6 snap-x">
                  {requests.map((req) => (
                    <div key={req.id} className="flex-shrink-0 w-[280px] sm:w-[320px] snap-start flex flex-col group bg-white rounded-xl border border-gray-100 p-4 sm:p-6 shadow-sm hover:shadow-lg transition-all duration-300">
                      <div className="flex items-start justify-between mb-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 flex-shrink-0 bg-gray-50 rounded-lg flex items-center justify-center border border-gray-100">
                            <Briefcase className="w-5 h-5 text-gray-400" />
                          </div>
                          <span className="font-bold text-gray-900 truncate">{req.brand}</span>
                        </div>
                        <div className="flex-shrink-0 whitespace-nowrap px-2.5 py-1 bg-green-50 text-green-700 text-xs font-bold rounded-lg border border-green-100 flex items-center gap-1.5">
                          {formatKES(req.amount)}
                        </div>
                      </div>
                      <p className="text-sm text-gray-600 leading-relaxed mb-6 line-clamp-3">{req.description}</p>
                      <div className="flex flex-wrap gap-1.5 pt-2 border-t border-gray-50">
                        {req.tags.map((tag, idx) => (
                          <span key={idx} className="px-2 py-0.5 bg-gray-50 text-gray-400 text-[10px] font-bold uppercase tracking-wider rounded-md border border-gray-100">{tag}</span>
                        ))}
                      </div>
                      {proposedIds.includes(req.id) ? (
                        <p className="w-full mt-6 py-2.5 bg-green-50 text-green-600 font-bold text-xs uppercase tracking-widest rounded-xl border border-green-100 text-center">
                          Proposal sent
                        </p>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openProposal(req)}
                          className="w-full mt-6 py-2.5 bg-white text-gray-900 font-bold text-xs uppercase tracking-widest rounded-xl border border-gray-200 hover:bg-gray-50 transition-all flex items-center justify-center gap-2 group-hover:bg-blue-600 group-hover:text-white group-hover:border-blue-600"
                        >
                          Send Proposal <ChevronRight className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

        </div>

        <Modal
          open={Boolean(proposalFor)}
          onClose={() => setProposalFor(null)}
          locked={submittingProposal}
          title="Send Proposal"
          subtitle={proposalFor ? `${proposalFor.brand} · budget ${formatKES(proposalFor.amount)}` : undefined}
        >
          <form onSubmit={submitProposal} noValidate className="space-y-5">
            {proposalError && <p className="text-xs text-red-500 bg-red-50 border border-red-200 rounded-md px-3 py-2">{proposalError}</p>}
            <label className="block">
              <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-gray-500">Your price (KES)</span>
              <input type="number" min="1" step="0.01" required value={proposalForm.proposed_price}
                onChange={(e) => setProposalForm((prev) => ({ ...prev, proposed_price: e.target.value }))}
                className={proposalInputClass} />
            </label>
            <label className="block">
              <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-gray-500">Delivery days</span>
              <input type="number" min="1" step="1" required value={proposalForm.delivery_days}
                onChange={(e) => setProposalForm((prev) => ({ ...prev, delivery_days: e.target.value }))}
                className={proposalInputClass} />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setProposalFor(null)} disabled={submittingProposal}
                className="px-4 py-2.5 bg-white border border-gray-200 text-gray-700 font-bold text-sm rounded-xl hover:bg-gray-50 disabled:opacity-40">
                Cancel
              </button>
              <button type="submit" disabled={submittingProposal}
                className="flex items-center gap-2 px-5 py-2.5 bg-gray-900 text-white text-sm font-semibold rounded-xl hover:bg-gray-800 disabled:opacity-40">
                {submittingProposal ? <LoaderCircle className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Send
              </button>
            </div>
          </form>
        </Modal>
        <OfferDetailsModal offer={selectedOffer} onClose={() => setSelectedOffer(null)} />
      </>
  )
}

export default DashboardCreator