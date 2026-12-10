import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowUpRight, Briefcase, CheckCircle2, ChevronLeft, ChevronRight, Clock, DollarSign, LoaderCircle, MessageSquare, Play, Send, Star } from "lucide-react";
import { toast } from "react-toastify";
import { useAuth } from "../../context/context";
import { fetchBrandDetail, sendProposal } from "../../services/CreatorListBrands";
import { formatKES } from "../../utilities/format";

const tabs = ['Open Requests', 'About']

export default function Brandsdetail(){
  const { id } = useParams()
  const { user, loading, role } = useAuth()
  const [detail, setDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(true)
  const [active, setActive] = useState(tabs[0])
  const [proposedIds, setProposedIds] = useState([])
  // the request whose proposal form is open, and that form's values
  const [openFormId, setOpenFormId] = useState(null)
  const [form, setForm] = useState({ proposed_price: '', delivery_days: '' })
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!user) return;

    const getBrand = async()=>{
      try{
        const data = await fetchBrandDetail(id)
        setDetail(data)
        setProposedIds(data.proposed_request_ids)
      }catch(err){
        console.error(err)
        toast.error(err.response?.data?.error || "Failed to fetch brand. Please try again later.")
      }finally{
        setDetailLoading(false)
      }
    }

    getBrand()
  }, [user, id])

  const openForm = (request) => {
    setOpenFormId(request.id)
    setForm({ proposed_price: request.amount ?? '', delivery_days: '' })
  }

  const handleSubmit = async (e, requestId) => {
    e.preventDefault()
    const price = Number(form.proposed_price)
    const days = Number(form.delivery_days)

    if (!(price > 0) || !Number.isInteger(days) || days < 1) {
      toast.error("Enter a price above 0 and delivery days of at least 1.")
      return
    }

    setSubmitting(true)
    try{
      await sendProposal({ request_id: requestId, proposed_price: price.toFixed(2), delivery_days: days })
      setProposedIds((prev) => [...prev, requestId])
      setOpenFormId(null)
      toast.success("Proposal sent.")
    }catch(err){
      toast.error(err.response?.data?.error || "Failed to send proposal. Please try again later.")
    }finally{
      setSubmitting(false)
    }
  }

  if (loading || detailLoading) return (
    <div className="flex items-center justify-center flex-col gap-4 min-h-screen">
        <p>fetching data...</p>
        <LoaderCircle className="animate-spin w-6 h-6 text-sky-500" />
    </div>
  )

  if (!detail) return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 text-gray-400">
      <Briefcase className="w-12 h-12 opacity-20" />
      <p className="font-bold text-gray-500">Brand not found.</p>
      <Link to="/browse" className="text-sm text-blue-500 hover:underline flex items-center gap-1">
        <ChevronLeft className="w-4 h-4" /> Back to Brands
      </Link>
    </div>
  )

  const { brand, stats, requests } = detail
  const isCreator = role === 'creator'

  const statsCards = [
    { id: 1, label: "Avg Budget", value: formatKES(stats.avg_budget), icon: DollarSign },
    { id: 2, label: "Total Campaigns", value: stats.total_deals ?? 0, icon: Briefcase },
    { id: 3, label: "Open Requests", value: stats.open_requests ?? 0, icon: ArrowUpRight },
  ]

  return(
    <section className='max-w-[1200px] mx-auto py-12 px-6'>
      {/* Cover banner: the brand's avatar (no separate cover image in the models) */}
      <div className="relative h-56 md:h-72 rounded-2xl bg-gray-200 overflow-hidden">
        {brand.brand_avatarUrl && (
          <img src={brand.brand_avatarUrl} alt={brand.username} className="w-full h-full object-cover" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent" />

        <Link
          to="/browse"
          className="absolute top-5 left-5 flex items-center gap-1.5 px-3 py-1.5 bg-white/90 backdrop-blur-sm rounded-lg text-xs font-bold text-gray-700 hover:bg-white transition-colors shadow-sm"
        >
          <ChevronLeft className="w-3.5 h-3.5" /> All Brands
        </Link>

        {detail.match_percent !== null && (
          <div className="absolute top-5 right-5 flex items-center gap-1.5 px-3 py-1.5 bg-white/95 backdrop-blur-sm rounded-lg text-xs font-bold text-gray-700 shadow-sm">
            <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
            {detail.match_percent}% match
          </div>
        )}
      </div>

      {/* Profile header */}
      <div className="relative -mt-10 mx-4 sm:mx-6 bg-white rounded-2xl border border-gray-100 shadow-sm p-6 flex flex-col sm:flex-row sm:items-center gap-5">
        {brand.brand_avatarUrl ? (
          <img src={brand.brand_avatarUrl} alt={brand.username} className="w-20 h-20 rounded-2xl object-cover border border-gray-100 shadow-sm flex-shrink-0" />
        ) : (
          <div className="w-20 h-20 rounded-2xl bg-green-200 text-green-600 flex items-center justify-center text-2xl font-extrabold border border-green-200 shadow-sm flex-shrink-0">
            {(brand.username || '?').charAt(0).toUpperCase()}
          </div>
        )}

        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <h1 className="text-3xl font-extrabold tracking-tight text-gray-900">{brand.username}</h1>
            {stats.open_requests > 0 && (
              <span className="flex items-center gap-1 px-2.5 py-0.5 bg-green-50 text-green-600 border border-green-100 rounded-full text-[10px] font-bold">
                <span className="w-1.5 h-1.5 bg-green-400 rounded-full animate-pulse" />
                {stats.open_requests} Open Requests
              </span>
            )}
          </div>
          {brand.speciality_tags.length > 0 && (
            <p className="text-sm font-medium text-gray-500">{brand.speciality_tags.join(" · ")}</p>
          )}
        </div>

        <div className="flex gap-2 flex-shrink-0">
          <Link
            to="/message"
            className="flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-200 text-gray-700 font-bold text-sm rounded-xl hover:bg-gray-50 transition-all"
          >
            <MessageSquare className="w-4 h-4" /> Message
          </Link>
          {isCreator && (
            <button
              onClick={() => setActive(tabs[0])}
              className="flex items-center gap-2 px-5 py-2.5 bg-gray-900 text-white font-bold text-sm rounded-xl hover:bg-gray-800 transition-all"
            >
              <Send className="w-4 h-4" /> Send Proposal
            </button>
          )}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-5">
        {statsCards.map((card) => {
          const Icon = card.icon
          return (
            <div key={card.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 flex items-start gap-4">
              <div className="p-2.5 rounded-xl flex-shrink-0 bg-blue-50 text-blue-600">
                <Icon size={14} />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider leading-tight">{card.label}</p>
                <p className="text-2xl font-extrabold text-gray-900 mt-1">{card.value}</p>
              </div>
            </div>
          )
        })}
      </div>

      {/* Tabs */}
      <div className="mt-6 flex gap-1 rounded-xl p-1 w-fit bg-gray-200">
        {tabs.map((tab) => (
          <button
            key={tab}
            onClick={() => setActive(tab)}
            className={`px-4 py-2 rounded-lg text-sm font-bold ${
              active === tab ? "bg-gray-900 text-white" : "bg-gray-200 text-gray-500 border border-gray-200 hover:bg-gray-100"
            }`}
          >
            {tab === tabs[0] ? `${tab} (${requests.length})` : tab}
          </button>
        ))}
      </div>

      <div className="py-6">
        {active === tabs[0] && (
          requests.length === 0 ? (
            <p className="text-gray-400 text-sm">No open requests right now.</p>
          ) : (
            <div className="space-y-3">
              {requests.map((request) => (
                <div
                  key={request.id}
                  className="group bg-white rounded-xl border border-gray-100 shadow-sm p-5 hover:shadow-md hover:border-blue-100 transition-all"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1.5">
                        {request.tags.length > 0 && (
                          <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-bold border bg-blue-50 text-blue-600 border-blue-100">
                            {request.tags.slice(0, 2).join(' & ')}
                          </span>
                        )}
                        {request.platform && (
                          <span className="flex items-center gap-1 px-2 py-0.5 bg-gray-50 border border-gray-100 rounded-lg text-[10px] font-bold text-gray-500">
                            <Play className="w-3 h-3" />
                            {request.platform}
                          </span>
                        )}
                      </div>

                      <p className="font-bold text-gray-900 group-hover:text-blue-600 transition-colors">{request.title}</p>
                      {request.description && (
                        <p className="text-sm text-gray-500 mt-1 line-clamp-2">{request.description}</p>
                      )}

                      <div className="flex flex-wrap gap-4 mt-1.5">
                        {request.amount && (
                          <span className="flex items-center gap-1 text-xs text-gray-400">
                            <DollarSign className="w-3.5 h-3.5" />
                            <span className="font-bold text-gray-700">{formatKES(request.amount)}</span>
                          </span>
                        )}
                        {request.deadline && (
                          <span className="flex items-center gap-1 text-xs text-gray-400">
                            <Clock className="w-3.5 h-3.5" />
                            Due {new Date(request.deadline).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                    </div>

                    {isCreator && (
                      <div className="flex gap-2 flex-shrink-0">
                        {proposedIds.includes(request.id) ? (
                          <span className="flex items-center gap-1.5 px-5 py-2.5 bg-green-50 text-green-600 border border-green-100 font-bold text-sm rounded-xl">
                            <CheckCircle2 className="w-4 h-4" /> Proposed
                          </span>
                        ) : openFormId !== request.id && (
                          <button
                            onClick={() => openForm(request)}
                            className="flex items-center gap-2 px-5 py-2.5 bg-gray-900 text-white font-bold text-sm rounded-xl hover:bg-gray-800 transition-all"
                          >
                            Send Proposal <ChevronRight className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {isCreator && openFormId === request.id && !proposedIds.includes(request.id) && (
                    <form onSubmit={(e) => handleSubmit(e, request.id)} className="mt-4 pt-4 border-t border-gray-50 flex flex-col sm:flex-row sm:items-end gap-3">
                      <label className="flex flex-col gap-1 text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                        Your price (KES)
                        <input
                          type="number"
                          min="1"
                          step="0.01"
                          required
                          value={form.proposed_price}
                          onChange={(e) => setForm((prev) => ({ ...prev, proposed_price: e.target.value }))}
                          className="px-3 py-2 bg-white border border-gray-200 rounded-xl text-sm text-gray-900 font-normal normal-case tracking-normal outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-50"
                        />
                      </label>
                      <label className="flex flex-col gap-1 text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                        Delivery days
                        <input
                          type="number"
                          min="1"
                          step="1"
                          required
                          value={form.delivery_days}
                          onChange={(e) => setForm((prev) => ({ ...prev, delivery_days: e.target.value }))}
                          className="px-3 py-2 bg-white border border-gray-200 rounded-xl text-sm text-gray-900 font-normal normal-case tracking-normal outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-50"
                        />
                      </label>
                      <div className="flex gap-2">
                        <button
                          type="submit"
                          disabled={submitting}
                          className="flex items-center gap-2 px-5 py-2.5 bg-gray-900 text-white font-bold text-sm rounded-xl hover:bg-gray-800 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          {submitting ? <LoaderCircle className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Send
                        </button>
                        <button
                          type="button"
                          onClick={() => setOpenFormId(null)}
                          className="px-4 py-2.5 bg-white border border-gray-200 text-gray-700 font-bold text-sm rounded-xl hover:bg-gray-50 transition-all"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              ))}
            </div>
          )
        )}

        {active === tabs[1] && (
          <div className="grid md:grid-cols-3 gap-6">
            <div className="md:col-span-2 space-y-6">
              <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-6">
                <h3 className="font-bold text-gray-900 mb-3">About {brand.username}</h3>
                <p className="text-sm text-gray-600 leading-relaxed">{brand.bio || "This brand hasn't added a bio yet."}</p>
              </div>

              <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-6">
                <h3 className="font-bold text-gray-900 mb-4">Content They Want</h3>
                {brand.speciality_tags.length === 0 ? (
                  <p className="text-gray-400 text-sm">No specialities listed.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {brand.speciality_tags.map((tag) => (
                      <span key={tag} className="px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-sm font-bold text-gray-600">
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-5 h-fit">
              <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Details</h4>
              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-gray-400">Avg Budget</span>
                  <span className="font-bold text-gray-700">{formatKES(stats.avg_budget)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-400">Campaigns Run</span>
                  <span className="font-bold text-gray-700">{stats.total_deals ?? 0}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-400">Completed</span>
                  <span className="font-bold text-gray-700">{stats.completed_deals ?? 0}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-400">Active Deals</span>
                  <span className="font-bold text-gray-700">{brand.active_deals ?? 0}</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
