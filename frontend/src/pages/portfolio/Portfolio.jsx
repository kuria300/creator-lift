import { useEffect, useState } from 'react'
import { Instagram, Play, LoaderCircle, ChevronLeft } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { fetchMyWorks } from '../../services/CreatorDashboard'
import { getAuthErrorMessage } from '../../utilities/authError'

// creator's full portfolio ("View All" on the creator dashboard's Your Work section)
const Portfolio = () => {
  const navigate = useNavigate()
  const [works, setWorks] = useState(null) // null = loading
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    fetchMyWorks()
      .then((rows) => !cancelled && setWorks(rows))
      .catch((err) => {
        if (cancelled) return
        setWorks([])
        setError(getAuthErrorMessage(err, 'Could not load your portfolio.'))
      })
    return () => { cancelled = true }
  }, [])

  return (
    <section className='py-12 px-6'>
      <div className='max-w-[1200px] mx-auto'>
        <button onClick={() => navigate('/dashboard')} className='flex items-center gap-1 text-sm text-gray-500 hover:text-gray-900 mb-4'>
          <ChevronLeft className='w-4 h-4' /> Dashboard
        </button>
        <h1 className='text-3xl font-extrabold tracking-tight text-gray-900'>Your Work</h1>
        <p className='text-gray-500 mt-1 mb-8'>Everything in your portfolio.</p>

        {works === null ? (
          <div className='flex justify-center py-16'>
            <LoaderCircle className='animate-spin w-6 h-6 text-sky-500' />
          </div>
        ) : error ? (
          <p className='text-red-500 text-sm'>{error}</p>
        ) : works.length === 0 ? (
          <p className='text-gray-400 text-sm text-center py-16'>No portfolio items yet.</p>
        ) : (
          <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6'>
            {works.map((item) => (
              <div key={item.id} className='bg-white rounded-xl border border-gray-100 overflow-hidden group hover:shadow-lg transition-all duration-300'>
                <div className='relative h-[200px] bg-gray-100 overflow-hidden'>
                  {item.thumbnail_url
                    ? <img src={item.thumbnail_url} alt={item.title} className='w-full h-full object-cover group-hover:scale-105 transition-transform duration-500' />
                    : <div className='w-full h-full flex items-center justify-center text-gray-400 text-sm'>No image</div>}
                  {item.platform && (
                    <div className='absolute top-3 left-3 px-2 py-1 bg-white/90 rounded-lg text-[10px] font-bold uppercase tracking-wide text-gray-900 flex items-center gap-1.5 shadow-sm'>
                      {item.platform === 'Instagram' ? <Instagram size={12} /> : <Play size={12} />}
                      {item.platform}
                    </div>
                  )}
                </div>
                <div className='p-4 space-y-2'>
                  <h3 className='font-bold text-gray-900 line-clamp-1'>{item.title}</h3>
                  {item.description && <p className='text-sm text-gray-500 line-clamp-3'>{item.description}</p>}
                  <div className='flex flex-wrap gap-1.5 pt-1'>
                    {item.tags.map((tag) => (
                      <span key={tag} className='px-2 py-1 bg-gray-50 text-gray-400 text-[10px] font-semibold uppercase tracking-wider rounded-md border border-gray-100'>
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
  )
}

export default Portfolio
