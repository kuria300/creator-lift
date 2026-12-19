import axios from "axios";

const BASE = 'http://localhost/api'

// every call rethrows the axios error so callers can show getAuthErrorMessage(err)
const call = async (request) => {
    try {
        const res = await request()
        return res.data
    } catch (err) {
        console.error(err.response?.data ?? err.message)
        throw err
    }
}

// ---- brand / creator ----
export const fetchMyPayments = () =>
    call(() => axios.get(`${BASE}/payments/mine/`, { withCredentials: true }))

export const fundDeal = (dealId, phone) =>
    call(() => axios.post(`${BASE}/deals/${dealId}/fund/`, { phone }, { withCredentials: true }))

export const fetchPaymentStatus = (dealId) =>
    call(() => axios.get(`${BASE}/deals/${dealId}/payment-status/`, { withCredentials: true }))

export const approveDeal = (dealId) =>
    call(() => axios.post(`${BASE}/deals/${dealId}/approve/`, {}, { withCredentials: true }))

export const openDispute = (dealId, reason) =>
    call(() => axios.post(`${BASE}/deals/${dealId}/dispute/`, { reason }, { withCredentials: true }))

// ---- admin ----
export const fetchAdminEscrows = (status) =>
    call(() => axios.get(`${BASE}/admin/escrows/`, { params: status ? { status } : {}, withCredentials: true }))

export const adminRelease = (dealId, note) =>
    call(() => axios.post(`${BASE}/admin/deals/${dealId}/release/`, { note }, { withCredentials: true }))

export const adminRefund = (dealId, note) =>
    call(() => axios.post(`${BASE}/admin/deals/${dealId}/refund/`, { note }, { withCredentials: true }))

export const fetchAdminDisputes = (status) =>
    call(() => axios.get(`${BASE}/admin/disputes/`, { params: status ? { status } : {}, withCredentials: true }))

export const resolveDispute = (disputeId, decision, note) =>
    call(() => axios.post(`${BASE}/admin/disputes/${disputeId}/resolve/`, { decision, note }, { withCredentials: true }))

export const fetchAdminPayouts = () =>
    call(() => axios.get(`${BASE}/admin/payouts/`, { withCredentials: true }))

// read-only chat for an admin settling a dispute
export const fetchAdminConversation = (conversationId) =>
    call(() => axios.get(`${BASE}/admin/conversations/${conversationId}/messages/`, { withCredentials: true }))
