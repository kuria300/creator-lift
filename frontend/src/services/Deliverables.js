import axios, { AxiosError } from "axios";

const BASE = 'http://localhost/api'

// turns an API failure into an Error with the backend's readable message
const fail = (err, fallback) => {
    if (err instanceof AxiosError) return new Error(err.response?.data?.error || fallback)
    return err
}

// { data: [deliverable], progress: { percent, steps, cancelled }, can_submit }
export const fetchDeliverables = async (dealId) => {
    try {
        const res = await axios.get(`${BASE}/deals/${dealId}/deliverables/`, { withCredentials: true })
        return res.data
    } catch (err) { throw fail(err, 'Could not load the deliverables.') }
}

// payload: { kind: 'link', url, note } or { kind: 'file', key, note }; returns { data, progress }
export const submitDeliverable = async (dealId, payload) => {
    try {
        const res = await axios.post(`${BASE}/deals/${dealId}/deliverables/`, payload, { withCredentials: true })
        return res.data
    } catch (err) { throw fail(err, 'Could not save the deliverable.') }
}

// presign -> PUT straight to storage (onProgress gets 0-100) -> returns the key to submit
export const uploadDeliverableFile = async (dealId, file, onProgress) => {
    const ext = file.name.split('.').pop().toLowerCase()
    let signed
    try {
        const res = await axios.post(`${BASE}/deals/${dealId}/deliverables/presign/`, { file_ext: ext }, { withCredentials: true })
        signed = res.data
    } catch (err) { throw fail(err, 'Could not start the upload.') }
    try {
        await axios.put(signed.presigned_url, file, {
            headers: { 'Content-Type': signed.content_type },
            onUploadProgress: (e) => e.total && onProgress?.(Math.round((e.loaded / e.total) * 100)),
        })
    } catch { throw new Error('The upload failed. Check your connection and try again.') }
    return signed.key
}

// the creator removes one deliverable (active deals only); returns { progress, deliverables_count }
export const deleteDeliverable = async (dealId, deliverableId) => {
    try {
        const res = await axios.delete(`${BASE}/deals/${dealId}/deliverables/${deliverableId}/`, { withCredentials: true })
        return res.data
    } catch (err) { throw fail(err, 'Could not delete the deliverable.') }
}
