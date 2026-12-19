import { useState } from 'react'
import { ChevronRight, LoaderCircle, Plus, Search, XCircle } from 'lucide-react'
import { toast } from 'react-toastify'
import ConfirmDialog from '../payments/ConfirmDialog'
import { cancelBrandRequest } from '../../services/brands/BrandDashboard'
import Pager from '../ui/Pager'
import { formatDate, formatMoney } from '../../utilities/escrow'
import { STATUS_TONES, pillClass } from '../../utilities/statusPills'

const TABS = [
  { value: '', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'closed', label: 'Closed' },
  { value: 'cancelled', label: 'Cancelled' },
]

// colours come from utilities/statusPills.js
const STATUS_PILL = Object.fromEntries(Object.keys(STATUS_TONES.request).map((s) => [s, pillClass('request', s)]))
const statusLabel = (status) => TABS.find((tab) => tab.value === status)?.label ?? status

const PAGE_SIZE = 10
const COLUMNS = 8

/*
  The brand's own requests as a table (same look as the Proposals and Deals tables).
  api/request/brand returns every request at once, so search, status filter and paging run here.
  requests: array, or null while loading. onReview(request) / onNew() / onCancelled(request) come from the page.
*/
export default function RequestsTable({ requests, onReview, onNew, onCancelled }) {
  const [cancelling, setCancelling] = useState(null) // the request waiting for the cancel confirmation
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const needle = search.trim().toLowerCase()
  const filterKey = `${status}|${needle}`
  const [paging, setPaging] = useState({ filterKey, page: 1 })

  const loading = requests === null
  const rows = (requests ?? [])
    .filter((r) => !status || r.status === status)
    .filter((r) => !needle || [r.title, r.platform, r.content_type, ...(r.tags ?? [])].some((v) => (v ?? '').toLowerCase().includes(needle)))

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  // a new filter starts at page 1; a page past the end (after the list shrank) shows the last page
  const page = Math.min(paging.filterKey === filterKey ? paging.page : 1, totalPages)
  const pageRows = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  return (
    <div className="rounded-xl border border-gray-100 bg-white shadow-sm p-3 sm:p-5">
      {/* toolbar: search + status filters on one line (scrolls sideways on very small screens instead of wrapping) */}
      <div className="mb-3 sm:mb-4 flex items-center gap-2 sm:gap-3 overflow-x-auto">
        <div className="relative flex-1 min-w-[160px] max-w-sm">
          <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search request, tag or platform..."
            aria-label="Search requests"
            maxLength={100}
            className="w-full pl-8 sm:pl-9 pr-3 py-1.5 sm:py-2 bg-white border border-gray-200 rounded-lg text-[11px] sm:text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-50 transition-all"
          />
        </div>
        <div className="flex bg-gray-100 rounded-lg p-1 gap-1 sm:gap-2 flex-shrink-0">
          {TABS.map((tab) => (
            <button
              key={tab.value}
              onClick={() => setStatus(tab.value)}
              className={`px-2.5 sm:px-3 py-1.5 rounded-md text-[11px] sm:text-xs font-bold whitespace-nowrap transition-all ${
                status === tab.value ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-400 hover:text-gray-600 border border-gray-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-gray-100">
        <table className="w-full min-w-[900px] text-left text-[11px] sm:text-sm whitespace-nowrap">
          <thead className="bg-gray-50 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-gray-400">
            <tr>
              <th className="px-3 sm:px-4 py-3">Request</th>
              <th className="px-3 sm:px-4 py-3">Tags</th>
              <th className="px-3 sm:px-4 py-3">Platform</th>
              <th className="px-3 sm:px-4 py-3">Status</th>
              <th className="px-3 sm:px-4 py-3">Due</th>
              <th className="px-3 sm:px-4 py-3 text-right">Budget</th>
              <th className="px-3 sm:px-4 py-3 text-right">Proposals</th>
              <th className="px-3 sm:px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading ? (
              <tr>
                <td colSpan={COLUMNS} className="p-10 text-center">
                  <LoaderCircle className="inline animate-spin w-6 h-6 text-sky-500" />
                </td>
              </tr>
            ) : pageRows.length === 0 ? (
              <tr>
                <td colSpan={COLUMNS} className="p-10 text-center text-gray-400">
                  {needle ? (
                    `No requests match "${search.trim()}".`
                  ) : (
                    <span className="inline-flex flex-col items-center gap-3">
                      No requests here yet.
                      <button type="button" onClick={onNew} className="inline-flex items-center gap-1 px-3 py-1.5 bg-gray-900 text-white text-xs font-bold rounded-lg">
                        <Plus className="w-3.5 h-3.5" /> Post a request
                      </button>
                    </span>
                  )}
                </td>
              </tr>
            ) : (
              pageRows.map((r) => (
                <tr key={r.id} className="hover:bg-gray-50/60">
                  <td className="px-3 sm:px-4 py-3 font-bold text-gray-900 max-w-[260px] truncate" title={r.title}>{r.title}</td>
                  <td className="px-3 sm:px-4 py-3">
                    <div className="flex items-center gap-1">
                      {(r.tags ?? []).slice(0, 2).map((tag) => (
                        <span key={tag} className="px-1.5 py-0.5 bg-gray-50 border border-gray-100 rounded-md text-[10px] font-bold text-gray-500">{tag}</span>
                      ))}
                      {(r.tags?.length ?? 0) > 2 && <span className="text-[10px] font-bold text-gray-400">+{r.tags.length - 2}</span>}
                      {!r.tags?.length && <span className="text-gray-300">—</span>}
                    </div>
                  </td>
                  <td className="px-3 sm:px-4 py-3 text-gray-500 capitalize">{r.platform || '—'}</td>
                  <td className="px-3 sm:px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${STATUS_PILL[r.status] ?? STATUS_PILL.closed}`}>
                      {statusLabel(r.status)}
                    </span>
                  </td>
                  <td className="px-3 sm:px-4 py-3 text-gray-600">{r.deadline ? formatDate(r.deadline) : '—'}</td>
                  <td className="px-3 sm:px-4 py-3 text-right font-extrabold text-gray-900">{r.amount ? formatMoney(r.amount) : '—'}</td>
                  <td className="px-3 sm:px-4 py-3 text-right font-bold text-purple-600">{r.num_proposals ?? 0}</td>
                  <td className="px-3 sm:px-4 py-3">
                    <div className="flex justify-end gap-1.5">
                      {['open', 'in_progress'].includes(r.status) && (
                        <button
                          type="button"
                          onClick={() => setCancelling(r)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-bold text-[11px] sm:text-xs bg-white border border-gray-200 text-gray-500 hover:text-red-600 hover:border-red-200 hover:bg-red-50 transition-all"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Cancel
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onReview(r)}
                        className="group inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-bold text-[11px] sm:text-xs bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 transition-all"
                      >
                        Review <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Pager page={page} total={rows.length} pageSize={PAGE_SIZE} totalPages={totalPages} onChange={(next) => setPaging({ filterKey, page: next })} />
      {cancelling && (
        <ConfirmDialog
          title="Cancel this request?"
          message={`"${cancelling.title}" will be closed to new proposals${cancelling.num_proposals ? ', and any proposals still waiting for your answer will be declined (those creators are notified)' : ''}. This cannot be undone.`}
          confirmLabel="Cancel request"
          tone="red"
          onConfirm={async () => {
            const result = await cancelBrandRequest(cancelling.id)
            toast.success(result.declined_proposals
              ? `Request cancelled. ${result.declined_proposals} pending proposal${result.declined_proposals > 1 ? 's were' : ' was'} declined.`
              : 'Request cancelled.')
            onCancelled?.(cancelling)
          }}
          onClose={() => setCancelling(null)}
        />
      )}
    </div>
  )
}
