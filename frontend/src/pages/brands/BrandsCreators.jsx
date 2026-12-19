import { LoaderCircle, Search } from "lucide-react";
import { useState, useEffect } from "react";
import BrandCard from "../../components/ui/BrandCard";
import SpecialityFilter from "../../components/ui/SpecialityFilter";
import { fetchBrands } from "../../services/CreatorListBrands";
import { fetchSP } from "../../services/CreatorDashboard";
import { useAuth } from "../../context/context";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";

const PAGE_SIZE = 9
export default function BrandsCreators(){
    const { loading, user } = useAuth()
const navigate = useNavigate()
const [check, setCheck]=useState('All')
const [page, setPage] =useState(1)
const [dataBrands, setDataBrands] = useState([])
const [brandLoading, setBrandLoading] = useState(true)
const [specialities, setSpecialities] = useState([]) // the real speciality list from the API
const [search, setSearch] = useState('')

// how many brands carry each speciality; tags with brands come first (most first), then the rest A-Z
const tagCounts = dataBrands.reduce((acc, brand) => {
  for (const tag of brand.speciality_tags ?? []) acc[tag] = (acc[tag] ?? 0) + 1
  return acc
}, {})
const tags = [...specialities].sort((a, b) => (tagCounts[b] ?? 0) - (tagCounts[a] ?? 0) || a.localeCompare(b))

const needle = search.trim().toLowerCase()
const filteredBrands = dataBrands
  .filter((brand) => check === 'All' || (brand.speciality_tags ?? []).includes(check))
  .filter((brand) => !needle || [brand.username, brand.bio, ...(brand.speciality_tags ?? [])].some((v) => (v ?? '').toLowerCase().includes(needle)))

const totalPages = Math.ceil(filteredBrands.length/ PAGE_SIZE)

const startIndex = (page - 1) * PAGE_SIZE;

const visibleBrands = filteredBrands.slice(startIndex, startIndex + PAGE_SIZE)

  const handleCategoryClick = (btn) => {
    setCheck(btn)
    setPage(1)
  }

  useEffect(() => {
    if (!user) return;

    const listBrands = async()=>{
        try{
          const data = await fetchBrands()
          
          setDataBrands(data)
          
        }catch(err){
            console.error(err)
            toast.error("Failed to fetch brands. Please try again later.")
        }finally{
            setBrandLoading(false)
        }
    }

    listBrands()
    // chips use the real speciality names; if this fails the chips fall back to tags found on the brands
    fetchSP()
      .then((names) => setSpecialities(names ?? []))
      .catch((err) => console.error(err))
  }, [user])

  if (loading || brandLoading) return (
    <div className="flex items-center justify-center flex-col gap-4 min-h-screen">
        <p>fetching data...</p>
        <LoaderCircle className="animate-spin w-6 h-6 text-sky-500" />
    </div>
)

    return(
        <section className='max-w-[1200px] mx-auto py-12 px-6'>
            <h1 className="text-3xl font-extrabold tracking-tight text-gray-900">
              Browse Brands
            </h1>
            <p className="text-gray-500 mt-3">
              Discover Kenyan brands actively looking for creators like you.
            </p>

           <div className='flex flex-col gap-4 mt-8'>
            <div className='relative max-w-xl w-full'>
                <Search className='w-6 h-6 absolute left-4 top-4 text-gray-400' />
                <input 
                type='search'
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1) }}
                aria-label="Search brands"
                placeholder='Search brands, categories, tags...'
                className="w-full pl-14 py-4 bg-white border border-gray-200 rounded-xl text-[12px] outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-50 transition-colors duration-150"
                />
            </div>
            {/* most-used tags in one short row; "More" opens every speciality grouped by theme */}
            <SpecialityFilter
              tags={tags.length ? tags : Object.keys(tagCounts).sort()}
              counts={tagCounts}
              total={dataBrands.length}
              active={check}
              onChange={handleCategoryClick}
            />
            </div>

            <div className="max-w-[1200px] mx-auto py-10">
                {visibleBrands.length === 0 ? (
                    <p className="text-center text-gray-400 py-20">{needle ? `No brands match "${search.trim()}".` : "No brands match this tag."}</p>
                ) : ( 
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {visibleBrands.map((brand)=>(
                    <BrandCard key={brand.id} {...brand} onView={() => navigate(`/browse/${brand.id}`)}/>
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
    )
}