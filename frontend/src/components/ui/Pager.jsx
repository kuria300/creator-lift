import { ChevronLeft, ChevronRight } from 'lucide-react'

const pageBtn = 'min-w-7 sm:min-w-8 h-7 sm:h-8 px-1.5 sm:px-2 rounded-lg font-bold border transition-colors'
const idleBtn = 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-white'

/*
  "Showing x to y of z" + Previous / 1 … 4 5 6 … 9 / Next for a server-paged table.
  Same page window as the ontap Pager: first, current ±1, last, with … for the gaps.
*/
export default function Pager({ page, total, pageSize, totalPages, onChange, disabled = false }) {
  // always rendered, even with 0 results ("Showing 0 to 0 of 0", buttons disabled) so the table footer doesn't jump
  const pages = Math.max(1, totalPages ?? Math.ceil(total / pageSize))
  const from = total ? (page - 1) * pageSize + 1 : 0
  const to = Math.min(total, page * pageSize)
  const nums = [...new Set([1, page - 1, page, page + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b)
  const seq = nums.flatMap((n, i) => (i && n - nums[i - 1] > 1 ? ['…', n] : [n]))

  return (
    <div className="flex items-center justify-between gap-2 sm:gap-3 pt-4 text-[11px] sm:text-xs text-gray-500 whitespace-nowrap">
      <span>
        <span className="hidden sm:inline">Showing </span>
        <span className="font-bold text-gray-700">{from}</span>
        <span className="hidden sm:inline"> to </span><span className="sm:hidden">–</span>
        <span className="font-bold text-gray-700">{to}</span> of <span className="font-bold text-gray-700">{total}</span>
        <span className="hidden sm:inline"> results</span>
      </span>
      {(
        <div className="flex items-center gap-1 sm:gap-1.5">
          <button type="button" className={`${pageBtn} ${idleBtn} inline-flex items-center gap-1`} disabled={disabled || page === 1} onClick={() => onChange(page - 1)}>
            <ChevronLeft className="w-3.5 h-3.5" /><span className="hidden sm:inline">Previous</span>
          </button>
          {seq.map((n, i) =>
            n === '…' ? (
              <span key={`gap-${i}`} className="px-0.5 text-gray-400">…</span>
            ) : (
              <button
                key={n}
                type="button"
                disabled={disabled || pages === 1}
                aria-current={n === page ? 'page' : undefined}
                onClick={() => n !== page && onChange(n)}
                className={`${pageBtn} ${n === page ? 'bg-gray-900 text-white border-gray-900' : idleBtn}`}
              >
                {n}
              </button>
            )
          )}
          <button type="button" className={`${pageBtn} ${idleBtn} inline-flex items-center gap-1`} disabled={disabled || page === pages} onClick={() => onChange(page + 1)}>
            <span className="hidden sm:inline">Next</span><ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  )
}
