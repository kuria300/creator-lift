import { LoaderCircle, Search } from "lucide-react";
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom"; 
import CreatorCard from "../../components/ui/CreatorCard";
import InviteCreatorModal from "../../components/ui/InviteCreatorModal";
import { dummyCreators } from "../../components/data/Creators"
import { useAuth } from "../../context/context";
import { fetchCreators } from "../../services/brands/BrandDashboard";
import { startConversation } from "../../services/Sockets/AcceptMessages";
import { fetchSP } from "../../services/CreatorDashboard";
import { toast } from "react-toastify"

const PAGE_SIZE = 9
export default function BrandsBrnds(){
    const { user, loading} = useAuth()
const navigate = useNavigate()
const [check, setCheck]=useState('All')
const [page, setPage] =useState(1)
const [creatorLoading, setCreatorLoading]= useState(true)
const [dataCreators, setDataCreators] = useState([])
const [messagingId, setMessagingId] = useState(null)
const [inviting, setInviting] = useState(null) // { id, name } of the creator being invited
const [specialities, setSpecialities] = useState([]) // the real speciality list from the API (same names creators pick)
const [search, setSearch] = useState('')

// how many loaded creators carry each speciality; tags with creators come first (most first), then the rest A-Z
const tagCounts = dataCreators.reduce((acc, creator) => {
  for (const tag of creator.speciality_tags ?? []) acc[tag] = (acc[tag] ?? 0) + 1
  return acc
}, {})
const tags = [...specialities].sort((a, b) => (tagCounts[b] ?? 0) - (tagCounts[a] ?? 0) || a.localeCompare(b))

const needle = search.trim().toLowerCase()
const filteredCreators = dataCreators
  .filter((creator) => check === 'All' || (creator.speciality_tags ?? []).includes(check))
  .filter((creator) => !needle || [creator.username, creator.bio, ...(creator.speciality_tags ?? [])].some((v) => (v ?? '').toLowerCase().includes(needle)))

const totalPages = Math.ceil(filteredCreators.length/ PAGE_SIZE)
const startIndex = (page - 1) * PAGE_SIZE;
const visibleCreators = filteredCreators.slice(startIndex, startIndex + PAGE_SIZE)

  const handleCategoryClick = (btn) => {
    setCheck(btn)
    setPage(1)
  }

  // create or reuse the conversation, then open it on the messages page
  const handleMessage = async (creator) => {
    if (messagingId) return // blocks double clicks
    setMessagingId(creator.id)
    try {
      const res = await startConversation({ creator_id: creator.id })
      const conv = res?.data
      const id = conv?.id 
      if (!id) throw new Error("No conversation id returned")
      navigate(`/message?c=${id}`)
    } catch (err) {
      console.error(err)
      toast.error("Could not open the chat. Please try again.")
    } finally {
      setMessagingId(null)
    }
  }
  
  useEffect(()=>{

    if (!user) return;

    const listCreators = async()=>{
        try{
            const response = await fetchCreators()
            setDataCreators(response)
        }catch(err){
             console.error(err)
            toast.error("Failed to fetch creators. Please try again later.")
        }finally{
            setCreatorLoading(false)
        }
    }

    listCreators()
    // chips use the real speciality names; if this fails the chips fall back to tags found on the creators
    fetchSP()
      .then((names) => setSpecialities(names ?? []))
      .catch((err) => console.error(err))
  }, [user])

    if (loading || creatorLoading) return (
    <div className="flex items-center justify-center flex-col gap-4 min-h-screen">
        <LoaderCircle className="animate-spin w-6 h-6 text-sky-500" />
    </div>
    )

    return(
        <section className="py-12 px-6">
        <section className='max-w-[1200px] mx-auto'>
            <h1 className="text-3xl font-extrabold tracking-tight text-gray-900">
              Browse Creators
            </h1>
            <p className="text-gray-500 mt-3">
              Find the right creator for your brand.
            </p>

            <div className='flex flex-col gap-4 mt-8'>
            <div className='relative max-w-xl w-full'>
                <Search className='w-6 h-6 absolute left-4 top-4 text-gray-400' />
                <input 
                type='search'
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1) }}
                aria-label="Search creators"
                placeholder='Search Creators, Categories, Tags...'
                className="w-full pl-14 py-4 bg-white border border-gray-200 rounded-xl text-[12px] outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-50 transition-colors duration-150"
                />
            </div>
            {/* one scrollable row of speciality chips with how many creators have each; empty ones are dimmed */}
            <div className='flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1'>
                {['All', ...(tags.length ? tags : Object.keys(tagCounts).sort())].map((tag) => {
                  const count = tag === 'All' ? dataCreators.length : (tagCounts[tag] ?? 0)
                  const selected = check === tag
                  return (
                    <button
                      key={tag}
                      onClick={() => handleCategoryClick(tag)}
                      className={`flex-shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border transition-colors ${
                        selected
                          ? "bg-gray-900 text-white border-gray-900"
                          : count
                            ? "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
                            : "bg-white/60 text-gray-400 border-gray-100 hover:bg-white"
                      }`}
                    >
                      {tag}
                      <span className={`min-w-5 px-1.5 py-0.5 rounded-full text-[10px] leading-none ${selected ? "bg-white/20 text-white" : count ? "bg-gray-100 text-gray-600" : "bg-gray-50 text-gray-300"}`}>
                        {count}
                      </span>
                    </button>
                  )
                })}
            </div>
            </div>

            <div className="max-w-[1200px] mx-auto py-10">
                {visibleCreators.length === 0 ? (
                  <p className="text-center text-gray-400 py-20">{needle ? `No creators match "${search.trim()}".` : "No creators match this tag."}</p>
                ) : ( 
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {visibleCreators.map((creator)=>(
                    <CreatorCard
                      key={creator.id}
                      {...creator}
                      onMessage={() => handleMessage(creator)}  
                      messaging={messagingId === creator.id} 
                      onInvite={() => setInviting({ id: creator.id, name: creator.username })}
                    />
                  ))}
                </div>
                )}

                <div className="flex items-center justify-center gap-3 mt-12">
                    <button
                    onClick={()=>setPage((p)=>Math.max(p-1, 1))}
                    disabled={page === 1}
                   className="px-4 py-2 rounded-lg border border-blue-50 text-sm bg-gray-200 font-bold text-gray-600 disabled:opacity-40 disabled:cursor-not-allowed hover:border-blue-200"
                    >
                        Previous
                    </button>

                    <span>
                        Page {page} of {totalPages || 1}
                    </span>

                    <button
                    onClick={()=>setPage((p)=>Math.min(p+1, totalPages))}
                    disabled={page === totalPages}
                    className="px-4 py-2 rounded-lg border border-blue-50 text-sm bg-gray-200 font-bold text-gray-600 disabled:opacity-40 disabled:cursor-not-allowed hover:border-blue-200"
                    >
                        Next
                    </button>

                </div>
            </div>
        </section>
        <InviteCreatorModal creator={inviting} onClose={() => setInviting(null)} />
        </section>
    )
}
