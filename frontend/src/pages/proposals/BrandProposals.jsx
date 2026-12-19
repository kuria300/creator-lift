import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CheckCircle2, LoaderCircle, MessageSquare, Search, X } from 'lucide-react'
import { toast } from 'react-toastify'
import { fetchBrandProposalsPage } from '../../services/Sockets/AcceptMessages'
import { getAuthErrorMessage } from '../../utilities/authError'
import { formatKES } from '../../utilities/format'
import useProposalActions from '../../components/brands/useProposalActions'
import Pager from '../../components/ui/Pager'
import { STATUS_TONES, pillClass } from '../../utilities/statusPills'

const TABS = [
  { value: '', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'rejected', label: 'Declined' },
  { value: 'withdrawn', label: 'Withdrawn' },
]

const PAGE_SIZE = 10
const COLUMNS = 7

// colours come from utilities/statusPills.js
const STATUS_PILL = Object.fromEntries(Object.keys(STATUS_TONES.proposal).map((s) => [s, pillClass('proposal', s)]))
const statusLabel = (status) => TABS.find((tab) => tab.value === status)?.label ?? status

const actionBtn = 'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-bold text-[11px] sm:text-xs transition-all disabled:opacity-40 disabled:cursor-not-allowed'

/*
  every proposal on the brand's requests as a server-paged table. Status, request and page are all
  filtered on the server; ?request=<request id or title> (from "Review" on a request) narrows it to that request.
*/
export default function BrandProposals() {
  const [searchParams, setSearchParams] = useSearchParams()
  const requestFilter = searchParams.get('request')
  const [status, setStatus] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [query, setQuery] = useState('') // searchInput, applied 300ms after the user stops typing
  useEffect(() => {
    const timer = setTimeout(() => setQuery(searchInput.trim()), 300)
    return () => clearTimeout(timer)
  }, [searchInput])
  // the page belongs to one status+request+search filter; changing any starts again at page 1
  const filterKey = `${status}|${requestFilter ?? ''}|${query}`
  const [paging, setPaging] = useState({ filterKey, page: 1 })
  const page = paging.filterKey === filterKey ? paging.page : 1
  const [reloadKey, setReloadKey] = useState(0)
  const fetchKey = `${filterKey}|${page}|${reloadKey}`
  // rows/meta belong to loaded.fetchKey; a different key means a fetch is in flight
  const [loaded, setLoaded] = useState({ fetchKey: null, rows: [], meta: null })

  useEffect(() => {
    let cancelled = false
    fetchBrandProposalsPage({ status, requestId: requestFilter ?? '', q: query, page, pageSize: PAGE_SIZE })
      .then((res) => {
        if (cancelled) return
        const { data, ...meta } = res ?? {}
        setLoaded({ fetchKey, rows: data ?? [], meta })
      })
      .catch((err) => {
        if (cancelled) return
        setLoaded({ fetchKey, rows: [], meta: null })
        toast.error(getAuthErrorMessage(err, "Could not load proposals."))
      })
    return () => { cancelled = true }
  }, [status, requestFilter, query, page, fetchKey])

  const reload = useCallback(() => setReloadKey((k) => k + 1), [])
  const { chattingId, openChat, askAccept, askDecline, dialogs } = useProposalActions(reload)

  const loading = loaded.fetchKey !== fetchKey
  const { rows, meta } = loaded
  const requestTitle = requestFilter ? (rows[0]?.title ?? 'this request') : null
  const goToPage = (next) => setPaging({ filterKey, page: next })

  return (
    <section className="py-8 px-4 sm:py-12 sm:px-6">
      <div className="max-w-[1200px] mx-auto">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-gray-900">
          Proposals
        </h1>
        <p className="text-sm sm:text-base text-gray-500 mt-1">
          What creators sent on your requests.
        </p>
        {requestFilter && (
          <span className="mt-3 inline-flex max-w-full items-center gap-1.5 px-2.5 py-1 bg-blue-50 border border-blue-100 text-blue-600 text-[11px] sm:text-xs font-bold rounded-lg">
            <span className="truncate">For: {requestTitle}</span>
            <button type="button" onClick={() => setSearchParams({})} aria-label="Show all proposals" className="hover:text-blue-800 flex-shrink-0">
              <X className="w-3.5 h-3.5" />
            </button>
          </span>
        )}

        {/* one card: padding all round, table scrolls sideways inside it, pager sits at the bottom of the same card */}
        <div className="mt-6 rounded-xl border border-gray-100 bg-white shadow-sm p-3 sm:p-5">
          {/* toolbar: search + status filters on one line (scrolls sideways on very small screens instead of wrapping) */}
          <div className="mb-3 sm:mb-4 flex items-center gap-2 sm:gap-3 overflow-x-auto">
            <div className="relative flex-1 min-w-[160px] max-w-sm">
              <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search creator or request..."
                aria-label="Search proposals"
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
                    status === tab.value ? "bg-white text-gray-900 shadow-sm" : "text-gray-400 hover:text-gray-600 border border-gray-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        <div className={`overflow-x-auto rounded-lg border border-gray-100 transition-opacity ${loading && rows.length ? 'opacity-60' : ''}`}>
          <table className="w-full min-w-[860px] text-left text-[11px] sm:text-sm whitespace-nowrap">
            <thead className="bg-gray-50 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-gray-400">
              <tr>
                <th className="px-3 sm:px-4 py-3">Creator</th>
                <th className="px-3 sm:px-4 py-3">Request</th>
                <th className="px-3 sm:px-4 py-3">Tags</th>
                <th className="px-3 sm:px-4 py-3 text-right">Price</th>
                <th className="px-3 sm:px-4 py-3 text-right">Delivery</th>
                <th className="px-3 sm:px-4 py-3">Status</th>
                <th className="px-3 sm:px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading && rows.length === 0 ? (
                <tr>
                  <td colSpan={COLUMNS} className="p-10 text-center">
                    <LoaderCircle className="inline animate-spin w-6 h-6 text-sky-500" />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={COLUMNS} className="p-10 text-center text-gray-400">{query ? `No proposals match "${query}".` : 'No proposals here yet.'}</td>
                </tr>
              ) : (
                rows.map((proposal) => {
                  // only pending proposals can be accepted/declined; anything else (declined, accepted...) just keeps Message
                  const pending = proposal.status === 'pending'
                  const chatting = chattingId === proposal.id
                  return (
                    <tr key={proposal.id} className="hover:bg-gray-50/60">
                      <td className="px-3 sm:px-4 py-3">
                        <div className="flex items-center gap-2 sm:gap-3">
                          <img src={proposal.avatar_url} alt="" className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg object-cover border border-gray-100 flex-shrink-0" />
                          <span className="font-bold text-gray-900">{proposal.username}</span>
                        </div>
                      </td>
                      <td className="px-3 sm:px-4 py-3 text-gray-600 max-w-[220px] truncate" title={proposal.title}>{proposal.title}</td>
                      <td className="px-3 sm:px-4 py-3">
                        <div className="flex items-center gap-1">
                          {proposal.tags.slice(0, 2).map((tag) => (
                            <span key={tag} className="px-1.5 py-0.5 bg-gray-50 border border-gray-100 rounded-md text-[10px] font-bold text-gray-500">{tag}</span>
                          ))}
                          {proposal.tags.length > 2 && <span className="text-[10px] font-bold text-gray-400">+{proposal.tags.length - 2}</span>}
                          {proposal.tags.length === 0 && <span className="text-gray-300">—</span>}
                        </div>
                      </td>
                      <td className="px-3 sm:px-4 py-3 text-right font-extrabold text-gray-900">{formatKES(proposal.proposed_price)}</td>
                      <td className="px-3 sm:px-4 py-3 text-right text-gray-600">
                        {proposal.delivery_days} {proposal.delivery_days === 1 ? 'day' : 'days'}
                      </td>
                      <td className="px-3 sm:px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${STATUS_PILL[proposal.status] ?? STATUS_PILL.withdrawn}`}>
                          {statusLabel(proposal.status)}
                        </span>
                      </td>
                      <td className="px-3 sm:px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          {pending && (
                            <button type="button" onClick={() => askAccept(proposal)} className={`${actionBtn} bg-gray-900 text-white hover:bg-gray-800`}>
                              <CheckCircle2 className="w-3.5 h-3.5" /> Accept
                            </button>
                          )}
                          <button type="button" onClick={() => openChat(proposal)} disabled={chatting} className={`${actionBtn} bg-white border border-gray-200 text-gray-700 hover:bg-gray-50`}>
                            <MessageSquare className="w-3.5 h-3.5" /> {chatting ? 'Opening...' : 'Message'}
                          </button>
                          {pending && (
                            <button type="button" onClick={() => askDecline(proposal)} className={`${actionBtn} bg-white border border-gray-200 text-gray-400 hover:bg-red-50 hover:border-red-200 hover:text-red-500`}>
                              <X className="w-3.5 h-3.5" /> Decline
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* shown even when empty or after a failed load (then it reads 0 of 0) */}
        <Pager
          page={meta?.page ?? 1}
          total={meta?.count ?? 0}
          pageSize={meta?.page_size ?? PAGE_SIZE}
          totalPages={meta?.total_pages ?? 1}
          onChange={goToPage}
          disabled={loading}
        />
        </div>
      </div>

      {dialogs}
    </section>
  )
}
