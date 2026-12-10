import axios from "axios";

const BASE = 'http://localhost/api'

export const fetchBrands = async () => {
    try{

        const res = await axios.get(`${BASE}/brands`, { withCredentials: true})

        return res.data.brands

    }catch(err){
        console.error(err.response.data.error)
        throw err

    }
}

export const fetchBrandDetail = async (id) => {
    try{

        const res = await axios.get(`${BASE}/brands/${id}`, { withCredentials: true})

        return res.data

    }catch(err){
        console.error(err.response?.data?.error ?? err.message)
        throw err

    }
}

// payload: { request_id, proposed_price, delivery_days }
export const sendProposal = async (payload) => {
    try{

        const res = await axios.post(`${BASE}/proposals/`, payload, { withCredentials: true})

        return res.data.data

    }catch(err){
        console.error(err.response?.data?.error ?? err.message)
        throw err

    }
}
