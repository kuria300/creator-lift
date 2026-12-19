import axios from "axios";

const BASE = 'http://localhost/api'

export const CreatorOffers = async()=>{
    try{
        const res = await axios.get(`${BASE}/offers/creator`, { withCredentials: true})

        return res.data

    }catch(err){
        console.error(err.response.data.error)
        throw err
    }
}


export const AllCreatorOffers = async () => {
    try{
    const res = await axios.get(`${BASE}/offers`, { withCredentials: true })
    return res.data

    }catch(err){
        console.error(err.response.data.error)
        throw err
    }
  
}


// payload: { title, description, amount, delivery_days, content_type, tags, image_url }
// rethrows the axios error so the form can show errors ({ error: "Field: msg", details: { field: [msg] } })
export const createOffer = async (payload) => {
    try{
        const res = await axios.post(`${BASE}/offers/creator`, payload, { withCredentials: true })
        return res.data.offer

    }catch(err){
        console.error(err.response?.data?.error ?? err.message)
        throw err
    }
}


// brand "Apply Today": opens/reuses the chat with the offer's creator and posts a message about the offer
// returns { conversation_id }; rethrows so the modal can show the server's error
export const enquireOffer = async (offerId, note = '') => {
    const res = await axios.post(`${BASE}/offers/${offerId}/enquire/`, { note }, { withCredentials: true })
    return res.data.data
}
