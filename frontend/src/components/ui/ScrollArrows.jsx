import { ChevronLeft, ChevronRight } from 'lucide-react'

const arrowClass = "w-10 h-10 flex items-center justify-center rounded-full bg-white border border-gray-200 text-gray-900 transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-white"

// previous / next buttons for a row driven by useHorizontalScroll; label names the row ("offers")
const ScrollArrows = ({ scroller, label, className = 'flex' }) => (
  <div className={`items-center gap-2 ${className}`}>
    <button type="button" aria-label={`Scroll ${label} left`} onClick={() => scroller.scroll(-1)} disabled={scroller.atStart} className={arrowClass}>
      <ChevronLeft className="w-5 h-5" aria-hidden="true" />
    </button>
    <button type="button" aria-label={`Scroll ${label} right`} onClick={() => scroller.scroll(1)} disabled={scroller.atEnd} className={arrowClass}>
      <ChevronRight className="w-5 h-5" aria-hidden="true" />
    </button>
  </div>
)

export default ScrollArrows
