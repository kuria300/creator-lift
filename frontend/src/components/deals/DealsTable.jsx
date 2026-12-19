import { useState } from 'react'
import { Eye, LoaderCircle, MessageSquare, Search, Upload } from 'lucide-react'
import Pager from '../ui/Pager'
import DealProgressBar from './DealProgressBar'
import DeliverablesModal from './DeliverablesModal'
import { badgeStyles, escrowBadge, formatDate, formatMoney } from '../../utilities/escrow'
import { STATUS_TONES, pillClass } from '../../utilities/statusPills'

const TABS = [
  { value: '', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'completed', label: 'Completed' },
  { value: 'disputed', label: 'Disputed' },
  { value: 'cancelled', label: 'Cancelled' },
]

// colours come from utilities/statusPills.js
const STATUS_PILL = Object.fromEntries(Object.keys(STATUS_TONES.deal).map((s) => [s, pillClass('deal', s)]))

const PAGE_SIZE = 10
const COLUMNS = 9

/*
  Deals as a table (same look as the Proposals table): search + status tabs on one line, pager in the card footer.
  The deals endpoints return every deal at once (a brand/creator has few), so search, filter and paging run here.
  role: 'brand' | 'creator' (escrow wording); counterpartLabel/getCounterpart: the other side of each deal.
*/
export default function DealsTable({ deals, role, counterpartLabel, getCounterpart, onMessage, openingId }) {
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const filterKey = `${status}|${search.trim().toLowerCase()}`
  const [paging, setPaging] = useState({ filterKey, page: 1 })
  const [workDeal, setWorkDeal] = useState(null) // the deal whose deliverables window is open
  const [updates, setUpdates] = useState({})     // dealId -> { progress, deliverables_count } after a submit, no reload needed

  const needle = search.trim().toLowerCase()
  const rows = deals
    .map((d) => (updates[d.id] ? { ...d, ...updates[d.id] } : d))
    .filter((d) => !status || d.status === status)
    .filter((d) => !needle || [d.title, getCounterpart(d), d.platform].some((v) => (v ?? '').toLowerCase().includes(needle)))

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  // a new filter starts at page 1; a page past the end (after the list shrank) shows the last page
  const page = Math.min(paging.filterKey === filterKey ? paging.page : 1, totalPages)
  const pageRows = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  return (
    <div className="mt-6 rounded-xl border border-gray-100 bg-white shadow-sm p-3 sm:p-5">
      {/* toolbar: search + status filters on one line (scrolls sideways on very small screens instead of wrapping) */}
      <div className="mb-3 sm:mb-4 flex items-center gap-2 sm:gap-3 overflow-x-auto">
        <div className="relative flex-1 min-w-[160px] max-w-sm">
          <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search deal or ${counterpartLabel.toLowerCase()}...`}
            aria-label="Search deals"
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
        <table className="w-full min-w-[1040px] text-left text-[11px] sm:text-sm whitespace-nowrap">
          <thead className="bg-gray-50 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-gray-400">
            <tr>
              <th className="px-3 sm:px-4 py-3">{counterpartLabel}</th>
              <th className="px-3 sm:px-4 py-3">Deal</th>
              <th className="px-3 sm:px-4 py-3">Platform</th>
              <th className="px-3 sm:px-4 py-3">Status</th>
              <th className="px-3 sm:px-4 py-3">Payment</th>
              <th className="px-3 sm:px-4 py-3">Progress</th>
              <th className="px-3 sm:px-4 py-3">Due</th>
              <th className="px-3 sm:px-4 py-3 text-right">Budget</th>
              <th className="px-3 sm:px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {pageRows.length === 0 ? (
              <tr>
                <td colSpan={COLUMNS} className="p-10 text-center text-gray-400">
                  {needle ? `No deals match "${search.trim()}".` : 'No deals here yet.'}
                </td>
              </tr>
            ) : (
              pageRows.map((d) => {
                const escrow = escrowBadge(d, role)
                const opening = openingId === d.id
                return (
                  <tr key={d.id} className="hover:bg-gray-50/60">
                    <td className="px-3 sm:px-4 py-3 font-bold text-gray-900">{getCounterpart(d) || '—'}</td>
                    <td className="px-3 sm:px-4 py-3 text-gray-700 max-w-[240px] truncate" title={d.title}>{d.title}</td>
                    <td className="px-3 sm:px-4 py-3 text-gray-500 capitalize">{d.platform || '—'}</td>
                    <td className="px-3 sm:px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold capitalize ${STATUS_PILL[d.status] ?? STATUS_PILL.active}`}>
                        {d.status}
                      </span>
                    </td>
                    <td className="px-3 sm:px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${badgeStyles[escrow.color]}`}>{escrow.label}</span>
                    </td>
                    <td className="px-3 sm:px-4 py-3"><DealProgressBar progress={d.progress} compact /></td>
                    <td className="px-3 sm:px-4 py-3 text-gray-600">{d.deadline ? formatDate(d.deadline) : '—'}</td>
                    <td className="px-3 sm:px-4 py-3 text-right font-extrabold text-gray-900">{formatMoney(d.agreed_price)}</td>
                    <td className="px-3 sm:px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        {role === 'creator' && d.status === 'active' ? (
                          <button type="button" onClick={() => setWorkDeal(d)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-bold text-[11px] sm:text-xs bg-gray-900 text-white hover:bg-gray-800 transition-all">
                            <Upload className="w-3.5 h-3.5" /> Upload{d.deliverables_count ? ` (${d.deliverables_count})` : ''}
                          </button>
                        ) : (
                          <button type="button" onClick={() => setWorkDeal(d)} disabled={!d.deliverables_count}
                            title={d.deliverables_count ? 'See the submitted work' : 'No work submitted yet'}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-bold text-[11px] sm:text-xs bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 transition-all disabled:opacity-40">
                            <Eye className="w-3.5 h-3.5" /> View work{d.deliverables_count ? ` (${d.deliverables_count})` : ''}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onMessage(d.id)}
                          disabled={opening}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-bold text-[11px] sm:text-xs bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 transition-all disabled:opacity-40"
                        >
                          {opening ? <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> : <MessageSquare className="w-3.5 h-3.5" />}
                          {opening ? 'Opening...' : 'Message'}
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      <Pager page={page} total={rows.length} pageSize={PAGE_SIZE} totalPages={totalPages} onChange={(next) => setPaging({ filterKey, page: next })} />

      <DeliverablesModal
        deal={workDeal}
        onClose={() => setWorkDeal(null)}
        onChanged={(dealId, change) => setUpdates((prev) => ({ ...prev, [dealId]: change }))}
      />
    </div>
  )
}
