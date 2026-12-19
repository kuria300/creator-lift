import React, { useEffect } from 'react'
import { useAuth } from '../../context/context'
import { useState } from 'react'
import { formatCompactMoney, formatMoney } from '../../utilities/escrow'
import { LoaderCircle } from "lucide-react";
import DealsTable from '../../components/deals/DealsTable'
import { fetchBrandDeals } from '../../services/brands/BrandDashboard';
import { startConversationFromDeal } from '../../services/Sockets/AcceptMessages';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify'

const DealsBrand = () => {
    const {user, loading}= useAuth()

    const [deal, setDeal]=useState([])
    const [dealLoading, setDealLoading] = useState(true)
    const [openingDealId, setOpeningDealId] = useState(null)
    const navigate = useNavigate()

    // opens (or creates) the chat for this deal, same flow as Message on the dashboard
    const openDealChat = async (dealId) => {
      if (openingDealId) return
      setOpeningDealId(dealId)
      try {
        const res = await startConversationFromDeal({ deal_id: dealId })
        const id = res?.data?.id
        if (!id) throw new Error("No conversation id returned")
        navigate(`/message?c=${id}`)
      } catch (err) {
        console.error(err)
        toast.error("Could not open the chat. Please try again.")
      } finally {
        setOpeningDealId(null)
      }
    }


  useEffect(()=>{
    if ( !user) return;

    const getDeals = async()=>{
     try{
      const data = await fetchBrandDeals()
      console.log(data)
      setDeal(data)
     }catch(err){
       toast.error('failed to fetch deal. Please try again!')
       console.error(err)
     }finally{
       setDealLoading(false)
     }
    }


    getDeals()
  }, [user])


 const totalEarned = deal.filter(d => d.status === 'completed').reduce((sum, d) => sum + parseFloat(d.agreed_price || 0), 0)
 const stats = [
        { label: 'Active Deals',  value: deal.filter(d => d.status === 'active').length,    color: 'text-blue-600'  },
        { label: 'Completed',     value: deal.filter(d => d.status === 'completed').length,  color: 'text-green-600' },
        { label: 'Total Earned',  value: formatCompactMoney(totalEarned), title: formatMoney(totalEarned), color: 'text-gray-900' },
    ]

  if (loading || dealLoading) return (
    <div className="flex items-center justify-center min-h-screen">
        <LoaderCircle className="animate-spin w-6 h-6 text-sky-500" />
    </div>
)


  return (
      <>
        <section className='py-12 px-6'>
        <section className='max-w-[1200px] mx-auto'>
         <h1 className="text-3xl font-extrabold tracking-tight text-gray-900">
          Deals
        </h1>
        <p className="text-gray-500 mt-1">
          Track active collaborations and deliverables in real time.
        </p>

         <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mt-6">

          {stats.map((item, index) => (
            <div
              key={index}
              className="bg-gray-50 rounded-xl p-4 border border-gray-100"
            >
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">
                {item.label}
              </p>

              <p className={`text-2xl font-extrabold ${item.color}`} title={item.title}>
                {item.value}
              </p>
            </div>
          ))}
        </div>
        </section>


        <section className='max-w-[1200px] mx-auto'>
          <DealsTable
            deals={deal}
            role="brand"
            counterpartLabel="Creator"
            getCounterpart={(d) => d.creator_username}
            onMessage={openDealChat}
            openingId={openingDealId}
          />
        </section>
        </section>
     </>
  )
}

export default DealsBrand