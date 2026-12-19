import React, { useCallback, useEffect, useState } from 'react'
import { CheckCircle, MessageSquare, Plus, TrendingUp, Users } from 'lucide-react'
import { useAuth } from '../../context/context'
import { Briefcase, DollarSign, ChevronRight, LoaderCircle} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { fetchBrandDashboard } from '../../services/brands/BrandDashboard'
import { formatKES, welcomeSummary } from '../../utilities/format'
import { toast } from 'react-toastify'
import NewRequestModal from '../../components/ui/NewRequestModal'
import { formatCompactMoney } from '../../utilities/escrow'
import BrandRequestCard from '../../components/brands/BrandRequestCard'
import ProposalCard from '../../components/brands/ProposalCard'
import MatchedCreatorCard from '../../components/brands/MatchedCreatorCard'
import ViewMoreLink from '../../components/brands/ViewMoreLink'
import useProposalActions from '../../components/brands/useProposalActions'
import useCreatorActions from '../../components/brands/useCreatorActions'


const colorStyles = {
  blue: "bg-blue-50 text-blue-600",
  green: "bg-green-100 text-green-600",
};




const DashboardBrand = () => {
  const {user , loading}= useAuth()
  const [filter, SetFilter] = useState('all')
  const [brandDash, setBrandDash] = useState(null)
  const [brandLoading, setBrandLoading]= useState(true)
  const [showNewRequest, setShowNewRequest] = useState(false)
  const navigate=useNavigate()


const fetchDash = useCallback(async()=>{
    try{

        const response = await fetchBrandDashboard()
        setBrandDash(response)

    }catch(err){
        toast.error('Failed to fetch data. Please try again!')
        console.error(err)
    }finally{
        setBrandLoading(false)
    }
}, [])

useEffect(()=>{
    if (!user) return
fetchDash()
}, [user, fetchDash])

  // shared with the /proposals and /matches pages
  const proposalActions = useProposalActions(fetchDash)
  const creatorActions = useCreatorActions(() => setShowNewRequest(true))

  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  if (loading || brandLoading) return (
      <div className="flex items-center justify-center min-h-screen">
          <LoaderCircle className="animate-spin w-6 h-6 text-sky-500" />
      </div>
  )

const { works, offers, requests, stats, summary, works_total, proposals_total, matches_total } = brandDash ?? {}

 // the dashboard only gets the latest 5 of each list; the full lists are on /requests, /proposals and /matches
 const visibleProposals = offers.filter((proposal) => filter === 'all' || proposal.status === filter)

const statsCards = [
  { id: 1, label: "Active Requests", value: works_total ?? works.length, icon: Briefcase, color: "blue" },
  { id: 2, label: "Proposals Received", value: proposals_total ?? offers.length, icon: Users, color: "blue"  },
  { id: 3, label: "Deals In Progress", value: stats.active_deals, icon: TrendingUp, color: "blue"  },
  { id: 4, label: "Total Spent", value: formatCompactMoney(stats.total_spent), title: formatKES(stats.total_spent), icon: DollarSign, color: "green" },
  { id: 5, label: "Completed Deals", value: stats.completed_deals ?? 0, icon: CheckCircle, color: "green" },
];

  return (
      <>
        {/* Welcome header */}
        <section className='py-8 px-4 sm:py-12 sm:px-6'>
          <div className="max-w-[1200px] mx-auto flex flex-col md:flex-row md:items-center justify-between gap-6 ">
            <div className='flex items-center gap-3'>
                <div>
                     <p className='text-[11px] sm:text-sm tracking-[0.2em] uppercase text-sky-500 mb-1.5 sm:mb-3'>
                        {days[new Date().getDay()]}, {months[new Date().getMonth()]} <span className='text-sm'>{new Date().getDate()}</span>
                    </p>
                    <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-gray-900 break-words">
                        Welcome back, {user.username || user.data.username}
                    </h1>
                    <p className="text-sm sm:text-base text-gray-500 mt-1">
                        {welcomeSummary(summary, 'brand')}
                    </p>
                </div>
            </div>
                <div className='flex gap-2 sm:gap-4 w-full sm:w-auto md:ml-auto'>
                    <Link
                        to='/message'
                        className='flex-1 sm:flex-none justify-center whitespace-nowrap flex items-center gap-2 px-3 sm:px-4 py-2.5 text-xs sm:text-sm bg-white text-gray-700 border border-gray-200 text-sm rounded-xl hover:bg-gray-100 transition-all'
                        >
                        <MessageSquare size={12}/>
                        Messages
                    </Link>
                    <button onClick={() => setShowNewRequest(true)} className="flex-1 sm:flex-none justify-center whitespace-nowrap flex items-center gap-2 px-3 sm:px-4 py-2 bg-gray-900 text-white text-xs sm:text-sm font-semibold rounded-xl hover:bg-gray-800 transition">
                        <Plus className="w-4 h-4" />
                        New Request
                    </button>
                </div>
          </div>
            <div className='max-w-[1200px] mx-auto grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mt-8 sm:mt-20'>
            {statsCards.map((card) => {
                const { id, label, value, title, color } = card
                const Icon = card.icon
                return (
                <div
                key={id}
                className='bg-white rounded-2xl border border-gray-100 shadow-sm p-3 sm:p-5 flex items-start gap-2 sm:gap-4 min-w-0'
                >
                <div className={`p-2 sm:p-2.5 rounded-xl flex-shrink-0 ${colorStyles[color]}`}>
                    <Icon size={14} />
                </div>
                <div className='min-w-0'>
                    <p className='text-[9px] sm:text-[10px] font-bold text-gray-400 uppercase tracking-wide sm:tracking-wider leading-tight'>
                    {label}
                    </p>
                    <p className='text-lg sm:text-2xl font-extrabold text-gray-900 mt-1 whitespace-nowrap' title={title}>
                    {value}
                    </p>
                </div>
                </div>
            )})}
            </div>

            <section className='max-w-[1200px] mx-auto '>
                <div className='flex items-center justify-between mb-4 mt-12'>
                    <h2 className='text-sm sm:text-[16px] font-extrabold text-gray-900 whitespace-nowrap'>
                        Your Active requests
                    </h2>
                    <button onClick={() => setShowNewRequest(true)} className='text-xs sm:text-[14px] whitespace-nowrap font-bold text-blue-500 flex items-center gap-1 transition-colors hover:text-blue-600'>
                      <Plus size={14}/>
                      Post request
                    </button>

                </div>
                  
                  {works.length === 0 ?( 
                     <p className="text-gray-400 text-sm">No requests yet.</p>
                  ): (
                <div className='space-y-3'> 
                      {works.map((request) => (
                        <BrandRequestCard key={request.id} request={request} onReview={(r) => navigate(`/proposals?request=${r.id}`)} />
                    ))}
                </div>
                 )}
                <ViewMoreLink to="/offer?tab=requests" shown={works.length} total={works_total} />
            </section>

            <section className='max-w-[1200px] mx-auto'>
                 <div className="flex items-center justify-between mb-4 flex-wrap gap-3 mt-12">
                    <div>
                        <h2 className="text-lg font-extrabold text-gray-900">Incoming Proposals</h2>
                        <p className="text-sm text-gray-400 mt-0.5">{summary?.pending_proposals ?? 0} pending review</p>
                    </div>
                       {/* fields = ['id','avatar_url','title', 'delivery_days','proposed_price', 'status', 'tags'] */}
                    <div className="flex items-center gap-1">
                    <div className="flex bg-gray-100 rounded-lg p-1 gap-2">
                        {["all", "pending"].map((tab) => (
                        <button
                            key={tab}
                            onClick={() => SetFilter(tab)}
                            className={`px-3 py-1.5 rounded-md text-xs font-bold capitalize transition-all ${
                            filter === tab
                                ? "bg-white text-gray-900 shadow-sm"
                                : "text-gray-400 hover:text-gray-600 border border-gray-200"
                            }`}
                        >
                            {tab}
                        </button>
                        ))}
                    </div>

                    <Link to='/proposals' className='group text-[12px] font-bold text-blue-500 flex items-center gap-1 transition-colors hover:text-blue-600'>
                      view Proposals
                      <ChevronRight size={12} className="self-center transition-transform group-hover:translate-x-1"/>
                    </Link>
                    </div>
                </div>

                <div className="space-y-4">
                    {visibleProposals.length === 0 && (
                      <p className="text-gray-400 text-sm">No proposals here yet.</p>
                    )}
                    {visibleProposals.map((proposal) => (
                      <ProposalCard
                        key={proposal.id}
                        proposal={proposal}
                        chatting={proposalActions.chattingId === proposal.id}
                        onAccept={proposalActions.askAccept}
                        onMessage={proposalActions.openChat}
                        onDecline={proposalActions.askDecline}
                      />
                    ))}
                </div>
                <ViewMoreLink to="/proposals" shown={offers.length} total={proposals_total} />
            </section>

            <section className='max-w-[1200px] mx-auto '>
                <div className='flex items-center justify-between mb-5 mt-12'>
                    <div>
                        <h2 className='text-lg font-extrabold text-gray-900'>Creators Matched to your brand</h2>
                        <p className='text-sm text-gray-400  mt-1'>Based on your content brief and past deals</p>

                    </div>
                    <Link
                    to="/browse"
                    className='group text-sm font-bold text-blue-500 hover:text-blue-600 flex items-baseline gap-1 transition-colors'
                    >
                        Browse All
                         <ChevronRight size={14} className="self-center transition-transform group-hover:translate-x-1" /> 
                    </Link>
                </div>

                {requests.length === 0 ? (
                  <p className="text-gray-400 text-sm text-center">No creators matching your brand yet.</p> 
                ): (
                <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4'>
                     
                    {requests.map((creator) => (
                      <MatchedCreatorCard
                        key={creator.id}
                        creator={creator}
                        messaging={creatorActions.messagingId === creator.usersdata_id}
                        onInvite={creatorActions.invite}
                        onMessage={creatorActions.message}
                      />
                    ))}

                </div>
                 )}
                <ViewMoreLink to="/matches" shown={requests.length} total={matches_total} />
            </section>
        </section>

        <NewRequestModal open={showNewRequest} onClose={() => setShowNewRequest(false)} onCreated={fetchDash} />

        {proposalActions.dialogs}
        {creatorActions.inviteModal}
      </>
  )
}

export default DashboardBrand