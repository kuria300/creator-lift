import axios from "axios";


const BASE = "http://localhost/api";

const api = axios.create({
    baseURL: BASE,
    withCredentials: true,
});

// Logs the server's real error body, then rethrows so the caller can handle it.
const request = async (promise) => {
    try {
        const res = await promise;
        return res.data;
    } catch (err) {
        console.error(err.response?.data ?? err.message);
        throw err;
    }
};

export const fetchConversations = async () => {
    const res = await request(api.get("/conversations/mine/"));
    return res.data;
};

export const startConversation = (payload) =>
    request(api.post("/conversations/", payload));

export const startConversationFromProposal = (payload) =>
    request(api.post("/conversations/from-proposal/", payload));

export const startConversationFromDeal = (payload) =>
    request(api.post("/conversations/from-deal/", payload));

export const acceptProposal = (proposalId, payload = {}) =>
    request(api.post(`/proposals/${proposalId}/accept/`, payload));
export const rejectProposal = (proposalId) =>
    request(api.post(`/proposals/${proposalId}/reject/`));

// every proposal on the brand's requests (the dashboard only returns the latest 5)
// status = 'pending' | 'accepted' | 'rejected' | 'withdrawn' (empty = all)
export const fetchBrandProposals = (status = "") =>
    request(api.get("/proposals/brand/", { params: status ? { status } : {} }));

// one page of the brand's proposals for the /proposals table: {data, count, page, page_size, total_pages}
// q = search on creator username or request title (server side, so it covers every page)
export const fetchBrandProposalsPage = ({ status = "", requestId = "", q = "", page = 1, pageSize = 10 } = {}) =>
    request(api.get("/proposals/brand/", {
        params: { page, page_size: pageSize, ...(status && { status }), ...(requestId && { request: requestId }), ...(q && { q }) },
    }));

// sends the creator a chat message inviting them to propose on an open request
export const inviteCreator = (requestId, creatorId) =>
    request(api.post(`/requests/${requestId}/invite/`, { creator_id: creatorId }));
