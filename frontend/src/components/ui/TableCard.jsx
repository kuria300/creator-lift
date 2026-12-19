import { useState } from 'react'
import { LoaderCircle, Search } from 'lucide-react'
import Pager from './Pager'

/*
  The app's table look (Proposals, Deals, My Requests) as one reusable piece, for lists the page already has in memory:
  white padded card -> optional toolbar (search box + any extra controls on one line, plus an optional second row)
  -> horizontally scrolling table -> Pager (always shown). Paging is done here.

  columns: [{ key, header, align?: 'right', render: (row) => node, className? }]
  rows: array, or null while loading. getRowKey(row) -> key.
  search: { value, onChange, placeholder } (optional). toolbarExtra / toolbarBelow: nodes (optional).
  resetKey: changes whenever the filters change, so paging goes back to page 1.
*/
export default function TableCard({
  columns, rows, getRowKey, search, toolbarExtra, toolbarBelow, emptyText = 'Nothing here yet.',
  resetKey = '', pageSize = 10, minWidth = 'min-w-[860px]',
}) {
  const [paging, setPaging] = useState({ resetKey, page: 1 })
  const loading = rows === null
  const list = rows ?? []
  const totalPages = Math.max(1, Math.ceil(list.length / pageSize))
  // new filters start at page 1; a page past the end (after the list shrank) shows the last page
  const page = Math.min(paging.resetKey === resetKey ? paging.page : 1, totalPages)
  const pageRows = list.slice((page - 1) * pageSize, page * pageSize)
  const alignClass = (col) => (col.align === 'right' ? 'text-right' : '')

  return (
    <div className="rounded-xl border border-gray-100 bg-white shadow-sm p-3 sm:p-5">
      {(search || toolbarExtra) && (
        // one line; scrolls sideways on very small screens instead of wrapping
        <div className="mb-3 sm:mb-4 flex items-center gap-2 sm:gap-3 overflow-x-auto">
          {search && (
            <div className="relative flex-1 min-w-[160px] max-w-sm">
              <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="search"
                value={search.value}
                onChange={(e) => search.onChange(e.target.value)}
                placeholder={search.placeholder}
                aria-label={search.placeholder}
                maxLength={100}
                className="w-full pl-8 sm:pl-9 pr-3 py-1.5 sm:py-2 bg-white border border-gray-200 rounded-lg text-[11px] sm:text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-50 transition-all"
              />
            </div>
          )}
          {toolbarExtra}
        </div>
      )}
      {toolbarBelow && <div className="mb-3 sm:mb-4">{toolbarBelow}</div>}

      <div className="overflow-x-auto rounded-lg border border-gray-100">
        <table className={`w-full ${minWidth} text-left text-[11px] sm:text-sm whitespace-nowrap`}>
          <thead className="bg-gray-50 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-gray-400">
            <tr>
              {columns.map((col) => (
                <th key={col.key} className={`px-3 sm:px-4 py-3 ${alignClass(col)}`}>{col.header}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading ? (
              <tr>
                <td colSpan={columns.length} className="p-10 text-center">
                  <LoaderCircle className="inline animate-spin w-6 h-6 text-sky-500" />
                </td>
              </tr>
            ) : pageRows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="p-10 text-center text-gray-400">{emptyText}</td>
              </tr>
            ) : (
              pageRows.map((row) => (
                <tr key={getRowKey(row)} className="hover:bg-gray-50/60">
                  {columns.map((col) => (
                    <td key={col.key} className={`px-3 sm:px-4 py-3 ${alignClass(col)} ${col.className ?? ''}`}>{col.render(row)}</td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Pager page={page} total={list.length} pageSize={pageSize} totalPages={totalPages} onChange={(next) => setPaging({ resetKey, page: next })} />
    </div>
  )
}
