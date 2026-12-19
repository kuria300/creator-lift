import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'

/* "View more" under a capped dashboard section; renders nothing when everything already fits */
export default function ViewMoreLink({ to, shown, total }) {
  if (!total || total <= shown) return null
  return (
    <div className="mt-4 flex justify-center">
      <Link to={to} className="group text-sm font-bold text-blue-500 hover:text-blue-600 flex items-center gap-1 transition-colors">
        View more
        <ChevronRight size={14} className="transition-transform group-hover:translate-x-1" />
      </Link>
    </div>
  )
}
