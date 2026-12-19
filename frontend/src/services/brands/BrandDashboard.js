import axios, { AxiosError } from 'axios'

const BASE = 'http://localhost/api'


export const fetchBrandDashboard = async () =>{
    try{
        const data = await axios.get(`${BASE}/dashboard/brand`, {withCredentials: true})

        return data.data

    }catch(error){
         if (error instanceof AxiosError) {
            const message = error.response?.data?.error || error.message || 'server error'
            throw new Error(message)
        }
        throw error
    }
}

export const fetchBrandDeals = async () =>{
    try{

        const res = await axios.get(`${BASE}/deal/brand`, {withCredentials: true})

        return res.data.Deals

    }catch(error){
       if (error instanceof AxiosError) {
            const message = error.response?.data?.error || error.message || 'server error'
            throw new Error(message)
        }
        throw error
    }
}

export const fetchBrandOffers = async () =>{
    try{

        const res = await axios.get(`${BASE}/offer/brand`, {withCredentials: true})

        return res.data.offers

    }catch(error){
         if (error instanceof AxiosError) {
            const message = error.response?.data?.error || error.message || 'server error'
            throw new Error(message)
        }
        throw error

    }
}


export const fetchCreators = async () => {
    try{

        const res = await axios.get(`${BASE}/creators`,{ withCredentials: true})

        return res.data.creators

    }catch(error){
       if (error instanceof AxiosError) {
            const message = error.response?.data?.error || error.message || 'server error'
            throw new Error(message)
        }
        throw error
    }
}


// payload: { title, description, amount, platform, deadline, content_type, tags }
// rethrows the axios error (not new Error(message)) so the caller can read
// response.data.error (one readable message) and response.data.details ({ field: [msg, ...] })
export const createBrandRequest = async (payload) => {
    try{
        const res = await axios.post(`${BASE}/request/brand`, payload, { withCredentials: true })
        return res.data.request

    }catch(error){
        console.error(error.response?.data?.error ?? error.message)
        throw error
    }
}

// the brand's own requests; status = 'open' | 'in_progress' | 'closed' | 'cancelled' (empty = all)
export const fetchMyRequests = async (status = '') => {
    const res = await axios.get(`${BASE}/request/brand`, { params: status ? { status } : {}, withCredentials: true })
    return res.data.requests
}

// cancels one of the brand's own open requests; pending proposals on it are declined. -> { id, status, declined_proposals }
// errors are rethrown as-is so ConfirmDialog shows the backend's reason (e.g. "This request has an active deal...")
export const cancelBrandRequest = async (requestId) => {
    const res = await axios.post(`${BASE}/request/${requestId}/cancel/`, {}, { withCredentials: true })
    return res.data.data
}

// every creator ranked for this brand by shared specialities (the dashboard shows the top 5)
export const fetchMatchedCreators = async () => {
    const res = await axios.get(`${BASE}/creators/matched/`, { withCredentials: true })
    return res.data.creators
}
