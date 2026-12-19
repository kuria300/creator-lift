import { useEffect, useState } from 'react'
import { CheckCircle2, Circle, ExternalLink, FileText, Film, Image as ImageIcon, Link2, LoaderCircle, Trash2, Upload } from 'lucide-react'
import { toast } from 'react-toastify'
import Modal from '../ui/Modal'
import DealProgressBar from './DealProgressBar'
import { deleteDeliverable, fetchDeliverables, submitDeliverable, uploadDeliverableFile } from '../../services/Deliverables'
import { formatDate } from '../../utilities/escrow'

const MAX_FILE_MB = 200
const ACCEPT = '.mp4,.mov,.webm,.jpg,.jpeg,.png,.webp,.pdf'

const fileIcon = (type) => (type?.startsWith('video/') ? Film : type?.startsWith('image/') ? ImageIcon : FileText)
const sizeLabel = (bytes) => (bytes ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : '')

/*
  The work on one deal. Both sides see the progress steps and the deliverables;
  the deal's creator (while the deal is active) can add a link or upload a reel/image/pdf.
  onChanged(dealId, { progress, deliverables_count }) lets the table update its row without a reload.
*/
export default function DeliverablesModal({ deal, onClose, onChanged }) {
  const dealId = deal?.id
  // results are keyed by deal id so opening another deal never shows the previous one's data
  const [loaded, setLoaded] = useState({ dealId: null, data: null, error: '' })
  const [mode, setMode] = useState('link')
  const [url, setUrl] = useState('')
  const [file, setFile] = useState(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [uploadPct, setUploadPct] = useState(0)
  const [formError, setFormError] = useState('')
  const [confirmingId, setConfirmingId] = useState(null) // first click arms the delete, second click confirms
  const [deletingId, setDeletingId] = useState(null)

  useEffect(() => {
    if (!dealId) return
    let cancelled = false
    fetchDeliverables(dealId)
      .then((data) => !cancelled && setLoaded({ dealId, data, error: '' }))
      .catch((err) => !cancelled && setLoaded({ dealId, data: null, error: err.message }))
    return () => { cancelled = true }
  }, [dealId])

  const current = loaded.dealId === dealId ? loaded : { data: null, error: '' }
  const data = current.data

  const close = () => {
    if (busy) return
    setUrl(''); setFile(null); setNote(''); setFormError(''); setMode('link')
    onClose()
  }

  const pickFile = (picked) => {
    setFormError('')
    if (picked && picked.size > MAX_FILE_MB * 1024 * 1024) {
      setFile(null)
      setFormError(`That file is ${sizeLabel(picked.size)}. The limit is ${MAX_FILE_MB} MB; share a link instead.`)
      return
    }
    setFile(picked ?? null)
  }

  const remove = async (item) => {
    if (confirmingId !== item.id) { setConfirmingId(item.id); return }
    setDeletingId(item.id)
    try {
      const res = await deleteDeliverable(dealId, item.id)
      const list = (data?.data ?? []).filter((d) => d.id !== item.id)
      setLoaded({ dealId, data: { ...data, data: list, progress: res.progress }, error: '' })
      onChanged?.(dealId, { progress: res.progress, deliverables_count: res.deliverables_count })
      toast.success('Deliverable deleted.')
    } catch (err) {
      toast.error(err.message)
    } finally {
      setDeletingId(null)
      setConfirmingId(null)
    }
  }

  const submit = async (e) => {
    e.preventDefault()
    if (busy) return
    setFormError('')
    const cleanUrl = url.trim()
    if (mode === 'link' && !/^https?:\/\/\S+$/i.test(cleanUrl)) {
      setFormError('Paste the full link, starting with https://')
      return
    }
    if (mode === 'file' && !file) {
      setFormError('Choose a file to upload')
      return
    }
    setBusy(true)
    setUploadPct(0)
    try {
      const payload = mode === 'link'
        ? { kind: 'link', url: cleanUrl, note: note.trim() }
        : { kind: 'file', key: await uploadDeliverableFile(dealId, file, setUploadPct), note: note.trim() }
      const res = await submitDeliverable(dealId, payload)
      const list = [res.data, ...(data?.data ?? [])]
      setLoaded({ dealId, data: { ...data, data: list, progress: res.progress }, error: '' })
      onChanged?.(dealId, { progress: res.progress, deliverables_count: list.length })
      setUrl(''); setFile(null); setNote('')
      toast.success('Deliverable added. The brand has been notified.')
    } catch (err) {
      setFormError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={Boolean(deal)} onClose={close} locked={busy} title="Deliverables" subtitle={deal?.title}>
      {current.error ? (
        <p className="text-sm text-red-500">{current.error}</p>
      ) : !data ? (
        <div className="flex justify-center py-10"><LoaderCircle className="w-6 h-6 animate-spin text-sky-500" /></div>
      ) : (
        <div className="space-y-6">
          {/* progress */}
          <div className="rounded-xl border border-gray-100 p-4">
            <DealProgressBar progress={data.progress} />
            <ol className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
              {data.progress.steps.map((step) => (
                <li key={step.key} className={`flex items-center gap-1.5 text-[11px] font-bold ${step.done ? 'text-emerald-600' : 'text-gray-400'}`}>
                  {step.done ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Circle className="w-3.5 h-3.5" />}
                  {step.label}
                </li>
              ))}
            </ol>
          </div>

          {/* add work (creator, active deal) */}
          {data.can_submit && (
            <form onSubmit={submit} noValidate className="space-y-3 rounded-xl border border-gray-100 p-4">
              <div className="flex bg-gray-100 rounded-lg p-1 gap-1 w-fit">
                {[['link', 'Link', Link2], ['file', 'Upload file', Upload]].map((option) => {
                  const [value, label] = option
                  const Icon = option[2]
                  return (
                    <button key={value} type="button" disabled={busy} onClick={() => { setMode(value); setFormError('') }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-all ${mode === value ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
                      <Icon className="w-3.5 h-3.5" /> {label}
                    </button>
                  )
                })}
              </div>

              {mode === 'link' ? (
                <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} disabled={busy} maxLength={1000}
                  placeholder="https://instagram.com/reel/... or a Drive / YouTube / TikTok link"
                  aria-label="Link to your work"
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-50" />
              ) : (
                <label className="flex flex-col items-center justify-center gap-1 px-3 py-5 border-2 border-dashed border-gray-200 rounded-lg text-center cursor-pointer hover:bg-gray-50">
                  <Upload className="w-5 h-5 text-gray-400" />
                  <span className="text-sm font-bold text-gray-700">{file ? file.name : 'Choose a reel, image or PDF'}</span>
                  <span className="text-[11px] text-gray-400">{file ? sizeLabel(file.size) : `MP4, MOV, WEBM, JPG, PNG, WEBP or PDF · up to ${MAX_FILE_MB} MB`}</span>
                  <input type="file" accept={ACCEPT} className="hidden" disabled={busy} onChange={(e) => pickFile(e.target.files?.[0])} />
                </label>
              )}

              <textarea value={note} onChange={(e) => setNote(e.target.value)} disabled={busy} maxLength={500} rows={2}
                placeholder="Note for the brand (optional): what this is, what's left..."
                aria-label="Note for the brand"
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-50 resize-none" />

              {busy && mode === 'file' && (
                <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden" aria-label={`Uploading ${uploadPct}%`}>
                  <div className="h-full bg-blue-500 transition-all" style={{ width: `${uploadPct}%` }} />
                </div>
              )}
              {formError && <p className="text-xs text-red-500">{formError}</p>}

              <div className="flex justify-end">
                <button type="submit" disabled={busy}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-gray-900 text-white text-sm font-bold rounded-xl hover:bg-gray-800 disabled:opacity-50">
                  {busy && <LoaderCircle className="w-4 h-4 animate-spin" />}
                  {busy ? (mode === 'file' ? `Uploading ${uploadPct}%` : 'Saving...') : 'Submit work'}
                </button>
              </div>
            </form>
          )}

          {/* the work so far */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">Submitted work ({data.data.length})</h3>
            {data.data.length === 0 ? (
              <p className="text-sm text-gray-400">{data.can_submit ? 'Nothing yet. Add a link or upload your first reel.' : 'The creator has not submitted any work yet.'}</p>
            ) : (
              <ul className="space-y-2">
                {data.data.map((item) => {
                  const Icon = item.kind === 'link' ? Link2 : fileIcon(item.file_type)
                  return (
                    <li key={item.id} className="flex items-start gap-3 rounded-lg border border-gray-100 p-3">
                      <span className="p-1.5 rounded-lg bg-gray-50 text-gray-500 flex-shrink-0"><Icon className="w-4 h-4" /></span>
                      <div className="min-w-0 flex-1">
                        <a href={item.url} target="_blank" rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-sm font-bold text-blue-600 hover:underline max-w-full">
                          <span className="truncate">{item.kind === 'link' ? item.url.replace(/^https?:\/\//, '') : 'Open file'}</span>
                          <ExternalLink className="w-3.5 h-3.5 flex-shrink-0" />
                        </a>
                        {item.note && <p className="text-xs text-gray-600 mt-0.5 break-words">{item.note}</p>}
                        <p className="text-[10px] text-gray-400 mt-0.5">
                          {formatDate(item.created_at)}{item.file_size ? ` · ${sizeLabel(item.file_size)}` : ''}
                        </p>
                      </div>
                      {data.can_submit && (
                        <button
                          type="button"
                          onClick={() => remove(item)}
                          onBlur={() => confirmingId === item.id && setConfirmingId(null)}
                          disabled={Boolean(deletingId) || busy}
                          aria-label={confirmingId === item.id ? 'Click again to delete' : 'Delete deliverable'}
                          title={confirmingId === item.id ? 'Click again to delete' : 'Delete'}
                          className={`flex-shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold transition-all disabled:opacity-40 ${
                            confirmingId === item.id ? 'bg-red-600 text-white' : 'text-gray-400 hover:text-red-600 hover:bg-red-50'
                          }`}
                        >
                          {deletingId === item.id ? <LoaderCircle className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                          {confirmingId === item.id && deletingId !== item.id ? 'Delete?' : ''}
                        </button>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </Modal>
  )
}
