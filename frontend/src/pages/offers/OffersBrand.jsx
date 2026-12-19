import React, { useEffect } from 'react'
import { useAuth } from '../../context/context'
import OfferDetailsModal from '../../components/ui/OfferDetailsModal'
import { useState } from 'react'
import { Plus, Search ,  Clock, ChevronRight, LoaderCircle} from 'lucide-react'
import { AllCreatorOffers } from '../../services/CreatorOffers'
import { fetchMyRequests } from '../../services/brands/BrandDashboard'
import RequestsTable from '../../components/brands/RequestsTable'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'react-toastify'
import { formatKES } from '../../utilities/format'
import NewRequestModal from '../../components/ui/NewRequestModal'
import OfferImage from '../../components/ui/OfferImage'
import Pager from '../../components/ui/Pager'

const OFFERS_PAGE_SIZE = 9


// brands don't own offers (creators do), so the second tab lists the brand's own requests
const tabs = ["Browse Offers", "My Requests"];
const check_btn =['All', 'Video', 'Photography', 'Tutorial', 'Social', 'Other']

const OffersBrand = () => {
  const {user, loading}= useAuth()

  const [searchParams] = useSearchParams()
  // ?tab=requests opens "My Requests" directly (dashboard "View more" under Active requests)
  const [active, setActive]=useState(() => searchParams.get('tab') === 'requests' ? 'My Requests' : 'Browse Offers')
  const [check, setCheck]=useState('All')
  const [page, setPage]=useState(1)
  const [search, setSearch]=useState('')

  const [allOffers, setAllOffers]= useState([])
  const [myRequests, setMyRequests]= useState(null) // null = not loaded yet (the table shows a loader)
  const [requestsVersion, setRequestsVersion]= useState(0) // bumped after posting a request to reload the tab
  const navigate = useNavigate()
  const [offerLoading, setOfferLoading]=useState(true)
  const [selectedOffer, setSelectedOffer]=useState(null)
  const [showNewRequest, setShowNewRequest]=useState(false)

  useEffect(()=>{
    if(!user) return
    const getOffers = async()=>{
     try{
      const data = await AllCreatorOffers()
      console.log(data.offers)
      setAllOffers(data.offers)
    }catch(err){
      toast.error('failed to fetch offers.Please try again!')
      console.error(err)
    }finally{
      setOfferLoading(false)
    }
    }

    getOffers()
  }, [user])


  useEffect(() => {
    if (active !== 'My Requests' || !user) return
    let cancelled = false
    fetchMyRequests()
      .then((rows) => !cancelled && setMyRequests(rows))
      .catch((err) => {
        console.error(err)
        if (cancelled) return
        setMyRequests([])
        toast.error('Failed to load your requests. Please try again!')
      })
    return () => { cancelled = true }
  }, [active, user, requestsVersion])  // re-runs when the tab opens or a request is posted

const byType = (item) => check === 'All' || item.content_type?.toLowerCase() === check.toLowerCase()
const needle = search.trim().toLowerCase()
const chooseOffers = allOffers.filter(byType)
  // search box: matches title, description, creator name and tags (case-insensitive)
  .filter((offer) => !needle || [offer.title, offer.description, offer.creator_username, ...(offer.tags ?? [])].some((v) => (v ?? '').toLowerCase().includes(needle)))
// 9 offers per page; clamp so a filter that shrinks the list never leaves us on an empty page
const offerPages = Math.max(1, Math.ceil(chooseOffers.length / OFFERS_PAGE_SIZE))
const offerPage = Math.min(page, offerPages)
const visibleOffers = chooseOffers.slice((offerPage - 1) * OFFERS_PAGE_SIZE, offerPage * OFFERS_PAGE_SIZE)

if (loading || offerLoading) return (
    <div className="flex items-center justify-center min-h-screen">
        <LoaderCircle className="animate-spin w-6 h-6 text-sky-500" />
    </div>
)

  
  return (
    <>
     <section className='py-12 px-6'>
        {/* <section className='max-w-[1300px] mx-auto flex flex-col sm:flex-row justify-between sm:items-center gap-4'> */}
        <div className="max-w-[1200px] mx-auto flex flex-col md:flex-row md:items-center justify-between gap-6 ">
           <div>
           <h1 className="text-3xl font-extrabold tracking-tight text-gray-900">
            Offers
            </h1>
            <p className="text-gray-500 mt-1">
            Browse brand requests or manage your listed micro-offers.
            </p>
         </div>

         <div className="flex sm:mt-4">
           <button onClick={() => setShowNewRequest(true)} className="flex items-center gap-2 px-4 py-2 bg-gray-900 text-white text-sm font-semibold rounded-xl hover:bg-gray-800 transition">
             <Plus className="w-4 h-4" />
             New Request
           </button>
        </div>

        </div>
    
        <div className='max-w-[1200px] mx-auto mt-6 flex gap-1 rounded-xl p-1 w-fit bg-gray-200'>
          {tabs.map((tab, i)=>(
            <button
            key={i}
            onClick={()=>{ setActive(tab); setPage(1) }}
            className={`px-4 py-2 rounded-lg text-sm font-bold ${
              active === tab ? "bg-gray-900 text-white" : "bg-gray-200 text-gray-500 border border-gray-200 hover:bg-gray-100"
            }`}
            >
            {tab}
            </button>
          ))}
        </div>

        <div className='max-w-[1200px] mx-auto py-10'>
          {/* offer search/type filters; My Requests has its own toolbar inside the table */}
          {active !== 'My Requests' && (
          <div className='flex flex-col sm:flex-row gap-4 items-start sm:items-center mb-8'>
            <div className='relative flex-1 max-w-sm'>
             <Search className='w-4 h-4 absolute left-3 top-3 text-gray-400'/>
             <input 
             type='search'
             value={search}
             onChange={(e) => { setSearch(e.target.value); setPage(1) }}
             aria-label="Search offers"
             placeholder='Search Offers...'
             className='w-full pl-9 pr-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-50 transition-all'
             />
            </div>

            <div className='flex gap-2 flex-1 sm:flex-none'>
              {check_btn.map((btn)=>(
                <button
                key={btn}
                onClick={()=>{ setCheck(btn); setPage(1) }}
                className={`px-4 py-2 rounded-lg text-xs font-bold tracking-wide ${
                 check === btn ? "bg-gray-900 text-white" : "bg-white text-gray-500 border border-gray-200 hover:bg-gray-100"
                }`}
                >
                {btn}
                </button>
              ))}
            </div>
          </div>
          )}
          {active === 'My Requests' ? (
            <RequestsTable
              requests={myRequests}
              onReview={(r) => navigate(`/proposals?request=${r.id}`)}
              onNew={() => setShowNewRequest(true)}
              onCancelled={() => setRequestsVersion((v) => v + 1)}
            />
          ) : (
            chooseOffers.length === 0 ? (
             <div className="text-center py-16">
              <p className="text-gray-400 text-sm">{needle ? `No offers match "${search.trim()}".` : 'No offers found.'}</p>
          </div>
            //  fields =['id', 'title', 'description', 'amount', 'delivery_days', 'status', 'image_url', 'tags', 'creator_username']
            ) : (
              <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {visibleOffers.map((offer) => (
                  <div
                    key={offer.id}
                    className="group bg-white rounded-xl border border-gray-100 overflow-hidden hover:shadow-lg hover:border-blue-100 transition-all duration-300"
                  >
                    {/* Image */}
                    <div className="relative h-44 bg-gray-100">
                      <OfferImage src={offer.image_url} alt={offer.title} className="w-full h-full" />
                      {/* type badge kept from mock structure */}
                      <div className="absolute top-3 left-3 px-2.5 py-1 bg-white/90 backdrop-blur-sm rounded-lg text-[10px] font-bold uppercase tracking-wider text-gray-700">
                        {offer.content_type || 'General'}
                      </div>
                      <div className="absolute top-3 right-3 px-2.5 py-1 bg-blue-600 text-white rounded-lg text-xs font-bold">
                        KSH.{formatKES(offer.amount)}
                      </div>
                    </div>

                    {/* Content */}
                    <div className="p-5 space-y-3">
                      <div>
                        <p className="text-xs text-blue-500 font-bold uppercase tracking-wider mb-1">
                          {offer.creator_username || 'Creator'}
                        </p>
                        <h3 className="font-bold text-gray-900 line-clamp-2 leading-snug group-hover:text-blue-600 transition-colors">
                          {offer.title}
                        </h3>
                      </div>

                      {/* Delivery */}
                      <div className="flex items-center gap-2 text-xs text-gray-400">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{offer.delivery_days} day{offer.delivery_days > 1 ? 's' : ''} delivery</span>
                      </div>

                      {/* Tags */}
                      <div className="flex flex-wrap gap-1.5">
                        {(offer.tags || []).map((tag) => (
                          <span
                            key={tag}
                            className="px-2 py-0.5 bg-gray-50 text-gray-400 text-[10px] font-bold uppercase tracking-wide rounded-md border border-gray-100"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>

                      <div className="pt-2">
                        <button onClick={() => setSelectedOffer(offer)} className="w-full py-2 rounded-lg bg-gray-300 text-gray-700 text-sm font-semibold transition-colors duration-300 group-hover:bg-gray-900 group-hover:text-white">
                          Apply Today
                          <ChevronRight className="w-4 h-4 inline-block transform transition-transform duration-300 group-hover:translate-x-2 ease-in-out" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <Pager page={offerPage} total={chooseOffers.length} pageSize={OFFERS_PAGE_SIZE} totalPages={offerPages} onChange={setPage} />
              </>
            )
          )}
        </div>
        </section>
      <NewRequestModal open={showNewRequest} onClose={() => setShowNewRequest(false)} onCreated={() => setRequestsVersion((v) => v + 1)} />
      <OfferDetailsModal
        offer={selectedOffer}
        onClose={() => setSelectedOffer(null)}
        canEnquire={selectedOffer?.status === 'active'}
      />
    </>
  )
}

export default OffersBrand